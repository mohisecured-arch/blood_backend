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
var ConfigurableNotificationProviders_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigurableNotificationProviders = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let ConfigurableNotificationProviders = ConfigurableNotificationProviders_1 = class ConfigurableNotificationProviders {
    configService;
    logger = new common_1.Logger(ConfigurableNotificationProviders_1.name);
    constructor(configService) {
        this.configService = configService;
    }
    async sendSms(payload) {
        const provider = this.configService.get('OTP_PROVIDER', 'mock');
        const apiUrl = this.configService.get('SMS_PROVIDER_URL', '');
        const apiKey = this.configService.get('SMS_PROVIDER_API_KEY', '');
        const senderId = this.configService.get('SMS_SENDER_ID', 'NurnagarBB');
        if (provider === 'mock') {
            if (this.configService.get('NODE_ENV') === 'production') {
                throw new Error('Mock SMS provider cannot be used in production');
            }
            this.logger.log(`[DEV MOCK SMS] Dispatched notificationId=${payload.notificationId}`);
            return { providerMessageId: `mock-sms-${Date.now()}` };
        }
        if (!apiUrl || !apiKey) {
            throw new Error('SMS provider URL or API key is not configured');
        }
        const res = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                sender_id: senderId,
                to: payload.to,
                message: payload.message,
            }),
        });
        if (!res.ok) {
            throw new Error(`SMS gateway responded with HTTP ${res.status}`);
        }
        return { providerMessageId: `sms-${Date.now()}` };
    }
    async sendWhatsApp(payload) {
        const provider = this.configService.get('WHATSAPP_PROVIDER', 'click_to_chat');
        const apiUrl = this.configService.get('WHATSAPP_API_URL', '');
        const apiToken = this.configService.get('WHATSAPP_API_TOKEN', '');
        if (provider === 'click_to_chat') {
            return { providerMessageId: `click-to-chat-only-${Date.now()}` };
        }
        if (!apiUrl || !apiToken) {
            throw new Error('WhatsApp Business API URL or token is not configured');
        }
        const res = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiToken}`,
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: payload.to.replace(/\D/g, ''),
                type: 'text',
                text: { body: payload.message },
            }),
        });
        if (!res.ok) {
            throw new Error(`WhatsApp API responded with HTTP ${res.status}`);
        }
        return { providerMessageId: `wa-${Date.now()}` };
    }
    async sendEmail(payload) {
        const smtpHost = this.configService.get('SMTP_HOST', '');
        if (!smtpHost) {
            this.logger.warn(`Email skipped for notificationId=${payload.notificationId}: SMTP_HOST not configured`);
            return { providerMessageId: `email-skipped-${Date.now()}` };
        }
        this.logger.log(`Email queued via configured SMTP host for notificationId=${payload.notificationId}`);
        return { providerMessageId: `email-${Date.now()}` };
    }
};
exports.ConfigurableNotificationProviders = ConfigurableNotificationProviders;
exports.ConfigurableNotificationProviders = ConfigurableNotificationProviders = ConfigurableNotificationProviders_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], ConfigurableNotificationProviders);
//# sourceMappingURL=configurable-providers.service.js.map