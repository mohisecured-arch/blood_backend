import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { isRedisConfigured } from '../../common/utils/redis-config.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  NOTIFICATION_QUEUE_NAME,
  NotificationJobData,
} from './notifications.processor';
import { ConfigurableNotificationProviders } from './providers/configurable-providers.service';
import { renderNotificationTemplate } from './templates/notification-templates';

export interface EnqueueNotificationInput {
  recipientUserId?: string;
  recipientDonorId?: string;
  recipientPhone?: string;
  recipientEmail?: string;
  channel: NotificationChannel;
  templateKey: string;
  locale?: 'bn' | 'en';
  vars?: Record<string, string | number>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @InjectQueue(NOTIFICATION_QUEUE_NAME)
    private readonly notificationQueue?: Queue<NotificationJobData>,
    @Optional()
    private readonly providers?: ConfigurableNotificationProviders,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  async enqueueNotification(input: EnqueueNotificationInput) {
    const rendered = renderNotificationTemplate(
      input.templateKey,
      input.vars ?? {},
    );

    const notification = await this.prisma.notification.create({
      data: {
        recipientUserId: input.recipientUserId ?? null,
        recipientDonorId: input.recipientDonorId ?? null,
        channel: input.channel,
        templateKey: input.templateKey,
        locale: input.locale ?? 'bn',
        titleBn: rendered.titleBn,
        titleEn: rendered.titleEn,
        messageBn: rendered.messageBn,
        messageEn: rendered.messageEn,
        payloadJson: (input.vars ?? {}) as Prisma.InputJsonValue,
        status:
          input.channel === NotificationChannel.IN_APP
            ? NotificationStatus.SENT
            : NotificationStatus.QUEUED,
        sentAt:
          input.channel === NotificationChannel.IN_APP ? new Date() : null,
      },
    });

    if (input.channel !== NotificationChannel.IN_APP) {
      const dispatchDirectEmail = async () => {
        if (!this.providers || !input.recipientEmail) return;
        const loc = input.locale === 'en' ? 'en' : 'bn';
        const res = await this.providers.sendEmail({
          notificationId: notification.id,
          to: input.recipientEmail,
          subject: loc === 'en' ? rendered.titleEn : rendered.titleBn,
          message: loc === 'en' ? rendered.messageEn : rendered.messageBn,
        });
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: {
            status: NotificationStatus.SENT,
            providerMessageId: res.providerMessageId,
            sentAt: new Date(),
            errorMessage: null,
          },
        });
        await this.prisma.notificationDeliveryLog?.create({
          data: {
            notificationId: notification.id,
            attemptNumber: 1,
            channel: NotificationChannel.EMAIL,
            providerName: 'smtp_or_resend',
            status: NotificationStatus.SENT,
            providerMessageId: res.providerMessageId,
          },
        });
      };

      const dispatchDirectSms = async () => {
        if (!this.providers || !input.recipientPhone) return;
        const loc = input.locale === 'en' ? 'en' : 'bn';
        const res = await this.providers.sendSms({
          notificationId: notification.id,
          to: input.recipientPhone,
          message: loc === 'en' ? rendered.messageEn : rendered.messageBn,
        });
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: {
            status: NotificationStatus.SENT,
            providerMessageId: res.providerMessageId,
            sentAt: new Date(),
            errorMessage: null,
          },
        });
        await this.prisma.notificationDeliveryLog?.create({
          data: {
            notificationId: notification.id,
            attemptNumber: 1,
            channel: NotificationChannel.SMS,
            providerName: this.configService?.get<string>('OTP_PROVIDER', 'mock') ?? 'sms',
            status: NotificationStatus.SENT,
            providerMessageId: res.providerMessageId,
          },
        });
      };

      const redisReady = this.configService
        ? isRedisConfigured(this.configService)
        : Boolean(process.env.REDIS_URL?.trim() || process.env.REDIS_HOST?.trim());

      if ((!redisReady || !this.notificationQueue) && input.channel === NotificationChannel.EMAIL) {
        try {
          await dispatchDirectEmail();
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Direct email dispatch failed (${notification.id}): ${msg}`);
          await this.prisma.notification.update({
            where: { id: notification.id },
            data: { status: NotificationStatus.FAILED, errorMessage: msg.slice(0, 480) },
          });
          await this.prisma.notificationDeliveryLog?.create({
            data: {
              notificationId: notification.id,
              attemptNumber: 1,
              channel: NotificationChannel.EMAIL,
              providerName: 'smtp_or_resend',
              status: NotificationStatus.FAILED,
              errorMessage: msg.slice(0, 480),
            },
          });
        }
        return notification;
      }

      if ((!redisReady || !this.notificationQueue) && input.channel === NotificationChannel.SMS) {
        try {
          await dispatchDirectSms();
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Direct SMS dispatch failed (${notification.id}): ${msg}`);
          await this.prisma.notification.update({
            where: { id: notification.id },
            data: { status: NotificationStatus.FAILED, errorMessage: msg.slice(0, 480) },
          });
          await this.prisma.notificationDeliveryLog?.create({
            data: {
              notificationId: notification.id,
              attemptNumber: 1,
              channel: NotificationChannel.SMS,
              providerName: this.configService?.get<string>('OTP_PROVIDER', 'mock') ?? 'sms',
              status: NotificationStatus.FAILED,
              errorMessage: msg.slice(0, 480),
            },
          });
        }
        return notification;
      }

      if (!this.notificationQueue) {
        const msg = 'Redis queue unavailable for asynchronous notification channel';
        await this.prisma.notification.update({
          where: { id: notification.id },
          data: { status: NotificationStatus.FAILED, errorMessage: msg },
        });
        await this.prisma.notificationDeliveryLog?.create({
          data: {
            notificationId: notification.id,
            attemptNumber: 1,
            channel: input.channel,
            providerName: 'bullmq',
            status: NotificationStatus.FAILED,
            errorMessage: msg,
          },
        });
        return notification;
      }

      try {
        await this.notificationQueue.add(
          'dispatch',
          {
            notificationId: notification.id,
            recipientPhone: input.recipientPhone,
            recipientEmail: input.recipientEmail,
          },
          {
            attempts: 3,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: 500,
            removeOnFail: 1000,
          },
        );
      } catch (err) {
        this.logger.warn(
          `Could not enqueue BullMQ notification ${notification.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        if (input.channel === NotificationChannel.EMAIL) {
          try {
            await dispatchDirectEmail();
          } catch {
            // logged above
          }
        }
      }
    } else {
      await this.prisma.notificationDeliveryLog?.create({
        data: {
          notificationId: notification.id,
          attemptNumber: 1,
          channel: NotificationChannel.IN_APP,
          providerName: 'in_app_db',
          status: NotificationStatus.SENT,
          providerMessageId: `inapp-${notification.id}`,
        },
      });
    }

    return notification;
  }

  async getDonorNotifications(donorId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { recipientDonorId: donorId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          channel: true,
          templateKey: true,
          locale: true,
          titleBn: true,
          titleEn: true,
          messageBn: true,
          messageEn: true,
          status: true,
          readAt: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.count({ where: { recipientDonorId: donorId } }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    };
  }

  async markAsRead(notificationId: string, donorId: string) {
    return this.prisma.notification.updateMany({
      where: { id: notificationId, recipientDonorId: donorId },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
  }
}
