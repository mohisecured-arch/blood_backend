import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigurableNotificationProviders } from './providers/configurable-providers.service';

export const NOTIFICATION_QUEUE_NAME = 'notifications';

export interface NotificationJobData {
  notificationId: string;
  recipientPhone?: string;
  recipientEmail?: string;
}

@Processor(NOTIFICATION_QUEUE_NAME)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ConfigurableNotificationProviders,
  ) {
    super();
  }

  async process(job: Job<NotificationJobData>): Promise<void> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: job.data.notificationId },
    });
    if (!notification) {
      this.logger.warn(`Notification ${job.data.notificationId} no longer exists`);
      return;
    }

    const message =
      notification.locale === 'en' ? notification.messageEn : notification.messageBn;
    const subject =
      notification.locale === 'en' ? notification.titleEn : notification.titleBn;

    try {
      let providerMessageId = `inapp-${notification.id}`;
      let providerName = 'in_app';

      if (notification.channel === NotificationChannel.SMS) {
        providerName = 'sms_gateway';
        if (!job.data.recipientPhone) {
          throw new Error('Missing recipient phone for SMS notification');
        }
        const res = await this.providers.sendSms({
          notificationId: notification.id,
          to: job.data.recipientPhone,
          message,
        });
        providerMessageId = res.providerMessageId;
      } else if (notification.channel === NotificationChannel.WHATSAPP) {
        providerName = 'whatsapp_gateway';
        if (!job.data.recipientPhone) {
          throw new Error('Missing recipient phone for WhatsApp notification');
        }
        const res = await this.providers.sendWhatsApp({
          notificationId: notification.id,
          to: job.data.recipientPhone,
          message,
        });
        providerMessageId = res.providerMessageId;
      } else if (notification.channel === NotificationChannel.EMAIL) {
        providerName = 'email_gateway';
        if (!job.data.recipientEmail) {
          throw new Error('Missing recipient email for Email notification');
        }
        const res = await this.providers.sendEmail({
          notificationId: notification.id,
          to: job.data.recipientEmail,
          subject,
          message,
        });
        providerMessageId = res.providerMessageId;
      }

      await this.prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: NotificationStatus.SENT,
          providerMessageId,
          sentAt: new Date(),
          errorMessage: null,
        },
      });
      await this.prisma.notificationDeliveryLog?.create({
        data: {
          notificationId: notification.id,
          attemptNumber: (job.attemptsMade ?? 0) + 1,
          channel: notification.channel,
          providerName,
          status: NotificationStatus.SENT,
          providerMessageId,
        },
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: NotificationStatus.FAILED,
          errorMessage: errorMsg.slice(0, 480),
        },
      });
      await this.prisma.notificationDeliveryLog?.create({
        data: {
          notificationId: notification.id,
          attemptNumber: (job.attemptsMade ?? 0) + 1,
          channel: notification.channel,
          providerName: notification.channel.toLowerCase(),
          status: NotificationStatus.FAILED,
          errorMessage: errorMsg.slice(0, 480),
        },
      });
      throw err;
    }
  }
}
