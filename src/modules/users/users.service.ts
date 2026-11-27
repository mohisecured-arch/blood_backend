import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoleName } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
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
          displayName: true,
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
}
