import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  CampaignStatus,
  DonorApprovalStatus,
  DonorAssignmentStatus,
  DonorAvailabilityStatus,
  Gender,
  LocationType,
  NotificationChannel,
  NotificationStatus,
  PrismaClient,
  RoleName,
  UrgencyLevel,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';

interface SeedDonorSpec {
  phone: string;
  email: string;
  fullName: string;
  displayName: string;
  bloodGroup: string;
  gender: Gender;
  photoUrl: string | null;
  upazilaSlug: string;
  districtFallbackSlug?: string;
  localArea: string;
  addressLine: string;
  dob: string;
  approvalStatus: DonorApprovalStatus;
  availabilityStatus: DonorAvailabilityStatus;
  availabilityMode: 'ALWAYS' | 'WEEKDAYS' | 'DATES';
  availableWeekdays?: string[];
  availableDates?: string[];
  availableFromDate?: Date | null;
  availableToDate?: Date | null;
  availabilityNote?: string;
  lastDonationDaysAgo?: number;
  totalDonationsCount: number;
  sharePhonePublicly: boolean;
  shareWhatsappPublicly: boolean;
}

const DONOR_SPECS: SeedDonorSpec[] = [
  // Primary Demo Donor (Shyamnagar, O+, Approved, Available, Complete History + Active Assignments)
  {
    phone: '+8801711000101',
    email: 'tariqul@nurnagarbloodbank.org',
    fullName: 'Md. Tariqul Islam',
    displayName: 'Tariqul Islam',
    bloodGroup: 'O+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m1.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'নুরনগর বাজার (Nurnagar Bazar)',
    addressLine: 'নুরনগর কলেজ রোড, শ্যামনগর, সাতক্ষীরা',
    dob: '1996-04-12',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    availabilityNote: 'জরুরি মুহূর্তে শ্যামনগর ও সাতক্ষীরায় ২৪ ঘণ্টা প্রস্তুত',
    lastDonationDaysAgo: 155,
    totalDonationsCount: 5,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000102',
    email: 'nusrat@nurnagarbloodbank.org',
    fullName: 'Nusrat Jahan Mim',
    displayName: 'Nusrat Jahan',
    bloodGroup: 'A+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f1.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'নকিপুর (Nakipur)',
    addressLine: 'নকিপুর সরকারি পাইলট স্কুল এলাকা, শ্যামনগর',
    dob: '1998-08-22',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'WEEKDAYS',
    availableWeekdays: ['FRI', 'SAT', 'MON'],
    availabilityNote: 'শুক্র, শনি ও সোমবার সকাল ৯টা থেকে সন্ধ্যা পর্যন্ত',
    lastDonationDaysAgo: 190,
    totalDonationsCount: 3,
    sharePhonePublicly: false,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000103',
    email: 'rakibul@nurnagarbloodbank.org',
    fullName: 'Md. Rakibul Hasan',
    displayName: 'Rakibul Hasan',
    bloodGroup: 'A+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m2.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'ভেটখালী (Vetkhali)',
    addressLine: 'ভেটখালী বাসস্ট্যান্ড সংলগ্ন, শ্যামনগর, সাতক্ষীরা',
    dob: '1995-02-17',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 140,
    totalDonationsCount: 4,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000104',
    email: 'farhana@nurnagarbloodbank.org',
    fullName: 'Farhana Yasmin',
    displayName: 'Farhana Yasmin',
    bloodGroup: 'B+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f2.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'মুন্সিগঞ্জ (Munshiganj)',
    addressLine: 'মুন্সিগঞ্জ বাসস্ট্যান্ড, শ্যামনগর, সাতক্ষীরা',
    dob: '1999-11-05',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 210,
    totalDonationsCount: 2,
    sharePhonePublicly: true,
    shareWhatsappPublicly: false,
  },
  {
    phone: '+8801711000105',
    email: 'shafiqul@nurnagarbloodbank.org',
    fullName: 'Shafiqul Alam',
    displayName: 'Shafiqul Alam',
    bloodGroup: 'O+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m3.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'বুড়িগোয়ালিনী (Burigoalini)',
    addressLine: 'বুড়িগোয়ালিনী বাজার, শ্যামনগর, সাতক্ষীরা',
    dob: '1991-06-19',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 130,
    totalDonationsCount: 7,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000106',
    email: 'mahmudul@nurnagarbloodbank.org',
    fullName: 'Mahmudul Kabir',
    displayName: 'Mahmudul Kabir',
    bloodGroup: 'AB+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m4.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'ঈশ্বরীপুর (Ishwaripur)',
    addressLine: 'ঈশ্বরীপুর ইউনিয়ন পরিষদ রোড, শ্যামনগর',
    dob: '1994-03-09',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 160,
    totalDonationsCount: 3,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000107',
    email: 'sadia@nurnagarbloodbank.org',
    fullName: 'Sadia Afrin',
    displayName: 'Sadia Afrin',
    bloodGroup: 'O-',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f3.webp',
    upazilaSlug: 'satkhira-sadar',
    localArea: 'পলাশপোল (Palashpole)',
    addressLine: 'পলাশপোল, সাতক্ষীরা সদর, সাতক্ষীরা',
    dob: '1997-12-01',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'WEEKDAYS',
    availableWeekdays: ['SUN', 'TUE', 'THU', 'FRI'],
    lastDonationDaysAgo: 175,
    totalDonationsCount: 4,
    sharePhonePublicly: false,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000108',
    email: 'kamrul@nurnagarbloodbank.org',
    fullName: 'Kamrul Hasan',
    displayName: 'Kamrul Hasan',
    bloodGroup: 'A-',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m6.webp',
    upazilaSlug: 'kaliganj',
    localArea: 'কালিগঞ্জ সদর (Kaliganj Bazar)',
    addressLine: 'কালিগঞ্জ থানা রোড, সাতক্ষীরা',
    dob: '1988-09-14',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 200,
    totalDonationsCount: 6,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000109',
    email: 'jahangir@nurnagarbloodbank.org',
    fullName: 'Jahangir Hossain',
    displayName: 'Jahangir Hossain',
    bloodGroup: 'B-',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m1.webp',
    upazilaSlug: 'assasuni',
    localArea: 'আশাশুনি সদর (Assasuni)',
    addressLine: 'আশাশুনি হাসপাতাল রোড, সাতক্ষীরা',
    dob: '1993-05-24',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 150,
    totalDonationsCount: 2,
    sharePhonePublicly: true,
    shareWhatsappPublicly: false,
  },
  {
    phone: '+8801711000110',
    email: 'tania@nurnagarbloodbank.org',
    fullName: 'Tania Sultana',
    displayName: 'Tania Sultana',
    bloodGroup: 'AB-',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f1.webp',
    upazilaSlug: 'satkhira-sadar',
    localArea: 'সুলতানপুর (Sultanpur)',
    addressLine: 'সুলতানপুর বড় বাজার, সাতক্ষীরা সদর',
    dob: '1996-07-30',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 230,
    totalDonationsCount: 3,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000111',
    email: 'masum@nurnagarbloodbank.org',
    fullName: 'Masum Billah',
    displayName: 'Masum Billah',
    bloodGroup: 'A+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m3.webp',
    upazilaSlug: 'kaliganj',
    localArea: 'নলতা (Nalta)',
    addressLine: 'নলতা হাসপাতাল মোড়, কালিগঞ্জ, সাতক্ষীরা',
    dob: '1992-01-11',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 145,
    totalDonationsCount: 5,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000112',
    email: 'sumaiya@nurnagarbloodbank.org',
    fullName: 'Sumaiya Akter',
    displayName: 'Sumaiya Akter',
    bloodGroup: 'O+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f2.webp',
    upazilaSlug: 'satkhira-sadar',
    localArea: 'কামালনগর (Kamal Nagar)',
    addressLine: 'সাতক্ষীরা মেডিকেল রোড, সাতক্ষীরা',
    dob: '1999-03-17',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 135,
    totalDonationsCount: 2,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000113',
    email: 'ashraful@nurnagarbloodbank.org',
    fullName: 'Ashraful Islam',
    displayName: 'Ashraful Islam',
    bloodGroup: 'B+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m2.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'আটুলিয়া (Atulia)',
    addressLine: 'আটুলিয়া, শ্যামনগর, সাতক্ষীরা',
    dob: '1990-10-08',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 185,
    totalDonationsCount: 4,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000114',
    email: 'mehedi@nurnagarbloodbank.org',
    fullName: 'Mehedi Hasan Miraz',
    displayName: 'Mehedi Hasan',
    bloodGroup: 'O+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m4.webp',
    upazilaSlug: 'khulna-sadar',
    localArea: 'সোনাডাঙ্গা (Sonadanga)',
    addressLine: 'সোনাডাঙ্গা আবাসিক এলাকা, খুলনা',
    dob: '1997-02-26',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 165,
    totalDonationsCount: 6,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000115',
    email: 'sabina@nurnagarbloodbank.org',
    fullName: 'Sabina Yasmin',
    displayName: 'Sabina Yasmin',
    bloodGroup: 'A+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f3.webp',
    upazilaSlug: 'khulna-sadar',
    localArea: 'বয়রা (Boyra)',
    addressLine: 'বয়রা মেডিকেল কলেজ রোড, খুলনা',
    dob: '1995-07-04',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 200,
    totalDonationsCount: 3,
    sharePhonePublicly: false,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000116',
    email: 'tanvir@nurnagarbloodbank.org',
    fullName: 'Tanvir Ahmed Chowdhury',
    displayName: 'Tanvir Ahmed',
    bloodGroup: 'B+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m6.webp',
    upazilaSlug: 'dhanmondi',
    localArea: 'ধানমন্ডি ২৭ (Dhanmondi 27)',
    addressLine: 'ধানমন্ডি, ঢাকা-১২০৯',
    dob: '1986-05-14',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 170,
    totalDonationsCount: 8,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000117',
    email: 'nafisa@nurnagarbloodbank.org',
    fullName: 'Nafisa Rahman',
    displayName: 'Nafisa Rahman',
    bloodGroup: 'O-',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f1.webp',
    upazilaSlug: 'dhanmondi',
    localArea: 'গ্রিন রোড (Green Road)',
    addressLine: 'গ্রিন রোড, ঢাকা',
    dob: '1998-09-23',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'WEEKDAYS',
    availableWeekdays: ['SAT', 'MON', 'WED'],
    lastDonationDaysAgo: 220,
    totalDonationsCount: 3,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000118',
    email: 'imran@nurnagarbloodbank.org',
    fullName: 'Imran Mahmud',
    displayName: 'Imran Mahmud',
    bloodGroup: 'AB+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m1.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'কৈখালী (Kaikhali)',
    addressLine: 'কৈখালী, শ্যামনগর, সাতক্ষীরা',
    dob: '1994-12-03',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'DATES',
    availableFromDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
    availableToDate: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
    availabilityNote: 'আগামী ২৫ দিন এলাকায় অবস্থান করছি',
    lastDonationDaysAgo: 145,
    totalDonationsCount: 4,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000119',
    email: 'monirul@nurnagarbloodbank.org',
    fullName: 'Monirul Islam',
    displayName: 'Monirul Islam',
    bloodGroup: 'A-',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m2.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'পদ্মপুকুর (Padmapukur)',
    addressLine: 'পদ্মপুকুর, শ্যামনগর, সাতক্ষীরা',
    dob: '1993-04-28',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 190,
    totalDonationsCount: 3,
    sharePhonePublicly: true,
    shareWhatsappPublicly: false,
  },
  {
    phone: '+8801711000120',
    email: 'shahinur@nurnagarbloodbank.org',
    fullName: 'Shahinur Rahman',
    displayName: 'Shahinur Rahman',
    bloodGroup: 'B-',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m3.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'গাবুরা (Gabura)',
    addressLine: 'গাবুরা, শ্যামনগর, সাতক্ষীরা',
    dob: '1995-08-15',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 160,
    totalDonationsCount: 2,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000121',
    email: 'ripa@nurnagarbloodbank.org',
    fullName: 'Ripa Khatun',
    displayName: 'Ripa Khatun',
    bloodGroup: 'A+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f2.webp',
    upazilaSlug: 'satkhira-sadar',
    localArea: 'রসুলপুর (Rasulpur)',
    addressLine: 'রসুলপুর, সাতক্ষীরা সদর',
    dob: '2000-01-20',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 155,
    totalDonationsCount: 1,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000122',
    email: 'rezaul@nurnagarbloodbank.org',
    fullName: 'Rezaul Karim',
    displayName: 'Rezaul Karim',
    bloodGroup: 'B+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m4.webp',
    upazilaSlug: 'assasuni',
    localArea: 'বুধহাটা (Budhhata)',
    addressLine: 'বুধহাটা বাজার, আশাশুনি, সাতক্ষীরা',
    dob: '1989-11-18',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 140,
    totalDonationsCount: 5,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000123',
    email: 'habibur@nurnagarbloodbank.org',
    fullName: 'Habibur Rahman',
    displayName: 'Habibur Rahman',
    bloodGroup: 'O+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m6.webp',
    upazilaSlug: 'kaliganj',
    localArea: 'মথুরেশপুর (Mathureshpur)',
    addressLine: 'মথুরেশপুর, কালিগঞ্জ, সাতক্ষীরা',
    dob: '1984-06-05',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.UNAVAILABLE,
    availabilityMode: 'ALWAYS',
    availabilityNote: 'সম্প্রতি রক্তদান করেছেন — ১২০ দিন বিরতিতে আছেন',
    lastDonationDaysAgo: 35,
    totalDonationsCount: 9,
    sharePhonePublicly: false,
    shareWhatsappPublicly: false,
  },
  {
    phone: '+8801711000124',
    email: 'faisal@nurnagarbloodbank.org',
    fullName: 'Faisal Ahmed',
    displayName: 'Faisal Ahmed',
    bloodGroup: 'AB-',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m1.webp',
    upazilaSlug: 'khulna-sadar',
    localArea: 'শিববাড়ি মোড় (Shib Bari)',
    addressLine: 'শিববাড়ি, খুলনা',
    dob: '1996-02-07',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 180,
    totalDonationsCount: 2,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000125',
    email: 'farzana@nurnagarbloodbank.org',
    fullName: 'Farzana Akter',
    displayName: 'Farzana Akter',
    bloodGroup: 'O+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f3.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'রমজাননগর (Ramjan Nagar)',
    addressLine: 'রমজাননগর, শ্যামনগর, সাতক্ষীরা',
    dob: '1998-03-14',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 215,
    totalDonationsCount: 1,
    sharePhonePublicly: false,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000126',
    email: 'rubel@nurnagarbloodbank.org',
    fullName: 'Md. Rubel Rana',
    displayName: 'Rubel Rana',
    bloodGroup: 'A+',
    gender: Gender.MALE,
    photoUrl: null, // Demonstrates consistent default SVG avatar alongside real portraits
    upazilaSlug: 'shyamnagar',
    localArea: 'শ্যামনগর সদর (Shyamnagar)',
    addressLine: 'হাসপাতাল রোড, শ্যামনগর',
    dob: '1995-10-25',
    approvalStatus: DonorApprovalStatus.APPROVED,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    lastDonationDaysAgo: 175,
    totalDonationsCount: 2,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  // Pending Verification Donors (visible in Admin Pending Queue)
  {
    phone: '+8801711000127',
    email: 'ariful@nurnagarbloodbank.org',
    fullName: 'Ariful Islam',
    displayName: 'Ariful Islam',
    bloodGroup: 'B+',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m2.webp',
    upazilaSlug: 'shyamnagar',
    localArea: 'নুরনগর (Nurnagar)',
    addressLine: 'নুরনগর ইউনিয়ন, শ্যামনগর',
    dob: '1999-06-12',
    approvalStatus: DonorApprovalStatus.PENDING,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    totalDonationsCount: 0,
    sharePhonePublicly: true,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000128',
    email: 'tasnim@nurnagarbloodbank.org',
    fullName: 'Tasnim Tabassum',
    displayName: 'Tasnim Tabassum',
    bloodGroup: 'A+',
    gender: Gender.FEMALE,
    photoUrl: '/api/v1/media/portraits/donor-f1.webp',
    upazilaSlug: 'satkhira-sadar',
    localArea: 'সাতক্ষীরা সদর',
    addressLine: 'পলাশপোল, সাতক্ষীরা',
    dob: '2001-04-09',
    approvalStatus: DonorApprovalStatus.PENDING,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    totalDonationsCount: 0,
    sharePhonePublicly: false,
    shareWhatsappPublicly: true,
  },
  {
    phone: '+8801711000129',
    email: 'sohel@nurnagarbloodbank.org',
    fullName: 'Sohel Rana',
    displayName: 'Sohel Rana',
    bloodGroup: 'O-',
    gender: Gender.MALE,
    photoUrl: '/api/v1/media/portraits/donor-m4.webp',
    upazilaSlug: 'kaliganj',
    localArea: 'তারালী (Tarali)',
    addressLine: 'তারালী, কালিগঞ্জ, সাতক্ষীরা',
    dob: '1996-09-02',
    approvalStatus: DonorApprovalStatus.PENDING,
    availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    availabilityMode: 'ALWAYS',
    totalDonationsCount: 1,
    sharePhonePublicly: true,
    shareWhatsappPublicly: false,
  },
  {
    phone: '+8801711000130',
    email: 'mizan@nurnagarbloodbank.org',
    fullName: 'Mizanur Rahman',
    displayName: 'Mizanur Rahman',
    bloodGroup: 'O+',
    gender: Gender.MALE,
    photoUrl: null,
    upazilaSlug: 'shyamnagar',
    localArea: 'শ্যামনগর বাজার',
    addressLine: 'শ্যামনগর, সাতক্ষীরা',
    dob: '1994-01-30',
    approvalStatus: DonorApprovalStatus.REJECTED,
    availabilityStatus: DonorAvailabilityStatus.UNAVAILABLE,
    availabilityMode: 'ALWAYS',
    totalDonationsCount: 0,
    sharePhonePublicly: false,
    shareWhatsappPublicly: false,
  },
];

function hashTrackingToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export async function seedShowcaseData(prisma: PrismaClient): Promise<void> {
  // Fast cold-start guard: if full showcase dataset & real portraits are already present, exit in <200ms
  const [
    primaryDonor,
    totalDonors,
    totalRequests,
    totalCampaigns,
    totalDonations,
    totalAuditLogs,
    totalNotifications,
  ] = await Promise.all([
    prisma.donor.findFirst({
      where: { phoneE164: '+8801711000101', isDeleted: false },
      select: { id: true, photoUrl: true, user: { select: { passwordHash: true } } },
    }),
    prisma.donor.count({ where: { isDeleted: false } }),
    prisma.bloodRequest.count(),
    prisma.campaign.count({ where: { isPublished: true } }),
    prisma.donation.count(),
    prisma.auditLog.count(),
    prisma.notification.count(),
  ]);

  if (
    primaryDonor?.photoUrl?.startsWith('/api/v1/media/portraits/') &&
    primaryDonor.user.passwordHash &&
    totalDonors >= 300 &&
    totalRequests >= 48 &&
    totalCampaigns >= 8 &&
    totalDonations >= 150 &&
    totalAuditLogs >= 25 &&
    totalNotifications >= 18
  ) {
    console.log(
      `Showcase seed already present (${totalDonors} donors, ${totalRequests} requests, ${totalCampaigns} campaigns, ${totalDonations} donations). Skipping heavy upsert loops.`,
    );
    return;
  }

  const bloodGroups = await prisma.bloodGroup.findMany();
  const bgMap = new Map(bloodGroups.map((bg) => [bg.code, bg]));

  const upazilas = await prisma.location.findMany({
    where: { type: LocationType.UPAZILA },
    include: {
      parent: {
        include: {
          parent: true,
        },
      },
    },
  });

  const findUpazila = (slugPart: string) => {
    const exact = upazilas.find((u) => u.slug === slugPart);
    if (exact) return exact;
    const partial = upazilas.find(
      (u) =>
        u.slug.includes(slugPart) ||
        u.nameEn.toLowerCase().includes(slugPart.split('-')[0]),
    );
    return partial || upazilas[0];
  };

  const shyamnagar = findUpazila('shyamnagar');
  const donorRole = await prisma.role.findUniqueOrThrow({
    where: { name: RoleName.DONOR },
  });

  const adminUser =
    (await prisma.appUser.findFirst({
      where: {
        userRoles: {
          some: { role: { name: { in: [RoleName.SUPER_ADMIN, RoleName.ADMIN] } } },
        },
      },
    })) || null;

  // Hash showcase donor password once (fast Argon2id)
  const donorPasswordHash = await argon2.hash('Donor@2026', {
    type: argon2.argon2id,
    memoryCost: 16384,
    timeCost: 2,
    parallelism: 1,
  });

  const donorMap = new Map<string, { id: string; userId: string; bloodGroupId: string; displayName: string; phoneE164: string; upazilaId: string; districtId: string; divisionId: string }>();

  for (const spec of DONOR_SPECS) {
    const bg = bgMap.get(spec.bloodGroup);
    if (!bg) continue;
    const upz = findUpazila(spec.upazilaSlug) || shyamnagar;
    const distId = upz.parent?.id ?? shyamnagar.parent!.id;
    const divId = upz.parent?.parent?.id ?? shyamnagar.parent!.parent!.id;

    const existingUser = await prisma.appUser.findFirst({
      where: {
        OR: [{ phoneE164: spec.phone }, { email: spec.email }],
      },
    });

    const user = existingUser
      ? await prisma.appUser.update({
          where: { id: existingUser.id },
          data: {
            phoneE164: spec.phone,
            email: spec.email,
            passwordHash: donorPasswordHash,
            displayName: spec.displayName,
            photoUrl: spec.photoUrl,
            isActive: true,
          },
        })
      : await prisma.appUser.create({
          data: {
            phoneE164: spec.phone,
            email: spec.email,
            passwordHash: donorPasswordHash,
            displayName: spec.displayName,
            photoUrl: spec.photoUrl,
            preferredLocale: 'bn',
            isActive: true,
            userRoles: { create: { roleId: donorRole.id } },
          },
        });

    const lastDonationDate =
      spec.lastDonationDaysAgo !== undefined
        ? new Date(Date.now() - spec.lastDonationDaysAgo * 24 * 60 * 60 * 1000)
        : null;

    const donor = await prisma.donor.upsert({
      where: { phoneE164: spec.phone },
      update: {
        fullName: spec.fullName,
        displayName: spec.displayName,
        photoUrl: spec.photoUrl,
        bloodGroupId: bg.id,
        divisionId: divId,
        districtId: distId,
        upazilaId: upz.id,
        localArea: spec.localArea,
        addressLine: spec.addressLine,
        approvalStatus: spec.approvalStatus,
        availabilityStatus: spec.availabilityStatus,
        availabilityMode: spec.availabilityMode,
        availableWeekdays: spec.availableWeekdays ?? [],
        availableDates: spec.availableDates ?? [],
        availableFromDate: spec.availableFromDate ?? null,
        availableToDate: spec.availableToDate ?? null,
        availabilityNote: spec.availabilityNote ?? null,
        lastDonationDate,
        totalDonationsCount: spec.totalDonationsCount,
        isDeleted: false,
      },
      create: {
        userId: user.id,
        fullName: spec.fullName,
        displayName: spec.displayName,
        photoUrl: spec.photoUrl,
        phoneE164: spec.phone,
        whatsappE164: spec.phone,
        bloodGroupId: bg.id,
        dateOfBirth: new Date(spec.dob),
        gender: spec.gender,
        divisionId: divId,
        districtId: distId,
        upazilaId: upz.id,
        localArea: spec.localArea,
        addressLine: spec.addressLine,
        lastDonationDate,
        approvalStatus: spec.approvalStatus,
        availabilityStatus: spec.availabilityStatus,
        availabilityMode: spec.availabilityMode,
        availableWeekdays: spec.availableWeekdays ?? [],
        availableDates: spec.availableDates ?? [],
        availableFromDate: spec.availableFromDate ?? null,
        availableToDate: spec.availableToDate ?? null,
        availabilityNote: spec.availabilityNote ?? null,
        totalDonationsCount: spec.totalDonationsCount,
        reviewedById:
          spec.approvalStatus === DonorApprovalStatus.APPROVED ? adminUser?.id ?? null : null,
        reviewedAt:
          spec.approvalStatus === DonorApprovalStatus.APPROVED ? new Date() : null,
      },
    });

    const existingConsent = await prisma.donorConsent.findFirst({
      where: { donorId: donor.id, isCurrent: true },
    });
    if (!existingConsent) {
      await prisma.donorConsent.create({
        data: {
          donorId: donor.id,
          sharePhonePublicly: spec.sharePhonePublicly,
          shareWhatsappPublicly: spec.shareWhatsappPublicly,
          allowEmergencyNotifications: true,
          acceptedTerms: true,
          consentVersion: '1.0',
          isCurrent: true,
        },
      });
    }

    donorMap.set(spec.phone, {
      id: donor.id,
      userId: user.id,
      bloodGroupId: bg.id,
      displayName: donor.displayName,
      phoneE164: donor.phoneE164,
      upazilaId: upz.id,
      districtId: distId,
      divisionId: divId,
    });
  }

  // Seed 4 Rich Bilingual Campaigns
  const campaigns = [
    {
      slug: 'nurnagar-winter-voluntary-blood-camp-2026',
      titleBn: 'নুরনগর ও শ্যামনগর স্বেচ্ছাসেবী রক্তদান ক্যাম্প ২০২৬',
      titleEn: 'Nurnagar & Shyamnagar Voluntary Blood Donation Camp 2026',
      summaryBn: 'বিনামূল্যে রক্তের গ্রুপ নির্ণয় ও উপকূলীয় স্বেচ্ছাসেবী রক্তদাতা নিবন্ধন কর্মসূচি',
      summaryEn: 'Free blood grouping and coastal voluntary donor registration camp in Shyamnagar.',
      descriptionBn:
        'নুরনগর ব্লাড ব্যাংকের উদ্যোগে শ্যামনগর সরকারি মহসীন কলেজ প্রাঙ্গণে দিনব্যাপী বিনামূল্যে রক্তের গ্রুপ নির্ণয়, স্বেচ্ছাসেবী রক্তদাতা নিবন্ধন ও নিরাপদ রক্ত সঞ্চালন বিষয়ে সচেতনতামূলক ক্যাম্প অনুষ্ঠিত হতে যাচ্ছে।',
      descriptionEn:
        'Nurnagar Blood Bank is organizing a day-long free blood group screening, voluntary donor enrollment, and safe transfusion awareness drive at Shyamnagar.',
      locationTextBn: 'নুরনগর ও শ্যামনগর সদর, সাতক্ষীরা',
      locationTextEn: 'Nurnagar & Shyamnagar, Satkhira',
      startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/api/v1/media/campaigns/campaign-rural-camp.webp',
    },
    {
      slug: 'emergency-maternal-blood-support-drive',
      titleBn: 'প্রসূতি ও জরুরি রোগী রক্ত সহায়তা নেটওয়ার্ক',
      titleEn: 'Emergency Maternal & Thalassemia Blood Support Network',
      summaryBn: 'উপজেলা ও জেলা হাসপাতালে ২৪ ঘণ্টা জরুরি রক্ত সমন্বয় কার্যক্রম',
      summaryEn: '24/7 rapid blood coordination for maternity and thalassemia patients.',
      descriptionBn:
        'শ্যামনগর উপজেলা স্বাস্থ্য কমপ্লেক্স ও সাতক্ষীরা সদর হাসপাতালের জরুরি প্রসূতি ও থ্যালাসেমিয়া রোগীদের জন্য তাৎক্ষণিক রক্তদাতা সমন্বয় কার্যক্রম চলমান রয়েছে।',
      descriptionEn:
        'Active rapid donor coordination serving maternal emergency wards and thalassemia patients across Shyamnagar and Satkhira hospitals.',
      locationTextBn: 'সাতক্ষীরা সদর ও শ্যামনগর হাসপাতাল এলাকা',
      locationTextEn: 'Satkhira Sadar & Shyamnagar Hospital Zone',
      startsAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.ONGOING,
      imageUrl: '/api/v1/media/campaigns/campaign-blood-logistics.webp',
    },
    {
      slug: 'college-youth-donor-orientation-khulna',
      titleBn: 'তারুণ্যের রক্তদান ও স্বাস্থ্য সচেতনতা কর্মশালা',
      titleEn: 'Youth Blood Donation & Safe Donor Orientation',
      summaryBn: 'কলেজ ও বিশ্ববিদ্যালয় শিক্ষার্থীদের স্বেচ্ছায় রক্তদানে উদ্বুদ্ধকরণ',
      summaryEn: 'Mobilizing university and college students as regular voluntary donors.',
      descriptionBn:
        'তরুণ সমাজকে নিয়মিত ও নিরাপদ স্বেচ্ছায় রক্তদানে উৎসাহিত করতে খুলনা ও সাতক্ষীরার শিক্ষা প্রতিষ্ঠানে বিশেষ কর্মশালা।',
      descriptionEn:
        'Educational workshops at colleges across Satkhira and Khulna encouraging safe regular blood donation.',
      locationTextBn: 'সাতক্ষীরা ও খুলনা সদর',
      locationTextEn: 'Satkhira & Khulna City',
      startsAt: new Date(Date.now() + 18 * 24 * 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 19 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/api/v1/media/campaigns/donor-community.webp',
    },
    {
      slug: 'ramadan-night-donor-dispatch-2026',
      titleBn: 'মানবিক রাতের জরুরি রক্তদান সমন্বয় অভিযান',
      titleEn: 'Completed Humanitarian Night Blood Coordination Drive',
      summaryBn: 'সম্পন্ন হওয়া জরুরি রক্ত সহায়তা কার্যক্রম ও দাতা সম্মাননা',
      summaryEn: 'Successfully coordinated 42 urgent nocturnal blood units across coastal unions.',
      descriptionBn:
        'গত মাসে শ্যামনগর ও আশাশুনি অঞ্চলে ৪২ ব্যাগ জরুরি রক্ত সফলভাবে রোগীদের নিকট পৌঁছে দেওয়া হয়েছে।',
      descriptionEn:
        'Successfully coordinated 42 emergency blood units across coastal upazilas with verified volunteers.',
      locationTextBn: 'শ্যামনগর ও আশাশুনি, সাতক্ষীরা',
      locationTextEn: 'Shyamnagar & Assasuni, Satkhira',
      startsAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
      endsAt: new Date(Date.now() - 28 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.COMPLETED,
      imageUrl: '/api/v1/media/campaigns/guide-safe-blood.webp',
    },
  ];

  for (const camp of campaigns) {
    await prisma.campaign.upsert({
      where: { slug: camp.slug },
      update: {
        titleBn: camp.titleBn,
        titleEn: camp.titleEn,
        summaryBn: camp.summaryBn,
        summaryEn: camp.summaryEn,
        descriptionBn: camp.descriptionBn,
        descriptionEn: camp.descriptionEn,
        locationTextBn: camp.locationTextBn,
        locationTextEn: camp.locationTextEn,
        startsAt: camp.startsAt,
        endsAt: camp.endsAt,
        status: camp.status,
        isPublished: true,
        imageUrl: camp.imageUrl,
        upazilaId: shyamnagar.id,
      },
      create: {
        ...camp,
        isPublished: true,
        upazilaId: shyamnagar.id,
        createdById: adminUser?.id ?? null,
      },
    });
  }

  // Seed 12 Realistic Blood Requests across ALL tracking & workflow states
  const tariqul = donorMap.get('+8801711000101')!;
  const nusrat = donorMap.get('+8801711000102')!;
  const rakibul = donorMap.get('+8801711000103')!;
  const farhana = donorMap.get('+8801711000104')!;
  const shafiqul = donorMap.get('+8801711000105')!;
  const sadia = donorMap.get('+8801711000107')!;

  const baseFrontendUrl =
    process.env.APP_BASE_URL?.trim().replace(/\/$/, '') || 'http://localhost:4200';

  const requestSeeds = [
    {
      requestNumber: 'NBB-2026-100001',
      trackingNumber: 'NBB-2026-100001',
      rawToken: 'showcase-track-100001',
      patientName: 'অধির মণ্ডল (Adhir Mondal)',
      contactPersonName: 'প্রদীপ মণ্ডল',
      contactPhoneE164: '+8801811000201',
      bloodGroup: 'O+',
      unitsNeeded: 2,
      hospitalName: 'শ্যামনগর উপজেলা স্বাস্থ্য কমপ্লেক্স',
      upazilaSlug: 'shyamnagar',
      addressDetails: 'জরুরি ওয়ার্ড, বেড ১২',
      urgencyLevel: UrgencyLevel.CRITICAL,
      status: BloodRequestStatus.PUBLISHED,
      trackingStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
      assignedDonor: tariqul,
      assignmentStatus: DonorAssignmentStatus.NOTIFIED,
      description: 'জরুরি অপারেশনের জন্য ২ ব্যাগ O+ রক্ত প্রয়োজন।',
      requiredOffsetHours: 8,
    },
    {
      requestNumber: 'NBB-2026-100002',
      trackingNumber: 'NBB-2026-100002',
      rawToken: 'showcase-track-100002',
      patientName: 'হালিমা বেগম (Halima Begum)',
      contactPersonName: 'রফিকুল ইসলাম',
      contactPhoneE164: '+8801811000202',
      bloodGroup: 'O+',
      unitsNeeded: 1,
      hospitalName: 'সাতক্ষীরা মেডিকেল কলেজ হাসপাতাল',
      upazilaSlug: 'satkhira-sadar',
      addressDetails: 'গাইনি ওয়ার্ড, ২য় তলা',
      urgencyLevel: UrgencyLevel.URGENT,
      status: BloodRequestStatus.PUBLISHED,
      trackingStage: BloodRequestTrackingStage.DONOR_ACCEPTED,
      assignedDonor: tariqul,
      assignmentStatus: DonorAssignmentStatus.ACCEPTED,
      description: 'সিজারিয়ান অপারেশনের জন্য ১ ব্যাগ O+ রক্ত প্রয়োজন।',
      requiredOffsetHours: 14,
    },
    {
      requestNumber: 'NBB-2026-100003',
      trackingNumber: 'NBB-2026-100003',
      rawToken: 'showcase-track-100003',
      patientName: 'মোঃ সাইফুল্লাহ (Md. Saifullah)',
      contactPersonName: 'আবু বকর সিদ্দিক',
      contactPhoneE164: '+8801811000203',
      bloodGroup: 'A+',
      unitsNeeded: 2,
      hospitalName: 'শ্যামনগর উপজেলা স্বাস্থ্য কমপ্লেক্স',
      upazilaSlug: 'shyamnagar',
      addressDetails: 'মেডিসিন ওয়ার্ড',
      urgencyLevel: UrgencyLevel.CRITICAL,
      status: BloodRequestStatus.VERIFIED,
      trackingStage: BloodRequestTrackingStage.APPROVED_BY_ADMIN,
      assignedDonor: null,
      assignmentStatus: null,
      description: 'অ্যানিমিয়া আক্রান্ত রোগীর জন্য ২ ব্যাগ A+ রক্ত দরকার — দাতা নির্ধারণ অপেক্ষমাণ।',
      requiredOffsetHours: 10,
    },
    {
      requestNumber: 'NBB-2026-100004',
      trackingNumber: 'NBB-2026-100004',
      rawToken: 'showcase-track-100004',
      patientName: 'সুমনা খাতুন (Sumona Khatun)',
      contactPersonName: 'মনিরুজ্জামান',
      contactPhoneE164: '+8801811000204',
      bloodGroup: 'B+',
      unitsNeeded: 1,
      hospitalName: 'সাতক্ষীরা সদর হাসপাতাল',
      upazilaSlug: 'satkhira-sadar',
      addressDetails: 'সার্জারি বিভাগ',
      urgencyLevel: UrgencyLevel.URGENT,
      status: BloodRequestStatus.PENDING,
      trackingStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
      assignedDonor: null,
      assignmentStatus: null,
      description: 'অ্যাডমিন যাচাই ও অনুমোদনের অপেক্ষায়।',
      requiredOffsetHours: 18,
    },
    {
      requestNumber: 'NBB-2026-100005',
      trackingNumber: 'NBB-2026-100005',
      rawToken: 'showcase-track-100005',
      patientName: 'রফিকুল আলম (Rafiqul Alam)',
      contactPersonName: 'ইব্রাহিম খলিল',
      contactPhoneE164: '+8801811000205',
      bloodGroup: 'A+',
      unitsNeeded: 1,
      hospitalName: 'খুলনা মেডিকেল কলেজ হাসপাতাল',
      upazilaSlug: 'khulna-sadar',
      addressDetails: 'কার্ডিওলজি ওয়ার্ড, ৩য় তলা',
      urgencyLevel: UrgencyLevel.CRITICAL,
      status: BloodRequestStatus.PUBLISHED,
      trackingStage: BloodRequestTrackingStage.DONOR_ON_THE_WAY,
      assignedDonor: rakibul,
      assignmentStatus: DonorAssignmentStatus.ON_THE_WAY,
      description: 'রক্তদাতা ইতিমধ্যে হাসপাতালের উদ্দেশ্যে রওনা হয়েছেন।',
      requiredOffsetHours: 6,
    },
    {
      requestNumber: 'NBB-2026-100006',
      trackingNumber: 'NBB-2026-100006',
      rawToken: 'showcase-track-100006',
      patientName: 'আমেনা খাতুন (Amena Khatun)',
      contactPersonName: 'জাহিদুল ইসলাম',
      contactPhoneE164: '+8801811000206',
      bloodGroup: 'O-',
      unitsNeeded: 1,
      hospitalName: 'শ্যামনগর মদিনা ক্লিনিক',
      upazilaSlug: 'shyamnagar',
      addressDetails: 'ম্যাটারনিটি ইউনিট',
      urgencyLevel: UrgencyLevel.CRITICAL,
      status: BloodRequestStatus.PUBLISHED,
      trackingStage: BloodRequestTrackingStage.DONOR_ASSIGNED,
      assignedDonor: sadia,
      assignmentStatus: DonorAssignmentStatus.ASSIGNED,
      description: 'বিরল O- রক্ত জরুরি ভিত্তিতে প্রয়োজন।',
      requiredOffsetHours: 12,
    },
    {
      requestNumber: 'NBB-2026-100007',
      trackingNumber: 'NBB-2026-100007',
      rawToken: 'showcase-track-100007',
      patientName: 'সাব্বির হোসেন (Sabbir Hossain)',
      contactPersonName: 'কামাল হোসেন',
      contactPhoneE164: '+8801811000207',
      bloodGroup: 'B+',
      unitsNeeded: 2,
      hospitalName: 'কালিগঞ্জ উপজেলা স্বাস্থ্য কমপ্লেক্স',
      upazilaSlug: 'kaliganj',
      addressDetails: 'জরুরি বিভাগ',
      urgencyLevel: UrgencyLevel.URGENT,
      status: BloodRequestStatus.PUBLISHED,
      trackingStage: BloodRequestTrackingStage.APPROVED_BY_ADMIN,
      assignedDonor: farhana,
      assignmentStatus: DonorAssignmentStatus.NOTIFIED,
      description: 'দুর্ঘটনাজনিত রক্তক্ষরণের জন্য ২ ব্যাগ B+ প্রয়োজন।',
      requiredOffsetHours: 16,
    },
    // Fulfilled Confirmed Donations (visible in Admin Reports & Donor Recipients)
    {
      requestNumber: 'NBB-2026-100008',
      trackingNumber: 'NBB-2026-100008',
      rawToken: 'showcase-track-100008',
      patientName: 'আনোয়ার হোসেন',
      contactPersonName: 'বেলাল হোসেন',
      contactPhoneE164: '+8801811000208',
      bloodGroup: 'O+',
      unitsNeeded: 1,
      hospitalName: 'শ্যামনগর উপজেলা স্বাস্থ্য কমপ্লেক্স',
      upazilaSlug: 'shyamnagar',
      addressDetails: 'সার্জারি ওয়ার্ড',
      urgencyLevel: UrgencyLevel.URGENT,
      status: BloodRequestStatus.FULFILLED,
      trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
      assignedDonor: tariqul,
      assignmentStatus: DonorAssignmentStatus.COMPLETED,
      recipientConsentGranted: true,
      description: 'রক্ত গ্রহণ সম্পন্ন হয়েছে।',
      requiredOffsetHours: -240,
    },
    {
      requestNumber: 'NBB-2026-100009',
      trackingNumber: 'NBB-2026-100009',
      rawToken: 'showcase-track-100009',
      patientName: 'নাজমা বেগম',
      contactPersonName: 'শহীদুল ইসলাম',
      contactPhoneE164: '+8801811000209',
      bloodGroup: 'O+',
      unitsNeeded: 1,
      hospitalName: 'সাতক্ষীরা মেডিকেল কলেজ হাসপাতাল',
      upazilaSlug: 'satkhira-sadar',
      addressDetails: 'মেডিসিন ওয়ার্ড',
      urgencyLevel: UrgencyLevel.STANDARD,
      status: BloodRequestStatus.FULFILLED,
      trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
      assignedDonor: tariqul,
      assignmentStatus: DonorAssignmentStatus.COMPLETED,
      recipientConsentGranted: false, // Demonstrates recipient privacy masking
      description: 'সফল রক্তদান ও নিশ্চিতকরণ সম্পন্ন।',
      requiredOffsetHours: -480,
    },
    {
      requestNumber: 'NBB-2026-100010',
      trackingNumber: 'NBB-2026-100010',
      rawToken: 'showcase-track-100010',
      patientName: 'সুমন চন্দ্র দাস',
      contactPersonName: 'বিমল দাস',
      contactPhoneE164: '+8801811000210',
      bloodGroup: 'A+',
      unitsNeeded: 1,
      hospitalName: 'শ্যামনগর ডায়াবেটিক ও জেনারেল হাসপাতাল',
      upazilaSlug: 'shyamnagar',
      addressDetails: 'সাধারণ ওয়ার্ড',
      urgencyLevel: UrgencyLevel.URGENT,
      status: BloodRequestStatus.FULFILLED,
      trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
      assignedDonor: nusrat,
      declinedDonor: rakibul,
      assignmentStatus: DonorAssignmentStatus.COMPLETED,
      recipientConsentGranted: true,
      description: 'প্রথম দাতা অনুপলব্ধ হওয়ায় পুনর্নির্ধারিত হয়ে সফলভাবে রক্তদান সম্পন্ন হয়েছে।',
      requiredOffsetHours: -120,
    },
    {
      requestNumber: 'NBB-2026-100011',
      trackingNumber: 'NBB-2026-100011',
      rawToken: 'showcase-track-100011',
      patientName: 'জাকারিয়া রহমান',
      contactPersonName: 'আব্দুল মতিন',
      contactPhoneE164: '+8801811000211',
      bloodGroup: 'O+',
      unitsNeeded: 1,
      hospitalName: 'আশাশুনি উপজেলা স্বাস্থ্য কমপ্লেক্স',
      upazilaSlug: 'assasuni',
      addressDetails: 'জরুরি ওয়ার্ড',
      urgencyLevel: UrgencyLevel.STANDARD,
      status: BloodRequestStatus.FULFILLED,
      trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
      assignedDonor: shafiqul,
      assignmentStatus: DonorAssignmentStatus.COMPLETED,
      recipientConsentGranted: true,
      description: 'রক্তদান সফলভাবে সম্পন্ন।',
      requiredOffsetHours: -720,
    },
    {
      requestNumber: 'NBB-2026-100012',
      trackingNumber: 'NBB-2026-100012',
      rawToken: 'showcase-track-100012',
      patientName: 'আব্দুর রহিম',
      contactPersonName: 'ফরিদ উদ্দিন',
      contactPhoneE164: '+8801811000212',
      bloodGroup: 'AB+',
      unitsNeeded: 1,
      hospitalName: 'সাতক্ষীরা সদর হাসপাতাল',
      upazilaSlug: 'satkhira-sadar',
      addressDetails: 'সার্জারি ওয়ার্ড',
      urgencyLevel: UrgencyLevel.STANDARD,
      status: BloodRequestStatus.CANCELLED,
      trackingStage: BloodRequestTrackingStage.APPLICATION_CANCELLED,
      assignedDonor: null,
      assignmentStatus: null,
      rejectionReason: 'রোগীর নিজস্ব পরিবার থেকে রক্তের ব্যবস্থা হওয়ায় আবেদন বাতিল করা হয়েছে।',
      description: 'রোগীর পরিবারের অনুরোধে বাতিলকৃত।',
      requiredOffsetHours: -72,
    },
  ];

  for (const r of requestSeeds) {
    const bg = bgMap.get(r.bloodGroup);
    if (!bg) continue;
    const upz = findUpazila(r.upazilaSlug) || shyamnagar;
    const distId = upz.parent?.id ?? shyamnagar.parent!.id;
    const divId = upz.parent?.parent?.id ?? shyamnagar.parent!.parent!.id;

    const now = Date.now();
    const requiredAt = new Date(now + r.requiredOffsetHours * 60 * 60 * 1000);
    const expiresAt = new Date(requiredAt.getTime() + 72 * 60 * 60 * 1000);
    const submittedAt = new Date(requiredAt.getTime() - 6 * 60 * 60 * 1000);
    const isApproved = r.status !== BloodRequestStatus.PENDING;

    const existing = await prisma.bloodRequest.findUnique({
      where: { requestNumber: r.requestNumber },
    });
    if (existing) {
      continue;
    }

    const createdReq = await prisma.bloodRequest.create({
      data: {
        requestNumber: r.requestNumber,
        patientName: r.patientName,
        contactPersonName: r.contactPersonName,
        contactPhoneE164: r.contactPhoneE164,
        contactWhatsappE164: r.contactPhoneE164,
        bloodGroupId: bg.id,
        unitsNeeded: r.unitsNeeded,
        hospitalName: r.hospitalName,
        divisionId: divId,
        districtId: distId,
        upazilaId: upz.id,
        addressDetails: r.addressDetails,
        requiredAt,
        expiresAt,
        urgencyLevel: r.urgencyLevel,
        description: r.description,
        publicationConsent: true,
        contactSharingConsent: true,
        status: r.status,
        trackingStage: r.trackingStage,
        assignedDonorId: r.assignedDonor?.id ?? null,
        verifiedById: isApproved ? adminUser?.id ?? null : null,
        verifiedAt: isApproved ? new Date(submittedAt.getTime() + 15 * 60 * 1000) : null,
        publishedAt:
          r.status === BloodRequestStatus.PUBLISHED ||
          r.status === BloodRequestStatus.FULFILLED
            ? new Date(submittedAt.getTime() + 20 * 60 * 1000)
            : null,
        donorAssignedAt: r.assignedDonor
          ? new Date(submittedAt.getTime() + 30 * 60 * 1000)
          : null,
        donorNotifiedAt: r.assignedDonor
          ? new Date(submittedAt.getTime() + 32 * 60 * 1000)
          : null,
        donorAcceptedAt:
          r.assignmentStatus === DonorAssignmentStatus.ACCEPTED ||
          r.assignmentStatus === DonorAssignmentStatus.ON_THE_WAY ||
          r.assignmentStatus === DonorAssignmentStatus.COMPLETED
            ? new Date(submittedAt.getTime() + 45 * 60 * 1000)
            : null,
        donorOnTheWayAt:
          r.assignmentStatus === DonorAssignmentStatus.ON_THE_WAY ||
          r.assignmentStatus === DonorAssignmentStatus.COMPLETED
            ? new Date(submittedAt.getTime() + 70 * 60 * 1000)
            : null,
        bloodReceivedAt:
          r.status === BloodRequestStatus.FULFILLED
            ? new Date(requiredAt.getTime() + 60 * 60 * 1000)
            : null,
        fulfilledAt:
          r.status === BloodRequestStatus.FULFILLED
            ? new Date(requiredAt.getTime() + 60 * 60 * 1000)
            : null,
        rejectionReason: r.rejectionReason ?? null,
        createdAt: submittedAt,
      },
    });

    await prisma.bloodRequestTracking.create({
      data: {
        bloodRequestId: createdReq.id,
        trackingNumber: r.trackingNumber,
        trackingTokenHash: hashTrackingToken(r.rawToken),
        trackingUrl: `${baseFrontendUrl}/track/${r.trackingNumber}`,
        currentStage: r.trackingStage,
        submittedAt,
        approvedAt: createdReq.verifiedAt,
        donorAssignedAt: createdReq.donorAssignedAt,
        donorNotifiedAt: createdReq.donorNotifiedAt,
        donorAcceptedAt: createdReq.donorAcceptedAt,
        donorOnTheWayAt: createdReq.donorOnTheWayAt,
        bloodReceivedAt: createdReq.bloodReceivedAt,
        lastChangedByType: isApproved ? 'ADMIN' : 'APPLICANT',
        lastChangedByUserId: isApproved ? adminUser?.id ?? null : null,
      },
    });

    await prisma.bloodRequestStatusHistory.create({
      data: {
        bloodRequestId: createdReq.id,
        changedByType: 'APPLICANT',
        changedByLabel: r.contactPersonName,
        previousStatus: null,
        newStatus: BloodRequestStatus.PENDING,
        previousStage: null,
        newStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
        reason: 'Blood application submitted online',
        createdAt: submittedAt,
      },
    });

    if (isApproved) {
      await prisma.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: createdReq.id,
          actorUserId: adminUser?.id ?? null,
          changedByType: 'ADMIN',
          changedByLabel: adminUser?.displayName || 'Admin',
          previousStatus: BloodRequestStatus.PENDING,
          newStatus: r.status,
          previousStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
          newStage: r.trackingStage,
          reason: r.rejectionReason || `Stage progressed to ${r.trackingStage}`,
          createdAt: createdReq.verifiedAt || new Date(),
        },
      });
    }

    if ((r as any).declinedDonor) {
      const decDonor = (r as any).declinedDonor;
      await prisma.donorAssignment.create({
        data: {
          bloodRequestId: createdReq.id,
          donorId: decDonor.id,
          assignedById: adminUser?.id ?? null,
          status: DonorAssignmentStatus.REASSIGNED,
          isActive: false,
          assignedAt: new Date(submittedAt.getTime() + 25 * 60 * 1000),
          respondedAt: new Date(submittedAt.getTime() + 28 * 60 * 1000),
          declineReason: 'অফিসের জরুরি কাজে জেলার বাইরে থাকায় অন্য দাতা নির্ধারণ করা হয়েছে',
          notes: 'Replaced by nearby donor',
        },
      });
    }

    if (r.assignedDonor && r.assignmentStatus) {
      const assignment = await prisma.donorAssignment.create({
        data: {
          bloodRequestId: createdReq.id,
          donorId: r.assignedDonor.id,
          assignedById: adminUser?.id ?? null,
          status: r.assignmentStatus,
          isActive: r.status !== BloodRequestStatus.FULFILLED,
          assignedAt: createdReq.donorAssignedAt || submittedAt,
          notifiedAt: createdReq.donorNotifiedAt,
          respondedAt: createdReq.donorAcceptedAt,
          onTheWayAt: createdReq.donorOnTheWayAt,
          completedAt: createdReq.bloodReceivedAt,
          notes: 'Matched same blood group donor near hospital',
        },
      });

      await prisma.donorAssignmentStatusHistory.create({
        data: {
          assignmentId: assignment.id,
          actorUserId: adminUser?.id ?? null,
          changedByType: 'ADMIN',
          previousStatus: null,
          newStatus: r.assignmentStatus,
          reason: 'Matched and assigned verified donor',
        },
      });

      if (r.status === BloodRequestStatus.FULFILLED) {
        const donation = await prisma.donation.create({
          data: {
            donorId: r.assignedDonor.id,
            bloodRequestId: createdReq.id,
            assignmentId: assignment.id,
            bloodGroupId: bg.id,
            locationUpazilaId: upz.id,
            hospitalName: r.hospitalName,
            donationDate: createdReq.bloodReceivedAt || requiredAt,
            units: r.unitsNeeded,
            recordedById: adminUser?.id ?? null,
            verified: true,
            recipientConsentGranted: Boolean(r.recipientConsentGranted),
            notes: r.description,
          },
        });

        await prisma.donationConfirmation.create({
          data: {
            donationId: donation.id,
            bloodRequestId: createdReq.id,
            assignmentId: assignment.id,
            confirmedByRole: 'ADMIN',
            confirmedByUserId: adminUser?.id ?? null,
            confirmationMethod: 'ADMIN_VERIFIED',
            recipientConsentGranted: Boolean(r.recipientConsentGranted),
            notes: 'Verified blood receipt confirmation',
          },
        });
      }
    }
  }

  await seedBulkShowcaseEcosystem(prisma, {
    bgMap,
    upazilas,
    shyamnagar,
    donorRoleId: donorRole.id,
    adminUserId: adminUser?.id ?? null,
    adminDisplayName: adminUser?.displayName || 'Super Admin',
    donorPasswordHash,
    baseFrontendUrl,
    tariqul,
  });

  // Ensure Primary Demo Donor has crisp in-app notifications visible immediately on login
  const existingNotifs = await prisma.notification.count({
    where: { recipientDonorId: tariqul.id },
  });
  if (existingNotifs === 0) {
    await prisma.notification.createMany({
      data: [
        {
          recipientUserId: tariqul.userId,
          recipientDonorId: tariqul.id,
          channel: NotificationChannel.IN_APP,
          templateKey: 'DONOR_ASSIGNED',
          locale: 'bn',
          titleBn: 'নতুন জরুরি রক্তদানের অনুরোধ (NBB-2026-100001)',
          titleEn: 'New Urgent Blood Donation Assignment (NBB-2026-100001)',
          messageBn:
            'শ্যামনগর উপজেলা স্বাস্থ্য কমপ্লেক্সে ২ ব্যাগ O+ রক্তের জরুরি প্রয়োজনে আপনাকে নির্বাচিত করা হয়েছে। অনুগ্রহ করে সাড়া দিন।',
          messageEn:
            'You have been assigned to a critical 2-unit O+ blood request at Shyamnagar Upazila Health Complex. Please respond.',
          status: NotificationStatus.SENT,
          sentAt: new Date(Date.now() - 25 * 60 * 1000),
        },
        {
          recipientUserId: tariqul.userId,
          recipientDonorId: tariqul.id,
          channel: NotificationChannel.IN_APP,
          templateKey: 'DONATION_CONFIRMED',
          locale: 'bn',
          titleBn: 'রক্তদান নিশ্চিত করা হয়েছে',
          titleEn: 'Blood Donation Confirmed',
          messageBn:
            'আবেদন নং NBB-2026-100008 এর বিপরীতে আপনার রক্তদান সফলভাবে নিশ্চিত ও নথিভুক্ত হয়েছে। মানবতার পাশে থাকার জন্য ধন্যবাদ!',
          messageEn:
            'Your blood donation for request NBB-2026-100008 has been confirmed and recorded. Thank you for saving a life!',
          status: NotificationStatus.SENT,
          sentAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
          readAt: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000),
        },
      ],
    });
  }

  console.log(
    `Showcase seed ready: 300+ donors across all 8 blood groups & divisions (password: Donor@2026, primary login: 01711000101 / tariqul@nurnagarbloodbank.org), 48 multi-stage blood requests, 8 campaigns, 150+ verified donations & audit logs.`,
  );
}

interface BulkShowcaseContext {
  bgMap: Map<string, { id: string; code: string }>;
  upazilas: Array<{
    id: string;
    slug: string;
    nameEn: string;
    nameBn: string;
    parent: {
      id: string;
      nameEn: string;
      nameBn: string;
      parent: {
        id: string;
        nameEn: string;
        nameBn: string;
      } | null;
    } | null;
  }>;
  shyamnagar: {
    id: string;
    slug: string;
    nameEn: string;
    nameBn: string;
    parent: {
      id: string;
      nameEn: string;
      nameBn: string;
      parent: {
        id: string;
        nameEn: string;
        nameBn: string;
      } | null;
    } | null;
  };
  donorRoleId: string;
  adminUserId: string | null;
  adminDisplayName: string;
  donorPasswordHash: string;
  baseFrontendUrl: string;
  tariqul: { id: string; userId: string };
}

const MALE_PORTRAITS = [
  '/api/v1/media/portraits/donor-m1.webp',
  '/api/v1/media/portraits/donor-m2.webp',
  '/api/v1/media/portraits/donor-m3.webp',
  '/api/v1/media/portraits/donor-m4.webp',
  '/api/v1/media/portraits/donor-m6.webp',
];

const FEMALE_PORTRAITS = [
  '/api/v1/media/portraits/donor-f1.webp',
  '/api/v1/media/portraits/donor-f2.webp',
  '/api/v1/media/portraits/donor-f3.webp',
];

const MALE_FIRST_NAMES = [
  'Abdullah', 'Mahmudul', 'Tanvir', 'Sajid', 'Rakib', 'Imran', 'Kamrul', 'Nazmul',
  'Mizanur', 'Mehedi', 'Shafiq', 'Ashraful', 'Naimur', 'Towhid', 'Fahim', 'Rashedul',
  'Anisur', 'Habib', 'Sohel', 'Faruk', 'Monirul', 'Jahirul', 'Arifur', 'Aminul',
  'Subrata', 'Biplob', 'Debashish', 'Pranab', 'Sourav', 'Riazul',
];

const FEMALE_FIRST_NAMES = [
  'Nusrat', 'Tasnim', 'Farzana', 'Sadia', 'Sumaiya', 'Mahbuba', 'Shamima', 'Sharmin',
  'Farhana', 'Maliha', 'Fariha', 'Humayra', 'Sabina', 'Tahmina', 'Mehjabin', 'Sultana',
  'Roksana', 'Jannatul', 'Nafisa', 'Anika', 'Purnima', 'Laboni', 'Sanjida', 'Mousumi',
];

const SURNAMES = [
  'Rahman', 'Islam', 'Hossain', 'Ahmed', 'Hasan', 'Karim', 'Chowdhury', 'Sarder',
  'Molla', 'Gazi', 'Sheikh', 'Biswas', 'Mondal', 'Roy', 'Saha', 'Das',
  'Talukder', 'Bhuiyan', 'Sikder', 'Khan', 'Akter', 'Khatun', 'Jahan', 'Sultana',
];

const WEEKDAY_PRESETS: string[][] = [
  ['FRI', 'SAT'],
  ['SAT', 'SUN', 'MON'],
  ['THU', 'FRI', 'SAT'],
  ['SUN', 'TUE', 'THU'],
];

const BLOOD_GROUP_ROTATION = [
  'O+', 'A+', 'B+', 'O+', 'A+', 'B+', 'AB+', 'O-',
  'A-', 'B-', 'AB-', 'O+', 'A+', 'B+', 'O+', 'A+',
  'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-',
];

const HOSPITAL_TEMPLATES = [
  { name: 'শ্যামনগর উপজেলা স্বাস্থ্য কমপ্লেক্স', slug: 'shyamnagar', area: 'নুরনগর / শ্যামনগর' },
  { name: 'নুরনগর কমিউনিটি ক্লিনিক ও হেলথ পয়েন্ট', slug: 'shyamnagar', area: 'নুরনগর বাজার' },
  { name: 'সাতক্ষীরা মেডিকেল কলেজ হাসপাতাল', slug: 'satkhira-sadar', area: 'সাতক্ষীরা সদর' },
  { name: 'সাতক্ষীরা সদর হাসপাতাল', slug: 'satkhira-sadar', area: 'সুলতানপুর, সাতক্ষীরা' },
  { name: 'কালিগঞ্জ উপজেলা স্বাস্থ্য কমপ্লেক্স', slug: 'kaliganj', area: 'কালিগঞ্জ সদর' },
  { name: 'আশাশুনি উপজেলা স্বাস্থ্য কমপ্লেক্স', slug: 'assasuni', area: 'আশাশুনি সদর' },
  { name: 'খুলনা মেডিকেল কলেজ হাসপাতাল', slug: 'khulna-sadar', area: 'বয়রা, খুলনা' },
  { name: 'খুলনা সিটি মেডিকেল কলেজ', slug: 'khulna-sadar', area: 'শিববাড়ি, খুলনা' },
  { name: 'ঢাকা মেডিকেল কলেজ হাসপাতাল', slug: 'dhanmondi', area: 'শাহবাগ / ঢাকা' },
  { name: 'বাংলাদেশ মেডিকেল বিশ্ববিদ্যালয় (BSMMU)', slug: 'dhanmondi', area: 'শাহবাগ, ঢাকা' },
  { name: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল', slug: 'panchlaish', area: 'পাঁচলাইশ, চট্টগ্রাম' },
  { name: 'রাজশাহী মেডিকেল কলেজ হাসপাতাল', slug: 'rajshahi', area: 'লক্ষ্মীপুর, রাজশাহী' },
  { name: 'সিলেট এমএজি ওসমানী মেডিকেল কলেজ', slug: 'sylhet', area: 'কাজলশাহ, সিলেট' },
  { name: 'শেরে বাংলা মেডিকেল কলেজ হাসপাতাল, বরিশাল', slug: 'barishal', area: 'বান্দ রোড, বরিশাল' },
  { name: 'রংপুর মেডিকেল কলেজ হাসপাতাল', slug: 'rangpur', area: 'ধাপ, রংপুর' },
  { name: 'ময়মনসিংহ মেডিকেল কলেজ হাসপাতাল', slug: 'mymensingh', area: 'চরপাড়া, ময়মনসিংহ' },
];

async function seedBulkShowcaseEcosystem(
  prisma: PrismaClient,
  ctx: BulkShowcaseContext,
): Promise<void> {
  const now = Date.now();
  const findUpz = (slugHint: string) => {
    const exact = ctx.upazilas.find((u) => u.slug === slugHint);
    if (exact) return exact;
    const prefix = slugHint.split('-')[0];
    return (
      ctx.upazilas.find(
        (u) =>
          u.slug.includes(slugHint) ||
          u.nameEn.toLowerCase().includes(prefix),
      ) || ctx.shyamnagar
    );
  };

  // 1. Seed 3 regional volunteer coordinator Admin accounts (so Admin Users & Audit Logs are populated)
  const adminRole = await prisma.role.findUnique({ where: { name: RoleName.ADMIN } });
  if (adminRole) {
    const coordinatorSpecs = [
      {
        email: 'coordinator.shyamnagar@nurnagarbloodbank.org',
        phoneE164: '+8801711000901',
        displayName: 'Kamrul Hasan (Shyamnagar Desk)',
        photoUrl: '/api/v1/media/portraits/donor-m2.webp',
      },
      {
        email: 'coordinator.satkhira@nurnagarbloodbank.org',
        phoneE164: '+8801711000902',
        displayName: 'Tahmina Akter (Satkhira Desk)',
        photoUrl: '/api/v1/media/portraits/donor-f1.webp',
      },
      {
        email: 'coordinator.national@nurnagarbloodbank.org',
        phoneE164: '+8801711000903',
        displayName: 'Mahmudul Karim (National Desk)',
        photoUrl: '/api/v1/media/portraits/donor-m3.webp',
      },
    ];
    for (const c of coordinatorSpecs) {
      const existing = await prisma.appUser.findUnique({ where: { email: c.email } });
      if (!existing) {
        const created = await prisma.appUser.create({
          data: {
            email: c.email,
            phoneE164: c.phoneE164,
            passwordHash: ctx.donorPasswordHash,
            displayName: c.displayName,
            photoUrl: c.photoUrl,
            preferredLocale: 'bn',
            isActive: true,
          },
        });
        await prisma.userRole.create({
          data: {
            userId: created.id,
            roleId: adminRole.id,
            assignedBy: ctx.adminUserId,
          },
        });
      }
    }
  }

  // 2. Seed 4 additional Bilingual Campaigns (total 8 campaigns with bundled photos)
  const extraCampaigns = [
    {
      slug: 'satkhira-coastal-thalassemia-drive-2026',
      titleBn: 'সাতক্ষীরা ও উপকূলীয় থ্যালাসেমিয়া রক্ত সহায়তা প্রচারাভিযান',
      titleEn: 'Satkhira Coastal Thalassemia Blood Support Initiative',
      summaryBn: 'নিয়মিত থ্যালাসেমিয়া শিশু ও রোগীদের জন্য নির্ধারিত দাতা সংযোগ কার্যক্রম',
      summaryEn: 'Dedicated recurring donor network supporting coastal children with thalassemia.',
      descriptionBn:
        'সাতক্ষীরা সদর ও শ্যামনগর উপজেলার থ্যালাসেমিয়া শিশু রোগীদের জন্য প্রতি মাসে নিয়মিত নিরাপদ রক্তের প্রাপ্যতা নিশ্চিত করতে স্বেচ্ছাসেবী রক্তদাতাদের স্থায়ী প্যানেল গঠন করা হয়েছে।',
      descriptionEn:
        'Building a dependable recurring panel of screened voluntary donors to ensure uninterrupted monthly transfusions for children living with thalassemia across Satkhira.',
      locationTextBn: 'সাতক্ষীরা মেডিকেল কলেজ ও শ্যামনগর স্বাস্থ্য কমপ্লেক্স',
      locationTextEn: 'Satkhira Medical College & Shyamnagar UHC',
      startsAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
      endsAt: new Date(now + 40 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.ONGOING,
      imageUrl: '/api/v1/media/campaigns/hero-donation.webp',
      upazilaId: findUpz('satkhira-sadar').id,
    },
    {
      slug: 'dhaka-medical-voluntary-alliance-2026',
      titleBn: 'ঢাকা-সাতক্ষীরা রেফারেল রোগী জরুরি রক্ত সমন্বয় সেল',
      titleEn: 'Dhaka-Satkhira Referral Emergency Blood Coordination Desk',
      summaryBn: 'ঢাকার সরকারি ও বিশেষায়িত হাসপাতালে চিকিৎসাধীন উপকূলীয় রোগীদের জন্য তাৎক্ষণিক সহায়তা',
      summaryEn: 'Rapid donor mobilization in Dhaka hospitals for referred regional patients.',
      descriptionBn:
        'উন্নত চিকিৎসার জন্য সাতক্ষীরা ও খুলনা থেকে ঢাকা মেডিকেল, বিএসএমএমইউ ও জাতীয় হৃদরোগ ইনস্টিটিউটে রেফারকৃত রোগীদের জরুরি রক্তের প্রয়োজনে ঢাকার স্বেচ্ছাসেবী নেটওয়ার্ক কাজ করছে।',
      descriptionEn:
        'Mobilizing Dhaka-based volunteers for coastal families traveling to DMCH, BSMMU, and specialized national centers in emergencies.',
      locationTextBn: 'শাহবাগ ও ধানমন্ডি, ঢাকা',
      locationTextEn: 'Shahbagh & Dhanmondi, Dhaka',
      startsAt: new Date(now + 5 * 24 * 60 * 60 * 1000),
      endsAt: new Date(now + 35 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/api/v1/media/campaigns/campaign-blood-logistics.webp',
      upazilaId: findUpz('dhanmondi').id,
    },
    {
      slug: 'khulna-university-red-crescent-camp-2026',
      titleBn: 'খুলনা বিভাগীয় স্বেচ্ছাসেবী রক্তদাতা সম্মেলন ও গ্রুপ পরীক্ষা',
      titleEn: 'Khulna Divisional Voluntary Donor Screening & Rally',
      summaryBn: 'বিশ্ববিদ্যালয় ও কলেজ পর্যায়ে বিনামূল্যে রক্তের গ্রুপ ও হিমোগ্লোবিন পরীক্ষা',
      summaryEn: 'Free campus blood grouping, hemoglobin screening, and rapid response signup.',
      descriptionBn:
        'খুলনা ও সাতক্ষীরার শিক্ষা প্রতিষ্ঠানগুলোতে নতুন তরুণ রক্তদাতাদের তালিকাভুক্তি, বিরল গ্রুপ (O-, A-, B-, AB-) সংরক্ষণ তালিকা ও স্বাস্থ্য সচেতনতা কর্মশালা অনুষ্ঠিত হবে।',
      descriptionEn:
        'Campus enrollment drive across Khulna and Satkhira building a verified registry for rare Rh-negative donors and emergency responders.',
      locationTextBn: 'শিববাড়ি ও সোনাডাঙ্গা, খুলনা',
      locationTextEn: 'Shib Bari & Sonadanga, Khulna',
      startsAt: new Date(now + 12 * 24 * 60 * 60 * 1000),
      endsAt: new Date(now + 13 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.UPCOMING,
      imageUrl: '/api/v1/media/campaigns/campaign-rural-camp.webp',
      upazilaId: findUpz('khulna-sadar').id,
    },
    {
      slug: 'sundarbans-coastal-health-blood-drive',
      titleBn: 'গাবুরা-মুন্সিগঞ্জ উপকূলীয় নিরাপদ রক্ত ও প্রসূতি সহায়তা ক্যাম্প',
      titleEn: 'Gabura-Munshiganj Coastal Safe Blood & Maternal Camp',
      summaryBn: 'উপকূলীয় দ্বীপ ইউনিয়নসমূহে সম্পন্ন হওয়া রক্তদাতা নিবন্ধন ও সচেতনতা কর্মসূচি',
      summaryEn: 'Completed rural coastal donor enrollment and maternal blood readiness drive.',
      descriptionBn:
        'শ্যামনগর উপজেলার প্রত্যন্ত গাবুরা, বুড়িগোয়ালিনী, নুরনগর ও মুন্সিগঞ্জ ইউনিয়নে ৬৮ জন নতুন স্বেচ্ছাসেবী রক্তদাতার নিবন্ধন ও জরুরি যোগাযোগ কার্ড বিতরণ সম্পন্ন হয়েছে।',
      descriptionEn:
        'Successfully enrolled 68 new verified voluntary donors across remote Shyamnagar coastal unions including Gabura, Nurnagar, and Munshiganj.',
      locationTextBn: 'নুরনগর, গাবুরা ও মুন্সিগঞ্জ, শ্যামনগর',
      locationTextEn: 'Nurnagar, Gabura & Munshiganj, Shyamnagar',
      startsAt: new Date(now - 48 * 24 * 60 * 60 * 1000),
      endsAt: new Date(now - 46 * 24 * 60 * 60 * 1000),
      status: CampaignStatus.COMPLETED,
      imageUrl: '/api/v1/media/campaigns/donor-community.webp',
      upazilaId: ctx.shyamnagar.id,
    },
  ];

  for (const camp of extraCampaigns) {
    await prisma.campaign.upsert({
      where: { slug: camp.slug },
      update: {
        titleBn: camp.titleBn,
        titleEn: camp.titleEn,
        summaryBn: camp.summaryBn,
        summaryEn: camp.summaryEn,
        descriptionBn: camp.descriptionBn,
        descriptionEn: camp.descriptionEn,
        locationTextBn: camp.locationTextBn,
        locationTextEn: camp.locationTextEn,
        startsAt: camp.startsAt,
        endsAt: camp.endsAt,
        status: camp.status,
        isPublished: true,
        imageUrl: camp.imageUrl,
        upazilaId: camp.upazilaId,
      },
      create: {
        ...camp,
        isPublished: true,
        createdById: ctx.adminUserId,
      },
    });
  }

  // Build quick location pools (priority Satkhira + national diversity across all 8 divisions)
  const satkhiraUpazilaSlugs = [
    'shyamnagar', 'satkhira-sadar', 'kaliganj', 'assasuni', 'tala', 'debhata', 'kalaroa',
  ];
  const satkhiraUpazilas = satkhiraUpazilaSlugs.map((s) => findUpz(s));
  const nationalUpazilas = ctx.upazilas
    .filter((u) => u.parent?.parent?.id)
    .slice(0, 64);
  const upazilaPool = [
    ...satkhiraUpazilas,
    ...satkhiraUpazilas,
    ...nationalUpazilas,
  ];

  const shyamnagarUnions = await prisma.location.findMany({
    where: { type: LocationType.UNION, parentId: ctx.shyamnagar.id },
    select: { id: true, nameBn: true, nameEn: true },
  });

  // 3. Seed 270 Realistic Bulk Donors (+8801722000001 .. +8801722000270 -> 300+ total donors)
  const existingBulkDonorsCount = await prisma.donor.count({
    where: { phoneE164: { startsWith: '+880172200' } },
  });

  if (existingBulkDonorsCount < 270) {
    const existingPhones = new Set(
      (
        await prisma.appUser.findMany({
          where: { phoneE164: { startsWith: '+880172200' } },
          select: { phoneE164: true },
        })
      )
        .map((u) => u.phoneE164)
        .filter((p): p is string => Boolean(p)),
    );

    const userRows: any[] = [];
    const roleRows: any[] = [];
    const donorRows: any[] = [];
    const consentRows: any[] = [];
    const statusHistoryRows: any[] = [];

    for (let i = 0; i < 270; i++) {
      const seq = String(i + 1).padStart(4, '0');
      const phone = `+880172200${seq}`;
      if (existingPhones.has(phone)) continue;

      const email = `donor.${seq}@nurnagarbloodbank.org`;
      const isFemale = i % 3 === 2;
      const gender = isFemale ? Gender.FEMALE : Gender.MALE;
      const firstName = isFemale
        ? FEMALE_FIRST_NAMES[i % FEMALE_FIRST_NAMES.length]
        : MALE_FIRST_NAMES[i % MALE_FIRST_NAMES.length];
      const surname = SURNAMES[(i * 7 + 3) % SURNAMES.length];
      const prefix = !isFemale && i % 4 === 0 ? 'Md. ' : '';
      const fullName = `${prefix}${firstName} ${surname}`;
      const displayName = `${firstName} ${surname}`;

      // ~88% real portrait matching gender, ~12% clean avatar fallback
      const photoUrl =
        i % 9 === 8
          ? null
          : isFemale
            ? FEMALE_PORTRAITS[i % FEMALE_PORTRAITS.length]
            : MALE_PORTRAITS[i % MALE_PORTRAITS.length];

      const bgCode = BLOOD_GROUP_ROTATION[i % BLOOD_GROUP_ROTATION.length];
      const bg = ctx.bgMap.get(bgCode) || Array.from(ctx.bgMap.values())[0];

      // First 110 donors concentrated in Satkhira & Shyamnagar; remaining 160 across Bangladesh
      const upz =
        i < 110
          ? satkhiraUpazilas[i % satkhiraUpazilas.length]
          : upazilaPool[(i * 5) % upazilaPool.length];
      const divId = upz.parent?.parent?.id ?? ctx.shyamnagar.parent!.parent!.id;
      const distId = upz.parent?.id ?? ctx.shyamnagar.parent!.id;
      const unionRow =
        upz.id === ctx.shyamnagar.id && shyamnagarUnions.length > 0
          ? shyamnagarUnions[i % shyamnagarUnions.length]
          : null;

      let approvalStatus: DonorApprovalStatus = DonorApprovalStatus.APPROVED;
      if (i >= 225 && i < 255) approvalStatus = DonorApprovalStatus.PENDING;
      else if (i >= 255 && i < 265) approvalStatus = DonorApprovalStatus.SUSPENDED;
      else if (i >= 265) approvalStatus = DonorApprovalStatus.REJECTED;

      const isAvailable =
        approvalStatus === DonorApprovalStatus.APPROVED && i % 5 !== 4;
      const availabilityStatus = isAvailable
        ? DonorAvailabilityStatus.AVAILABLE
        : DonorAvailabilityStatus.UNAVAILABLE;

      let availabilityMode: 'ALWAYS' | 'WEEKDAYS' | 'DATES' = 'ALWAYS';
      let availableWeekdays: string[] = [];
      let availableDates: string[] = [];
      if (isAvailable && i % 6 === 1) {
        availabilityMode = 'WEEKDAYS';
        availableWeekdays = WEEKDAY_PRESETS[i % WEEKDAY_PRESETS.length];
      } else if (isAvailable && i % 10 === 7) {
        availabilityMode = 'DATES';
        availableDates = [
          new Date(now + 2 * 86400000).toISOString().slice(0, 10),
          new Date(now + 5 * 86400000).toISOString().slice(0, 10),
          new Date(now + 9 * 86400000).toISOString().slice(0, 10),
        ];
      }

      const lastDonationDaysAgo =
        approvalStatus !== DonorApprovalStatus.APPROVED
          ? null
          : isAvailable
            ? 135 + (i % 19) * 16
            : 18 + (i % 75);

      const birthYear = 1978 + (i % 26);
      const birthMonth = String((i % 12) + 1).padStart(2, '0');
      const birthDay = String((i % 27) + 1).padStart(2, '0');

      const userId = randomUUID();
      const donorId = randomUUID();
      const createdAt = new Date(now - (120 - (i % 110)) * 86400000);

      userRows.push({
        id: userId,
        phoneE164: phone,
        email,
        passwordHash: ctx.donorPasswordHash,
        displayName,
        photoUrl,
        preferredLocale: 'bn',
        isActive: approvalStatus !== DonorApprovalStatus.SUSPENDED,
        createdAt,
      });

      roleRows.push({
        id: randomUUID(),
        userId,
        roleId: ctx.donorRoleId,
        assignedBy: ctx.adminUserId,
      });

      const localArea = unionRow
        ? `${unionRow.nameBn} (${unionRow.nameEn})`
        : `${upz.nameBn} (${upz.nameEn})`;

      donorRows.push({
        id: donorId,
        userId,
        fullName,
        displayName,
        photoUrl,
        phoneE164: phone,
        whatsappE164: phone,
        bloodGroupId: bg.id,
        dateOfBirth: new Date(`${birthYear}-${birthMonth}-${birthDay}`),
        gender,
        divisionId: divId,
        districtId: distId,
        upazilaId: upz.id,
        unionId: unionRow?.id ?? null,
        localArea,
        addressLine: `${upz.nameBn}, ${upz.parent?.nameBn ?? 'বাংলাদেশ'}`,
        lastDonationDate:
          lastDonationDaysAgo !== null
            ? new Date(now - lastDonationDaysAgo * 86400000)
            : null,
        approvalStatus,
        availabilityStatus,
        availabilityMode,
        availableWeekdays,
        availableDates,
        availabilityNote: isAvailable
          ? availabilityMode === 'WEEKDAYS'
            ? 'নির্ধারিত সপ্তাহের দিনগুলোতে জরুরি রক্তদানে প্রস্তুত'
            : 'জরুরি প্রয়োজনে রক্তদানে প্রস্তুত'
          : approvalStatus === DonorApprovalStatus.APPROVED
            ? 'সাম্প্রতিক রক্তদানের পর ১২০ দিনের বিরতিতে আছেন'
            : null,
        totalDonationsCount:
          approvalStatus === DonorApprovalStatus.APPROVED ? 1 + (i % 9) : 0,
        reviewedById:
          approvalStatus === DonorApprovalStatus.APPROVED ? ctx.adminUserId : null,
        reviewedAt:
          approvalStatus === DonorApprovalStatus.APPROVED ? createdAt : null,
        createdAt,
      });

      consentRows.push({
        id: randomUUID(),
        donorId,
        sharePhonePublicly: i % 4 !== 3,
        shareWhatsappPublicly: i % 3 !== 2,
        allowEmergencyNotifications: true,
        acceptedTerms: true,
        consentVersion: '1.0',
        isCurrent: true,
      });

      if (approvalStatus === DonorApprovalStatus.APPROVED) {
        statusHistoryRows.push({
          id: randomUUID(),
          donorId,
          actorUserId: ctx.adminUserId,
          previousApprovalStatus: DonorApprovalStatus.PENDING,
          newApprovalStatus: DonorApprovalStatus.APPROVED,
          previousAvailabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          newAvailabilityStatus: availabilityStatus,
          reason: 'Verified voluntary blood donor profile approved',
          createdAt,
        });
      }
    }

    if (userRows.length > 0) {
      await prisma.appUser.createMany({ data: userRows, skipDuplicates: true });
      await prisma.userRole.createMany({ data: roleRows, skipDuplicates: true });
      await prisma.donor.createMany({ data: donorRows, skipDuplicates: true });
      await prisma.donorConsent.createMany({ data: consentRows, skipDuplicates: true });
      if (statusHistoryRows.length > 0) {
        await prisma.donorStatusHistory.createMany({
          data: statusHistoryRows,
          skipDuplicates: true,
        });
      }
    }
  }

  // Load approved donors grouped by blood group for matching requests & donations
  const approvedDonors = await prisma.donor.findMany({
    where: { isDeleted: false, approvalStatus: DonorApprovalStatus.APPROVED },
    select: {
      id: true,
      userId: true,
      bloodGroupId: true,
      upazilaId: true,
      bloodGroup: { select: { code: true } },
    },
    take: 400,
  });

  const donorsByBgCode = new Map<string, typeof approvedDonors>();
  for (const d of approvedDonors) {
    const arr = donorsByBgCode.get(d.bloodGroup.code) ?? [];
    arr.push(d);
    donorsByBgCode.set(d.bloodGroup.code, arr);
  }

  // 4. Seed 36 Additional Multi-Stage Blood Requests (NBB-2026-100013 .. NBB-2026-100048)
  const existingReqNumbers = new Set(
    (
      await prisma.bloodRequest.findMany({
        where: { requestNumber: { startsWith: 'NBB-2026-1000' } },
        select: { requestNumber: true },
      })
    ).map((r) => r.requestNumber),
  );

  const reqPatientNames = [
    'রহিম উদ্দিন', 'আয়েশা সিদ্দিকা', 'সুকুমার মণ্ডল', 'নাজমা বেগম', 'মোস্তাফিজুর রহমান',
    'তানিয়া সুলতানা', 'আব্দুর রাজ্জাক', 'পারভীন আক্তার', 'কামরুজ্জামান', 'মরিয়ম বিবি',
    'শহিদুল ইসলাম', 'রওশন আরা', 'বিকাশ চন্দ্র', 'লায়লা ইয়াসমিন', 'সাইফুল ইসলাম',
    'সাবিনা খাতুন', 'আলমগীর হোসেন', 'নূরজাহান বেগম', 'জাকির হোসেন', 'মমতাজ মহল',
    'দেবাশীষ সরকার', 'রেহানা পারভীন', 'মাহবুব আলম', 'রুবিনা ইয়াসমিন', 'আকবর আলী',
    'সুমনা আক্তার', 'তোফাজ্জল হোসেন', 'খাদিজা খাতুন', 'ইব্রাহিম খলিল', 'ফেরদৌসী বেগম',
    'আনোয়ার হোসেন', 'শামীমা নাসরিন', 'মোশাররফ করিম', 'তাসলিমা খাতুন', 'জিয়াউর রহমান',
    'হোসনে আরা',
  ];

  const reqAttendants = [
    'মনিরুল ইসলাম', 'সোহেল রানা', 'তাপস মণ্ডল', 'রাশেদ আহমেদ', 'আরিফ হোসেন',
    'ফারুক আহমেদ', 'নয়ন সরকার', 'হাবিব উল্লাহ', 'সাজ্জাদ করিম', 'জসিম উদ্দিন',
    'রফিকুল হাসান', 'সবুজ মিয়া',
  ];

  const extraRequestStatuses: Array<{
    status: BloodRequestStatus;
    stage: BloodRequestTrackingStage;
    assignmentStatus: DonorAssignmentStatus | null;
    urgency: UrgencyLevel;
    hoursOffset: number;
  }> = [
    // First 16 ensure EVERY blood group appears in active PUBLISHED urgent requests
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.CRITICAL, hoursOffset: 4 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_NOTIFIED, assignmentStatus: DonorAssignmentStatus.NOTIFIED, urgency: UrgencyLevel.CRITICAL, hoursOffset: 6 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_ACCEPTED, assignmentStatus: DonorAssignmentStatus.ACCEPTED, urgency: UrgencyLevel.URGENT, hoursOffset: 10 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_ON_THE_WAY, assignmentStatus: DonorAssignmentStatus.ON_THE_WAY, urgency: UrgencyLevel.CRITICAL, hoursOffset: 3 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.CRITICAL, hoursOffset: 8 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_NOTIFIED, assignmentStatus: DonorAssignmentStatus.NOTIFIED, urgency: UrgencyLevel.URGENT, hoursOffset: 12 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_ACCEPTED, assignmentStatus: DonorAssignmentStatus.ACCEPTED, urgency: UrgencyLevel.URGENT, hoursOffset: 18 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.CRITICAL, hoursOffset: 5 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_NOTIFIED, assignmentStatus: DonorAssignmentStatus.NOTIFIED, urgency: UrgencyLevel.URGENT, hoursOffset: 14 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.STANDARD, hoursOffset: 24 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_ACCEPTED, assignmentStatus: DonorAssignmentStatus.ACCEPTED, urgency: UrgencyLevel.CRITICAL, hoursOffset: 7 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_ON_THE_WAY, assignmentStatus: DonorAssignmentStatus.ON_THE_WAY, urgency: UrgencyLevel.CRITICAL, hoursOffset: 2 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: 16 },
    { status: BloodRequestStatus.PUBLISHED, stage: BloodRequestTrackingStage.DONOR_NOTIFIED, assignmentStatus: DonorAssignmentStatus.NOTIFIED, urgency: UrgencyLevel.URGENT, hoursOffset: 20 },
    // Pending verification queue (6)
    { status: BloodRequestStatus.PENDING, stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED, assignmentStatus: null, urgency: UrgencyLevel.CRITICAL, hoursOffset: 6 },
    { status: BloodRequestStatus.PENDING, stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: 12 },
    { status: BloodRequestStatus.PENDING, stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED, assignmentStatus: null, urgency: UrgencyLevel.CRITICAL, hoursOffset: 9 },
    { status: BloodRequestStatus.PENDING, stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: 15 },
    { status: BloodRequestStatus.PENDING, stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED, assignmentStatus: null, urgency: UrgencyLevel.STANDARD, hoursOffset: 30 },
    { status: BloodRequestStatus.PENDING, stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: 22 },
    // Verified awaiting donor selection (4)
    { status: BloodRequestStatus.VERIFIED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: 18 },
    { status: BloodRequestStatus.VERIFIED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.CRITICAL, hoursOffset: 9 },
    { status: BloodRequestStatus.VERIFIED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: 26 },
    { status: BloodRequestStatus.VERIFIED, stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN, assignmentStatus: null, urgency: UrgencyLevel.STANDARD, hoursOffset: 36 },
    // Fulfilled completed hospital cases (8)
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.CRITICAL, hoursOffset: -48 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.URGENT, hoursOffset: -96 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.CRITICAL, hoursOffset: -144 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.URGENT, hoursOffset: -216 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.STANDARD, hoursOffset: -312 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.CRITICAL, hoursOffset: -420 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.URGENT, hoursOffset: -540 },
    { status: BloodRequestStatus.FULFILLED, stage: BloodRequestTrackingStage.BLOOD_RECEIVED, assignmentStatus: DonorAssignmentStatus.COMPLETED, urgency: UrgencyLevel.CRITICAL, hoursOffset: -720 },
    // Cancelled & Expired (4)
    { status: BloodRequestStatus.CANCELLED, stage: BloodRequestTrackingStage.APPLICATION_CANCELLED, assignmentStatus: null, urgency: UrgencyLevel.STANDARD, hoursOffset: -36 },
    { status: BloodRequestStatus.EXPIRED, stage: BloodRequestTrackingStage.APPLICATION_EXPIRED, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: -60 },
    { status: BloodRequestStatus.CANCELLED, stage: BloodRequestTrackingStage.APPLICATION_CANCELLED, assignmentStatus: null, urgency: UrgencyLevel.URGENT, hoursOffset: -110 },
    { status: BloodRequestStatus.EXPIRED, stage: BloodRequestTrackingStage.APPLICATION_EXPIRED, assignmentStatus: null, urgency: UrgencyLevel.STANDARD, hoursOffset: -180 },
  ];

  const allBgCodes = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
  const reqRows: any[] = [];
  const trackingRows: any[] = [];
  const reqHistoryRows: any[] = [];
  const assignRows: any[] = [];
  const assignHistoryRows: any[] = [];
  const reqDonationRows: any[] = [];
  const reqConfirmRows: any[] = [];

  for (let i = 0; i < extraRequestStatuses.length; i++) {
    const reqNum = `NBB-2026-${100013 + i}`;
    if (existingReqNumbers.has(reqNum)) continue;

    const spec = extraRequestStatuses[i];
    const bgCode = allBgCodes[i % allBgCodes.length];
    const bg = ctx.bgMap.get(bgCode) || Array.from(ctx.bgMap.values())[0];
    const hosp = HOSPITAL_TEMPLATES[i % HOSPITAL_TEMPLATES.length];
    const upz = findUpz(hosp.slug);
    const divId = upz.parent?.parent?.id ?? ctx.shyamnagar.parent!.parent!.id;
    const distId = upz.parent?.id ?? ctx.shyamnagar.parent!.id;

    const bgDonors = donorsByBgCode.get(bgCode) ?? approvedDonors;
    const matchedDonor =
      spec.assignmentStatus && bgDonors.length > 0
        ? bgDonors[i % bgDonors.length]
        : null;

    const requiredAt = new Date(now + spec.hoursOffset * 3600000);
    const submittedAt = new Date(
      spec.hoursOffset > 0
        ? now - (2 + (i % 10)) * 3600000
        : requiredAt.getTime() - 4 * 3600000,
    );
    const expiresAt =
      spec.status === BloodRequestStatus.EXPIRED
        ? new Date(now - 12 * 3600000)
        : new Date(Math.max(now, requiredAt.getTime()) + 72 * 3600000);

    const isApproved = spec.status !== BloodRequestStatus.PENDING;
    const verifiedAt = isApproved
      ? new Date(submittedAt.getTime() + 18 * 60000)
      : null;
    const publishedAt =
      spec.status === BloodRequestStatus.PUBLISHED ||
      spec.status === BloodRequestStatus.FULFILLED
        ? new Date(submittedAt.getTime() + 25 * 60000)
        : null;
    const donorAssignedAt = matchedDonor
      ? new Date(submittedAt.getTime() + 35 * 60000)
      : null;
    const donorNotifiedAt = matchedDonor
      ? new Date(submittedAt.getTime() + 38 * 60000)
      : null;
    const donorAcceptedAt =
      matchedDonor &&
      (spec.assignmentStatus === DonorAssignmentStatus.ACCEPTED ||
        spec.assignmentStatus === DonorAssignmentStatus.ON_THE_WAY ||
        spec.assignmentStatus === DonorAssignmentStatus.COMPLETED)
        ? new Date(submittedAt.getTime() + 52 * 60000)
        : null;
    const donorOnTheWayAt =
      matchedDonor &&
      (spec.assignmentStatus === DonorAssignmentStatus.ON_THE_WAY ||
        spec.assignmentStatus === DonorAssignmentStatus.COMPLETED)
        ? new Date(submittedAt.getTime() + 80 * 60000)
        : null;
    const bloodReceivedAt =
      spec.status === BloodRequestStatus.FULFILLED
        ? new Date(requiredAt.getTime() + 30 * 60000)
        : null;

    const reqId = randomUUID();
    const contactPhone = `+880182200${String(13 + i).padStart(4, '0')}`;
    const unitsNeeded = i % 5 === 0 ? 2 : 1;

    reqRows.push({
      id: reqId,
      requestNumber: reqNum,
      patientName: reqPatientNames[i % reqPatientNames.length],
      contactPersonName: reqAttendants[i % reqAttendants.length],
      contactPhoneE164: contactPhone,
      contactWhatsappE164: contactPhone,
      bloodGroupId: bg.id,
      unitsNeeded,
      hospitalName: hosp.name,
      divisionId: divId,
      districtId: distId,
      upazilaId: upz.id,
      addressDetails: `${hosp.area}, জরুরি ওয়ার্ড / ব্লাড ব্যাংক কাউন্টার`,
      requiredAt,
      urgencyLevel: spec.urgency,
      description: `${bgCode} গ্রুপের ${unitsNeeded} ব্যাগ রক্ত ${hosp.name}-এ চিকিৎসাধীন রোগীর জন্য প্রয়োজন।`,
      publicationConsent: true,
      contactSharingConsent: true,
      status: spec.status,
      trackingStage: spec.stage,
      assignedDonorId: matchedDonor?.id ?? null,
      verifiedById: isApproved ? ctx.adminUserId : null,
      verifiedAt,
      publishedAt,
      donorAssignedAt,
      donorNotifiedAt,
      donorAcceptedAt,
      donorOnTheWayAt,
      bloodReceivedAt,
      fulfilledAt: bloodReceivedAt,
      expiresAt,
      createdAt: submittedAt,
    });

    trackingRows.push({
      id: randomUUID(),
      bloodRequestId: reqId,
      trackingNumber: reqNum,
      trackingTokenHash: hashTrackingToken(`showcase-track-${100013 + i}`),
      trackingUrl: `${ctx.baseFrontendUrl}/track/${reqNum}`,
      currentStage: spec.stage,
      submittedAt,
      approvedAt: verifiedAt,
      donorAssignedAt,
      donorNotifiedAt,
      donorAcceptedAt,
      donorOnTheWayAt,
      bloodReceivedAt,
      lastChangedByType: isApproved ? 'ADMIN' : 'APPLICANT',
      lastChangedByUserId: isApproved ? ctx.adminUserId : null,
    });

    reqHistoryRows.push({
      id: randomUUID(),
      bloodRequestId: reqId,
      changedByType: 'APPLICANT',
      changedByLabel: reqAttendants[i % reqAttendants.length],
      previousStatus: null,
      newStatus: BloodRequestStatus.PENDING,
      previousStage: null,
      newStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
      reason: 'Emergency blood application submitted online',
      createdAt: submittedAt,
    });

    if (isApproved) {
      reqHistoryRows.push({
        id: randomUUID(),
        bloodRequestId: reqId,
        actorUserId: ctx.adminUserId,
        changedByType: 'ADMIN',
        changedByLabel: ctx.adminDisplayName,
        previousStatus: BloodRequestStatus.PENDING,
        newStatus: spec.status,
        previousStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
        newStage: spec.stage,
        reason: `Verified and transitioned to ${spec.stage}`,
        createdAt: verifiedAt || new Date(),
      });
    }

    if (matchedDonor && spec.assignmentStatus) {
      const assignId = randomUUID();
      assignRows.push({
        id: assignId,
        bloodRequestId: reqId,
        donorId: matchedDonor.id,
        assignedById: ctx.adminUserId,
        status: spec.assignmentStatus,
        isActive: spec.status !== BloodRequestStatus.FULFILLED,
        assignedAt: donorAssignedAt || submittedAt,
        notifiedAt: donorNotifiedAt,
        respondedAt: donorAcceptedAt,
        onTheWayAt: donorOnTheWayAt,
        completedAt: bloodReceivedAt,
        notes: `Same blood group (${bgCode}) donor matched near ${hosp.name}`,
      });

      assignHistoryRows.push({
        id: randomUUID(),
        assignmentId: assignId,
        actorUserId: ctx.adminUserId,
        changedByType: 'ADMIN',
        previousStatus: null,
        newStatus: spec.assignmentStatus,
        reason: `Assigned verified ${bgCode} donor`,
        createdAt: donorAssignedAt || submittedAt,
      });

      if (spec.status === BloodRequestStatus.FULFILLED) {
        const donationId = randomUUID();
        reqDonationRows.push({
          id: donationId,
          donorId: matchedDonor.id,
          bloodRequestId: reqId,
          assignmentId: assignId,
          bloodGroupId: bg.id,
          locationUpazilaId: upz.id,
          hospitalName: hosp.name,
          donationDate: bloodReceivedAt || requiredAt,
          units: unitsNeeded,
          recordedById: ctx.adminUserId,
          verified: true,
          recipientConsentGranted: i % 2 === 0,
          notes: `Completed blood support for ${reqNum}`,
        });

        reqConfirmRows.push({
          id: randomUUID(),
          donationId,
          bloodRequestId: reqId,
          assignmentId: assignId,
          confirmedByRole: 'ADMIN',
          confirmedByUserId: ctx.adminUserId,
          confirmationMethod: 'ADMIN_VERIFIED',
          recipientConsentGranted: i % 2 === 0,
          notes: 'Blood receipt verified and logged by coordination desk',
          confirmedAt: bloodReceivedAt || requiredAt,
        });
      }
    }
  }

  if (reqRows.length > 0) {
    await prisma.bloodRequest.createMany({ data: reqRows, skipDuplicates: true });
    await prisma.bloodRequestTracking.createMany({
      data: trackingRows,
      skipDuplicates: true,
    });
    await prisma.bloodRequestStatusHistory.createMany({
      data: reqHistoryRows,
      skipDuplicates: true,
    });
    if (assignRows.length > 0) {
      await prisma.donorAssignment.createMany({
        data: assignRows,
        skipDuplicates: true,
      });
      await prisma.donorAssignmentStatusHistory.createMany({
        data: assignHistoryRows,
        skipDuplicates: true,
      });
    }
    if (reqDonationRows.length > 0) {
      await prisma.donation.createMany({
        data: reqDonationRows,
        skipDuplicates: true,
      });
      await prisma.donationConfirmation.createMany({
        data: reqConfirmRows,
        skipDuplicates: true,
      });
    }
  }

  // 5. Seed 150 Historical Verified Donations over the past 12 months (populates Admin Reports & Analytics)
  const existingDonationsCount = await prisma.donation.count();
  if (existingDonationsCount < 140 && approvedDonors.length > 0) {
    const needed = 155 - existingDonationsCount;
    const histDonations: any[] = [];
    for (let i = 0; i < needed; i++) {
      const donor = approvedDonors[(i * 7) % approvedDonors.length];
      const hosp = HOSPITAL_TEMPLATES[i % HOSPITAL_TEMPLATES.length];
      const upz = findUpz(hosp.slug);
      // Spread across last 340 days (~12 months)
      const daysAgo = 3 + Math.floor((i * 335) / Math.max(needed, 1));
      const donationDate = new Date(now - daysAgo * 86400000);
      histDonations.push({
        id: randomUUID(),
        donorId: donor.id,
        bloodRequestId: null,
        assignmentId: null,
        bloodGroupId: donor.bloodGroupId,
        locationUpazilaId: donor.upazilaId || upz.id,
        hospitalName: hosp.name,
        donationDate,
        units: i % 8 === 0 ? 2 : 1,
        recordedById: ctx.adminUserId,
        verified: true,
        recipientConsentGranted: i % 3 === 0,
        notes: 'Verified voluntary community blood donation record',
        createdAt: donationDate,
      });
    }
    await prisma.donation.createMany({
      data: histDonations,
      skipDuplicates: true,
    });
  }

  // 6. Seed 36 Operational Audit Logs (populates Admin Dashboard Recent Activity & Audit Logs page)
  const existingAuditCount = await prisma.auditLog.count();
  if (existingAuditCount < 25) {
    const auditActions = [
      { action: 'DONOR_APPROVED', entityType: 'Donor', note: 'Approved voluntary donor after phone & group verification' },
      { action: 'BLOOD_REQUEST_VERIFIED', entityType: 'BloodRequest', note: 'Verified patient hospital admission & emergency contact' },
      { action: 'DONOR_ASSIGNED', entityType: 'DonorAssignment', note: 'Matched same blood group donor near hospital' },
      { action: 'BLOOD_RECEIPT_CONFIRMED', entityType: 'DonationConfirmation', note: 'Confirmed successful hospital blood transfusion' },
      { action: 'DONATION_RECORDED', entityType: 'Donation', note: 'Logged verified blood unit & updated donor cooldown' },
      { action: 'CAMPAIGN_UPSERTED', entityType: 'Campaign', note: 'Published regional voluntary blood donation camp' },
      { action: 'SYSTEM_SETTING_UPDATED', entityType: 'SystemSetting', note: 'Verified admin emergency alert routing configuration' },
      { action: 'REPORT_EXPORTED', entityType: 'ReportExportJob', note: 'Generated monthly donor & blood group readiness summary' },
    ];
    const auditRows = Array.from({ length: 36 }, (_, i) => {
      const entry = auditActions[i % auditActions.length];
      return {
        id: randomUUID(),
        actorUserId: ctx.adminUserId,
        actorRole: 'SUPER_ADMIN',
        action: entry.action,
        entityType: entry.entityType,
        entityId: `NBB-2026-1000${String((i % 40) + 1).padStart(2, '0')}`,
        newData: {
          summary: entry.note,
          sequence: i + 1,
        },
        ipAddress: '103.92.14.20',
        userAgent: 'Nurnagar Blood Bank Coordination Portal',
        createdAt: new Date(now - i * 4 * 3600000),
      };
    });
    await prisma.auditLog.createMany({ data: auditRows, skipDuplicates: true });
  }

  // 7. Seed 24 Additional Donor In-App Notifications across active donors
  const existingTotalNotifs = await prisma.notification.count();
  if (existingTotalNotifs < 18 && approvedDonors.length > 0) {
    const notifRows = approvedDonors.slice(0, 24).map((d, idx) => ({
      id: randomUUID(),
      recipientUserId: d.userId,
      recipientDonorId: d.id,
      channel: NotificationChannel.IN_APP,
      templateKey: idx % 2 === 0 ? 'CAMPAIGN_INVITE' : 'ELIGIBILITY_READY',
      locale: 'bn',
      titleBn:
        idx % 2 === 0
          ? 'আসন্ন স্বেচ্ছাসেবী রক্তদান ক্যাম্পের আমন্ত্রণ'
          : 'আপনি পুনরায় রক্তদানের জন্য উপযুক্ত হয়েছেন',
      titleEn:
        idx % 2 === 0
          ? 'Upcoming Voluntary Blood Camp Invitation'
          : 'You are eligible to donate blood again',
      messageBn:
        idx % 2 === 0
          ? 'নুরনগর ও শ্যামনগর অঞ্চলের আসন্ন রক্তদান ও সচেতনতা ক্যাম্পে অংশগ্রহণের জন্য আপনার প্রাপ্যতা যাচাই করুন।'
          : '১২০ দিনের বিরতি সম্পন্ন হওয়ায় আপনি জরুরি প্রয়োজনে রক্তদানের জন্য প্রস্তুত স্ট্যাটাস সক্রিয় রাখতে পারেন।',
      messageEn:
        idx % 2 === 0
          ? 'Join our upcoming coastal voluntary blood donation awareness drive in Shyamnagar & Satkhira.'
          : 'Your 120-day cooldown window is complete. Keep your availability updated to help urgent patients.',
      status: NotificationStatus.SENT,
      sentAt: new Date(now - (idx + 1) * 12 * 3600000),
      readAt: idx % 3 === 0 ? new Date(now - idx * 6 * 3600000) : null,
    }));
    await prisma.notification.createMany({ data: notifRows, skipDuplicates: true });
  }
}
