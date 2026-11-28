import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoleName } from '@prisma/client';
import * as argon2 from 'argon2';
import { normalizeBangladeshPhone } from '../../common/utils/phone.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { sanitizePhotoUrl } from '../donors/donors.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listAdminUsers(page: number, limit: number) {
    const where: Prisma.AppUserWhereInput = {
      userRoles: {
        some: {
          role: {
            name: { in: [RoleName.SUPER_ADMIN, RoleName.ADMIN] },
          },
        },
      },
    };

    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.appUser.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          phoneE164: true,
          displayName: true,
          photoUrl: true,
          preferredLocale: true,
          isActive: true,
          isLocked: true,
          lastLoginAt: true,
          createdAt: true,
          userRoles: { include: { role: { select: { name: true } } } },
        },
      }),
      this.prisma.appUser.count({ where }),
    ]);

    return {
      items: items.map((u) => ({
        ...u,
        roles: u.userRoles.map((ur) => ur.role.name),
        userRoles: undefined,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async createAdminUser(
    input: {
      email: string;
      password: string;
      displayName: string;
      role: RoleName;
    },
    actorUserId: string,
  ) {
    if (input.role === RoleName.DONOR) {
      throw new BadRequestException('Use donor registration to create donor accounts');
    }
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.appUser.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const roleRecord = await this.prisma.role.findUniqueOrThrow({
      where: { name: input.role },
    });
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.appUser.create({
        data: {
          email,
          passwordHash,
          displayName: input.displayName.trim(),
          preferredLocale: 'bn',
          isActive: true,
        },
      });
      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: roleRecord.id,
          assignedBy: actorUserId,
        },
      });
      return user;
    });

    await this.auditService.log({
      actorUserId,
      actorRole: RoleName.SUPER_ADMIN,
      action: 'ADMIN_USER_CREATED',
      entityType: 'AppUser',
      entityId: created.id,
      newData: { email: created.email, displayName: created.displayName, role: input.role },
    });

    return {
      id: created.id,
      email: created.email,
      displayName: created.displayName,
      roles: [input.role],
      isActive: created.isActive,
    };
  }

  async updateAdminStatus(
    targetUserId: string,
    isActive: boolean,
    actorUserId: string,
  ) {
    if (targetUserId === actorUserId && !isActive) {
      throw new ForbiddenException('You cannot deactivate your own admin account');
    }

    const target = await this.prisma.appUser.findUnique({
      where: { id: targetUserId },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.appUser.update({
      where: { id: targetUserId },
      data: { isActive, isLocked: isActive ? false : target.isLocked },
      select: {
        id: true,
        email: true,
        displayName: true,
        isActive: true,
        isLocked: true,
      },
    });

    await this.auditService.log({
      actorUserId,
      actorRole: RoleName.SUPER_ADMIN,
      action: isActive ? 'ADMIN_USER_ACTIVATED' : 'ADMIN_USER_DEACTIVATED',
      entityType: 'AppUser',
      entityId: targetUserId,
      previousData: { isActive: target.isActive },
      newData: { isActive: updated.isActive },
    });

    return updated;
  }

  async getOwnProfile(userId: string) {
    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phoneE164: true,
        displayName: true,
        photoUrl: true,
        preferredLocale: true,
        isActive: true,
        lastLoginAt: true,
        userRoles: { include: { role: { select: { name: true } } } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return {
      ...user,
      roles: user.userRoles.map((ur) => ur.role.name),
      userRoles: undefined,
    };
  }

  async updateOwnProfile(
    userId: string,
    input: {
      displayName?: string;
      email?: string;
      phone?: string;
      preferredLocale?: string;
      photoUrl?: string;
      password?: string;
    },
  ) {
    const existing = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException('User not found');

    const email = input.email?.trim() ? input.email.trim().toLowerCase() : existing.email;
    if (email && email !== existing.email) {
      const dup = await this.prisma.appUser.findUnique({ where: { email } });
      if (dup && dup.id !== userId) {
        throw new ConflictException('Email is already in use by another account');
      }
    }

    const phoneE164 =
      input.phone !== undefined
        ? input.phone.trim()
          ? normalizeBangladeshPhone(input.phone)
          : null
        : existing.phoneE164;
    if (phoneE164 && phoneE164 !== existing.phoneE164) {
      const dupPhone = await this.prisma.appUser.findUnique({ where: { phoneE164 } });
      if (dupPhone && dupPhone.id !== userId) {
        throw new ConflictException('Phone number is already in use by another account');
      }
    }

    const nextPhotoUrl = sanitizePhotoUrl(input.photoUrl);
    const passwordHash = input.password?.trim()
      ? await argon2.hash(input.password.trim(), {
          type: argon2.argon2id,
          memoryCost: 65536,
          timeCost: 3,
          parallelism: 1,
        })
      : undefined;

    const updated = await this.prisma.appUser.update({
      where: { id: userId },
      data: {
        displayName: input.displayName?.trim() || existing.displayName,
        email,
        phoneE164,
        preferredLocale: input.preferredLocale || existing.preferredLocale,
        photoUrl: nextPhotoUrl !== undefined ? nextPhotoUrl : existing.photoUrl,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        email: true,
        phoneE164: true,
        displayName: true,
        photoUrl: true,
        preferredLocale: true,
        userRoles: { include: { role: { select: { name: true } } } },
      },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: 'ADMIN_PROFILE_UPDATED',
      entityType: 'AppUser',
      entityId: userId,
      newData: { displayName: updated.displayName, email: updated.email },
    });

    return {
      ...updated,
      roles: updated.userRoles.map((ur) => ur.role.name),
      userRoles: undefined,
    };
  }

  async updateAdminUser(
    targetUserId: string,
    input: {
      displayName?: string;
      email?: string;
      phone?: string;
      role?: RoleName;
      isActive?: boolean;
      photoUrl?: string;
      password?: string;
    },
    actorUserId: string,
  ) {
    if (input.role === RoleName.DONOR) {
      throw new BadRequestException('Invalid admin role');
    }
    if (targetUserId === actorUserId && input.isActive === false) {
      throw new ForbiddenException('You cannot deactivate your own admin account');
    }

    const target = await this.prisma.appUser.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('User not found');

    const email = input.email?.trim() ? input.email.trim().toLowerCase() : target.email;
    if (email && email !== target.email) {
      const dup = await this.prisma.appUser.findUnique({ where: { email } });
      if (dup && dup.id !== targetUserId) {
        throw new ConflictException('Email is already in use by another account');
      }
    }

    const phoneE164 =
      input.phone !== undefined
        ? input.phone.trim()
          ? normalizeBangladeshPhone(input.phone)
          : null
        : target.phoneE164;
    if (phoneE164 && phoneE164 !== target.phoneE164) {
      const dupPhone = await this.prisma.appUser.findUnique({ where: { phoneE164 } });
      if (dupPhone && dupPhone.id !== targetUserId) {
        throw new ConflictException('Phone is already in use by another account');
      }
    }

    const nextPhotoUrl = sanitizePhotoUrl(input.photoUrl);
    const passwordHash = input.password?.trim()
      ? await argon2.hash(input.password.trim(), {
          type: argon2.argon2id,
          memoryCost: 65536,
          timeCost: 3,
          parallelism: 1,
        })
      : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.appUser.update({
        where: { id: targetUserId },
        data: {
          displayName: input.displayName?.trim() || target.displayName,
          email,
          phoneE164,
          isActive: input.isActive !== undefined ? input.isActive : target.isActive,
          isLocked: input.isActive ? false : target.isLocked,
          photoUrl: nextPhotoUrl !== undefined ? nextPhotoUrl : target.photoUrl,
          ...(passwordHash ? { passwordHash } : {}),
        },
        select: {
          id: true,
          email: true,
          phoneE164: true,
          displayName: true,
          photoUrl: true,
          isActive: true,
          userRoles: { include: { role: { select: { name: true } } } },
        },
      });

      if (input.role) {
        const roleRecord = await tx.role.findUniqueOrThrow({ where: { name: input.role } });
        await tx.userRole.deleteMany({
          where: {
            userId: targetUserId,
            role: { name: { in: [RoleName.ADMIN, RoleName.SUPER_ADMIN] } },
          },
        });
        await tx.userRole.create({
          data: {
            userId: targetUserId,
            roleId: roleRecord.id,
            assignedBy: actorUserId,
          },
        });
      }

      return user;
    });

    await this.auditService.log({
      actorUserId,
      actorRole: RoleName.SUPER_ADMIN,
      action: 'ADMIN_USER_UPDATED',
      entityType: 'AppUser',
      entityId: targetUserId,
      newData: {
        email: updated.email,
        displayName: updated.displayName,
        role: input.role,
        isActive: updated.isActive,
      },
    });

    return this.getOwnProfile(targetUserId);
  }
}
