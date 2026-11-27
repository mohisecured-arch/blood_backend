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
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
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
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const crypto_1 = require("crypto");
const uuid_1 = require("uuid");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
const phone_util_1 = require("../../common/utils/phone.util");
const configurable_providers_service_1 = require("../notifications/providers/configurable-providers.service");
let AuthService = AuthService_1 = class AuthService {
    prisma;
    jwtService;
    configService;
    auditService;
    notificationProviders;
    logger = new common_1.Logger(AuthService_1.name);
    constructor(prisma, jwtService, configService, auditService, notificationProviders) {
        this.prisma = prisma;
        this.jwtService = jwtService;
        this.configService = configService;
        this.auditService = auditService;
        this.notificationProviders = notificationProviders;
    }
    hashToken(rawToken) {
        return (0, crypto_1.createHash)('sha256').update(rawToken).digest('hex');
    }
    getRefreshExpiryDate() {
        const days = Number(this.configService.get('JWT_REFRESH_EXPIRES_DAYS', 30));
        return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }
    async issueTokenPair(user, meta, familyId) {
        const payload = {
            sub: user.id,
            roles: user.roles,
            type: 'access',
        };
        const accessToken = await this.jwtService.signAsync(payload);
        const rawRefreshToken = (0, crypto_1.randomBytes)(48).toString('base64url');
        const tokenHash = this.hashToken(rawRefreshToken);
        const activeFamilyId = familyId ?? (0, uuid_1.v4)();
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
            expiresIn: this.configService.get('JWT_ACCESS_EXPIRES_IN', '15m'),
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
    async requestOtp(dto, meta) {
        const phoneE164 = (0, phone_util_1.normalizeBangladeshPhone)(dto.phone);
        const purpose = dto.purpose ?? client_1.OtpPurpose.DONOR_LOGIN;
        const isProd = this.configService.get('NODE_ENV') === 'production';
        const otpProvider = this.configService.get('OTP_PROVIDER', 'mock');
        if (isProd && otpProvider === 'mock') {
            throw new common_1.InternalServerErrorException('Mock OTP provider is prohibited in production');
        }
        const cooldownSeconds = Number(this.configService.get('OTP_REQUEST_COOLDOWN_SECONDS', 60));
        const hourlyLimit = Number(this.configService.get('OTP_HOURLY_LIMIT_PER_PHONE', 5));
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
            throw new common_1.HttpException(`Please wait ${cooldownSeconds} seconds before requesting another OTP.`, common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const hourlyCount = await this.prisma.otpChallenge.count({
            where: {
                phoneE164,
                createdAt: { gte: hourSince },
            },
        });
        if (hourlyCount >= hourlyLimit) {
            throw new common_1.HttpException('Hourly OTP request limit reached. Please try again later.', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const donor = await this.prisma.donor.findFirst({
            where: { phoneE164, isDeleted: false },
            include: { user: true },
        });
        if (!donor || !donor.user.isActive) {
            await this.auditService.log({
                action: 'OTP_REQUEST_UNREGISTERED_PHONE',
                entityType: 'OtpChallenge',
                newData: { maskedPhone: (0, phone_util_1.maskPhone)(phoneE164), purpose },
                ipAddress: meta.ipAddress,
                userAgent: meta.userAgent,
                correlationId: meta.correlationId,
            });
            return {
                sent: true,
                expiresInSeconds: ttlSeconds,
                message: 'If this mobile number is registered, an OTP verification code has been sent.',
            };
        }
        const otpCode = String((0, crypto_1.randomInt)(100000, 1000000));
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
            actorRole: client_1.RoleName.DONOR,
            action: 'OTP_REQUESTED',
            entityType: 'OtpChallenge',
            entityId: challenge.id,
            newData: { maskedPhone: (0, phone_util_1.maskPhone)(phoneE164), purpose },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            correlationId: meta.correlationId,
        });
        const response = {
            sent: true,
            expiresInSeconds: ttlSeconds,
            message: 'If this mobile number is registered, an OTP verification code has been sent.',
        };
        if (!isProd && otpProvider === 'mock') {
            response.devOtpPreview = otpCode;
        }
        return response;
    }
    async verifyOtp(dto, meta) {
        const phoneE164 = (0, phone_util_1.normalizeBangladeshPhone)(dto.phone);
        const purpose = dto.purpose ?? client_1.OtpPurpose.DONOR_LOGIN;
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
            throw new common_1.UnauthorizedException('Invalid or expired verification code');
        }
        if (challenge.expiresAt < now) {
            throw new common_1.UnauthorizedException('Verification code has expired');
        }
        if (challenge.attempts >= challenge.maxAttempts) {
            throw new common_1.HttpException('Maximum OTP verification attempts exceeded. Please request a new code.', common_1.HttpStatus.TOO_MANY_REQUESTS);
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
                newData: { maskedPhone: (0, phone_util_1.maskPhone)(phoneE164), attempts: challenge.attempts + 1 },
                ipAddress: meta.ipAddress,
                userAgent: meta.userAgent,
                correlationId: meta.correlationId,
            });
            throw new common_1.UnauthorizedException('Invalid or expired verification code');
        }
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
            throw new common_1.UnauthorizedException('Verification code has already been used');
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
            throw new common_1.UnauthorizedException('Donor account is not active');
        }
        await this.prisma.appUser.update({
            where: { id: donor.user.id },
            data: { lastLoginAt: now },
        });
        const roles = donor.user.userRoles.map((ur) => ur.role.name);
        if (!roles.includes(client_1.RoleName.DONOR)) {
            roles.push(client_1.RoleName.DONOR);
        }
        const tokens = await this.issueTokenPair({
            id: donor.user.id,
            email: donor.user.email,
            phoneE164: donor.user.phoneE164,
            displayName: donor.displayName,
            preferredLocale: donor.user.preferredLocale,
            roles,
            donorId: donor.id,
        }, meta);
        await this.auditService.log({
            actorUserId: donor.user.id,
            actorRole: client_1.RoleName.DONOR,
            action: purpose === client_1.OtpPurpose.ACCOUNT_RECOVERY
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
    async adminLogin(dto, meta) {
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
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        const now = new Date();
        if (user.isLocked && user.lockedUntil && user.lockedUntil > now) {
            throw new common_1.ForbiddenException('Account is temporarily locked due to multiple failed login attempts');
        }
        if (!user.isActive) {
            throw new common_1.ForbiddenException('Account is inactive');
        }
        const roles = user.userRoles.map((ur) => ur.role.name);
        const isAdmin = roles.includes(client_1.RoleName.SUPER_ADMIN) || roles.includes(client_1.RoleName.ADMIN);
        if (!isAdmin) {
            throw new common_1.ForbiddenException('Admin access denied');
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
            throw new common_1.UnauthorizedException('Invalid email or password');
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
        const tokens = await this.issueTokenPair({
            id: user.id,
            email: user.email,
            phoneE164: user.phoneE164,
            displayName: user.displayName,
            preferredLocale: user.preferredLocale,
            roles,
        }, meta);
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
    async refreshTokens(rawRefreshToken, meta) {
        if (!rawRefreshToken) {
            throw new common_1.UnauthorizedException('Refresh token is required');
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
            throw new common_1.UnauthorizedException('Invalid refresh token');
        }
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
            throw new common_1.UnauthorizedException('Refresh token has been revoked');
        }
        if (existing.expiresAt < new Date()) {
            throw new common_1.UnauthorizedException('Refresh token has expired');
        }
        if (!existing.user.isActive || existing.user.isLocked) {
            throw new common_1.UnauthorizedException('Account is inactive or locked');
        }
        const roles = existing.user.userRoles.map((ur) => ur.role.name);
        const issued = await this.issueTokenPair({
            id: existing.user.id,
            email: existing.user.email,
            phoneE164: existing.user.phoneE164,
            displayName: existing.user.displayName,
            preferredLocale: existing.user.preferredLocale,
            roles,
            donorId: existing.user.donorProfile && !existing.user.donorProfile.isDeleted
                ? existing.user.donorProfile.id
                : null,
        }, meta, existing.familyId);
        await this.prisma.refreshToken.update({
            where: { id: existing.id },
            data: {
                revokedAt: new Date(),
                replacedById: issued.refreshTokenId,
            },
        });
        return issued;
    }
    async logout(rawRefreshToken, actorUserId, meta) {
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
        }
        else if (actorUserId) {
            await this.prisma.refreshToken.updateMany({
                where: { userId: actorUserId, revokedAt: null },
                data: { revokedAt: new Date() },
            });
        }
        else {
            throw new common_1.BadRequestException('No active session provided');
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
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = AuthService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService,
        audit_service_1.AuditService,
        configurable_providers_service_1.ConfigurableNotificationProviders])
], AuthService);
//# sourceMappingURL=auth.service.js.map