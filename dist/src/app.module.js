"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const bullmq_1 = require("@nestjs/bullmq");
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const core_1 = require("@nestjs/core");
const schedule_1 = require("@nestjs/schedule");
const throttler_1 = require("@nestjs/throttler");
const nestjs_pino_1 = require("nestjs-pino");
const http_exception_filter_1 = require("./common/filters/http-exception.filter");
const jwt_auth_guard_1 = require("./common/guards/jwt-auth.guard");
const response_interceptor_1 = require("./common/interceptors/response.interceptor");
const correlation_id_middleware_1 = require("./common/middleware/correlation-id.middleware");
const redis_config_util_1 = require("./common/utils/redis-config.util");
const admin_module_1 = require("./modules/admin/admin.module");
const audit_module_1 = require("./modules/audit/audit.module");
const auth_module_1 = require("./modules/auth/auth.module");
const blood_groups_module_1 = require("./modules/blood-groups/blood-groups.module");
const blood_requests_module_1 = require("./modules/blood-requests/blood-requests.module");
const campaigns_module_1 = require("./modules/campaigns/campaigns.module");
const content_module_1 = require("./modules/content/content.module");
const donations_module_1 = require("./modules/donations/donations.module");
const donors_module_1 = require("./modules/donors/donors.module");
const health_module_1 = require("./modules/health/health.module");
const locations_module_1 = require("./modules/locations/locations.module");
const notifications_module_1 = require("./modules/notifications/notifications.module");
const reports_module_1 = require("./modules/reports/reports.module");
const users_module_1 = require("./modules/users/users.module");
const prisma_module_1 = require("./prisma/prisma.module");
let AppModule = class AppModule {
    configure(consumer) {
        consumer.apply(correlation_id_middleware_1.CorrelationIdMiddleware).forRoutes('*');
    }
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                envFilePath: ['.env', '../.env'],
            }),
            nestjs_pino_1.LoggerModule.forRootAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
                    pinoHttp: {
                        level: config.get('NODE_ENV') === 'production' ? 'info' : 'debug',
                        genReqId: (req) => req.headers['x-correlation-id'] || 'unknown',
                        redact: {
                            paths: [
                                'req.headers.authorization',
                                'req.headers.cookie',
                                'req.body.password',
                                'req.body.code',
                                'req.body.otp',
                                'req.body.refreshToken',
                                'req.body.phone',
                                'req.body.whatsappNumber',
                                'req.body.contactPhone',
                                'req.body.contactWhatsapp',
                            ],
                            censor: '[REDACTED]',
                        },
                        transport: config.get('NODE_ENV') !== 'production'
                            ? { target: 'pino-pretty', options: { singleLine: true } }
                            : undefined,
                    },
                }),
            }),
            throttler_1.ThrottlerModule.forRoot([
                {
                    name: 'default',
                    ttl: 60000,
                    limit: 120,
                },
            ]),
            schedule_1.ScheduleModule.forRoot(),
            bullmq_1.BullModule.forRootAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => {
                    const isMockTest = config.get('NODE_ENV') === 'test' &&
                        process.env.RUN_LIVE_DB_E2E !== 'true';
                    return {
                        connection: {
                            ...(0, redis_config_util_1.buildRedisConnectionOptions)(config),
                            ...(isMockTest
                                ? {
                                    lazyConnect: true,
                                    enableOfflineQueue: false,
                                    retryStrategy: () => null,
                                }
                                : {}),
                        },
                    };
                },
            }),
            prisma_module_1.PrismaModule,
            audit_module_1.AuditModule,
            auth_module_1.AuthModule,
            users_module_1.UsersModule,
            blood_groups_module_1.BloodGroupsModule,
            locations_module_1.LocationsModule,
            notifications_module_1.NotificationsModule,
            donors_module_1.DonorsModule,
            blood_requests_module_1.BloodRequestsModule,
            donations_module_1.DonationsModule,
            campaigns_module_1.CampaignsModule,
            reports_module_1.ReportsModule,
            content_module_1.ContentModule,
            admin_module_1.AdminModule,
            health_module_1.HealthModule,
        ],
        providers: [
            { provide: core_1.APP_GUARD, useClass: jwt_auth_guard_1.JwtAuthGuard },
            { provide: core_1.APP_GUARD, useClass: throttler_1.ThrottlerGuard },
            { provide: core_1.APP_INTERCEPTOR, useClass: response_interceptor_1.ResponseInterceptor },
            { provide: core_1.APP_FILTER, useClass: http_exception_filter_1.AllExceptionsFilter },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map