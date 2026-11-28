import { BullModule } from '@nestjs/bullmq';
import { Module, Provider } from '@nestjs/common';
import {
  NOTIFICATION_QUEUE_NAME,
  NotificationsProcessor,
} from './notifications.processor';
import { NotificationsService } from './notifications.service';
import { ConfigurableNotificationProviders } from './providers/configurable-providers.service';

const redisConfigured = Boolean(
  process.env.REDIS_URL?.trim() || process.env.REDIS_HOST?.trim(),
);

const providers: Provider[] = [
  ConfigurableNotificationProviders,
  NotificationsService,
  ...(redisConfigured ? [NotificationsProcessor] : []),
];

@Module({
  imports: [
    ...(redisConfigured
      ? [
          BullModule.registerQueue({
            name: NOTIFICATION_QUEUE_NAME,
          }),
        ]
      : []),
  ],
  providers,
  exports: [NotificationsService, ConfigurableNotificationProviders],
})
export class NotificationsModule {}
