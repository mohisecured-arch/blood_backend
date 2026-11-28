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
    @InjectQueue(NOTIFICATION_QUEUE_NAME)
    private readonly notificationQueue: Queue<NotificationJobData>,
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
      };

      const redisReady = this.configService
        ? isRedisConfigured(this.configService)
        : Boolean(process.env.REDIS_URL?.trim() || process.env.REDIS_HOST?.trim());

      if (!redisReady && input.channel === NotificationChannel.EMAIL) {
        try {
          await dispatchDirectEmail();
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Direct email dispatch failed (${notification.id}): ${msg}`);
          await this.prisma.notification.update({
            where: { id: notification.id },
            data: { status: NotificationStatus.FAILED, errorMessage: msg.slice(0, 480) },
          });
        }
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
