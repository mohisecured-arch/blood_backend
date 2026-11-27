"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var NotificationsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsService = void 0;
const bullmq_1 = require("@nestjs/bullmq");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const bullmq_2 = require("bullmq");
const prisma_service_1 = require("../../prisma/prisma.service");
const notifications_processor_1 = require("./notifications.processor");
const notification_templates_1 = require("./templates/notification-templates");
let NotificationsService = NotificationsService_1 = class NotificationsService {
    prisma;
    notificationQueue;
    logger = new common_1.Logger(NotificationsService_1.name);
    constructor(prisma, notificationQueue) {
        this.prisma = prisma;
        this.notificationQueue = notificationQueue;
    }
    async enqueueNotification(input) {
        const rendered = (0, notification_templates_1.renderNotificationTemplate)(input.templateKey, input.vars ?? {});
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
                payloadJson: (input.vars ?? {}),
                status: input.channel === client_1.NotificationChannel.IN_APP
                    ? client_1.NotificationStatus.SENT
                    : client_1.NotificationStatus.QUEUED,
                sentAt: input.channel === client_1.NotificationChannel.IN_APP ? new Date() : null,
            },
        });
        if (input.channel !== client_1.NotificationChannel.IN_APP) {
            try {
                await this.notificationQueue.add('dispatch', {
                    notificationId: notification.id,
                    recipientPhone: input.recipientPhone,
                    recipientEmail: input.recipientEmail,
                }, {
                    attempts: 3,
                    backoff: { type: 'exponential', delay: 5000 },
                    removeOnComplete: 500,
                    removeOnFail: 1000,
                });
            }
            catch (err) {
                this.logger.warn(`Could not enqueue BullMQ notification ${notification.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return notification;
    }
    async getDonorNotifications(donorId, page, limit) {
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
    async markAsRead(notificationId, donorId) {
        return this.prisma.notification.updateMany({
            where: { id: notificationId, recipientDonorId: donorId },
            data: { readAt: new Date(), status: client_1.NotificationStatus.READ },
        });
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = NotificationsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, bullmq_1.InjectQueue)(notifications_processor_1.NOTIFICATION_QUEUE_NAME)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        bullmq_2.Queue])
], NotificationsService);
//# sourceMappingURL=notifications.service.js.map