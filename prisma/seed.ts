import { PrismaClient, RoleName } from '@prisma/client';
import * as argon2 from 'argon2';
import { seedLocations } from './seed-locations';
import { seedShowcaseData } from './seed-showcase';

const prisma = new PrismaClient();

const BLOOD_GROUPS = [
  { code: 'A+', nameEn: 'A Positive (A+)', nameBn: 'এ পজিটিভ (A+)', rhFactor: 'POSITIVE', sortOrder: 1 },
  { code: 'A-', nameEn: 'A Negative (A-)', nameBn: 'এ নেগেটিভ (A-)', rhFactor: 'NEGATIVE', sortOrder: 2 },
  { code: 'B+', nameEn: 'B Positive (B+)', nameBn: 'বি পজিটিভ (B+)', rhFactor: 'POSITIVE', sortOrder: 3 },
  { code: 'B-', nameEn: 'B Negative (B-)', nameBn: 'বি নেগেটিভ (B-)', rhFactor: 'NEGATIVE', sortOrder: 4 },
  { code: 'O+', nameEn: 'O Positive (O+)', nameBn: 'ও পজিটিভ (O+)', rhFactor: 'POSITIVE', sortOrder: 5 },
  { code: 'O-', nameEn: 'O Negative (O-)', nameBn: 'ও নেগেটিভ (O-)', rhFactor: 'NEGATIVE', sortOrder: 6 },
  { code: 'AB+', nameEn: 'AB Positive (AB+)', nameBn: 'এবি পজিটিভ (AB+)', rhFactor: 'POSITIVE', sortOrder: 7 },
  { code: 'AB-', nameEn: 'AB Negative (AB-)', nameBn: 'এবি নেগেটিভ (AB-)', rhFactor: 'NEGATIVE', sortOrder: 8 },
];

const INITIAL_FAQS = [
  {
    questionBn: 'কারা রক্তদান করতে পারবেন?',
    questionEn: 'Who is eligible to donate blood?',
    answerBn:
      '১৮ থেকে ৬০ বছর বয়সী যেকোনো সুস্থ মানুষ, যাঁর ওজন কমপক্ষে ৫০ কেজি এবং রক্তে হিমোগ্লোবিনের মাত্রা স্বাভাবিক, তিনি প্রতি ৪ মাস (১২০ দিন) পরপর নিরাপদে রক্তদান করতে পারেন।',
    answerEn:
      'Any healthy individual aged 18 to 60 years weighing at least 50 kg with normal hemoglobin levels can safely donate blood every 4 months (120 days).',
    category: 'eligibility',
    sortOrder: 1,
  },
  {
    questionBn: 'রক্তদাতা হিসেবে নিবন্ধন করার পর আমার মোবাইল নম্বর কি সবাই দেখতে পাবে?',
    questionEn: 'Will everyone see my mobile number after registering as a donor?',
    answerBn:
      'না। আপনার গোপনীয়তা আমাদের কাছে সর্বোচ্চ অগ্রাধিকার। সাধারণ অনুসন্ধানে আপনার মোবাইল নম্বর গোপন থাকে এবং কেবল আপনি যদি স্পষ্টভাবে সম্মতি (Consent) দেন তবেই যোগাযোগের মাধ্যম দেখানো হয়। আপনি যেকোনো সময় ডোনার পোর্টাল থেকে সম্মতি প্রত্যাহার করতে পারবেন।',
    answerEn:
      'No. Your privacy is strictly protected. Public search results never expose phone numbers unless you explicitly grant contact-sharing consent, which you can withdraw anytime from the Donor Portal.',
    category: 'privacy',
    sortOrder: 2,
  },
  {
    questionBn: 'জরুরি রক্তের আবেদন কীভাবে যাচাই ও প্রকাশ করা হয়?',
    questionEn: 'How are urgent blood requests verified and published?',
    answerBn:
      'রোগীর পরিবার আবেদন জমা দেওয়ার পর নুরনগর ব্লাড ব্যাংকের অ্যাডমিন টিম রোগীর তথ্য, হাসপাতালের অবস্থান এবং প্রয়োজনীয়তা যাচাই করেন। যাচাইকৃত ও প্রকাশের সম্মতিযুক্ত আবেদনগুলোই কেবল ওয়েবসাইটে প্রকাশিত হয়।',
    answerEn:
      'After a request is submitted, our admin team verifies patient details, hospital location, and urgency. Only verified requests with publication consent appear publicly.',
    category: 'requests',
    sortOrder: 3,
  },
  {
    questionBn: 'রক্তদানের পর কি শরীরে কোনো দুর্বলতা বা ক্ষতি হয়?',
    questionEn: 'Does donating blood cause weakness or harm to the body?',
    answerBn:
      'না। একজন সুস্থ মানুষের শরীর থেকে মাত্র ৩৫০-৪৫০ মিলিলিটার রক্ত নেওয়া হয়, যা শরীরের মোট রক্তের সামান্য অংশ। ২৪-৪৮ ঘণ্টার মধ্যেই শরীর তরল অংশ পূরণ করে ফেলে এবং কয়েক সপ্তাহের মধ্যে লোহিত রক্তকণিকাও স্বাভাবিক হয়ে যায়।',
    answerEn:
      'No. Only 350–450 ml is collected from a healthy donor. Plasma replenishes within 24–48 hours, and red blood cells regenerate over a few weeks.',
    category: 'health',
    sortOrder: 4,
  },
  {
    questionBn: 'নুরনগর ও শ্যামনগরের বাইরে থেকেও কি রক্তদাতা খোঁজা যাবে?',
    questionEn: 'Can donors be searched outside Nurnagar and Shyamnagar?',
    answerBn:
      'হ্যাঁ। আমাদের প্ল্যাটফর্মটি শ্যামনগর, সাতক্ষীরা থেকে শুরু হলেও বাংলাদেশের সকল ৮টি বিভাগ, ৬৪টি জেলা এবং সকল উপজেলার রক্তদাতা ও রক্তের আবেদন সমন্বয়ের জন্য প্রস্তুত।',
    answerEn:
      'Yes. While initiated for Shyamnagar, Satkhira, the platform supports all 8 divisions, 64 districts, and all upazilas across Bangladesh.',
    category: 'coverage',
    sortOrder: 5,
  },
  {
    questionBn: 'রক্তের আবেদনের পর রোগীর পরিবারের নম্বর কি সবাই দেখতে পাবেন?',
    questionEn: 'Is the patient or attendant contact number visible for urgent blood requests?',
    answerBn:
      'হ্যাঁ। জরুরি মুহূর্তে স্বেচ্ছাসেবী রক্তদাতারা যেন দেরি না করে সরাসরি রোগীর পরিবারের সাথে যোগাযোগ করতে পারেন, সেজন্য আবেদনের সময় দেওয়া যোগাযোগের নম্বরটি প্রকাশিত আবেদনে প্রদর্শিত হয়।',
    answerEn:
      'Yes. So voluntary donors can respond without delay during emergencies, the mandatory emergency contact number provided during submission is shown on published requests.',
    category: 'requests',
    sortOrder: 6,
  },
  {
    questionBn: 'আমি আমার রক্তের আবেদনের বর্তমান অবস্থা কীভাবে ট্র্যাক করব?',
    questionEn: 'How can I track the real-time status of my blood request?',
    answerBn:
      'আবেদন জমা দেওয়ার পর প্রাপ্ত ট্র্যাকিং নম্বর ও ট্র্যাকিং কোড ব্যবহার করে "আবেদন ট্র্যাক করুন" পাতা থেকে অনুমোদন, দাতা নির্ধারণ, দাতার পথে রওনা ও রক্ত গ্রহণ পর্যন্ত প্রতিটি ধাপ দেখা যায়।',
    answerEn:
      'Use the tracking number and code received after submission on the Track Request page to follow every stage from admin approval and donor matching to blood receipt confirmation.',
    category: 'tracking',
    sortOrder: 7,
  },
  {
    questionBn: 'নিয়মিত কর্মব্যস্ততা থাকলে নির্দিষ্ট দিন বা সপ্তাহের দিন অনুযায়ী সময়সূচি কীভাবে নির্ধারণ করব?',
    questionEn: 'Can I set my availability for specific weekdays or custom dates?',
    answerBn:
      'অবশ্যই। ডোনার পোর্টালের "সময়সূচি ও প্রাপ্যতা" পাতা থেকে আপনি সর্বদা প্রস্তুত, নির্দিষ্ট সাপ্তাহিক দিন (যেমন শুক্র-শনি), অথবা ক্যালেন্ডারের নির্দিষ্ট তারিখ ও সময়সীমা নির্ধারণ করতে পারবেন।',
    answerEn:
      'Yes. From the Availability page in the Donor Portal, you can set Always Available, recurring Weekdays, or specific calendar date ranges.',
    category: 'scheduling',
    sortOrder: 8,
  },
  {
    questionBn: 'নিবন্ধনের পর রক্তদাতা কি নিজস্ব ছবি ও প্রোফাইল তথ্য পরিবর্তন করতে পারবেন?',
    questionEn: 'Can a registered donor upload a photo and update profile information later?',
    answerBn:
      'হ্যাঁ। নিবন্ধনের সময় ছবি আপলোড সম্পূর্ণ ঐচ্ছিক এবং পরবর্তীতে ডোনার পোর্টালের প্রোফাইল পাতা থেকে যেকোনো সময় ছবি আপলোড বা পরিবর্তন এবং ঠিকানা ও রক্তদানের তারিখ হালনাগাদ করা যায়।',
    answerEn:
      'Yes. Photo upload is optional during registration, and donors can upload or change their portrait photo and edit profile details anytime from the Donor Portal.',
    category: 'profile',
    sortOrder: 9,
  },
  {
    questionBn: 'রক্তদান করতে যাওয়ার আগে দাতার কী কী বিষয় খেয়াল রাখা উচিত?',
    questionEn: 'What checklist should a donor follow before visiting the hospital to donate?',
    answerBn:
      'রক্তদানের অন্তত ২-৩ ঘণ্টা আগে পুষ্টিকর খাবার ও পর্যাপ্ত পানি পান করুন, অন্তত ৬ ঘণ্টা ভালো ঘুম নিশ্চিত করুন, রোগীর পরিচয় ও ক্রস-ম্যাচিং নিশ্চিত হোন এবং নতুন ও জীবাণুমুক্ত সূচ ব্যবহারের বিষয়টি যাচাই করুন।',
    answerEn:
      'Eat a healthy meal and drink water 2–3 hours before donating, get at least 6 hours of sleep, confirm cross-matching at the hospital blood bank, and verify a sterile single-use needle is used.',
    category: 'safety',
    sortOrder: 10,
  },
];

const INITIAL_CONTENTS = [
  {
    key: 'about_us',
    titleBn: 'নুরনগর ব্লাড ব্যাংক সম্পর্কে',
    titleEn: 'About Nurnagar Blood Bank',
    bodyBn:
      'নুরনগর ব্লাড ব্যাংক সাতক্ষীরা জেলার শ্যামনগর উপজেলার নুরনগর থেকে পরিচালিত একটি অলাভজনক, স্বেচ্ছাসেবী ও মানবিক রক্তদাতা সমন্বয় প্ল্যাটফর্ম। প্রত্যন্ত উপকূলীয় ও গ্রামীণ জনপদের রোগী ও পরিবারগুলোর জরুরি মুহূর্তে নিরাপদ, যাচাইকৃত ও সহজলভ্য রক্তদাতা খুঁজে পেতে সহায়তা করাই আমাদের মূল লক্ষ্য। শ্যামনগর থেকে যাত্রা শুরু করে সমগ্র সাতক্ষীরা ও বাংলাদেশব্যাপী রক্তদাতাদের একটি বিশ্বস্ত নেটওয়ার্ক গড়ে তুলতে আমরা প্রতিশ্রুতিবদ্ধ।',
    bodyEn:
      'Nurnagar Blood Bank is a non-profit, volunteer-driven blood donor coordination platform initiated in Nurnagar, Shyamnagar, Satkhira, Bangladesh. Our mission is to help patients and families in rural and coastal communities quickly and safely connect with verified, available, and consenting voluntary blood donors—starting in Shyamnagar and expanding across Satkhira and all of Bangladesh.',
    metadataJson: {
      serviceAreaBn: 'নুরনগর, শ্যামনগর, সাতক্ষীরা এবং সমগ্র বাংলাদেশ',
      serviceAreaEn: 'Nurnagar, Shyamnagar, Satkhira & All Bangladesh',
    },
  },
  {
    key: 'blood_donation_guide',
    titleBn: 'রক্তদান নির্দেশিকা ও নিরাপত্তা তথ্য',
    titleEn: 'Blood Donation Guide & Safety Information',
    bodyBn:
      'রক্তদানের পূর্বে পর্যাপ্ত পানি পান করুন ও হালকা পুষ্টিকর খাবার গ্রহণ করুন। খালি পেটে রক্তদান করবেন না। ১৮-৬০ বছর বয়সী সুস্থ ব্যক্তি, ওজন ন্যূনতম ৫০ কেজি, এবং পূর্ববর্তী রক্তদানের পর অন্তত ১২০ দিন অতিবাহিত হলে রক্তদান করা নিরাপদ। রক্তদানের আগে রক্তের গ্রুপ, হিমোগ্লোবিন ও রক্তচাপ পরীক্ষা করা হয় এবং সর্বদা জীবাণুমুক্ত নতুন সুই-সিরিঞ্জ ব্যবহার নিশ্চিত করা উচিত। রক্তদানের পর অন্তত ১৫-২০ মিনিট বিশ্রাম নিন এবং পর্যাপ্ত তরল পান করুন।',
    bodyEn:
      'Before donating blood, drink plenty of water and eat a light, nutritious meal—never donate on an empty stomach. Healthy adults aged 18–60 weighing at least 50 kg may donate every 120 days. Always ensure sterile, single-use needles are used at an authorized hospital or blood bank. Rest for 15–20 minutes after donating and stay hydrated.',
    metadataJson: {
      minAge: 18,
      maxAge: 60,
      minWeightKg: 50,
      intervalDays: 120,
    },
  },
  {
    key: 'contact_info',
    titleBn: 'যোগাযোগ ও সমন্বয় কেন্দ্র',
    titleEn: 'Contact & Coordination Desk',
    bodyBn:
      'নুরনগর, শ্যামনগর, সাতক্ষীরা, বাংলাদেশ। জরুরি রক্তের প্রয়োজনে প্ল্যাটফর্মের জরুরি আবেদন ফর্ম ব্যবহার করুন অথবা প্রশাসনিক সমন্বয় কেন্দ্রের মাধ্যমে যোগাযোগ করুন।',
    bodyEn:
      'Nurnagar, Shyamnagar, Satkhira, Bangladesh. For urgent blood coordination, please submit a verified blood request or contact the configured coordination desk.',
    metadataJson: {
      addressBn: 'নুরনগর বাজার, শ্যামনগর, সাতক্ষীরা-৯৪৫০, বাংলাদেশ',
      addressEn: 'Nurnagar Bazar, Shyamnagar, Satkhira-9450, Bangladesh',
      hotlinePhone: '',
      whatsappNumber: '',
      email: '',
      officeHoursBn: 'সকাল ৮টা – রাত ১০টা (জরুরি সেবা ২৪ ঘণ্টা)',
      officeHoursEn: '8:00 AM – 10:00 PM (24/7 Emergency Coordination)',
    },
  },
];

async function main() {
  console.log('Starting Nurnagar Blood Bank database seed...');

  // Fast cold-start check when database is already bootstrapped
  const [
    existingRolesCount,
    existingBgCount,
    existingLocationCount,
    existingSettingCount,
    existingFaqCount,
    existingContentCount,
  ] = await Promise.all([
    prisma.role.count(),
    prisma.bloodGroup.count(),
    prisma.location.count(),
    prisma.systemSetting.count(),
    prisma.faq.count(),
    prisma.websiteContent.count(),
  ]);

  const masterReady =
    existingRolesCount >= 3 &&
    existingBgCount >= 8 &&
    existingLocationCount >= 4500 &&
    existingSettingCount >= 5 &&
    existingFaqCount >= INITIAL_FAQS.length &&
    existingContentCount >= INITIAL_CONTENTS.length;

  let defaultUpazilaCode = 'UPZ-183';
  if (!masterReady) {
    // 1. Roles
    for (const roleName of [RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.DONOR]) {
      await prisma.role.upsert({
        where: { name: roleName },
        update: {},
        create: {
          name: roleName,
          description: `System role: ${roleName}`,
        },
      });
    }

    // 2. Blood Groups
    for (const bg of BLOOD_GROUPS) {
      await prisma.bloodGroup.upsert({
        where: { code: bg.code },
        update: {
          nameEn: bg.nameEn,
          nameBn: bg.nameBn,
          rhFactor: bg.rhFactor,
          sortOrder: bg.sortOrder,
        },
        create: bg,
      });
    }
    console.log('Seeded 8 blood groups and 3 system roles.');

    // 3. Bangladesh Geographic Locations (skip heavy JSON import if already populated)
    if (existingLocationCount < 4500) {
      const locSummary = await seedLocations(prisma);
      defaultUpazilaCode = locSummary.defaultUpazilaCode;
      console.log('Seeded Bangladesh administrative locations:', locSummary);
    } else {
      console.log(
        `Skipped location import (${existingLocationCount} locations already present).`,
      );
    }

    // 4. Default System Settings
    const defaultSettings = [
      {
        key: 'default_search_location',
        valueJson: {
          divisionCode: 'DIV-3',
          districtCode: 'DIST-21',
          upazilaCode: defaultUpazilaCode,
          labelBn: 'শ্যামনগর, সাতক্ষীরা',
          labelEn: 'Shyamnagar, Satkhira',
        },
        description: 'Initial default geographic filter for public donor search',
        isPublic: true,
      },
      {
        key: 'donation_cooldown_days',
        valueJson: { days: 120 },
        description: 'Minimum days between whole blood donations',
        isPublic: true,
      },
      {
        key: 'request_default_expiry_hours',
        valueJson: { hours: 72 },
        description: 'Default expiry window after required date if unfulfilled',
        isPublic: false,
      },
      {
        key: 'organization_profile',
        valueJson: {
          nameEn: 'Nurnagar Blood Bank',
          nameBn: 'নুরনগর ব্লাড ব্যাংক',
          taglineBn: 'রক্ত দিন, জীবন বাঁচান',
          taglineEn: 'Donate Blood, Save Lives',
          contactPhone: '',
          whatsappPhone: '',
          contactEmail: '',
        },
        description: 'Public organization contact & identity configuration (configure real details in Admin Settings)',
        isPublic: true,
      },
      {
        key: 'admin_notification_email',
        valueJson: {
          email: process.env.SEED_SUPER_ADMIN_EMAIL?.trim() || '',
          enabled: true,
        },
        description: 'Admin email address notified when a new urgent blood request is submitted',
        isPublic: false,
      },
    ];

    for (const setting of defaultSettings) {
      await prisma.systemSetting.upsert({
        where: { key: setting.key },
        update: {},
        create: setting,
      });
    }

    // 5. FAQs & Website Contents (idempotent initial seed)
    const existingFaqs = await prisma.faq.findMany({ select: { questionEn: true } });
    const existingFaqSet = new Set(existingFaqs.map((f) => f.questionEn));
    const missingFaqs = INITIAL_FAQS.filter((f) => !existingFaqSet.has(f.questionEn));
    if (missingFaqs.length > 0) {
      await prisma.faq.createMany({ data: missingFaqs });
    }

    for (const content of INITIAL_CONTENTS) {
      await prisma.websiteContent.upsert({
        where: { key: content.key },
        update: {},
        create: content,
      });
    }
  } else {
    console.log(
      `Master data already ready (${existingLocationCount} locations, ${existingFaqCount} FAQs). Skipping upserts.`,
    );
  }

  // 6. Seed Super Admin from environment (only if email and password are provided)
  const adminEmail = process.env.SEED_SUPER_ADMIN_EMAIL?.trim();
  const adminPassword = process.env.SEED_SUPER_ADMIN_PASSWORD?.trim();
  const adminName = process.env.SEED_SUPER_ADMIN_NAME?.trim() || 'Super Admin';

  if (adminEmail && adminPassword && !adminPassword.startsWith('CHANGE_ME')) {
    const superAdminRole = await prisma.role.findUniqueOrThrow({
      where: { name: RoleName.SUPER_ADMIN },
    });
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const adminUser = await prisma.appUser.upsert({
      where: { email: adminEmail.toLowerCase() },
      update: {
        displayName: adminName,
        isActive: true,
      },
      create: {
        email: adminEmail.toLowerCase(),
        passwordHash,
        displayName: adminName,
        preferredLocale: 'bn',
        isActive: true,
      },
    });

    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: adminUser.id,
          roleId: superAdminRole.id,
        },
      },
      update: {},
      create: {
        userId: adminUser.id,
        roleId: superAdminRole.id,
      },
    });
    console.log(`Configured SUPER_ADMIN account for ${adminEmail.toLowerCase()}.`);
  } else {
    console.log(
      'Skipped SUPER_ADMIN creation (set SEED_SUPER_ADMIN_EMAIL and a strong SEED_SUPER_ADMIN_PASSWORD to seed initial admin).',
    );
  }

  console.log('Master data and Super Admin seed completed successfully.');

  // 7. Purge any legacy [DEMO] showcase records & dead /images/donors/* paths from older versions
  const demoRequests = await prisma.bloodRequest.findMany({
    where: {
      OR: [
        { requestNumber: { startsWith: 'NBB-DEMO-' } },
        { patientName: { startsWith: '[DEMO]' } },
      ],
    },
    select: { id: true },
  });
  const demoRequestIds = demoRequests.map((r) => r.id);

  const demoDonors = await prisma.donor.findMany({
    where: {
      OR: [
        { fullName: { startsWith: '[DEMO]' } },
        { displayName: { startsWith: '[DEMO]' } },
        { user: { email: { endsWith: '@demo.nurnagarbloodbank.org' } } },
      ],
    },
    select: { id: true, userId: true },
  });
  const demoDonorIds = demoDonors.map((d) => d.id);
  const demoUserIds = demoDonors.map((d) => d.userId);

  if (demoRequestIds.length > 0 || demoDonorIds.length > 0) {
    await prisma.$transaction(async (tx) => {
      if (demoRequestIds.length > 0) {
        await tx.donationConfirmation.deleteMany({
          where: { bloodRequestId: { in: demoRequestIds } },
        });
        await tx.donation.deleteMany({
          where: { bloodRequestId: { in: demoRequestIds } },
        });
        await tx.donorAssignment.deleteMany({
          where: { bloodRequestId: { in: demoRequestIds } },
        });
        await tx.bloodRequestTracking.deleteMany({
          where: { bloodRequestId: { in: demoRequestIds } },
        });
        await tx.bloodRequestStatusHistory.deleteMany({
          where: { bloodRequestId: { in: demoRequestIds } },
        });
        await tx.bloodRequest.deleteMany({
          where: { id: { in: demoRequestIds } },
        });
      }
      if (demoDonorIds.length > 0) {
        await tx.donationConfirmation.deleteMany({
          where: { donation: { donorId: { in: demoDonorIds } } },
        });
        await tx.donation.deleteMany({
          where: { donorId: { in: demoDonorIds } },
        });
        await tx.donorAssignment.deleteMany({
          where: { donorId: { in: demoDonorIds } },
        });
        await tx.donorConsent.deleteMany({
          where: { donorId: { in: demoDonorIds } },
        });
        await tx.donorStatusHistory.deleteMany({
          where: { donorId: { in: demoDonorIds } },
        });
        await tx.notification.deleteMany({
          where: { recipientDonorId: { in: demoDonorIds } },
        });
        await tx.donor.deleteMany({
          where: { id: { in: demoDonorIds } },
        });
      }
      if (demoUserIds.length > 0) {
        await tx.userRole.deleteMany({ where: { userId: { in: demoUserIds } } });
        await tx.appUser.deleteMany({ where: { id: { in: demoUserIds } } });
      }
    });
    console.log(
      `Cleaned up ${demoRequestIds.length} legacy demo requests and ${demoDonorIds.length} legacy demo donors.`,
    );
  }

  await prisma.campaign.deleteMany({
    where: {
      OR: [
        { titleEn: { startsWith: '[DEMO]' } },
        { titleBn: { startsWith: '[DEMO]' } },
      ],
    },
  });

  await prisma.donor.updateMany({
    where: { photoUrl: { startsWith: '/images/donors/' } },
    data: { photoUrl: null },
  });

  if (process.env.SEED_SHOWCASE_DATA !== 'false') {
    await seedShowcaseData(prisma);
  }
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
