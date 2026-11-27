import {
  HttpException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose, RoleName } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const createMocks = (envOverrides: Record<string, string> = {}) => {
    const prisma: any = {
      otpChallenge: {
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      donor: { findFirst: jest.fn() },
      appUser: { findUnique: jest.fn(), update: jest.fn() },
      refreshToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    const jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-access-jwt'),
    } as unknown as JwtService;
    const configService = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key in envOverrides) return envOverrides[key];
        const defaults: Record<string, unknown> = {
          NODE_ENV: 'test',
          OTP_PROVIDER: 'mock',
          OTP_TTL_SECONDS: 300,
          OTP_MAX_ATTEMPTS: 5,
          OTP_REQUEST_COOLDOWN_SECONDS: 60,
          OTP_HOURLY_LIMIT_PER_PHONE: 5,
          JWT_ACCESS_EXPIRES_IN: '15m',
          JWT_REFRESH_EXPIRES_DAYS: 30,
        };
        return defaults[key] ?? fallback;
      }),
    } as unknown as ConfigService;
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const notificationProviders = {
      sendSms: jest.fn().mockResolvedValue({ providerMessageId: 'mock-1' }),
    };

    const service = new AuthService(
      prisma,
      jwtService,
      configService,
      auditService as any,
      notificationProviders as any,
    );

    return { service, prisma, auditService, notificationProviders };
  };

  it('prohibits mock OTP provider in production environment', async () => {
    const { service } = createMocks({ NODE_ENV: 'production', OTP_PROVIDER: 'mock' });
    await expect(
      service.requestOtp({ phone: '01712345678' }, {}),
    ).rejects.toThrow(InternalServerErrorException);
  });

  it('enforces OTP cooldown rate limit', async () => {
    const { service, prisma } = createMocks();
    prisma.otpChallenge.findFirst.mockResolvedValue({ id: 'recent-otp' });

    await expect(
      service.requestOtp({ phone: '01712345678' }, {}),
    ).rejects.toThrow(HttpException);
  });

  it('rejects expired OTP codes', async () => {
    const { service, prisma } = createMocks();
    prisma.otpChallenge.findFirst.mockResolvedValue({
      id: 'otp-1',
      codeHash: 'hash',
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() - 10_000),
      consumedAt: null,
    });

    await expect(
      service.verifyOtp({ phone: '01712345678', code: '123456' }, {}),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('blocks OTP verification after max attempts exceeded', async () => {
    const { service, prisma } = createMocks();
    prisma.otpChallenge.findFirst.mockResolvedValue({
      id: 'otp-1',
      codeHash: 'hash',
      attempts: 5,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });

    await expect(
      service.verifyOtp({ phone: '01712345678', code: '123456' }, {}),
    ).rejects.toThrow(HttpException);
  });

  it('prevents OTP replay attacks using atomic consumedAt check', async () => {
    const { service, prisma } = createMocks();
    const codeHash = await argon2.hash('654321');
    prisma.otpChallenge.findFirst.mockResolvedValue({
      id: 'otp-1',
      codeHash,
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    prisma.otpChallenge.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.verifyOtp(
        { phone: '01712345678', code: '654321', purpose: OtpPurpose.DONOR_LOGIN },
        {},
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('verifies valid OTP and issues access + refresh tokens', async () => {
    const { service, prisma } = createMocks();
    const codeHash = await argon2.hash('654321');
    prisma.otpChallenge.findFirst.mockResolvedValue({
      id: 'otp-1',
      codeHash,
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 60_000),
      consumedAt: null,
    });
    prisma.otpChallenge.updateMany.mockResolvedValue({ count: 1 });
    prisma.donor.findFirst.mockResolvedValue({
      id: 'donor-1',
      displayName: 'Test Donor',
      user: {
        id: 'user-1',
        email: null,
        phoneE164: '+8801712345678',
        preferredLocale: 'bn',
        isActive: true,
        isLocked: false,
        userRoles: [{ role: { name: RoleName.DONOR } }],
      },
    });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const res = await service.verifyOtp(
      { phone: '01712345678', code: '654321' },
      {},
    );
    expect(res.accessToken).toBe('signed-access-jwt');
    expect(res.refreshToken).toBeTruthy();
    expect(res.user.roles).toContain(RoleName.DONOR);
  });

  it('detects refresh token reuse and revokes entire token family', async () => {
    const { service, prisma, auditService } = createMocks();
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      userId: 'user-1',
      familyId: 'fam-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 100_000),
      user: { isActive: true, isLocked: false, userRoles: [] },
    });

    await expect(service.refreshTokens('raw-token', {})).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REFRESH_TOKEN_REUSE_DETECTED' }),
    );
  });
});
