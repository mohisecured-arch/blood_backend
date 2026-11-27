import { NotificationChannel, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationJobData } from './notifications.processor';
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
export declare class NotificationsService {
    private readonly prisma;
    private readonly notificationQueue;
    private readonly logger;
    constructor(prisma: PrismaService, notificationQueue: Queue<NotificationJobData>);
    enqueueNotification(input: EnqueueNotificationInput): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        status: import(".prisma/client").$Enums.NotificationStatus;
        providerMessageId: string | null;
        recipientUserId: string | null;
        recipientDonorId: string | null;
        channel: import(".prisma/client").$Enums.NotificationChannel;
        templateKey: string;
        locale: string;
        messageBn: string;
        messageEn: string;
        payloadJson: Prisma.JsonValue | null;
        errorMessage: string | null;
        sentAt: Date | null;
        readAt: Date | null;
    }>;
    getDonorNotifications(donorId: string, page: number, limit: number): Promise<{
        items: {
            id: string;
            createdAt: Date;
            titleBn: string;
            titleEn: string;
            status: import(".prisma/client").$Enums.NotificationStatus;
            channel: import(".prisma/client").$Enums.NotificationChannel;
            templateKey: string;
            locale: string;
            messageBn: string;
            messageEn: string;
            readAt: Date | null;
        }[];
        meta: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
            hasNext: boolean;
            hasPrev: boolean;
        };
    }>;
    markAsRead(notificationId: string, donorId: string): Promise<Prisma.BatchPayload>;
}
