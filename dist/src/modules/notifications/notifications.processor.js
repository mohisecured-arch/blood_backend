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
var NotificationsProcessor_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsProcessor = exports.NOTIFICATION_QUEUE_NAME = void 0;
const bullmq_1 = require("@nestjs/bullmq");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../prisma/prisma.service");
const configurable_providers_service_1 = require("./providers/configurable-providers.service");
exports.NOTIFICATION_QUEUE_NAME = 'notifications';
let NotificationsProcessor = NotificationsProcessor_1 = class NotificationsProcessor extends bullmq_1.WorkerHost {
    prisma;
    providers;
    logger = new common_1.Logger(NotificationsProcessor_1.name);
    constructor(prisma, providers) {
        super();
        this.prisma = prisma;
        this.providers = providers;
    }
    async process(job) {
        const notification = await this.prisma.notification.findUnique({
            where: { id: job.data.notificationId },
        });
        if (!notification) {
            this.logger.warn(`Notification ${job.data.notificationId} no longer exists`);
            return;
        }
        const message = notification.locale === 'en' ? notification.messageEn : notification.messageBn;
        const subject = notification.locale === 'en' ? notification.titleEn : notification.titleBn;
        try {
            let providerMessageId = `inapp-${notification.id}`;
            if (notification.channel === client_1.NotificationChannel.SMS) {
                if (!job.data.recipientPhone) {
                    throw new Error('Missing recipient phone for SMS notification');
                }
                const res = await this.providers.sendSms({
                    notificationId: notification.id,
                    to: job.data.recipientPhone,
                    message,
                });
                providerMessageId = res.providerMessageId;
            }
            else if (notification.channel === client_1.NotificationChannel.WHATSAPP) {
                if (!job.data.recipientPhone) {
                    throw new Error('Missing recipient phone for WhatsApp notification');
                }
                const res = await this.providers.sendWhatsApp({
                    notificationId: notification.id,
                    to: job.data.recipientPhone,
                    message,
                });
                providerMessageId = res.providerMessageId;
            }
            else if (notification.channel === client_1.NotificationChannel.EMAIL) {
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
                    status: client_1.NotificationStatus.SENT,
                    providerMessageId,
                    sentAt: new Date(),
                    errorMessage: null,
                },
            });
        }
        catch (err) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            await this.prisma.notification.update({
                where: { id: notification.id },
                data: {
                    status: client_1.NotificationStatus.FAILED,
                    errorMessage: errorMsg.slice(0, 480),
                },
            });
            throw err;
        }
    }
};
exports.NotificationsProcessor = NotificationsProcessor;
exports.NotificationsProcessor = NotificationsProcessor = NotificationsProcessor_1 = __decorate([
    (0, bullmq_1.Processor)(exports.NOTIFICATION_QUEUE_NAME),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        configurable_providers_service_1.ConfigurableNotificationProviders])
], NotificationsProcessor);
//# sourceMappingURL=notifications.processor.js.map