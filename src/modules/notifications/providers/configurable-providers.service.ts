import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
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
      throw new Error(
        'Automated WhatsApp delivery is disabled (WHATSAPP_PROVIDER=click_to_chat)',
      );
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
    const smtpHost = this.configService.get<string>('SMTP_HOST', '').trim();
    const smtpPort = Number(this.configService.get<string>('SMTP_PORT', '587'));
    const smtpUser = this.configService.get<string>('SMTP_USER', '').trim();
    const smtpPass = this.configService.get<string>('SMTP_PASS', '').trim();
    const smtpFrom =
      this.configService.get<string>('SMTP_FROM', '').trim() ||
      smtpUser ||
      'noreply@nurnagarbloodbank.org';
    const resendKey = this.configService.get<string>('RESEND_API_KEY', '').trim();

    if (smtpHost) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 587,
        secure: smtpPort === 465 || this.configService.get<string>('SMTP_SECURE', 'false') === 'true',
        auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
      });

      const info = await transporter.sendMail({
        from: smtpFrom,
        to: payload.to,
        subject: payload.subject || 'Nurnagar Blood Bank Alert',
        text: payload.message,
      });

      this.logger.log(
        `Email sent via SMTP (${smtpHost}) to ${payload.to}, messageId=${info.messageId}`,
      );
      return { providerMessageId: info.messageId || `smtp-${Date.now()}` };
    }

    if (resendKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: smtpFrom,
          to: [payload.to],
          subject: payload.subject || 'Nurnagar Blood Bank Alert',
          text: payload.message,
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Resend API error ${res.status}: ${body}`);
      }
      const data = (await res.json()) as { id?: string };
      return { providerMessageId: data.id || `resend-${Date.now()}` };
    }

    this.logger.warn(
      `Email not delivered: no SMTP_HOST or RESEND_API_KEY configured for notificationId=${payload.notificationId} to=${payload.to}`,
    );
    throw new Error(
      'Email delivery failed: neither SMTP_HOST nor RESEND_API_KEY is configured',
    );
  }
}
