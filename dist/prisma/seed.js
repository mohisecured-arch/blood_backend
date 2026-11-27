"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const seed_locations_1 = require("./seed-locations");
const prisma = new client_1.PrismaClient();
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
        answerBn: '১৮ থেকে ৬০ বছর বয়সী যেকোনো সুস্থ মানুষ, যাঁর ওজন কমপক্ষে ৫০ কেজি এবং রক্তে হিমোগ্লোবিনের মাত্রা স্বাভাবিক, তিনি প্রতি ৪ মাস (১২০ দিন) পরপর নিরাপদে রক্তদান করতে পারেন।',
        answerEn: 'Any healthy individual aged 18 to 60 years weighing at least 50 kg with normal hemoglobin levels can safely donate blood every 4 months (120 days).',
        category: 'eligibility',
        sortOrder: 1,
    },
    {
        questionBn: 'রক্তদাতা হিসেবে নিবন্ধন করার পর আমার মোবাইল নম্বর কি সবাই দেখতে পাবে?',
        questionEn: 'Will everyone see my mobile number after registering as a donor?',
        answerBn: 'না। আপনার গোপনীয়তা আমাদের কাছে সর্বোচ্চ অগ্রাধিকার। সাধারণ অনুসন্ধানে আপনার মোবাইল নম্বর গোপন থাকে এবং কেবল আপনি যদি স্পষ্টভাবে সম্মতি (Consent) দেন তবেই যোগাযোগের মাধ্যম দেখানো হয়। আপনি যেকোনো সময় ডোনার পোর্টাল থেকে সম্মতি প্রত্যাহার করতে পারবেন।',
        answerEn: 'No. Your privacy is strictly protected. Public search results never expose phone numbers unless you explicitly grant contact-sharing consent, which you can withdraw anytime from the Donor Portal.',
        category: 'privacy',
        sortOrder: 2,
    },
    {
        questionBn: 'জরুরি রক্তের আবেদন কীভাবে যাচাই ও প্রকাশ করা হয়?',
        questionEn: 'How are urgent blood requests verified and published?',
        answerBn: 'রোগীর পরিবার আবেদন জমা দেওয়ার পর নুরনগর ব্লাড ব্যাংকের অ্যাডমিন টিম রোগীর তথ্য, হাসপাতালের অবস্থান এবং প্রয়োজনীয়তা যাচাই করেন। যাচাইকৃত ও প্রকাশের সম্মতিযুক্ত আবেদনগুলোই কেবল ওয়েবসাইটে প্রকাশিত হয়।',
        answerEn: 'After a request is submitted, our admin team verifies patient details, hospital location, and urgency. Only verified requests with publication consent appear publicly.',
        category: 'requests',
        sortOrder: 3,
    },
    {
        questionBn: 'রক্তদানের পর কি শরীরে কোনো দুর্বলতা বা ক্ষতি হয়?',
        questionEn: 'Does donating blood cause weakness or harm to the body?',
        answerBn: 'না। একজন সুস্থ মানুষের শরীর থেকে মাত্র ৩৫০-৪৫০ মিলিলিটার রক্ত নেওয়া হয়, যা শরীরের মোট রক্তের সামান্য অংশ। ২৪-৪৮ ঘণ্টার মধ্যেই শরীর তরল অংশ পূরণ করে ফেলে এবং কয়েক সপ্তাহের মধ্যে লোহিত রক্তকণিকাও স্বাভাবিক হয়ে যায়।',
        answerEn: 'No. Only 350–450 ml is collected from a healthy donor. Plasma replenishes within 24–48 hours, and red blood cells regenerate over a few weeks.',
        category: 'health',
        sortOrder: 4,
    },
    {
        questionBn: 'নুরনগর ও শ্যামনগরের বাইরে থেকেও কি রক্তদাতা খোঁজা যাবে?',
        questionEn: 'Can donors be searched outside Nurnagar and Shyamnagar?',
        answerBn: 'হ্যাঁ। আমাদের প্ল্যাটফর্মটি শ্যামনগর, সাতক্ষীরা থেকে শুরু হলেও বাংলাদেশের সকল ৮টি বিভাগ, ৬৪টি জেলা এবং সকল উপজেলার রক্তদাতা ও রক্তের আবেদন সমন্বয়ের জন্য প্রস্তুত।',
        answerEn: 'Yes. While initiated for Shyamnagar, Satkhira, the platform supports all 8 divisions, 64 districts, and all upazilas across Bangladesh.',
        category: 'coverage',
        sortOrder: 5,
    },
];
const INITIAL_CONTENTS = [
    {
        key: 'about_us',
        titleBn: 'নুরনগর ব্লাড ব্যাংক সম্পর্কে',
        titleEn: 'About Nurnagar Blood Bank',
        bodyBn: 'নুরনগর ব্লাড ব্যাংক সাতক্ষীরা জেলার শ্যামনগর উপজেলার নুরনগর থেকে পরিচালিত একটি অলাভজনক, স্বেচ্ছাসেবী ও মানবিক রক্তদাতা সমন্বয় প্ল্যাটফর্ম। প্রত্যন্ত উপকূলীয় ও গ্রামীণ জনপদের রোগী ও পরিবারগুলোর জরুরি মুহূর্তে নিরাপদ, যাচাইকৃত ও সহজলভ্য রক্তদাতা খুঁজে পেতে সহায়তা করাই আমাদের মূল লক্ষ্য। শ্যামনগর থেকে যাত্রা শুরু করে সমগ্র সাতক্ষীরা ও বাংলাদেশব্যাপী রক্তদাতাদের একটি বিশ্বস্ত নেটওয়ার্ক গড়ে তুলতে আমরা প্রতিশ্রুতিবদ্ধ।',
        bodyEn: 'Nurnagar Blood Bank is a non-profit, volunteer-driven blood donor coordination platform initiated in Nurnagar, Shyamnagar, Satkhira, Bangladesh. Our mission is to help patients and families in rural and coastal communities quickly and safely connect with verified, available, and consenting voluntary blood donors—starting in Shyamnagar and expanding across Satkhira and all of Bangladesh.',
        metadataJson: {
            serviceAreaBn: 'নুরনগর, শ্যামনগর, সাতক্ষীরা এবং সমগ্র বাংলাদেশ',
            serviceAreaEn: 'Nurnagar, Shyamnagar, Satkhira & All Bangladesh',
        },
    },
    {
        key: 'blood_donation_guide',
        titleBn: 'রক্তদান নির্দেশিকা ও নিরাপত্তা তথ্য',
        titleEn: 'Blood Donation Guide & Safety Information',
        bodyBn: 'রক্তদানের পূর্বে পর্যাপ্ত পানি পান করুন ও হালকা পুষ্টিকর খাবার গ্রহণ করুন। খালি পেটে রক্তদান করবেন না। ১৮-৬০ বছর বয়সী সুস্থ ব্যক্তি, ওজন ন্যূনতম ৫০ কেজি, এবং পূর্ববর্তী রক্তদানের পর অন্তত ১২০ দিন অতিবাহিত হলে রক্তদান করা নিরাপদ। রক্তদানের আগে রক্তের গ্রুপ, হিমোগ্লোবিন ও রক্তচাপ পরীক্ষা করা হয় এবং সর্বদা জীবাণুমুক্ত নতুন সুই-সিরিঞ্জ ব্যবহার নিশ্চিত করা উচিত। রক্তদানের পর অন্তত ১৫-২০ মিনিট বিশ্রাম নিন এবং পর্যাপ্ত তরল পান করুন।',
        bodyEn: 'Before donating blood, drink plenty of water and eat a light, nutritious meal—never donate on an empty stomach. Healthy adults aged 18–60 weighing at least 50 kg may donate every 120 days. Always ensure sterile, single-use needles are used at an authorized hospital or blood bank. Rest for 15–20 minutes after donating and stay hydrated.',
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
        bodyBn: 'নুরনগর, শ্যামনগর, সাতক্ষীরা, বাংলাদেশ। জরুরি রক্তের প্রয়োজনে প্ল্যাটফর্মের জরুরি আবেদন ফর্ম ব্যবহার করুন অথবা প্রশাসনিক সমন্বয় কেন্দ্রের মাধ্যমে যোগাযোগ করুন।',
        bodyEn: 'Nurnagar, Shyamnagar, Satkhira, Bangladesh. For urgent blood coordination, please submit a verified blood request or contact the configured coordination desk.',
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
    for (const roleName of [client_1.RoleName.SUPER_ADMIN, client_1.RoleName.ADMIN, client_1.RoleName.DONOR]) {
        await prisma.role.upsert({
            where: { name: roleName },
            update: {},
            create: {
                name: roleName,
                description: `System role: ${roleName}`,
            },
        });
    }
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
    const locSummary = await (0, seed_locations_1.seedLocations)(prisma);
    console.log('Seeded Bangladesh administrative locations:', locSummary);
    const defaultSettings = [
        {
            key: 'default_search_location',
            valueJson: {
                divisionCode: 'DIV-3',
                districtCode: 'DIST-21',
                upazilaCode: locSummary.defaultUpazilaCode,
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
    ];
    for (const setting of defaultSettings) {
        await prisma.systemSetting.upsert({
            where: { key: setting.key },
            update: {},
            create: setting,
        });
    }
    const existingFaqCount = await prisma.faq.count();
    if (existingFaqCount === 0) {
        await prisma.faq.createMany({ data: INITIAL_FAQS });
    }
    for (const content of INITIAL_CONTENTS) {
        await prisma.websiteContent.upsert({
            where: { key: content.key },
            update: {},
            create: content,
        });
    }
    const adminEmail = process.env.SEED_SUPER_ADMIN_EMAIL?.trim();
    const adminPassword = process.env.SEED_SUPER_ADMIN_PASSWORD?.trim();
    const adminName = process.env.SEED_SUPER_ADMIN_NAME?.trim() || 'Super Admin';
    if (adminEmail && adminPassword && !adminPassword.startsWith('CHANGE_ME')) {
        const superAdminRole = await prisma.role.findUniqueOrThrow({
            where: { name: client_1.RoleName.SUPER_ADMIN },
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
    }
    else {
        console.log('Skipped SUPER_ADMIN creation (set SEED_SUPER_ADMIN_EMAIL and a strong SEED_SUPER_ADMIN_PASSWORD to seed initial admin).');
    }
    const isDevDemo = process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO_DATA === 'true';
    if (isDevDemo) {
        console.log('SEED_DEMO_DATA=true in non-production: seeding clearly labeled demo records...');
        const donorRole = await prisma.role.findUniqueOrThrow({ where: { name: client_1.RoleName.DONOR } });
        const khulna = await prisma.location.findUniqueOrThrow({ where: { code: 'DIV-3' } });
        const satkhira = await prisma.location.findUniqueOrThrow({ where: { code: 'DIST-21' } });
        const shyamnagar = await prisma.location.findUniqueOrThrow({ where: { code: 'UPZ-183' } });
        const nurnagar = await prisma.location.findUniqueOrThrow({ where: { code: 'UNI-1650' } });
        const bgOPlus = await prisma.bloodGroup.findUniqueOrThrow({ where: { code: 'O+' } });
        const bgAPlus = await prisma.bloodGroup.findUniqueOrThrow({ where: { code: 'A+' } });
        const bgBPlus = await prisma.bloodGroup.findUniqueOrThrow({ where: { code: 'B+' } });
        const demoDonors = [
            {
                phone: '+8801700000001',
                name: '[DEMO] Md. Tariqul Islam',
                displayName: '[DEMO] Tariqul Islam',
                bloodGroupId: bgOPlus.id,
                gender: client_1.Gender.MALE,
                area: 'Nurnagar Bazar',
                sharePhone: true,
                shareWhatsapp: true,
            },
            {
                phone: '+8801700000002',
                name: '[DEMO] Nusrat Jahan',
                displayName: '[DEMO] Nusrat J.',
                bloodGroupId: bgAPlus.id,
                gender: client_1.Gender.FEMALE,
                area: 'Shyamnagar Sadar',
                sharePhone: false,
                shareWhatsapp: true,
            },
            {
                phone: '+8801700000003',
                name: '[DEMO] Hasan Mahmud',
                displayName: '[DEMO] Hasan Mahmud',
                bloodGroupId: bgBPlus.id,
                gender: client_1.Gender.MALE,
                area: 'Munshiganj',
                sharePhone: true,
                shareWhatsapp: false,
            },
        ];
        for (const d of demoDonors) {
            const existing = await prisma.donor.findUnique({ where: { phoneE164: d.phone } });
            if (!existing) {
                const user = await prisma.appUser.create({
                    data: {
                        phoneE164: d.phone,
                        displayName: d.displayName,
                        preferredLocale: 'bn',
                        userRoles: { create: { roleId: donorRole.id } },
                    },
                });
                await prisma.donor.create({
                    data: {
                        userId: user.id,
                        fullName: d.name,
                        displayName: d.displayName,
                        phoneE164: d.phone,
                        whatsappE164: d.phone,
                        bloodGroupId: d.bloodGroupId,
                        dateOfBirth: new Date('1996-05-15'),
                        gender: d.gender,
                        divisionId: khulna.id,
                        districtId: satkhira.id,
                        upazilaId: shyamnagar.id,
                        unionId: nurnagar.id,
                        localArea: d.area,
                        addressLine: `${d.area}, Shyamnagar, Satkhira`,
                        approvalStatus: client_1.DonorApprovalStatus.APPROVED,
                        availabilityStatus: client_1.DonorAvailabilityStatus.AVAILABLE,
                        reviewedAt: new Date(),
                        consents: {
                            create: {
                                sharePhonePublicly: d.sharePhone,
                                shareWhatsappPublicly: d.shareWhatsapp,
                                allowEmergencyNotifications: true,
                                acceptedTerms: true,
                                isCurrent: true,
                            },
                        },
                        statusHistory: {
                            create: {
                                previousApprovalStatus: client_1.DonorApprovalStatus.PENDING,
                                newApprovalStatus: client_1.DonorApprovalStatus.APPROVED,
                                newAvailabilityStatus: client_1.DonorAvailabilityStatus.AVAILABLE,
                                reason: 'Demo seed approval (development only)',
                            },
                        },
                    },
                });
            }
        }
        const demoReqNum = 'NBB-DEMO-0001';
        const existingReq = await prisma.bloodRequest.findUnique({ where: { requestNumber: demoReqNum } });
        if (!existingReq) {
            await prisma.bloodRequest.create({
                data: {
                    requestNumber: demoReqNum,
                    patientName: '[DEMO] Sample Patient',
                    contactPersonName: '[DEMO] Sample Attendant',
                    contactPhoneE164: '+8801700000099',
                    contactWhatsappE164: '+8801700000099',
                    bloodGroupId: bgOPlus.id,
                    unitsNeeded: 2,
                    hospitalName: '[DEMO] Shyamnagar Upazila Health Complex',
                    divisionId: khulna.id,
                    districtId: satkhira.id,
                    upazilaId: shyamnagar.id,
                    unionId: nurnagar.id,
                    requiredAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
                    expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
                    urgencyLevel: client_1.UrgencyLevel.URGENT,
                    description: '[DEMO RECORD] Development preview only.',
                    publicationConsent: true,
                    contactSharingConsent: true,
                    status: client_1.BloodRequestStatus.PUBLISHED,
                    verifiedAt: new Date(),
                    publishedAt: new Date(),
                    statusHistory: {
                        create: {
                            previousStatus: client_1.BloodRequestStatus.PENDING,
                            newStatus: client_1.BloodRequestStatus.PUBLISHED,
                            reason: 'Demo seed publication (development only)',
                        },
                    },
                },
            });
        }
        await prisma.campaign.upsert({
            where: { slug: 'demo-nurnagar-awareness-camp' },
            update: {},
            create: {
                slug: 'demo-nurnagar-awareness-camp',
                titleBn: '[ডেমো] নুরনগর স্বেচ্ছায় রক্তদান ও সচেতনতা ক্যাম্প',
                titleEn: '[DEMO] Nurnagar Voluntary Blood Donation & Awareness Camp',
                summaryBn: 'উন্নয়ন পরিবেশের জন্য নমুনা ক্যাম্পেইন তথ্য।',
                summaryEn: 'Sample campaign entry for development environment only.',
                descriptionBn: 'এটি শুধুমাত্র ডেভেলপমেন্ট পরিবেশের জন্য একটি নমুনা ক্যাম্পেইন।',
                descriptionEn: 'This is a sample campaign record for development testing only.',
                locationTextBn: 'নুরনগর, শ্যামনগর, সাতক্ষীরা',
                locationTextEn: 'Nurnagar, Shyamnagar, Satkhira',
                upazilaId: shyamnagar.id,
                startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 6 * 3600 * 1000),
                status: client_1.CampaignStatus.UPCOMING,
                isPublished: true,
            },
        });
    }
    console.log('Seed completed successfully.');
}
main()
    .catch((e) => {
    console.error('Seed failed:', e);
    process.exitCode = 1;
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map