import { DonorAvailabilityStatus } from '@prisma/client';
import {
  computeDonorScheduleStatus,
  computeNearestDonorScore,
  formatDhakaDateStr,
  getDhakaWeekday,
} from './donor-availability.util';

describe('donor-availability.util', () => {
  it('evaluates weekday schedules in Asia/Dhaka timezone', () => {
    // 2026-11-28T10:00:00Z is Saturday in Dhaka (16:00 UTC+6)
    const satDate = new Date('2026-11-28T10:00:00Z');
    expect(formatDhakaDateStr(satDate)).toBe('2026-11-28');
    expect(getDhakaWeekday(satDate)).toBe('SAT');

    const schedule = computeDonorScheduleStatus(
      {
        availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
        availabilityMode: 'WEEKDAYS',
        availableWeekdays: ['FRI', 'SAT'],
      },
      satDate,
    );
    expect(schedule.isAvailableOnDate).toBe(true);
    expect(schedule.effectiveStatus).toBe('AVAILABLE_TODAY');

    // Sunday should report SCHEDULED (not available on Sunday)
    const sunDate = new Date('2026-11-29T10:00:00Z');
    const sunSchedule = computeDonorScheduleStatus(
      {
        availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
        availabilityMode: 'WEEKDAYS',
        availableWeekdays: ['FRI', 'SAT'],
      },
      sunDate,
    );
    expect(sunSchedule.isAvailableOnDate).toBe(false);
    expect(sunSchedule.effectiveStatus).toBe('SCHEDULED');
  });

  it('evaluates specific dates and date windows accurately', () => {
    const target = new Date('2026-12-05T06:00:00Z');
    const match = computeDonorScheduleStatus(
      {
        availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
        availabilityMode: 'DATES',
        availableDates: ['2026-12-01', '2026-12-05'],
      },
      target,
    );
    expect(match.isAvailableOnDate).toBe(true);
    expect(match.effectiveStatus).toBe('AVAILABLE_TODAY');

    const unavail = computeDonorScheduleStatus(
      {
        availabilityStatus: DonorAvailabilityStatus.UNAVAILABLE,
        availabilityMode: 'DATES',
        availableDates: ['2026-12-05'],
      },
      target,
    );
    expect(unavail.isAvailableOnDate).toBe(false);
    expect(unavail.effectiveStatus).toBe('UNAVAILABLE');
  });

  it('scores nearest area donors higher (exact union > upazila > district > division)', () => {
    const schedule = computeDonorScheduleStatus({
      availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
    });
    const req = {
      divisionId: 'div-1',
      districtId: 'dist-1',
      upazilaId: 'upz-1',
      unionId: 'uni-1',
      hospitalName: 'Nurnagar Clinic',
    };

    const unionDonor = computeNearestDonorScore(
      { divisionId: 'div-1', districtId: 'dist-1', upazilaId: 'upz-1', unionId: 'uni-1', localArea: 'Nurnagar' },
      req,
      schedule,
      true,
    );
    const upazilaDonor = computeNearestDonorScore(
      { divisionId: 'div-1', districtId: 'dist-1', upazilaId: 'upz-1', unionId: 'uni-2' },
      req,
      schedule,
      true,
    );
    const districtDonor = computeNearestDonorScore(
      { divisionId: 'div-1', districtId: 'dist-1', upazilaId: 'upz-2' },
      req,
      schedule,
      true,
    );

    expect(unionDonor.matchTier).toBe('EXACT_UNION');
    expect(upazilaDonor.matchTier).toBe('SAME_UPAZILA');
    expect(districtDonor.matchTier).toBe('SAME_DISTRICT');
    expect(unionDonor.score).toBeGreaterThan(upazilaDonor.score);
    expect(upazilaDonor.score).toBeGreaterThan(districtDonor.score);
  });
});
