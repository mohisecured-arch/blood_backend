export interface BilingualTemplate {
  titleBn: string;
  titleEn: string;
  messageBn: string;
  messageEn: string;
}

export function renderNotificationTemplate(
  templateKey: string,
  vars: Record<string, string | number>,
): BilingualTemplate {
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
    case 'ADMIN_NEW_BLOOD_REQUEST':
      return {
        titleBn: `নতুন রক্তের আবেদন (${vars.bloodGroup ?? ''} - ${vars.urgencyLevel ?? ''}): ${vars.requestNumber ?? ''}`,
        titleEn: `New Blood Request (${vars.bloodGroup ?? ''} - ${vars.urgencyLevel ?? ''}): ${vars.requestNumber ?? ''}`,
        messageBn: `নুরনগর ব্লাড ব্যাংকে একটি নতুন রক্তের আবেদন জমা হয়েছে।\n\nআবেদন নম্বর: ${vars.requestNumber ?? ''}\nরোগীর নাম: ${vars.patientName ?? ''}\nরক্তের গ্রুপ: ${vars.bloodGroup ?? ''} (${vars.unitsNeeded ?? 1} ব্যাগ)\nহাসপাতাল: ${vars.hospital ?? ''}\nএলাকা: ${vars.location ?? ''}\nযোগাযোগকারী: ${vars.contactPersonName ?? ''}\nযোগাযোগ নম্বর: ${vars.contactPhone ?? ''}\n\nঅনুগ্রহ করে অ্যাডমিন পোর্টাল থেকে আবেদনটি যাচাই ও রক্তদাতা নির্বাচন করুন।`,
        messageEn: `A new blood request has been submitted.\n\nRequest #: ${vars.requestNumber ?? ''}\nPatient: ${vars.patientName ?? ''}\nBlood Group: ${vars.bloodGroup ?? ''} (${vars.unitsNeeded ?? 1} unit/s)\nHospital: ${vars.hospital ?? ''}\nLocation: ${vars.location ?? ''}\nContact Person: ${vars.contactPersonName ?? ''}\nContact Phone: ${vars.contactPhone ?? ''}\n\nPlease review and assign a matching donor in the Admin Portal.`,
      };
    case 'DONOR_ASSIGNED_TO_REQUEST':
      return {
        titleBn: `রক্তদানের জন্য আপনাকে নির্বাচন করা হয়েছে (${vars.bloodGroup ?? ''})`,
        titleEn: `You have been assigned to a blood request (${vars.bloodGroup ?? ''})`,
        messageBn: `প্রিয় ${vars.donorName ?? 'রক্তদাতা'}, ${vars.requestNumber ?? ''} নং আবেদনের (${vars.bloodGroup ?? ''}, ${vars.unitsNeeded ?? 1} ব্যাগ) জন্য ${vars.hospital ?? ''} (${vars.location ?? ''}) রোগীর পাশে দাঁড়াতে আপনাকে নির্বাচন করা হয়েছে। অনুগ্রহ করে ডোনার পোর্টাল থেকে আবেদনটি গ্রহণ (Accept) করুন।`,
        messageEn: `Dear ${vars.donorName ?? 'Donor'}, you have been assigned to request ${vars.requestNumber ?? ''} (${vars.bloodGroup ?? ''}, ${vars.unitsNeeded ?? 1} unit/s) at ${vars.hospital ?? ''} (${vars.location ?? ''}). Please accept or update your status in the Donor Portal.`,
      };
    case 'ADMIN_DONOR_STAGE_UPDATE':
      return {
        titleBn: `রক্তের আবেদন ${vars.requestNumber ?? ''} অগ্রগতি: ${vars.stageLabelBn ?? vars.stage ?? ''}`,
        titleEn: `Request ${vars.requestNumber ?? ''} Update: ${vars.stageLabelEn ?? vars.stage ?? ''}`,
        messageBn: `রক্তদাতা ${vars.donorName ?? ''} (${vars.donorPhone ?? ''}) ${vars.requestNumber ?? ''} নং আবেদনের অবস্থা হালনাগাদ করেছেন: ${vars.stageLabelBn ?? vars.stage ?? ''}। ${vars.note ? `নোট: ${vars.note}` : ''}`,
        messageEn: `Donor ${vars.donorName ?? ''} (${vars.donorPhone ?? ''}) updated request ${vars.requestNumber ?? ''} to stage: ${vars.stageLabelEn ?? vars.stage ?? ''}. ${vars.note ? `Note: ${vars.note}` : ''}`,
      };
    case 'APPLICANT_REQUEST_SUBMITTED':
      return {
        titleBn: `রক্তের আবেদন গৃহীত হয়েছে (${vars.trackingNumber ?? ''})`,
        titleEn: `Blood request submitted (${vars.trackingNumber ?? ''})`,
        messageBn: `আপনার রক্তের আবেদন (${vars.bloodGroup ?? ''}, ${vars.hospital ?? ''}) সফলভাবে জমা হয়েছে। ট্র্যাকিং নম্বর: ${vars.trackingNumber ?? ''}। ট্র্যাকিং লিংক: ${vars.trackingUrl ?? ''}`,
        messageEn: `Your blood request (${vars.bloodGroup ?? ''}, ${vars.hospital ?? ''}) has been submitted. Tracking #: ${vars.trackingNumber ?? ''}. Track here: ${vars.trackingUrl ?? ''}`,
      };
    case 'APPLICANT_REQUEST_APPROVED':
      return {
        titleBn: `রক্তের আবেদন অনুমোদিত হয়েছে (${vars.trackingNumber ?? ''})`,
        titleEn: `Blood request approved (${vars.trackingNumber ?? ''})`,
        messageBn: `আপনার ${vars.trackingNumber ?? ''} নং রক্তের আবেদনটি অ্যাডমিন কর্তৃক যাচাই ও অনুমোদিত হয়েছে। উপযুক্ত রক্তদাতা খোঁজা হচ্ছে।`,
        messageEn: `Your blood request ${vars.trackingNumber ?? ''} has been verified and approved by admin. Suitable donors are being coordinated.`,
      };
    case 'APPLICANT_REQUEST_REJECTED':
      return {
        titleBn: `রক্তের আবেদন বাতিল/প্রত্যাখ্যাত (${vars.trackingNumber ?? ''})`,
        titleEn: `Blood request update (${vars.trackingNumber ?? ''})`,
        messageBn: `আপনার ${vars.trackingNumber ?? ''} নং আবেদনটি অনুমোদিত হয়নি। কারণ: ${vars.reason ?? 'তথ্য যাচাইয়ে অসামঞ্জস্য'}।`,
        messageEn: `Your blood request ${vars.trackingNumber ?? ''} could not be approved. Reason: ${vars.reason ?? 'Verification issue'}.`,
      };
    case 'APPLICANT_DONOR_ASSIGNED':
      return {
        titleBn: `রক্তদাতা নির্ধারিত হয়েছে (${vars.trackingNumber ?? ''})`,
        titleEn: `Donor assigned (${vars.trackingNumber ?? ''})`,
        messageBn: `আপনার ${vars.trackingNumber ?? ''} নং আবেদনের জন্য একজন যাচাইকৃত রক্তদাতা নির্ধারণ ও অবহিত করা হয়েছে। ট্র্যাকিং লিংক: ${vars.trackingUrl ?? ''}`,
        messageEn: `A verified donor has been assigned and notified for your request ${vars.trackingNumber ?? ''}. Track: ${vars.trackingUrl ?? ''}`,
      };
    case 'APPLICANT_BLOOD_RECEIVED':
      return {
        titleBn: `রক্ত গ্রহণ সম্পন্ন হয়েছে (${vars.trackingNumber ?? ''})`,
        titleEn: `Blood receipt confirmed (${vars.trackingNumber ?? ''})`,
        messageBn: `${vars.trackingNumber ?? ''} নং আবেদনের রক্ত গ্রহণ সফলভাবে সম্পন্ন হয়েছে। রোগীর দ্রুত সুস্থতা কামনা করি।`,
        messageEn: `Blood receipt for request ${vars.trackingNumber ?? ''} has been confirmed. Wishing the patient a speedy recovery.`,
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
