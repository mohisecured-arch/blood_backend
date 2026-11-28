import {
  BloodRequestStatus,
  CampaignStatus,
  DonorApprovalStatus,
  DonorAvailabilityStatus,
  Gender,
  NotificationChannel,
  NotificationStatus,
  PrismaClient,
  RoleName,
  UrgencyLevel,
} from '@prisma/client';

const prisma = new PrismaClient();

const FIRST_NAMES_M = [
  'Tariqul Islam',
  'Hasan Mahmud',
  'Mehedi Hasan',
  'Sajidul Haque',
  'Rafiqul Alam',
  'Kamrul Hasan',
  'Tanvir Ahmed',
  'Ashraful Islam',
  'Mizanur Rahman',
  'Shafiqul Islam',
  'Imran Hossain',
  'Naimul Islam',
  'Faisal Karim',
  'Jahidul Islam',
  'Mahfuzur Rahman',
  'Shahin Alam',
  'Sohel Rana',
  'Ariful Islam',
  'Rashedul Karim',
  'Habibur Rahman',
];

const FIRST_NAMES_F = [
  'Nusrat Jahan',
  'Fatema Khatun',
  'Sadia Afrin',
  'Tasnim Akter',
  'Farzana Yasmin',
  'Mim Akter',
  'Sumaiya Sultana',
  'Sharmin Akter',
  'Tanjina Rahman',
  'Rubaiya Islam',
];

const HOSPITALS_SATKHIRA = [
  'Shyamnagar Upazila Health Complex',
  'Satkhira Medical College Hospital',
  'Satkhira Sadar Hospital',
  'Nurnagar Community Clinic Desk',
  'Kaliganj Upazila Health Complex',
  'Tala Upazila Health Complex',
];

const HOSPITALS_NATIONAL = [
  'Khulna Medical College Hospital',
  'Dhaka Medical College Hospital',
  'Chattogram Medical College Hospital',
  'Rajshahi Medical College Hospital',
  'Sylhet MAG Osmani Medical College Hospital',
  'Sher-e-Bangla Medical College, Barishal',
  'Rangpur Medical College Hospital',
  'Mymensingh Medical College Hospital',
];

const SHOWCASE_CAMPAIGN_SLUGS = [
  'demo-nurnagar-winter-blood-camp-2026',
  'demo-shyamnagar-coastal-youth-drive',
  'demo-satkhira-college-awareness-seminar',
  'demo-gabura-island-health-outreach',
  'demo-khulna-divisional-thalassemia-drive',
  'demo-kaikhali-coastal-maternal-campaign',
  'nurnagar-winter-blood-camp-2026',
  'shyamnagar-coastal-youth-drive',
  'satkhira-college-awareness-seminar',
  'gabura-island-health-outreach',
  'khulna-divisional-thalassemia-drive',
  'kaikhali-coastal-maternal-campaign',
];

async function cleanDemoData(): Promise<void> {
  console.log('Cleaning seeded showcase records...');

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { correlationId: { startsWith: 'demo-' } },
        { correlationId: { startsWith: 'showcase-' } },
      ],
    },
  });

  await prisma.notification.deleteMany({
    where: {
      OR: [
        { recipientDonor: { phoneE164: { startsWith: '+880170000' } } },
        { recipientDonor: { fullName: { startsWith: '[DEMO]' } } },
        { titleEn: { startsWith: '[DEMO]' } },
      ],
    },
  });

  await prisma.donation.deleteMany({
    where: {
      OR: [
        { donor: { phoneE164: { startsWith: '+880170000' } } },
        { donor: { fullName: { startsWith: '[DEMO]' } } },
        { hospitalName: { startsWith: '[DEMO]' } },
      ],
    },
  });

  await prisma.bloodRequest.deleteMany({
    where: {
      OR: [
        { requestNumber: { startsWith: 'NBB-DEMO-' } },
        { requestNumber: { startsWith: 'NBB-202611-' } },
      ],
    },
  });

  await prisma.campaign.deleteMany({
    where: { slug: { in: SHOWCASE_CAMPAIGN_SLUGS } },
  });

  const demoDonors = await prisma.donor.findMany({
    where: {
      OR: [
        { phoneE164: { startsWith: '+880170000' } },
        { fullName: { startsWith: '[DEMO]' } },
      ],
    },
    select: { id: true, userId: true },
  });
  const demoUserIds = demoDonors.map((d) => d.userId);

  if (demoDonors.length > 0) {
    await prisma.donor.deleteMany({
      where: { id: { in: demoDonors.map((d) => d.id) } },
    });
    await prisma.appUser.deleteMany({
      where: { id: { in: demoUserIds } },
    });
  }

  console.log(`Removed ${demoDonors.length} seeded donor records and related entries.`);
}

async function seedDemoShowcase(): Promise<void> {
  if (process.argv.includes('--clean')) {
    await cleanDemoData();
    return;
  }

  console.log('Seeding comprehensive [DEMO] showcase dataset...');
  await cleanDemoData();

  const donorRole = await prisma.role.findUniqueOrThrow({
    where: { name: RoleName.DONOR },
  });

  const bloodGroups = await prisma.bloodGroup.findMany({
    orderBy: { sortOrder: 'asc' },
  });
  if (bloodGroups.length === 0) {
    throw new Error('Blood groups missing. Run `npm run prisma:seed` first.');
  }

  // Load Satkhira/Shyamnagar + nationwide upazilas & unions
  const satkhiraDistrict = await prisma.location.findUniqueOrThrow({
    where: { code: 'DIST-21' },
  });
  const shyamnagarUpazila = await prisma.location.findUniqueOrThrow({
    where: { code: 'UPZ-183' },
  });
  const shyamnagarUnions = await prisma.location.findMany({
    where: { parentId: shyamnagarUpazila.id, type: 'UNION' },
    orderBy: { nameEn: 'asc' },
  });

  const satkhiraUpazilas = await prisma.location.findMany({
    where: { parentId: satkhiraDistrict.id, type: 'UPAZILA' },
    orderBy: { nameEn: 'asc' },
  });

  const allDivisions = await prisma.location.findMany({
    where: { type: 'DIVISION' },
    include: {
      children: {
        where: { type: 'DISTRICT' },
        take: 3,
        include: {
          children: {
            where: { type: 'UPAZILA' },
            take: 3,
          },
        },
      },
    },
  });

  const nationalSpots: Array<{
    divisionId: string;
    districtId: string;
    upazilaId: string;
    unionId: string | null;
    areaLabel: string;
  }> = [];

  // 1. Heavily populate Shyamnagar (all unions, with Nurnagar featured)
  for (const union of shyamnagarUnions) {
    nationalSpots.push({
      divisionId: satkhiraDistrict.parentId!,
      districtId: satkhiraDistrict.id,
      upazilaId: shyamnagarUpazila.id,
      unionId: union.id,
      areaLabel: `${union.nameEn}, Shyamnagar`,
    });
  }

  // 2. All Satkhira upazilas
  for (const upz of satkhiraUpazilas) {
    nationalSpots.push({
      divisionId: satkhiraDistrict.parentId!,
      districtId: satkhiraDistrict.id,
      upazilaId: upz.id,
      unionId: null,
      areaLabel: `${upz.nameEn}, Satkhira`,
    });
  }

  // 3. Nationwide spots across all 8 divisions
  const nationwideOnly: typeof nationalSpots = [];
  for (const div of allDivisions) {
    for (const dist of div.children) {
      for (const upz of dist.children) {
        nationwideOnly.push({
          divisionId: div.id,
          districtId: dist.id,
          upazilaId: upz.id,
          unionId: null,
          areaLabel: `${upz.nameEn}, ${dist.nameEn}`,
        });
      }
    }
  }

  const TOTAL_DONORS = 320;
  const createdDonors: Array<{
    id: string;
    userId: string;
    bloodGroupId: string;
    upazilaId: string;
    approvalStatus: DonorApprovalStatus;
  }> = [];

  for (let i = 0; i < TOTAL_DONORS; i++) {
    const lastNameTags = ['Karim', 'Hossain', 'Ahmed', 'Rahman', 'Molla', 'Sardar', 'Biswas', 'Sheikh', 'Miah', 'Ali'];
    const isFemale = i % 4 === 3;
    const baseName = isFemale
      ? FIRST_NAMES_F[i % FIRST_NAMES_F.length]
      : FIRST_NAMES_M[i % FIRST_NAMES_M.length];
    const fullName = `${baseName} ${lastNameTags[i % lastNameTags.length]}`;
    const displayName = baseName;
    const phoneE164 = `+880170000${String(1001 + i)}`;

    // Ensure every blood group (including negatives) is richly represented in Shyamnagar & nationwide
    const bgWeights = [0, 0, 2, 2, 4, 4, 4, 6, 1, 3, 5, 7];
    const bg =
      i < 160
        ? bloodGroups[i % bloodGroups.length]
        : bloodGroups[bgWeights[i % bgWeights.length] % bloodGroups.length];

    // First 160 in Shyamnagar (20 per blood group), next 60 across Satkhira, remaining 100 across all 8 divisions
    let spot;
    if (i < 160) {
      spot = nationalSpots[i % shyamnagarUnions.length];
    } else if (i < 220) {
      spot = nationalSpots[shyamnagarUnions.length + (i % satkhiraUpazilas.length)];
    } else {
      spot = nationwideOnly[i % nationwideOnly.length];
    }

    // Approval status mix: 260 APPROVED, 35 PENDING, 15 SUSPENDED, 10 REJECTED
    let approvalStatus: DonorApprovalStatus = DonorApprovalStatus.APPROVED;
    if (i >= 260 && i < 295) approvalStatus = DonorApprovalStatus.PENDING;
    else if (i >= 295 && i < 310) approvalStatus = DonorApprovalStatus.SUSPENDED;
    else if (i >= 310) approvalStatus = DonorApprovalStatus.REJECTED;

    const availabilityStatus =
      i % 7 === 0
        ? DonorAvailabilityStatus.UNAVAILABLE
        : DonorAvailabilityStatus.AVAILABLE;

    const daysAgo = i % 3 === 0 ? 45 + (i % 60) : 135 + (i % 240);
    const lastDonationDate =
      i % 5 === 0 ? null : new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
    const totalDonationsCount = lastDonationDate ? 1 + (i % 8) : 0;

    const sharePhonePublicly = i % 5 !== 0; // 80% phone consented
    const shareWhatsappPublicly = i % 4 !== 0; // 75% whatsapp consented
    const malePhotos = [
      '/images/donors/donor-m1.jpg',
      '/images/donors/donor-m2.jpg',
      '/images/donors/donor-m3.jpg',
      '/images/donors/donor-m4.jpg',
    ];
    const femalePhotos = [
      '/images/donors/donor-f1.jpg',
      '/images/donors/donor-f2.jpg',
    ];
    const photoUrl = isFemale
      ? femalePhotos[i % femalePhotos.length]
      : malePhotos[i % malePhotos.length];

    const user = await prisma.appUser.create({
      data: {
        phoneE164,
        displayName,
        photoUrl,
        preferredLocale: 'bn',
        isActive: true,
        userRoles: { create: { roleId: donorRole.id } },
      },
    });

    const donor = await prisma.donor.create({
      data: {
        userId: user.id,
        fullName,
        displayName,
        photoUrl,
        phoneE164,
        whatsappE164: i % 3 === 0 ? null : phoneE164,
        bloodGroupId: bg.id,
        dateOfBirth: new Date(1988 + (i % 16), i % 12, 1 + (i % 27)),
        gender: isFemale ? Gender.FEMALE : Gender.MALE,
        divisionId: spot.divisionId,
        districtId: spot.districtId,
        upazilaId: spot.upazilaId,
        unionId: spot.unionId,
        localArea: spot.areaLabel,
        addressLine: `Ward ${(i % 9) + 1}, ${spot.areaLabel}`,
        lastDonationDate,
        approvalStatus,
        availabilityStatus,
        totalDonationsCount,
        reviewedAt:
          approvalStatus === DonorApprovalStatus.PENDING ? null : new Date(),
        rejectionReason:
          approvalStatus === DonorApprovalStatus.REJECTED
            ? 'Incomplete address verification details'
            : approvalStatus === DonorApprovalStatus.SUSPENDED
              ? 'Temporarily inactive upon verification follow-up'
              : null,
        consents: {
          create: {
            sharePhonePublicly,
            shareWhatsappPublicly,
            allowEmergencyNotifications: true,
            acceptedTerms: true,
            isCurrent: true,
          },
        },
        statusHistory: {
          create: {
            previousApprovalStatus: DonorApprovalStatus.PENDING,
            newApprovalStatus: approvalStatus,
            newAvailabilityStatus: availabilityStatus,
            reason:
              approvalStatus === DonorApprovalStatus.APPROVED
                ? 'Verified by regional coordinator'
                : 'Initial registration verification check',
          },
        },
      },
    });

    createdDonors.push({
      id: donor.id,
      userId: user.id,
      bloodGroupId: bg.id,
      upazilaId: spot.upazilaId,
      approvalStatus,
    });
  }

  console.log(`Created ${createdDonors.length} donors.`);

  // Seed 48 [DEMO] Blood Requests (24 PUBLISHED across all 8 blood groups, 12 PENDING, 8 FULFILLED, 4 EXPIRED)
  const TOTAL_REQUESTS = 48;
  const createdRequestIds: string[] = [];

  for (let r = 0; r < TOTAL_REQUESTS; r++) {
    const bg = bloodGroups[r % bloodGroups.length];
    const isSatkhira = r < 28;
    const spot = isSatkhira
      ? nationalSpots[r % satkhiraUpazilas.length]
      : nationwideOnly[r % nationwideOnly.length];

    let status: BloodRequestStatus = BloodRequestStatus.PUBLISHED;
    if (r >= 24 && r < 36) status = BloodRequestStatus.PENDING;
    else if (r >= 36 && r < 44) status = BloodRequestStatus.FULFILLED;
    else if (r >= 44) status = BloodRequestStatus.EXPIRED;

    const urgency =
      r % 3 === 0
        ? UrgencyLevel.CRITICAL
        : r % 3 === 1
          ? UrgencyLevel.URGENT
          : UrgencyLevel.STANDARD;

    const requiredAt =
      status === BloodRequestStatus.EXPIRED
        ? new Date(Date.now() - 96 * 3600 * 1000)
        : new Date(Date.now() + (4 + r * 3) * 3600 * 1000);
    const expiresAt =
      status === BloodRequestStatus.EXPIRED
        ? new Date(Date.now() - 24 * 3600 * 1000)
        : new Date(requiredAt.getTime() + 72 * 3600 * 1000);

    const hospital = isSatkhira
      ? HOSPITALS_SATKHIRA[r % HOSPITALS_SATKHIRA.length]
      : HOSPITALS_NATIONAL[r % HOSPITALS_NATIONAL.length];

    const req = await prisma.bloodRequest.create({
      data: {
        requestNumber: `NBB-202611-${String(1001 + r)}`,
        patientName: `${FIRST_NAMES_M[r % FIRST_NAMES_M.length]}`,
        contactPersonName: `${FIRST_NAMES_M[(r + 5) % FIRST_NAMES_M.length]}`,
        contactPhoneE164: `+880170000${String(9001 + r)}`,
        contactWhatsappE164: `+880170000${String(9001 + r)}`,
        bloodGroupId: bg.id,
        unitsNeeded: 1 + (r % 3),
        hospitalName: hospital,
        divisionId: spot.divisionId,
        districtId: spot.districtId,
        upazilaId: spot.upazilaId,
        unionId: spot.unionId,
        addressDetails: `Ward ${(r % 5) + 1}, ${hospital}`,
        requiredAt,
        expiresAt,
        urgencyLevel: urgency,
        description: `Urgent ${bg.code} blood (${1 + (r % 3)} unit/s) needed for patient care at ${hospital}.`,
        publicationConsent: true,
        contactSharingConsent: true,
        status,
        verifiedAt: status === BloodRequestStatus.PENDING ? null : new Date(),
        publishedAt:
          status === BloodRequestStatus.PUBLISHED ||
          status === BloodRequestStatus.FULFILLED
            ? new Date()
            : null,
        fulfilledAt: status === BloodRequestStatus.FULFILLED ? new Date() : null,
        statusHistory: {
          create: {
            previousStatus: BloodRequestStatus.PENDING,
            newStatus: status,
            reason:
              status === BloodRequestStatus.PUBLISHED
                ? 'Verified and published by admin desk'
                : `Request marked ${status}`,
          },
        },
      },
    });
    createdRequestIds.push(req.id);
  }

  console.log(`Created ${createdRequestIds.length} blood requests.`);

  // Seed 160 Verified Donations
  const approvedDonors = createdDonors.filter(
    (d) => d.approvalStatus === DonorApprovalStatus.APPROVED,
  );
  const donationRows = [];
  for (let k = 0; k < 160; k++) {
    const donor = approvedDonors[k % approvedDonors.length];
    donationRows.push({
      donorId: donor.id,
      bloodRequestId: k < 16 ? createdRequestIds[36 + (k % 8)] : null,
      bloodGroupId: donor.bloodGroupId,
      locationUpazilaId: donor.upazilaId,
      hospitalName:
        k % 2 === 0
          ? HOSPITALS_SATKHIRA[k % HOSPITALS_SATKHIRA.length]
          : HOSPITALS_NATIONAL[k % HOSPITALS_NATIONAL.length],
      donationDate: new Date(Date.now() - (5 + k * 2) * 24 * 60 * 60 * 1000),
      units: 1,
      notes: 'Verified voluntary blood donation record',
      verified: true,
    });
  }
  await prisma.donation.createMany({ data: donationRows });
  console.log(`Created ${donationRows.length} verified donations.`);

  // Seed 6 Campaigns with real clinical/community photography
  const demoCampaigns = [
    {
      slug: 'nurnagar-winter-blood-camp-2026',
      titleBn: 'নুরনগর স্বেচ্ছায় রক্তদান ও গ্রুপিং ক্যাম্প',
      titleEn: 'Nurnagar Voluntary Blood Donation & Grouping Camp',
      summaryBn: 'নুরনগর বাজার প্রাঙ্গণে দিনব্যাপী বিনামূল্যে রক্তের গ্রুপ নির্ণয় ও রক্তদান উৎসব।',
      summaryEn: 'Full-day free blood grouping and voluntary blood donation drive at Nurnagar Bazar.',
      descriptionBn:
        'শ্যামনগর উপজেলার নুরনগর ইউনিয়নের তরুণ ও সাধারণ মানুষের মাঝে রক্তদান সচেতনতা বৃদ্ধি এবং জরুরি দাতার তালিকা সমৃদ্ধ করতে এই ক্যাম্পের আয়োজন করা হয়েছে।',
      descriptionEn:
        'Community outreach camp in Nurnagar Union, Shyamnagar to raise voluntary donation awareness and verify local donors.',
      locationTextBn: 'নুরনগর বাজার, শ্যামনগর, সাতক্ষীরা',
      locationTextEn: 'Nurnagar Bazar, Shyamnagar, Satkhira',
      upazilaId: shyamnagarUpazila.id,
      startsAt: new Date(Date.now() + 5 * 24 * 3600 * 1000),
      endsAt: new Date(Date.now() + 5 * 24 * 3600 * 1000 + 7 * 3600 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/images/campaign-rural-camp.jpg',
    },
    {
      slug: 'shyamnagar-coastal-youth-drive',
      titleBn: 'শ্যামনগর উপকূলীয় যুব রক্তদান অভিযান',
      titleEn: 'Shyamnagar Coastal Youth Blood Drive',
      summaryBn: 'মুন্সিগঞ্জ ও বুড়িগোয়ালিনী এলাকার থ্যালাসেমিয়া রোগীদের সহায়তায় বিশেষ ক্যাম্পেইন।',
      summaryEn: 'Special donor mobilization drive supporting Thalassemia patients in Munshiganj & Burigoalini.',
      descriptionBn:
        'থ্যালাসেমিয়া ও প্রসূতি মায়েদের জরুরি রক্তের চাহিদা পূরণে শ্যামনগর সরকারি হাসপাতাল প্রাঙ্গণে রক্তদাতা নিবন্ধন ক্যাম্প।',
      descriptionEn:
        'Donor registration and blood collection camp at Shyamnagar Health Complex supporting maternal care and Thalassemia patients.',
      locationTextBn: 'শ্যামনগর সদর ও মুন্সিগঞ্জ, সাতক্ষীরা',
      locationTextEn: 'Shyamnagar Sadar & Munshiganj, Satkhira',
      upazilaId: shyamnagarUpazila.id,
      startsAt: new Date(Date.now() - 2 * 3600 * 1000),
      endsAt: new Date(Date.now() + 6 * 3600 * 1000),
      status: CampaignStatus.ONGOING,
      imageUrl: '/images/donor-community.jpg',
    },
    {
      slug: 'satkhira-college-awareness-seminar',
      titleBn: 'সাতক্ষীরা কলেজ পর্যায়ে রক্তদান সচেতনতা সেমিনার',
      titleEn: 'Satkhira District College Blood Awareness Seminar',
      summaryBn: 'নবীন শিক্ষার্থীদের স্বেচ্ছাসেবী রক্তদাতা হিসেবে গড়ে তোলার কর্মশালা।',
      summaryEn: 'Workshop mobilizing college youth across Satkhira to join voluntary blood donation.',
      descriptionBn:
        'সাতক্ষীরা জেলার সাতটি উপজেলার স্বেচ্ছাসেবকদের সমন্বয়ে নিরাপদ রক্তদান বিষয়ক সেমিনার ও নতুন দাতা নিবন্ধন।',
      descriptionEn:
        'Safe blood donation seminar and donor onboarding coordinated across all 7 upazilas of Satkhira.',
      locationTextBn: 'সাতক্ষীরা সদর, সাতক্ষীরা',
      locationTextEn: 'Satkhira Sadar, Satkhira',
      upazilaId: satkhiraUpazilas[0]?.id ?? shyamnagarUpazila.id,
      startsAt: new Date(Date.now() + 14 * 24 * 3600 * 1000),
      endsAt: new Date(Date.now() + 14 * 24 * 3600 * 1000 + 5 * 3600 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/images/guide-safe-blood.jpg',
    },
    {
      slug: 'gabura-island-health-outreach',
      titleBn: 'গাবুরা দ্বীপ ইউনিয়ন স্বাস্থ্য ও রক্তের গ্রুপ নির্ণয় ক্যাম্প',
      titleEn: 'Gabura Island Union Blood Grouping Outreach',
      summaryBn: 'উপকূলীয় দ্বীপাঞ্চলের মানুষের জন্য বিনামূল্যে ব্লাড গ্রুপিং কর্মসূচি।',
      summaryEn: 'Free blood group screening for coastal island residents in Gabura, Shyamnagar.',
      descriptionBn:
        'দুর্গম গাবুরা ইউনিয়নে প্রসূতি মা ও জরুরি রোগীদের দ্রুত দাতা খুঁজে দিতে স্থানীয় ব্লাড গ্রুপ ডেটাবেজ গঠন।',
      descriptionEn:
        'Building a verified local donor directory for remote coastal residents in Gabura Union.',
      locationTextBn: 'গাবুরা ইউনিয়ন, শ্যামনগর, সাতক্ষীরা',
      locationTextEn: 'Gabura Union, Shyamnagar, Satkhira',
      upazilaId: shyamnagarUpazila.id,
      startsAt: new Date(Date.now() - 18 * 24 * 3600 * 1000),
      endsAt: new Date(Date.now() - 18 * 24 * 3600 * 1000 + 6 * 3600 * 1000),
      status: CampaignStatus.COMPLETED,
      imageUrl: '/images/campaign-blood-logistics.jpg',
    },
    {
      slug: 'khulna-divisional-thalassemia-drive',
      titleBn: 'খুলনা বিভাগীয় থ্যালাসেমিয়া সহায়তা রক্তদান দিবস',
      titleEn: 'Khulna Divisional Thalassemia Support Blood Drive',
      summaryBn: 'বিভাগীয় পর্যায়ে নিয়মিত প্লাটিলেট ও হোল ব্লাড দাতা সমন্বয় উদ্যোগ।',
      summaryEn: 'Divisional coordination camp supporting pediatric Thalassemia care.',
      descriptionBn:
        'খুলনা মেডিকেল কলেজ ও সাতক্ষীরার স্বেচ্ছাসেবী সংগঠনের যৌথ অংশগ্রহণে রক্তদান ও রোগী সহায়তা ক্যাম্প।',
      descriptionEn:
        'Collaborative blood collection initiative across Khulna and Satkhira voluntary networks.',
      locationTextBn: 'সোনাডাঙ্গা, খুলনা',
      locationTextEn: 'Sonadanga, Khulna',
      upazilaId: nationwideOnly[0]?.upazilaId ?? shyamnagarUpazila.id,
      startsAt: new Date(Date.now() + 21 * 24 * 3600 * 1000),
      endsAt: new Date(Date.now() + 21 * 24 * 3600 * 1000 + 6 * 3600 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/images/hero-donation.jpg',
    },
    {
      slug: 'kaikhali-coastal-maternal-campaign',
      titleBn: 'কৈখালী ও রমজাননগর নিরাপদ মাতৃত্ব রক্তদান কর্মসূচি',
      titleEn: 'Kaikhali & Ramjannagar Safe Maternal Blood Drive',
      summaryBn: 'উপকূলীয় সীমান্ত এলাকার প্রসূতি মায়েদের জরুরি রক্ত সহায়তা নিশ্চিতকরণ।',
      summaryEn: 'Rapid donor readiness campaign for maternal emergencies near Kaikhali.',
      descriptionBn:
        'কৈখালী ও রমজাননগর ইউনিয়নের নিবন্ধিত স্বেচ্ছাসেবীদের নিয়ে নিরাপদ রক্ত সংগ্রহ ও জরুরি ডিসপ্যাচ মহড়া।',
      descriptionEn:
        'Emergency blood dispatch readiness and voluntary donation drive for coastal unions.',
      locationTextBn: 'কৈখালী বাজার, শ্যামনগর, সাতক্ষীরা',
      locationTextEn: 'Kaikhali Bazar, Shyamnagar, Satkhira',
      upazilaId: shyamnagarUpazila.id,
      startsAt: new Date(Date.now() - 9 * 24 * 3600 * 1000),
      endsAt: new Date(Date.now() - 9 * 24 * 3600 * 1000 + 5 * 3600 * 1000),
      status: CampaignStatus.COMPLETED,
      imageUrl: '/images/campaign-rural-camp.jpg',
    },
  ];

  for (const camp of demoCampaigns) {
    await prisma.campaign.upsert({
      where: { slug: camp.slug },
      update: { ...camp, isPublished: true },
      create: { ...camp, isPublished: true },
    });
  }

  // Seed sample in-app notifications for first 20 donors
  for (const d of approvedDonors.slice(0, 20)) {
    await prisma.notification.create({
      data: {
        recipientUserId: d.userId,
        recipientDonorId: d.id,
        channel: NotificationChannel.IN_APP,
        templateKey: 'DONOR_APPROVED',
        locale: 'bn',
        titleBn: 'আপনার রক্তদাতা প্রোফাইল অনুমোদিত হয়েছে',
        titleEn: 'Your donor profile is approved',
        messageBn: 'নুরনগর ব্লাড ব্যাংকে আপনার স্বেচ্ছাসেবী রক্তদাতা প্রোফাইল সক্রিয় রয়েছে।',
        messageEn: 'Your voluntary blood donor profile is active on Nurnagar Blood Bank.',
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });
  }

  // Seed 24 Audit Log entries for Admin Audit Logs screen
  const adminUser = await prisma.appUser.findFirst({
    where: { userRoles: { some: { role: { name: RoleName.SUPER_ADMIN } } } },
    select: { id: true },
  });
  const auditActions = [
    { action: 'DONOR_APPROVED', entityType: 'Donor' },
    { action: 'BLOOD_REQUEST_PUBLISHED', entityType: 'BloodRequest' },
    { action: 'DONATION_RECORDED', entityType: 'Donation' },
    { action: 'CAMPAIGN_CREATED', entityType: 'Campaign' },
  ];
  await prisma.auditLog.createMany({
    data: Array.from({ length: 24 }, (_, idx) => {
      const act = auditActions[idx % auditActions.length];
      return {
        actorUserId: adminUser?.id ?? null,
        actorRole: 'SUPER_ADMIN',
        action: act.action,
        entityType: act.entityType,
        entityId:
          act.entityType === 'Donor'
            ? approvedDonors[idx % approvedDonors.length]?.id ?? null
            : createdRequestIds[idx % createdRequestIds.length] ?? null,
        newData: { verified: true, sequence: idx + 1 },
        ipAddress: '103.145.0.10',
        userAgent: 'NurnagarBloodBank-AdminPortal/1.0',
        correlationId: `showcase-audit-${String(idx + 1).padStart(3, '0')}`,
        createdAt: new Date(Date.now() - idx * 3600 * 1000),
      };
    }),
  });
  console.log('Created 24 admin audit logs.');

  // Add 5 more helpful FAQs if fewer than 8 exist
  const faqCount = await prisma.faq.count();
  if (faqCount < 8) {
    await prisma.faq.createMany({
      data: [
        {
          questionBn: 'নারীরা কি নিরাপদে রক্তদান করতে পারেন?',
          questionEn: 'Can women safely donate blood?',
          answerBn:
            'হ্যাঁ, ১৮-৬০ বছর বয়সী সুস্থ নারী (ওজন ন্যূনতম ৫০ কেজি ও স্বাভাবিক হিমোগ্লোবিন) নিরাপদে রক্তদান করতে পারেন। তবে গর্ভাবস্থা বা সন্তান জন্মদানের পর নির্দিষ্ট বিরতি মেনে চলা প্রয়োজন।',
          answerEn:
            'Yes, healthy women aged 18–60 weighing at least 50 kg with normal hemoglobin can safely donate, except during pregnancy or early postpartum recovery.',
          category: 'eligibility',
          sortOrder: 6,
        },
        {
          questionBn: 'জরুরি মুহূর্তে শ্যামনগরের কোন কোন ইউনিয়নে রক্তদাতা পাওয়া যাবে?',
          questionEn: 'Which unions in Shyamnagar are covered?',
          answerBn:
            'নুরনগর, শ্যামনগর সদর, মুন্সিগঞ্জ, বুড়িগোয়ালিনী, আটুলিয়া, গাবুরা, ঈশ্বরীপুর, কাশিমাড়ী, কৈখালী, পদ্মপুকুর, রমজাননগর ও ভুরুলিয়া—শ্যামনগরের সকল ইউনিয়নসহ সমগ্র বাংলাদেশ কভার করা হয়েছে।',
          answerEn:
            'All 12 unions of Shyamnagar (including Nurnagar, Munshiganj, Burigoalini, Gabura, Kashimari, and more) as well as all 64 districts of Bangladesh are supported.',
          category: 'coverage',
          sortOrder: 7,
        },
        {
          questionBn: 'আমি কি সাময়িকভাবে আমার প্রোফাইল "অপ্রস্তুত" রাখতে পারি?',
          questionEn: 'Can I temporarily mark myself as unavailable?',
          answerBn:
            'হ্যাঁ। ডোনার পোর্টালে মোবাইল OTP দিয়ে লগইন করে যেকোনো সময় আপনার প্রস্তুতি অবস্থা "রক্তদানে প্রস্তুত" বা "সাময়িকভাবে অপ্রস্তুত" হিসেবে পরিবর্তন করতে পারবেন।',
          answerEn:
            'Yes. Log in to the Donor Portal using mobile OTP anytime to toggle your status between Available and Unavailable.',
          category: 'portal',
          sortOrder: 8,
        },
      ],
    });
  }

  console.log('Client showcase [DEMO] dataset seeded successfully!');
}

seedDemoShowcase()
  .catch((err) => {
    console.error('Demo showcase seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
