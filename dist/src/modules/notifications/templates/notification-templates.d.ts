export interface BilingualTemplate {
    titleBn: string;
    titleEn: string;
    messageBn: string;
    messageEn: string;
}
export declare function renderNotificationTemplate(templateKey: string, vars: Record<string, string | number>): BilingualTemplate;
