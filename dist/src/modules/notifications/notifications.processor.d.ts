import { WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigurableNotificationProviders } from './providers/configurable-providers.service';
export declare const NOTIFICATION_QUEUE_NAME = "notifications";
export interface NotificationJobData {
    notificationId: string;
    recipientPhone?: string;
    recipientEmail?: string;
}
export declare class NotificationsProcessor extends WorkerHost {
    private readonly prisma;
    private readonly providers;
    private readonly logger;
    constructor(prisma: PrismaService, providers: ConfigurableNotificationProviders);
    process(job: Job<NotificationJobData>): Promise<void>;
}
