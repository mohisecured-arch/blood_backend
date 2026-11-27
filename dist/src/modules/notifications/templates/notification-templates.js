"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderNotificationTemplate = renderNotificationTemplate;
function renderNotificationTemplate(templateKey, vars) {
    switch (templateKey) {
        case 'DONOR_REGISTERED':
            return {
                titleBn: 'রক্তদাতা নিবন্ধন গৃহীত হয়েছে',
                titleEn: 'Donor registration received',
                messageBn: `প্রিয় ${vars.name ?? 'রক্তদাতা'}, নুরনগর ব্লাড ব্যাংকে আপনার নিবন্ধন জমা হয়েছে। অ্যাডমিন যাচাইয়ের পর আপনার প্রোফাইল সক্রিয় হবে।`,
                messageEn: `Dear ${vars.name ?? 'Donor'}, your registration with Nurnagar Blood Bank has been received and is pending admin verification.`,
            };
        case 'DONOR_APPROVED':
            return {
                titleBn: 'আপনার রক্তদাতা প্রোফাইল অনুমোদিত হয়েছে',
                titleEn: 'Your donor profile is approved',
                messageBn: `অভিনন্দন ${vars.name ?? ''}! নুরনগর ব্লাড ব্যাংকে আপনার রক্তদাতা প্রোফাইল অনুমোদিত হয়েছে।`,
                messageEn: `Congratulations ${vars.name ?? ''}! Your Nurnagar Blood Bank donor profile has been approved.`,
            };
        case 'DONOR_REJECTED':
            return {
                titleBn: 'রক্তদাতা আবেদন পর্যালোচনা',
                titleEn: 'Donor application update',
                messageBn: `আপনার রক্তদাতা আবেদনটি অনুমোদিত হয়নি। কারণ: ${vars.reason ?? 'তথ্য অসম্পূর্ণ'}।`,
                messageEn: `Your donor application was not approved. Reason: ${vars.reason ?? 'Incomplete information'}.`,
            };
        case 'DONOR_SUSPENDED':
            return {
                titleBn: 'রক্তদাতা প্রোফাইল সাময়িকভাবে স্থগিত',
                titleEn: 'Donor profile temporarily suspended',
                messageBn: `আপনার রক্তদাতা প্রোফাইল সাময়িকভাবে স্থগিত করা হয়েছে। কারণ: ${vars.reason ?? 'প্রশাসনিক পর্যালোচনা'}।`,
                messageEn: `Your donor profile has been temporarily suspended. Reason: ${vars.reason ?? 'Administrative review'}.`,
            };
        case 'URGENT_BLOOD_MATCH':
            return {
                titleBn: `জরুরি ${vars.bloodGroup ?? ''} রক্তের প্রয়োজন`,
                titleEn: `Urgent ${vars.bloodGroup ?? ''} blood needed`,
                messageBn: `${vars.location ?? ''} এলাকায় ${vars.hospital ?? ''} হাসপাতালে ${vars.bloodGroup ?? ''} রক্তের প্রয়োজন (আবেদন নং: ${vars.requestNumber ?? ''})।`,
                messageEn: `${vars.bloodGroup ?? ''} blood needed at ${vars.hospital ?? ''} in ${vars.location ?? ''} (Request: ${vars.requestNumber ?? ''}).`,
            };
        case 'DONATION_RECORDED':
            return {
                titleBn: 'নতুন রক্তদান তথ্য সংরক্ষিত হয়েছে',
                titleEn: 'Blood donation recorded',
                messageBn: `আপনার ${vars.units ?? 1} ব্যাগ রক্তদানের তথ্য নুরনগর ব্লাড ব্যাংকে সংরক্ষিত হয়েছে। মানবতার সেবায় আপনার অবদানের জন্য ধন্যবাদ!`,
                messageEn: `Your ${vars.units ?? 1} unit(s) blood donation has been recorded. Thank you for saving lives!`,
            };
        default:
            return {
                titleBn: 'নুরনগর ব্লাড ব্যাংক বিজ্ঞপ্তি',
                titleEn: 'Nurnagar Blood Bank Notification',
                messageBn: String(vars.messageBn ?? 'নতুন একটি বিজ্ঞপ্তি রয়েছে।'),
                messageEn: String(vars.messageEn ?? 'You have a new notification.'),
            };
    }
}
//# sourceMappingURL=notification-templates.js.map