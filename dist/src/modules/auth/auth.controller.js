"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const current_user_decorator_1 = require("../../common/decorators/current-user.decorator");
const auth_service_1 = require("./auth.service");
const auth_dto_1 = require("./dto/auth.dto");
const REFRESH_COOKIE_NAME = 'nbb_refresh_token';
let AuthController = class AuthController {
    authService;
    configService;
    constructor(authService, configService) {
        this.authService = authService;
        this.configService = configService;
    }
    extractMeta(req) {
        return {
            ipAddress: req.ip || req.socket.remoteAddress,
            userAgent: req.headers['user-agent'],
            correlationId: req.headers['x-correlation-id'],
        };
    }
    setRefreshCookie(res, refreshToken) {
        const secure = this.configService.get('COOKIE_SECURE', 'false') === 'true' ||
            this.configService.get('NODE_ENV') === 'production';
        const sameSite = this.configService.get('COOKIE_SAME_SITE', 'lax');
        const days = Number(this.configService.get('JWT_REFRESH_EXPIRES_DAYS', 30));
        res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
            httpOnly: true,
            secure,
            sameSite,
            path: '/api/v1/auth',
            maxAge: days * 24 * 60 * 60 * 1000,
        });
    }
    clearRefreshCookie(res) {
        res.clearCookie(REFRESH_COOKIE_NAME, {
            httpOnly: true,
            path: '/api/v1/auth',
        });
    }
    assertCsrfSafeForCookie(req) {
        const hasCookie = Boolean(req.cookies?.[REFRESH_COOKIE_NAME]);
        if (!hasCookie)
            return;
        const origin = req.headers.origin;
        const allowedOrigins = this.configService
            .get('CORS_ORIGINS', 'http://localhost:4200')
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean);
        if (origin && !allowedOrigins.includes(origin)) {
            throw new common_1.ForbiddenException('Origin not permitted for cookie session');
        }
    }
    requestOtp(dto, req) {
        return this.authService.requestOtp(dto, this.extractMeta(req));
    }
    async verifyOtp(dto, req, res) {
        const result = await this.authService.verifyOtp(dto, this.extractMeta(req));
        this.setRefreshCookie(res, result.refreshToken);
        return {
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            expiresIn: result.expiresIn,
            user: result.user,
        };
    }
    async adminLogin(dto, req, res) {
        const result = await this.authService.adminLogin(dto, this.extractMeta(req));
        this.setRefreshCookie(res, result.refreshToken);
        return {
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            expiresIn: result.expiresIn,
            user: result.user,
        };
    }
    async refresh(dto, req, res) {
        this.assertCsrfSafeForCookie(req);
        const rawToken = dto.refreshToken || req.cookies?.[REFRESH_COOKIE_NAME];
        const result = await this.authService.refreshTokens(rawToken, this.extractMeta(req));
        this.setRefreshCookie(res, result.refreshToken);
        return {
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            expiresIn: result.expiresIn,
            user: result.user,
        };
    }
    async logout(dto, user, req, res) {
        this.assertCsrfSafeForCookie(req);
        const rawToken = dto.refreshToken || req.cookies?.[REFRESH_COOKIE_NAME];
        this.clearRefreshCookie(res);
        return this.authService.logout(rawToken, user?.userId, this.extractMeta(req));
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('otp/request'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({ summary: 'Request 6-digit OTP for donor login or account recovery' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [auth_dto_1.RequestOtpDto, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "requestOtp", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('otp/verify'),
    (0, throttler_1.Throttle)({ default: { limit: 15, ttl: 60000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({ summary: 'Verify OTP and issue access + refresh tokens' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [auth_dto_1.VerifyOtpDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verifyOtp", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('admin/login'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({ summary: 'Admin email + password authentication' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [auth_dto_1.AdminLoginDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "adminLogin", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('refresh'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({ summary: 'Rotate refresh token and obtain new access token' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [auth_dto_1.RefreshTokenDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "refresh", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('logout'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke refresh token family and logout' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __param(2, (0, common_1.Req)()),
    __param(3, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [auth_dto_1.RefreshTokenDto, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
exports.AuthController = AuthController = __decorate([
    (0, swagger_1.ApiTags)('Authentication'),
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [auth_service_1.AuthService,
        config_1.ConfigService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map