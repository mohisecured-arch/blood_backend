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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealthController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const prisma_service_1 = require("../../prisma/prisma.service");
const config_1 = require("@nestjs/config");
const ioredis_1 = __importDefault(require("ioredis"));
const redis_config_util_1 = require("../../common/utils/redis-config.util");
let HealthController = class HealthController {
    prisma;
    configService;
    constructor(prisma, configService) {
        this.prisma = prisma;
        this.configService = configService;
    }
    liveness() {
        return {
            status: 'ok',
            service: 'nurnagar-blood-bank-api',
            timestamp: new Date().toISOString(),
        };
    }
    async readiness() {
        const checks = {
            database: 'down',
            redis: 'down',
        };
        try {
            await this.prisma.$queryRaw `SELECT 1`;
            checks.database = 'up';
        }
        catch {
            checks.database = 'down';
        }
        const redis = new ioredis_1.default({
            ...(0, redis_config_util_1.buildRedisConnectionOptions)(this.configService),
            lazyConnect: true,
            connectTimeout: 2000,
            maxRetriesPerRequest: 1,
        });
        try {
            await redis.connect();
            const pong = await redis.ping();
            checks.redis = pong === 'PONG' ? 'up' : 'down';
        }
        catch {
            checks.redis = 'down';
        }
        finally {
            redis.disconnect();
        }
        if (checks.database !== 'up' || checks.redis !== 'up') {
            throw new common_1.ServiceUnavailableException({
                status: 'degraded',
                checks,
            });
        }
        return {
            status: 'ready',
            checks,
            timestamp: new Date().toISOString(),
        };
    }
};
exports.HealthController = HealthController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'Liveness probe' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HealthController.prototype, "liveness", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('ready'),
    (0, swagger_1.ApiOperation)({ summary: 'Readiness probe checking PostgreSQL and Redis connectivity' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], HealthController.prototype, "readiness", null);
exports.HealthController = HealthController = __decorate([
    (0, swagger_1.ApiTags)('Health'),
    (0, common_1.Controller)('health'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        config_1.ConfigService])
], HealthController);
//# sourceMappingURL=health.controller.js.map