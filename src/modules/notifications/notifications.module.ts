import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import {
  NOTIFICATION_QUEUE_NAME,
  NotificationsProcessor,
} from './notifications.processor';
import { NotificationsService } from './notifications.service';
import { ConfigurableNotificationProviders } from './providers/configurable-providers.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: NOTIFICATION_QUEUE_NAME,
    }),
  ],
  providers: [
    ConfigurableNotificationProviders,
    NotificationsProcessor,
    NotificationsService,
  ],
  exports: [NotificationsService, ConfigurableNotificationProviders],
})
export class NotificationsModule {}
