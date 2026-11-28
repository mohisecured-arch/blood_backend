import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose, RoleName } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomInt } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { maskPhone, normalizeBangladeshPhone } from '../../common/utils/phone.util';
import { ConfigurableNotificationProviders } from '../notifications/providers/configurable-providers.service';
import {
  AdminLoginDto,
  ChangePasswordDto,
  DonorLoginDto,
  RequestOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { JwtPayload } from './jwt.strategy';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationProviders: ConfigurableNotificationProviders,
  ) {}

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private getRefreshExpiryDate(): Date {
    const days = Number(this.configService.get('JWT_REFRESH_EXPIRES_DAYS', 30));
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private async issueTokenPair(
    user: {
      id: string;
      email: string | null;
      phoneE164: string | null;
      displayName: string;
      preferredLocale: string;
      roles: RoleName[];
      donorId?: string | null;
    },
    meta: RequestMeta,
    familyId?: string,
  ) {
    const payload: JwtPayload = {
      sub: user.id,
      roles: user.roles,
      type: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const rawRefreshToken = randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefreshToken);
    const activeFamilyId = familyId ?? uuidv4();

    const refreshRecord = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId: activeFamilyId,
        userAgent: meta.userAgent?.slice(0, 500) ?? null,
        ipAddress: meta.ipAddress ?? null,
        expiresAt: this.getRefreshExpiryDate(),
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshTokenId: refreshRecord.id,
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        preferredLocale: user.preferredLocale,
        roles: user.roles,
        donorId: user.donorId ?? null,
      },
    };
  }

  async requestOtp(dto: RequestOtpDto, meta: RequestMeta) {
    const phoneE164 = normalizeBangladeshPhone(dto.phone);
    const purpose = dto.purpose ?? OtpPurpose.DONOR_LOGIN;
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    const otpProvider = this.configService.get<string>('OTP_PROVIDER', 'mock');

    if (isProd && otpProvider === 'mock') {
      throw new InternalServerErrorException(
        'Mock OTP provider is prohibited in production',
      );
    }

    const cooldownSeconds = Number(
      this.configService.get('OTP_REQUEST_COOLDOWN_SECONDS', 60),
    );
    const hourlyLimit = Number(
      this.configService.get('OTP_HOURLY_LIMIT_PER_PHONE', 5),
    );
    const ttlSeconds = Number(this.configService.get('OTP_TTL_SECONDS', 300));
    const maxAttempts = Number(this.configService.get('OTP_MAX_ATTEMPTS', 5));

    const now = new Date();
    const cooldownSince = new Date(now.getTime() - cooldownSeconds * 1000);
    const hourSince = new Date(now.getTime() - 60 * 60 * 1000);

    const recentChallenge = await this.prisma.otpChallenge.findFirst({
      where: {
        phoneE164,
        createdAt: { gte: cooldownSince },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentChallenge) {
      throw new HttpException(
        `Please wait ${cooldownSeconds} seconds before requesting another OTP.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const hourlyCount = await this.prisma.otpChallenge.count({
      where: {
        phoneE164,
        createdAt: { gte: hourSince },
      },
    });

    if (hourlyCount >= hourlyLimit) {
      throw new HttpException(
        'Hourly OTP request limit reached. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Check donor account exists (anti-enumeration: still return generic confirmation if missing)
    const donor = await this.prisma.donor.findFirst({
      where: { phoneE164, isDeleted: false },
      include: { user: true },
    });

    if (!donor || !donor.user.isActive) {
      await this.auditService.log({
        action: 'OTP_REQUEST_UNREGISTERED_PHONE',
        entityType: 'OtpChallenge',
        newData: { maskedPhone: maskPhone(phoneE164), purpose },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });

      return {
        sent: true,
        expiresInSeconds: ttlSeconds,
        message:
          'If this mobile number is registered, an OTP verification code has been sent.',
      };
    }

    const otpCode = String(randomInt(100000, 1000000));
    const codeHash = await argon2.hash(otpCode, {
      type: argon2.argon2id,
      memoryCost: 16384,
      timeCost: 2,
      parallelism: 1,
    });

    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phoneE164,
        purpose,
        codeHash,
        maxAttempts,
        expiresAt,
        requestIp: meta.ipAddress ?? null,
      },
    });

    const smsText = `নুরনগর ব্লাড ব্যাংক: আপনার লগইন যাচাইকরণ কোড ${otpCode} (মেয়াদ ৫ মিনিট)। কোডটি কারো সাথে শেয়ার করবেন না।`;
    await this.notificationProviders.sendSms({
      notificationId: challenge.id,
      to: phoneE164,
      message: smsText,
    });

    await this.auditService.log({
      actorUserId: donor.userId,
      actorRole: RoleName.DONOR,
      action: 'OTP_REQUESTED',
      entityType: 'OtpChallenge',
      entityId: challenge.id,
      newData: { maskedPhone: maskPhone(phoneE164), purpose },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    const response: {
      sent: boolean;
      expiresInSeconds: number;
      message: string;
      devOtpPreview?: string;
    } = {
      sent: true,
      expiresInSeconds: ttlSeconds,
      message:
        'If this mobile number is registered, an OTP verification code has been sent.',
    };

    if (!isProd && otpProvider === 'mock') {
      response.devOtpPreview = otpCode;
    }

    return response;
  }

  async verifyOtp(dto: VerifyOtpDto, meta: RequestMeta) {
    const phoneE164 = normalizeBangladeshPhone(dto.phone);
    const purpose = dto.purpose ?? OtpPurpose.DONOR_LOGIN;
    const now = new Date();

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        phoneE164,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    if (challenge.expiresAt < now) {
      throw new UnauthorizedException('Verification code has expired');
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        'Maximum OTP verification attempts exceeded. Please request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isValid = await argon2.verify(challenge.codeHash, dto.code.trim());
    if (!isValid) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      await this.auditService.log({
        action: 'OTP_VERIFICATION_FAILED',
        entityType: 'OtpChallenge',
        entityId: challenge.id,
        newData: { maskedPhone: maskPhone(phoneE164), attempts: challenge.attempts + 1 },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    // Atomic replay protection: only one concurrent request can consume this challenge
    const consumed = await this.prisma.otpChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count === 0) {
      throw new UnauthorizedException('Verification code has already been used');
    }

    const donor = await this.prisma.donor.findFirst({
      where: { phoneE164, isDeleted: false },
      include: {
        user: {
          include: { userRoles: { include: { role: true } } },
        },
      },
    });

    if (!donor || !donor.user.isActive || donor.user.isLocked) {
      throw new UnauthorizedException('Donor account is not active');
    }

    await this.prisma.appUser.update({
      where: { id: donor.user.id },
      data: { lastLoginAt: now },
    });

    const roles = donor.user.userRoles.map((ur) => ur.role.name);
    if (!roles.includes(RoleName.DONOR)) {
      roles.push(RoleName.DONOR);
    }

    const tokens = await this.issueTokenPair(
      {
        id: donor.user.id,
        email: donor.user.email,
        phoneE164: donor.user.phoneE164,
        displayName: donor.displayName,
        preferredLocale: donor.user.preferredLocale,
        roles,
        donorId: donor.id,
      },
      meta,
    );

    await this.auditService.log({
      actorUserId: donor.user.id,
      actorRole: RoleName.DONOR,
      action:
        purpose === OtpPurpose.ACCOUNT_RECOVERY
          ? 'DONOR_ACCOUNT_RECOVERED'
          : 'DONOR_OTP_LOGIN',
      entityType: 'AppUser',
      entityId: donor.user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    return tokens;
  }

  async adminLogin(dto: AdminLoginDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.appUser.findUnique({
      where: { email },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    if (!user || !user.passwordHash) {
      await this.auditService.log({
        action: 'ADMIN_LOGIN_FAILED',
        entityType: 'AppUser',
        newData: { email },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const now = new Date();
    if (user.isLocked && user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException(
        'Account is temporarily locked due to multiple failed login attempts',
      );
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is inactive');
    }

    const roles = user.userRoles.map((ur) => ur.role.name);
    const isAdmin =
      roles.includes(RoleName.SUPER_ADMIN) || roles.includes(RoleName.ADMIN);
    if (!isAdmin) {
      throw new ForbiddenException('Admin access denied');
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      await this.prisma.appUser.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          isLocked: shouldLock,
          lockedUntil: shouldLock
            ? new Date(now.getTime() + 15 * 60 * 1000)
            : null,
        },
      });
      await this.auditService.log({
        actorUserId: user.id,
        action: shouldLock ? 'ADMIN_ACCOUNT_LOCKED' : 'ADMIN_LOGIN_FAILED',
        entityType: 'AppUser',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.appUser.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        isLocked: false,
        lockedUntil: null,
        lastLoginAt: now,
      },
    });

    const tokens = await this.issueTokenPair(
      {
        id: user.id,
        email: user.email,
        phoneE164: user.phoneE164,
        displayName: user.displayName,
        preferredLocale: user.preferredLocale,
        roles,
      },
      meta,
    );

    await this.auditService.log({
      actorUserId: user.id,
      actorRole: roles[0],
      action: 'ADMIN_LOGIN_SUCCESS',
      entityType: 'AppUser',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    return tokens;
  }

  async donorLogin(dto: DonorLoginDto, meta: RequestMeta) {
    const rawIdentifier = dto.identifier.trim();
    const isEmail = rawIdentifier.includes('@');
    let whereClause: { email?: string; phoneE164?: string };

    if (isEmail) {
      whereClause = { email: rawIdentifier.toLowerCase() };
    } else {
      try {
        whereClause = { phoneE164: normalizeBangladeshPhone(rawIdentifier) };
      } catch {
        throw new UnauthorizedException('Invalid email/mobile number or password');
      }
    }

    const user = await this.prisma.appUser.findUnique({
      where: whereClause as any,
      include: {
        userRoles: { include: { role: true } },
        donorProfile: { select: { id: true, isDeleted: true, displayName: true } },
      },
    });

    if (!user || !user.passwordHash) {
      await this.auditService.log({
        action: 'DONOR_LOGIN_FAILED',
        entityType: 'AppUser',
        newData: { identifier: isEmail ? rawIdentifier.toLowerCase() : maskPhone(rawIdentifier) },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Invalid email/mobile number or password');
    }

    const now = new Date();
    if (user.isLocked && user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException(
        'Account is temporarily locked due to multiple failed login attempts',
      );
    }

    if (!user.isActive || !user.donorProfile || user.donorProfile.isDeleted) {
      throw new ForbiddenException('Donor account is inactive or unavailable');
    }

    const roles = user.userRoles.map((ur) => ur.role.name);
    if (!roles.includes(RoleName.DONOR)) {
      throw new ForbiddenException('Donor portal access denied');
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= 8;
      await this.prisma.appUser.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          isLocked: shouldLock,
          lockedUntil: shouldLock ? new Date(now.getTime() + 15 * 60 * 1000) : null,
        },
      });
      throw new UnauthorizedException('Invalid email/mobile number or password');
    }

    await this.prisma.appUser.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        isLocked: false,
        lockedUntil: null,
        lastLoginAt: now,
      },
    });

    const tokens = await this.issueTokenPair(
      {
        id: user.id,
        email: user.email,
        phoneE164: user.phoneE164,
        displayName: user.donorProfile.displayName || user.displayName,
        preferredLocale: user.preferredLocale,
        roles,
        donorId: user.donorProfile.id,
      },
      meta,
    );

    await this.auditService.log({
      actorUserId: user.id,
      actorRole: RoleName.DONOR,
      action: 'DONOR_PASSWORD_LOGIN_SUCCESS',
      entityType: 'AppUser',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    return tokens;
  }

  async refreshTokens(rawRefreshToken: string | undefined, meta: RequestMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            userRoles: { include: { role: true } },
            donorProfile: { select: { id: true, isDeleted: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Token reuse detection: if a previously rotated/revoked token is replayed, revoke whole family
    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.auditService.log({
        actorUserId: existing.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        entityType: 'RefreshToken',
        entityId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    if (existing.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    if (!existing.user.isActive || existing.user.isLocked) {
      throw new UnauthorizedException('Account is inactive or locked');
    }

    const roles = existing.user.userRoles.map((ur) => ur.role.name);
    const issued = await this.issueTokenPair(
      {
        id: existing.user.id,
        email: existing.user.email,
        phoneE164: existing.user.phoneE164,
        displayName: existing.user.displayName,
        preferredLocale: existing.user.preferredLocale,
        roles,
        donorId:
          existing.user.donorProfile && !existing.user.donorProfile.isDeleted
            ? existing.user.donorProfile.id
            : null,
      },
      meta,
      existing.familyId,
    );

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: {
        revokedAt: new Date(),
        replacedById: issued.refreshTokenId,
      },
    });

    return issued;
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: RequestMeta,
  ) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException(
        'New password and confirm password do not match',
      );
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'New password must be different from your current password',
      );
    }

    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account not found or inactive');
    }

    const now = new Date();
    if (user.isLocked && user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException('Account is temporarily locked');
    }

    const roles = user.userRoles.map((ur) => ur.role.name);
    const isAdmin =
      roles.includes(RoleName.SUPER_ADMIN) || roles.includes(RoleName.ADMIN);
    if (isAdmin && dto.newPassword.length < 8) {
      throw new BadRequestException(
        'Admin password must be at least 8 characters long',
      );
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'Password authentication is not configured for this account',
      );
    }

    const currentValid = await argon2.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!currentValid) {
      await this.auditService.log({
        actorUserId: user.id,
        actorRole: roles[0],
        action: 'PASSWORD_CHANGE_FAILED',
        entityType: 'AppUser',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Current password is incorrect');
    }

    const nextHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    await this.prisma.appUser.update({
      where: { id: user.id },
      data: {
        passwordHash: nextHash,
        failedLoginAttempts: 0,
        isLocked: false,
        lockedUntil: null,
      },
    });

    await this.auditService.log({
      actorUserId: user.id,
      actorRole: roles[0],
      action: 'USER_PASSWORD_CHANGED',
      entityType: 'AppUser',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    return {
      changed: true,
      message: 'Password updated successfully',
    };
  }

  async logout(
    rawRefreshToken: string | undefined,
    actorUserId: string | undefined,
    meta: RequestMeta,
  ) {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      const existing = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
      });
      if (existing) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    } else if (actorUserId) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: actorUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      throw new BadRequestException('No active session provided');
    }

    if (actorUserId) {
      await this.auditService.log({
        actorUserId,
        action: 'USER_LOGOUT',
        entityType: 'AppUser',
        entityId: actorUserId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
    }

    return { loggedOut: true };
  }
}
