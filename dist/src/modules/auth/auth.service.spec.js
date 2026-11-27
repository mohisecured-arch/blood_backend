"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const auth_service_1 = require("./auth.service");
describe('AuthService', () => {
    const createMocks = (envOverrides = {}) => {
        const prisma = {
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
        };
        const configService = {
            get: jest.fn((key, fallback) => {
                if (key in envOverrides)
                    return envOverrides[key];
                const defaults = {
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
        };
        const auditService = { log: jest.fn().mockResolvedValue(undefined) };
        const notificationProviders = {
            sendSms: jest.fn().mockResolvedValue({ providerMessageId: 'mock-1' }),
        };
        const service = new auth_service_1.AuthService(prisma, jwtService, configService, auditService, notificationProviders);
        return { service, prisma, auditService, notificationProviders };
    };
    it('prohibits mock OTP provider in production environment', async () => {
        const { service } = createMocks({ NODE_ENV: 'production', OTP_PROVIDER: 'mock' });
        await expect(service.requestOtp({ phone: '01712345678' }, {})).rejects.toThrow(common_1.InternalServerErrorException);
    });
    it('enforces OTP cooldown rate limit', async () => {
        const { service, prisma } = createMocks();
        prisma.otpChallenge.findFirst.mockResolvedValue({ id: 'recent-otp' });
        await expect(service.requestOtp({ phone: '01712345678' }, {})).rejects.toThrow(common_1.HttpException);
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
        await expect(service.verifyOtp({ phone: '01712345678', code: '123456' }, {})).rejects.toThrow(common_1.UnauthorizedException);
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
        await expect(service.verifyOtp({ phone: '01712345678', code: '123456' }, {})).rejects.toThrow(common_1.HttpException);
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
        await expect(service.verifyOtp({ phone: '01712345678', code: '654321', purpose: client_1.OtpPurpose.DONOR_LOGIN }, {})).rejects.toThrow(common_1.UnauthorizedException);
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
                userRoles: [{ role: { name: client_1.RoleName.DONOR } }],
            },
        });
        prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });
        const res = await service.verifyOtp({ phone: '01712345678', code: '654321' }, {});
        expect(res.accessToken).toBe('signed-access-jwt');
        expect(res.refreshToken).toBeTruthy();
        expect(res.user.roles).toContain(client_1.RoleName.DONOR);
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
        await expect(service.refreshTokens('raw-token', {})).rejects.toThrow(common_1.UnauthorizedException);
        expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
            where: { familyId: 'fam-1', revokedAt: null },
            data: { revokedAt: expect.any(Date) },
        });
        expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'REFRESH_TOKEN_REUSE_DETECTED' }));
    });
});
//# sourceMappingURL=auth.service.spec.js.map