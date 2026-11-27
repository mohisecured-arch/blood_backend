export interface NotificationDispatchPayload {
    notificationId: string;
    to: string;
    message: string;
    subject?: string;
}
export interface NotificationDispatchResult {
    providerMessageId: string;
}
export interface SmsProvider {
    sendSms(payload: NotificationDispatchPayload): Promise<NotificationDispatchResult>;
}
export interface WhatsAppProvider {
    sendWhatsApp(payload: NotificationDispatchPayload): Promise<NotificationDispatchResult>;
}
export interface EmailProvider {
    sendEmail(payload: NotificationDispatchPayload): Promise<NotificationDispatchResult>;
}
