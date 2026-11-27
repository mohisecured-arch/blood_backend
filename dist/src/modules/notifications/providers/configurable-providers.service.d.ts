import { ConfigService } from '@nestjs/config';
import { EmailProvider, NotificationDispatchPayload, NotificationDispatchResult, SmsProvider, WhatsAppProvider } from './notification-provider.interface';
export declare class ConfigurableNotificationProviders implements SmsProvider, WhatsAppProvider, EmailProvider {
    private readonly configService;
    private readonly logger;
    constructor(configService: ConfigService);
    sendSms(payload: NotificationDispatchPayload): Promise<NotificationDispatchResult>;
    sendWhatsApp(payload: NotificationDispatchPayload): Promise<NotificationDispatchResult>;
    sendEmail(payload: NotificationDispatchPayload): Promise<NotificationDispatchResult>;
}
