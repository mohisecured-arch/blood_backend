import { DonorAvailabilityStatus } from '@prisma/client';

export const VALID_WEEKDAYS = [
  'SUN',
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
] as const;

export type WeekdayCode = (typeof VALID_WEEKDAYS)[number];

const WEEKDAY_LABELS: Record<WeekdayCode, { bn: string; en: string }> = {
  SUN: { bn: 'রবি', en: 'Sun' },
  MON: { bn: 'সোম', en: 'Mon' },
  TUE: { bn: 'মঙ্গল', en: 'Tue' },
  WED: { bn: 'বুধ', en: 'Wed' },
  THU: { bn: 'বৃহঃ', en: 'Thu' },
  FRI: { bn: 'শুক্র', en: 'Fri' },
  SAT: { bn: 'শনি', en: 'Sat' },
};

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export function formatDhakaDateStr(date: Date = new Date()): string {
  const dhaka = new Date(date.getTime() + DHAKA_OFFSET_MS);
  const y = dhaka.getUTCFullYear();
  const m = String(dhaka.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dhaka.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDhakaWeekday(date: Date = new Date()): WeekdayCode {
  const dhaka = new Date(date.getTime() + DHAKA_OFFSET_MS);
  return VALID_WEEKDAYS[dhaka.getUTCDay()];
}

export interface DonorScheduleInput {
  availabilityStatus: DonorAvailabilityStatus | string;
  availabilityMode?: string | null;
  availableWeekdays?: string[] | null;
  availableDates?: string[] | null;
  availableFromDate?: Date | string | null;
  availableToDate?: Date | string | null;
  availabilityNote?: string | null;
}

export interface ComputedDonorSchedule {
  availabilityMode: 'ALWAYS' | 'WEEKDAYS' | 'DATES';
  availableWeekdays: WeekdayCode[];
  availableDates: string[];
  availableFromDate: string | null;
  availableToDate: string | null;
  availabilityNote: string | null;
  isAvailableOnDate: boolean;
  effectiveStatus: 'AVAILABLE_TODAY' | 'SCHEDULED' | 'UNAVAILABLE';
  summaryBn: string;
  summaryEn: string;
}

function toDateOnlyStr(val?: Date | string | null): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : formatDhakaDateStr(parsed);
  }
  return Number.isNaN(val.getTime()) ? null : formatDhakaDateStr(val);
}

export function computeDonorScheduleStatus(
  donor: DonorScheduleInput,
  targetDate: Date = new Date(),
): ComputedDonorSchedule {
  const weekdays = (donor.availableWeekdays ?? []).filter((w): w is WeekdayCode =>
    (VALID_WEEKDAYS as readonly string[]).includes(w),
  );
  const dates = [...new Set((donor.availableDates ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  const fromDate = toDateOnlyStr(donor.availableFromDate);
  const toDate = toDateOnlyStr(donor.availableToDate);
  const rawMode = (donor.availabilityMode ?? 'ALWAYS').toUpperCase();
  const mode: 'ALWAYS' | 'WEEKDAYS' | 'DATES' =
    rawMode === 'WEEKDAYS' || rawMode === 'DATES'
      ? rawMode
      : weekdays.length > 0
        ? 'WEEKDAYS'
        : dates.length > 0 || fromDate || toDate
          ? 'DATES'
          : 'ALWAYS';

  const note = donor.availabilityNote?.trim() || null;

  if (donor.availabilityStatus !== DonorAvailabilityStatus.AVAILABLE) {
    return {
      availabilityMode: mode,
      availableWeekdays: weekdays,
      availableDates: dates,
      availableFromDate: fromDate,
      availableToDate: toDate,
      availabilityNote: note,
      isAvailableOnDate: false,
      effectiveStatus: 'UNAVAILABLE',
      summaryBn: note ? `সাময়িকভাবে অপ্রস্তুত (${note})` : 'সাময়িকভাবে অপ্রস্তুত',
      summaryEn: note ? `Unavailable (${note})` : 'Temporarily Unavailable',
    };
  }

  const targetDateStr = formatDhakaDateStr(targetDate);
  const targetWeekday = getDhakaWeekday(targetDate);

  let matches = true;
  if (fromDate && targetDateStr < fromDate) matches = false;
  if (toDate && targetDateStr > toDate) matches = false;

  if (matches) {
    if (mode === 'WEEKDAYS' && weekdays.length > 0) {
      matches = weekdays.includes(targetWeekday) || dates.includes(targetDateStr);
    } else if (mode === 'DATES') {
      if (dates.length > 0) {
        matches = dates.includes(targetDateStr);
      } else if (fromDate || toDate) {
        matches = true; // already checked range above
      }
    } else if (weekdays.length > 0 || dates.length > 0) {
      matches = weekdays.includes(targetWeekday) || dates.includes(targetDateStr);
    }
  }

  let summaryBn = 'সর্বদা রক্তদানে প্রস্তুত';
  let summaryEn = 'Available Anytime';

  if (weekdays.length > 0 && mode === 'WEEKDAYS') {
    summaryBn = `প্রতি ${weekdays.map((w) => WEEKDAY_LABELS[w].bn).join(', ')}`;
    summaryEn = `Every ${weekdays.map((w) => WEEKDAY_LABELS[w].en).join(', ')}`;
  } else if (dates.length > 0) {
    const preview = dates.slice(0, 3).join(', ');
    summaryBn =
      dates.length > 3
        ? `নির্দিষ্ট তারিখ: ${preview} (+${dates.length - 3})`
        : `নির্দিষ্ট তারিখ: ${preview}`;
    summaryEn =
      dates.length > 3
        ? `Dates: ${preview} (+${dates.length - 3})`
        : `Dates: ${preview}`;
  } else if (fromDate || toDate) {
    summaryBn = `সময়সীমা: ${fromDate ?? '...'} থেকে ${toDate ?? '...'}`;
    summaryEn = `Window: ${fromDate ?? '...'} to ${toDate ?? '...'}`;
  }

  return {
    availabilityMode: mode,
    availableWeekdays: weekdays,
    availableDates: dates,
    availableFromDate: fromDate,
    availableToDate: toDate,
    availabilityNote: note,
    isAvailableOnDate: matches,
    effectiveStatus: matches ? 'AVAILABLE_TODAY' : 'SCHEDULED',
    summaryBn,
    summaryEn,
  };
}

export type MatchProximityTier =
  | 'EXACT_UNION'
  | 'SAME_UPAZILA'
  | 'SAME_DISTRICT'
  | 'SAME_DIVISION'
  | 'OTHER_AREA';

export function computeNearestDonorScore(
  donor: {
    divisionId?: string | null;
    districtId: string;
    upazilaId: string;
    unionId?: string | null;
    localArea?: string | null;
  },
  request: {
    divisionId?: string | null;
    districtId: string;
    upazilaId: string;
    unionId?: string | null;
    hospitalName?: string | null;
    addressDetails?: string | null;
  },
  schedule: ComputedDonorSchedule,
  isEligibleByDate: boolean,
): {
  score: number;
  matchTier: MatchProximityTier;
  distanceLabelEn: string;
  distanceLabelBn: string;
} {
  let matchTier: MatchProximityTier = 'OTHER_AREA';
  let areaScore = 0;
  let distanceLabelEn = 'Other Area';
  let distanceLabelBn = 'অন্য এলাকা';

  if (donor.unionId && request.unionId && donor.unionId === request.unionId) {
    matchTier = 'EXACT_UNION';
    areaScore = 40;
    distanceLabelEn = 'Nearest (Same Union)';
    distanceLabelBn = 'সবচেয়ে নিকটবর্তী (একই ইউনিয়ন)';
  } else if (donor.upazilaId === request.upazilaId) {
    matchTier = 'SAME_UPAZILA';
    areaScore = 30;
    distanceLabelEn = 'Near (Same Upazila)';
    distanceLabelBn = 'নিকটবর্তী (একই উপজেলা)';
  } else if (donor.districtId === request.districtId) {
    matchTier = 'SAME_DISTRICT';
    areaScore = 20;
    distanceLabelEn = 'Same District';
    distanceLabelBn = 'একই জেলা';
  } else if (
    donor.divisionId &&
    request.divisionId &&
    donor.divisionId === request.divisionId
  ) {
    matchTier = 'SAME_DIVISION';
    areaScore = 10;
    distanceLabelEn = 'Same Division';
    distanceLabelBn = 'একই বিভাগ';
  }

  let localAreaBonus = 0;
  const local = donor.localArea?.trim().toLowerCase();
  const haystack = `${request.hospitalName ?? ''} ${request.addressDetails ?? ''}`.toLowerCase();
  if (local && local.length >= 3 && haystack.includes(local)) {
    localAreaBonus = 4;
  }

  const availBonus =
    schedule.effectiveStatus === 'AVAILABLE_TODAY'
      ? 6
      : schedule.effectiveStatus === 'SCHEDULED'
        ? 2
        : 0;
  const eligibleBonus = isEligibleByDate ? 3 : 0;

  return {
    score: areaScore + localAreaBonus + availBonus + eligibleBonus,
    matchTier,
    distanceLabelEn,
    distanceLabelBn,
  };
}

const MALE_DONOR_PHOTOS = [
  '/images/donors/donor-m1.jpg',
  '/images/donors/donor-m2.jpg',
  '/images/donors/donor-m3.jpg',
  '/images/donors/donor-m4.jpg',
];

const FEMALE_DONOR_PHOTOS = [
  '/images/donors/donor-f1.jpg',
  '/images/donors/donor-f2.jpg',
];

export function resolveDonorPhotoUrl(params: {
  id?: string | null;
  photoUrl?: string | null;
  gender?: string | null;
  displayName?: string | null;
}): string {
  const raw = params.photoUrl?.trim();
  if (raw) return raw;

  const seedStr = `${params.id ?? ''}${params.displayName ?? ''}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }

  const pool =
    params.gender === 'FEMALE' ? FEMALE_DONOR_PHOTOS : MALE_DONOR_PHOTOS;
  return pool[hash % pool.length];
}
