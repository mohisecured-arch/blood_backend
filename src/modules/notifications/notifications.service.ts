import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import {
  NOTIFICATION_QUEUE_NAME,
  NotificationJobData,
} from './notifications.processor';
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
