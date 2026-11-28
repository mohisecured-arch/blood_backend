import { BullModule } from '@nestjs/bullmq';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import {
  buildRedisConnectionOptions,
  isRedisConfigured,
} from './common/utils/redis-config.util';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BloodGroupsModule } from './modules/blood-groups/blood-groups.module';
import { BloodRequestsModule } from './modules/blood-requests/blood-requests.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { ContentModule } from './modules/content/content.module';
import { DonationsModule } from './modules/donations/donations.module';
import { DonorsModule } from './modules/donors/donors.module';
import { HealthModule } from './modules/health/health.module';
import { LocationsModule } from './modules/locations/locations.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportsModule } from './modules/reports/reports.module';
import { UsersModule } from './modules/users/users.module';
import { StorageModule } from './modules/storage/storage.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get<string>('NODE_ENV') === 'production' ? 'info' : 'debug',
          genReqId: (req) =>
            (req.headers['x-correlation-id'] as string) || 'unknown',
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
          transport:
            config.get<string>('NODE_ENV') !== 'production'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 120,
      },
    ]),
    ScheduleModule.forRoot(),
    ...(process.env.REDIS_URL?.trim() || process.env.REDIS_HOST?.trim()
      ? [
          BullModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => {
              const isMockTest =
                config.get<string>('NODE_ENV') === 'test' &&
                process.env.RUN_LIVE_DB_E2E !== 'true';
              const prodWithoutRedis =
                config.get<string>('NODE_ENV') === 'production' &&
                !isRedisConfigured(config);
              return {
                connection: {
                  ...buildRedisConnectionOptions(config),
                  ...(isMockTest || prodWithoutRedis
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
        ]
      : []),
    PrismaModule,
    StorageModule,
    AuditModule,
    AuthModule,
    UsersModule,
    BloodGroupsModule,
    LocationsModule,
    NotificationsModule,
    DonorsModule,
    BloodRequestsModule,
    DonationsModule,
    CampaignsModule,
    ReportsModule,
    ContentModule,
    AdminModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
