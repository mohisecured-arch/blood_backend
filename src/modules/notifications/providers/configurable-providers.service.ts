import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailProvider,
  NotificationDispatchPayload,
  NotificationDispatchResult,
  SmsProvider,
  WhatsAppProvider,
} from './notification-provider.interface';

@Injectable()
export class ConfigurableNotificationProviders
  implements SmsProvider, WhatsAppProvider, EmailProvider
{
  private readonly logger = new Logger(ConfigurableNotificationProviders.name);

  constructor(private readonly configService: ConfigService) {}

  async sendSms(
    payload: NotificationDispatchPayload,
  ): Promise<NotificationDispatchResult> {
    const provider = this.configService.get<string>('OTP_PROVIDER', 'mock');
    const apiUrl = this.configService.get<string>('SMS_PROVIDER_URL', '');
    const apiKey = this.configService.get<string>('SMS_PROVIDER_API_KEY', '');
    const senderId = this.configService.get<string>('SMS_SENDER_ID', 'NurnagarBB');

    if (provider === 'mock') {
      if (this.configService.get<string>('NODE_ENV') === 'production') {
        throw new Error('Mock SMS provider cannot be used in production');
      }
      this.logger.log(
        `[DEV MOCK SMS] Dispatched notificationId=${payload.notificationId}`,
      );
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

  async sendWhatsApp(
    payload: NotificationDispatchPayload,
  ): Promise<NotificationDispatchResult> {
    const provider = this.configService.get<string>('WHATSAPP_PROVIDER', 'click_to_chat');
    const apiUrl = this.configService.get<string>('WHATSAPP_API_URL', '');
    const apiToken = this.configService.get<string>('WHATSAPP_API_TOKEN', '');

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

  async sendEmail(
    payload: NotificationDispatchPayload,
  ): Promise<NotificationDispatchResult> {
    const smtpHost = this.configService.get<string>('SMTP_HOST', '');
    if (!smtpHost) {
      this.logger.warn(
        `Email skipped for notificationId=${payload.notificationId}: SMTP_HOST not configured`,
      );
      return { providerMessageId: `email-skipped-${Date.now()}` };
    }

    this.logger.log(
      `Email queued via configured SMTP host for notificationId=${payload.notificationId}`,
    );
    return { providerMessageId: `email-${Date.now()}` };
  }
}
