import { BadRequestException, Injectable } from '@nestjs/common';
import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  DonorApprovalStatus,
  DonorAssignmentStatus,
  DonorAvailabilityStatus,
  Prisma,
  UrgencyLevel,
} from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { computeDonorScheduleStatus } from '../../common/utils/donor-availability.util';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface ReportFilterInput {
  bloodGroupId?: string;
  approvalStatus?: DonorApprovalStatus;
  availabilityStatus?: DonorAvailabilityStatus;
  status?: BloodRequestStatus;
  trackingStage?: BloodRequestTrackingStage;
  urgencyLevel?: UrgencyLevel;
  divisionId?: string;
  districtId?: string;
  upazilaId?: string;
  unionId?: string;
  hospital?: string;
  period?: 'daily' | 'weekly' | 'monthly' | 'yearly';
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvWithMeta(
  title: string,
  metaLines: Array<[string, string | number]>,
  headers: string[],
  rows: unknown[][],
): string {
  const preamble = [
    [title],
    ...metaLines,
    [],
    headers,
    ...rows,
  ];
  return '\uFEFF' + preamble.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

function formatDhakaTimestamp(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date) + ' (BST)';
}

function buildDatePeriodKey(
  date: Date,
  period: 'daily' | 'weekly' | 'monthly' | 'yearly',
): string {
  const iso = date.toISOString();
  if (period === 'yearly') return iso.slice(0, 4);
  if (period === 'monthly') return iso.slice(0, 7);
  if (period === 'daily') return iso.slice(0, 10);
  // Weekly: ISO week Monday start
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - day + 1);
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getPublicStatistics() {
    const now = new Date();
    const [
      approvedDonors,
      availableDonors,
      totalDonations,
      activeRequests,
      fulfilledRequests,
      coveredDistrictGroups,
      coveredUpazilaGroups,
      bloodGroupCountsRaw,
    ] = await Promise.all([
      this.prisma.donor.count({
        where: { approvalStatus: DonorApprovalStatus.APPROVED, isDeleted: false },
      }),
      this.prisma.donor.count({
        where: {
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          isDeleted: false,
        },
      }),
      this.prisma.donation.count({ where: { verified: true } }),
      this.prisma.bloodRequest.count({
        where: {
          status: {
            in: [BloodRequestStatus.PUBLISHED, BloodRequestStatus.DONOR_CONTACTED],
          },
          publicationConsent: true,
          expiresAt: { gt: now },
        },
      }),
      this.prisma.bloodRequest.count({
        where: { status: BloodRequestStatus.FULFILLED },
      }),
      this.prisma.donor.groupBy({
        by: ['districtId'],
        where: { approvalStatus: DonorApprovalStatus.APPROVED, isDeleted: false },
      }),
      this.prisma.donor.groupBy({
        by: ['upazilaId'],
        where: { approvalStatus: DonorApprovalStatus.APPROVED, isDeleted: false },
      }),
      this.prisma.donor.groupBy({
        by: ['bloodGroupId'],
        where: {
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          isDeleted: false,
        },
        _count: { _all: true },
      }),
    ]);

    const bloodGroups = await this.prisma.bloodGroup.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    const bgMap = new Map(
      bloodGroupCountsRaw.map((b) => [b.bloodGroupId, b._count._all]),
    );
    const bloodGroupCounts = bloodGroupCountsRaw.reduce<Record<string, number>>(
      (acc, row) => {
        acc[row.bloodGroupId] = row._count._all;
        return acc;
      },
      {},
    );

    return {
      approvedDonors,
      availableDonors,
      totalDonations,
      activeRequests,
      fulfilledRequests,
      coveredDistricts: coveredDistrictGroups.length,
      coveredUpazilas: coveredUpazilaGroups.length,
      bloodGroupCounts,
      bloodGroupBreakdown: bloodGroups.map((bg) => ({
        id: bg.id,
        code: bg.code,
        nameEn: bg.nameEn,
        nameBn: bg.nameBn,
        availableCount: bgMap.get(bg.id) ?? 0,
      })),
    };
  }

  async getAdminDashboard() {
    const now = new Date();
    const [
      totalDonors,
      pendingDonors,
      approvedDonors,
      availableDonors,
      suspendedDonors,
      pendingRequests,
      publishedRequests,
      fulfilledRequests,
      totalDonations,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.donor.count({ where: { isDeleted: false } }),
      this.prisma.donor.count({
        where: { approvalStatus: DonorApprovalStatus.PENDING, isDeleted: false },
      }),
      this.prisma.donor.count({
        where: { approvalStatus: DonorApprovalStatus.APPROVED, isDeleted: false },
      }),
      this.prisma.donor.count({
        where: {
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          isDeleted: false,
        },
      }),
      this.prisma.donor.count({
        where: { approvalStatus: DonorApprovalStatus.SUSPENDED, isDeleted: false },
      }),
      this.prisma.bloodRequest.count({
        where: { status: BloodRequestStatus.PENDING },
      }),
      this.prisma.bloodRequest.count({
        where: {
          status: {
            in: [BloodRequestStatus.PUBLISHED, BloodRequestStatus.DONOR_CONTACTED],
          },
          expiresAt: { gt: now },
        },
      }),
      this.prisma.bloodRequest.count({
        where: { status: BloodRequestStatus.FULFILLED },
      }),
      this.prisma.donation.count(),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          actorUser: { select: { id: true, displayName: true, email: true } },
        },
      }),
    ]);

    return {
      donors: {
        total: totalDonors,
        pending: pendingDonors,
        approved: approvedDonors,
        available: availableDonors,
        suspended: suspendedDonors,
      },
      requests: {
        pending: pendingRequests,
        activePublished: publishedRequests,
        fulfilled: fulfilledRequests,
      },
      donations: {
        total: totalDonations,
      },
      recentAuditLogs,
    };
  }

  async getDonorReport() {
    const [byBloodGroup, byApprovalStatus, byAvailability] = await Promise.all([
      this.prisma.donor.groupBy({
        by: ['bloodGroupId'],
        where: { isDeleted: false },
        _count: { _all: true },
      }),
      this.prisma.donor.groupBy({
        by: ['approvalStatus'],
        where: { isDeleted: false },
        _count: { _all: true },
      }),
      this.prisma.donor.groupBy({
        by: ['availabilityStatus'],
        where: { isDeleted: false, approvalStatus: DonorApprovalStatus.APPROVED },
        _count: { _all: true },
      }),
    ]);

    const bloodGroups = await this.prisma.bloodGroup.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    const bgMap = new Map(bloodGroups.map((b) => [b.id, b]));

    return {
      byBloodGroup: byBloodGroup.map((row) => ({
        bloodGroup: bgMap.get(row.bloodGroupId) ?? null,
        count: row._count._all,
      })),
      byApprovalStatus: byApprovalStatus.map((row) => ({
        status: row.approvalStatus,
        count: row._count._all,
      })),
      byAvailability: byAvailability.map((row) => ({
        status: row.availabilityStatus,
        count: row._count._all,
      })),
    };
  }

  async getRequestReport() {
    const [byStatus, byUrgency] = await Promise.all([
      this.prisma.bloodRequest.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.bloodRequest.groupBy({
        by: ['urgencyLevel'],
        _count: { _all: true },
      }),
    ]);

    return {
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all })),
      byUrgency: byUrgency.map((r) => ({
        urgencyLevel: r.urgencyLevel,
        count: r._count._all,
      })),
    };
  }

  private buildDonorWhere(filters: ReportFilterInput): Prisma.DonorWhereInput {
    const where: Prisma.DonorWhereInput = { isDeleted: false };
    if (filters.bloodGroupId) where.bloodGroupId = filters.bloodGroupId;
    if (filters.approvalStatus) where.approvalStatus = filters.approvalStatus;
    if (filters.availabilityStatus) where.availabilityStatus = filters.availabilityStatus;
    if (filters.divisionId) where.divisionId = filters.divisionId;
    if (filters.districtId) where.districtId = filters.districtId;
    if (filters.upazilaId) where.upazilaId = filters.upazilaId;
    if (filters.unionId) where.unionId = filters.unionId;
    if (filters.from || filters.to) {
      where.createdAt = {
        ...(filters.from ? { gte: new Date(filters.from) } : {}),
        ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { displayName: { contains: q, mode: 'insensitive' } },
        { phoneE164: { contains: q } },
        { localArea: { contains: q, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  async getDetailedDonorReport(
    filters: ReportFilterInput = {},
    exportAll = false,
  ) {
    const where = this.buildDonorWhere(filters);
    const page = filters.page ?? 1;
    const limit = exportAll ? 10000 : (filters.limit ?? 25);
    const skip = exportAll ? 0 : (page - 1) * limit;

    const [
      donors,
      total,
      approvedCount,
      pendingCount,
      rejectedCount,
      suspendedCount,
      availableCount,
      unavailableCount,
      bloodGroupBreakdown,
    ] = await Promise.all([
      this.prisma.donor.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
          division: { select: { id: true, nameEn: true, nameBn: true } },
          district: { select: { id: true, nameEn: true, nameBn: true } },
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
          union: { select: { id: true, nameEn: true, nameBn: true } },
        },
      }),
      this.prisma.donor.count({ where }),
      this.prisma.donor.count({ where: { ...where, approvalStatus: DonorApprovalStatus.APPROVED } }),
      this.prisma.donor.count({ where: { ...where, approvalStatus: DonorApprovalStatus.PENDING } }),
      this.prisma.donor.count({ where: { ...where, approvalStatus: DonorApprovalStatus.REJECTED } }),
      this.prisma.donor.count({ where: { ...where, approvalStatus: DonorApprovalStatus.SUSPENDED } }),
      this.prisma.donor.count({ where: { ...where, availabilityStatus: DonorAvailabilityStatus.AVAILABLE } }),
      this.prisma.donor.count({ where: { ...where, availabilityStatus: DonorAvailabilityStatus.UNAVAILABLE } }),
      this.prisma.donor.groupBy({
        by: ['bloodGroupId'],
        where,
        _count: { _all: true },
      }),
    ]);

    const bloodGroups = await this.prisma.bloodGroup.findMany({ orderBy: { sortOrder: 'asc' } });
    const bgMap = new Map(bloodGroups.map((b) => [b.id, b.code]));

    const cooldownCutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
    const rows = donors.map((d) => {
      const schedule = computeDonorScheduleStatus(d);
      const isEligible = !d.lastDonationDate || d.lastDonationDate.getTime() <= cooldownCutoff;
      return {
        id: d.id,
        fullName: d.fullName,
        displayName: d.displayName,
        phone: d.phoneE164,
        whatsapp: d.whatsappE164,
        bloodGroupCode: d.bloodGroup.code,
        gender: d.gender,
        division: d.division.nameEn,
        district: d.district.nameEn,
        upazila: d.upazila.nameEn,
        union: d.union?.nameEn ?? null,
        localArea: d.localArea,
        addressLine: d.addressLine,
        approvalStatus: d.approvalStatus,
        availabilityStatus: d.availabilityStatus,
        effectiveStatus: schedule.effectiveStatus,
        scheduleSummaryEn: schedule.summaryEn,
        scheduleSummaryBn: schedule.summaryBn,
        isEligibleByDate: isEligible,
        lastDonationDate: d.lastDonationDate,
        totalDonationsCount: d.totalDonationsCount,
        createdAt: d.createdAt,
      };
    });

    return {
      total,
      summary: {
        total,
        approved: approvedCount,
        pending: pendingCount,
        rejected: rejectedCount,
        suspended: suspendedCount,
        available: availableCount,
        unavailable: unavailableCount,
        byBloodGroup: bloodGroupBreakdown.map((g) => ({
          bloodGroupCode: bgMap.get(g.bloodGroupId) ?? 'N/A',
          count: g._count._all,
        })),
      },
      items: rows,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  private buildRequestsWhere(filters: ReportFilterInput): Prisma.BloodRequestWhereInput {
    const where: Prisma.BloodRequestWhereInput = {};
    if (filters.bloodGroupId) where.bloodGroupId = filters.bloodGroupId;
    if (filters.status) where.status = filters.status;
    if (filters.trackingStage) where.trackingStage = filters.trackingStage;
    if (filters.urgencyLevel) where.urgencyLevel = filters.urgencyLevel;
    if (filters.divisionId) where.divisionId = filters.divisionId;
    if (filters.districtId) where.districtId = filters.districtId;
    if (filters.upazilaId) where.upazilaId = filters.upazilaId;
    if (filters.unionId) where.unionId = filters.unionId;
    if (filters.hospital?.trim()) {
      where.hospitalName = { contains: filters.hospital.trim(), mode: 'insensitive' };
    }
    if (filters.from || filters.to) {
      where.createdAt = {
        ...(filters.from ? { gte: new Date(filters.from) } : {}),
        ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { requestNumber: { contains: q, mode: 'insensitive' } },
        { patientName: { contains: q, mode: 'insensitive' } },
        { contactPersonName: { contains: q, mode: 'insensitive' } },
        { contactPhoneE164: { contains: q } },
        { hospitalName: { contains: q, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  async getReceiversReport(
    filters: ReportFilterInput = {},
    exportAll = false,
  ) {
    const where = this.buildRequestsWhere(filters);
    const page = filters.page ?? 1;
    const limit = exportAll ? 10000 : (filters.limit ?? 25);
    const skip = exportAll ? 0 : (page - 1) * limit;

    const [
      requests,
      total,
      pendingCount,
      fulfilledCount,
      rejectedCount,
      cancelledCount,
      expiredCount,
      withoutDonorCount,
    ] = await Promise.all([
      this.prisma.bloodRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { id: true, code: true } },
          division: { select: { nameEn: true } },
          district: { select: { nameEn: true } },
          upazila: { select: { nameEn: true } },
          union: { select: { nameEn: true } },
          assignedDonor: {
            select: { id: true, fullName: true, phoneE164: true },
          },
        },
      }),
      this.prisma.bloodRequest.count({ where }),
      this.prisma.bloodRequest.count({ where: { ...where, status: BloodRequestStatus.PENDING } }),
      this.prisma.bloodRequest.count({ where: { ...where, status: BloodRequestStatus.FULFILLED } }),
      this.prisma.bloodRequest.count({ where: { ...where, status: BloodRequestStatus.REJECTED } }),
      this.prisma.bloodRequest.count({ where: { ...where, status: BloodRequestStatus.CANCELLED } }),
      this.prisma.bloodRequest.count({ where: { ...where, status: BloodRequestStatus.EXPIRED } }),
      this.prisma.bloodRequest.count({
        where: {
          ...where,
          assignedDonorId: null,
          status: {
            in: [
              BloodRequestStatus.PENDING,
              BloodRequestStatus.VERIFIED,
              BloodRequestStatus.PUBLISHED,
            ],
          },
        },
      }),
    ]);

    const items = requests.map((r) => ({
      id: r.id,
      requestNumber: r.requestNumber,
      trackingNumber: r.requestNumber,
      patientName: r.patientName,
      contactPersonName: r.contactPersonName,
      contactPhone: r.contactPhoneE164,
      bloodGroupCode: r.bloodGroup.code,
      unitsNeeded: r.unitsNeeded,
      hospitalName: r.hospitalName,
      location: [r.union?.nameEn, r.upazila.nameEn, r.district.nameEn]
        .filter(Boolean)
        .join(', '),
      urgencyLevel: r.urgencyLevel,
      status: r.status,
      trackingStage: r.trackingStage,
      assignedDonorName: r.assignedDonor?.fullName ?? null,
      assignedDonorPhone: r.assignedDonor?.phoneE164 ?? null,
      requiredAt: r.requiredAt,
      donorAssignedAt: r.donorAssignedAt,
      bloodReceivedAt: r.bloodReceivedAt ?? r.fulfilledAt,
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt,
    }));

    return {
      total,
      summary: {
        total,
        pending: pendingCount,
        fulfilled: fulfilledCount,
        rejected: rejectedCount,
        cancelled: cancelledCount,
        expired: expiredCount,
        withoutAssignedDonor: withoutDonorCount,
      },
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getDonationsLedgerReport(
    filters: ReportFilterInput = {},
    exportAll = false,
  ) {
    const where: Prisma.DonationWhereInput = { verified: true };
    if (filters.bloodGroupId) where.bloodGroupId = filters.bloodGroupId;
    if (filters.hospital?.trim()) {
      where.hospitalName = { contains: filters.hospital.trim(), mode: 'insensitive' };
    }
    if (filters.upazilaId) {
      where.locationUpazilaId = filters.upazilaId;
    } else if (filters.districtId || filters.divisionId) {
      where.donor = {
        ...(filters.districtId ? { districtId: filters.districtId } : {}),
        ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
      };
    }
    if (filters.from || filters.to) {
      where.donationDate = {
        ...(filters.from ? { gte: new Date(filters.from) } : {}),
        ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { hospitalName: { contains: q, mode: 'insensitive' } },
        { donor: { fullName: { contains: q, mode: 'insensitive' } } },
        { donor: { phoneE164: { contains: q } } },
        { bloodRequest: { requestNumber: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const page = filters.page ?? 1;
    const limit = exportAll ? 10000 : (filters.limit ?? 25);
    const skip = exportAll ? 0 : (page - 1) * limit;

    const [
      donations,
      total,
      unitsAggregate,
      byBloodGroupRaw,
      assignmentRows,
      completedTimingRows,
    ] = await Promise.all([
      this.prisma.donation.findMany({
        where,
        orderBy: { donationDate: 'desc' },
        skip,
        take: limit,
        include: {
          donor: {
            select: {
              id: true,
              fullName: true,
              phoneE164: true,
              upazila: { select: { nameEn: true } },
              district: { select: { nameEn: true } },
            },
          },
          bloodGroup: { select: { id: true, code: true } },
          locationUpazila: { select: { nameEn: true } },
          confirmation: {
            select: { confirmedByRole: true, confirmationMethod: true, confirmedAt: true },
          },
          bloodRequest: {
            select: {
              requestNumber: true,
              patientName: true,
              contactPhoneE164: true,
              hospitalName: true,
              createdAt: true,
              donorAssignedAt: true,
              bloodReceivedAt: true,
            },
          },
        },
      }),
      this.prisma.donation.count({ where }),
      this.prisma.donation.aggregate({ where, _sum: { units: true } }),
      this.prisma.donation.groupBy({
        by: ['bloodGroupId'],
        where,
        _count: { _all: true },
        _sum: { units: true },
      }),
      this.prisma.donorAssignment
        ? this.prisma.donorAssignment.groupBy({
            by: ['status'],
            _count: { _all: true },
          })
        : Promise.resolve([]),
      this.prisma.bloodRequest.findMany({
        where: {
          donorAssignedAt: { not: null },
        },
        select: {
          createdAt: true,
          donorAssignedAt: true,
          bloodReceivedAt: true,
        },
        take: 1000,
      }),
    ]);

    const bloodGroups = await this.prisma.bloodGroup.findMany({ orderBy: { sortOrder: 'asc' } });
    const bgMap = new Map(bloodGroups.map((b) => [b.id, b.code]));

    // Timing averages in hours
    const submitToAssignHours: number[] = [];
    const assignToReceiveHours: number[] = [];
    for (const r of completedTimingRows) {
      if (r.donorAssignedAt) {
        submitToAssignHours.push(
          Math.max(0, (r.donorAssignedAt.getTime() - r.createdAt.getTime()) / 3600000),
        );
        if (r.bloodReceivedAt) {
          assignToReceiveHours.push(
            Math.max(0, (r.bloodReceivedAt.getTime() - r.donorAssignedAt.getTime()) / 3600000),
          );
        }
      }
    }
    const avg = (arr: number[]) =>
      arr.length > 0
        ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        : null;

    const assignByStatus = new Map(
      assignmentRows.map((a) => [a.status, a._count._all]),
    );
    const totalAssignments = assignmentRows.reduce((s, a) => s + a._count._all, 0);
    const acceptedAssignments =
      (assignByStatus.get(DonorAssignmentStatus.ACCEPTED) ?? 0) +
      (assignByStatus.get(DonorAssignmentStatus.ON_THE_WAY) ?? 0) +
      (assignByStatus.get(DonorAssignmentStatus.COMPLETED) ?? 0);
    const declinedAssignments = assignByStatus.get(DonorAssignmentStatus.DECLINED) ?? 0;
    const unavailableAssignments =
      assignByStatus.get(DonorAssignmentStatus.UNAVAILABLE) ?? 0;

    // Donor-wise breakdown on current dataset
    const donorSummaryMap = new Map<
      string,
      { donorId: string; donorName: string; donorPhone: string; donationsCount: number; units: number }
    >();
    const locationMap = new Map<string, number>();

    const items = donations.map((d) => {
      const loc =
        [d.locationUpazila?.nameEn ?? d.donor.upazila?.nameEn, d.donor.district?.nameEn]
          .filter(Boolean)
          .join(', ') || 'Bangladesh';
      locationMap.set(loc, (locationMap.get(loc) ?? 0) + 1);

      const curDonor = donorSummaryMap.get(d.donor.id) ?? {
        donorId: d.donor.id,
        donorName: d.donor.fullName,
        donorPhone: d.donor.phoneE164,
        donationsCount: 0,
        units: 0,
      };
      curDonor.donationsCount += 1;
      curDonor.units += d.units;
      donorSummaryMap.set(d.donor.id, curDonor);

      return {
        id: d.id,
        donationDate: d.donationDate,
        bloodGroupCode: d.bloodGroup.code,
        units: d.units,
        donorName: d.donor.fullName,
        donorPhone: d.donor.phoneE164,
        requestNumber: d.bloodRequest?.requestNumber ?? null,
        patientName: d.bloodRequest?.patientName ?? 'Direct Donation',
        patientPhone: d.bloodRequest?.contactPhoneE164 ?? null,
        hospitalName: d.hospitalName ?? d.bloodRequest?.hospitalName ?? null,
        upazila: d.locationUpazila?.nameEn ?? d.donor.upazila?.nameEn ?? null,
        location: loc,
        confirmationMethod: d.confirmation?.confirmationMethod ?? 'VERIFIED_RECORD',
        confirmedByRole: d.confirmation?.confirmedByRole ?? 'ADMIN',
        notes: d.notes,
      };
    });

    return {
      total,
      totalUnits: unitsAggregate._sum?.units ?? items.reduce((acc, i) => acc + i.units, 0),
      summary: {
        totalCompletedDonations: total,
        totalUnits: unitsAggregate._sum?.units ?? items.reduce((acc, i) => acc + i.units, 0),
        avgHoursSubmissionToAssignment: avg(submitToAssignHours),
        avgHoursAssignmentToReceived: avg(assignToReceiveHours),
        assignmentStats: {
          totalAssignments,
          accepted: acceptedAssignments,
          declined: declinedAssignments,
          unavailable: unavailableAssignments,
          acceptanceRate:
            totalAssignments > 0
              ? Math.round((acceptedAssignments / totalAssignments) * 100)
              : 0,
          declineRate:
            totalAssignments > 0
              ? Math.round(((declinedAssignments + unavailableAssignments) / totalAssignments) * 100)
              : 0,
        },
        byBloodGroup: byBloodGroupRaw.map((b) => ({
          bloodGroupCode: bgMap.get(b.bloodGroupId) ?? 'N/A',
          count: b._count._all,
          units: b._sum.units ?? 0,
        })),
        byLocation: [...locationMap.entries()].map(([location, count]) => ({
          location,
          count,
        })),
        donorWiseSummary: [...donorSummaryMap.values()].sort(
          (a, b) => b.donationsCount - a.donationsCount,
        ),
      },
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getOperationsReport(filters: ReportFilterInput = {}) {
    const period = filters.period ?? 'monthly';
    const requestWhere = this.buildRequestsWhere(filters);

    const [
      requests,
      assignments,
      notificationGroups,
      recentFailedNotifications,
      auditLogs,
    ] = await Promise.all([
      this.prisma.bloodRequest.findMany({
        where: requestWhere,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          requestNumber: true,
          status: true,
          trackingStage: true,
          urgencyLevel: true,
          hospitalName: true,
          assignedDonorId: true,
          createdAt: true,
          donorAssignedAt: true,
          bloodReceivedAt: true,
          bloodGroup: { select: { code: true } },
        },
        take: 3000,
      }),
      this.prisma.donorAssignment
        ? this.prisma.donorAssignment.findMany({
            where: { respondedAt: { not: null } },
            select: { assignedAt: true, respondedAt: true, status: true },
            take: 1000,
          })
        : Promise.resolve([]),
      this.prisma.notification
        ? this.prisma.notification.groupBy({
            by: ['channel', 'status'],
            _count: { _all: true },
          })
        : Promise.resolve([]),
      this.prisma.notificationDeliveryLog
        ? this.prisma.notificationDeliveryLog.findMany({
            orderBy: { attemptedAt: 'desc' },
            take: 25,
            include: {
              notification: {
                select: { templateKey: true, channel: true, titleEn: true },
              },
            },
          })
        : Promise.resolve([]),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: {
          actorUser: { select: { id: true, displayName: true, email: true } },
        },
      }),
    ]);

    const periodMap = new Map<
      string,
      {
        periodKey: string;
        totalRequests: number;
        approvedOrActive: number;
        fulfilled: number;
        rejected: number;
        cancelled: number;
        expired: number;
      }
    >();

    for (const r of requests) {
      const key = buildDatePeriodKey(r.createdAt, period);
      const bucket = periodMap.get(key) ?? {
        periodKey: key,
        totalRequests: 0,
        approvedOrActive: 0,
        fulfilled: 0,
        rejected: 0,
        cancelled: 0,
        expired: 0,
      };
      bucket.totalRequests += 1;
      if (
        r.status === BloodRequestStatus.VERIFIED ||
        r.status === BloodRequestStatus.PUBLISHED ||
        r.status === BloodRequestStatus.DONOR_CONTACTED
      ) {
        bucket.approvedOrActive += 1;
      } else if (r.status === BloodRequestStatus.FULFILLED) {
        bucket.fulfilled += 1;
      } else if (r.status === BloodRequestStatus.REJECTED) {
        bucket.rejected += 1;
      } else if (r.status === BloodRequestStatus.CANCELLED) {
        bucket.cancelled += 1;
      } else if (r.status === BloodRequestStatus.EXPIRED) {
        bucket.expired += 1;
      }
      periodMap.set(key, bucket);
    }

    const totalRequests = requests.length;
    const approvedCount = requests.filter((r) =>
      (
        [
          BloodRequestStatus.VERIFIED,
          BloodRequestStatus.PUBLISHED,
          BloodRequestStatus.DONOR_CONTACTED,
          BloodRequestStatus.FULFILLED,
        ] as BloodRequestStatus[]
      ).includes(r.status),
    ).length;
    const rejectedCount = requests.filter((r) => r.status === BloodRequestStatus.REJECTED).length;
    const pendingAdminAction = requests.filter((r) => r.status === BloodRequestStatus.PENDING).length;
    const withoutAssignedDonor = requests.filter(
      (r) =>
        !r.assignedDonorId &&
        (
          [
            BloodRequestStatus.PENDING,
            BloodRequestStatus.VERIFIED,
            BloodRequestStatus.PUBLISHED,
          ] as BloodRequestStatus[]
        ).includes(r.status),
    ).length;
    const emergencyCount = requests.filter((r) => r.urgencyLevel === UrgencyLevel.CRITICAL).length;
    const cancelledCount = requests.filter((r) => r.status === BloodRequestStatus.CANCELLED).length;
    const expiredCount = requests.filter((r) => r.status === BloodRequestStatus.EXPIRED).length;

    const responseHours = assignments
      .filter((a) => a.respondedAt)
      .map((a) => Math.max(0, (a.respondedAt!.getTime() - a.assignedAt.getTime()) / 3600000));
    const avgDonorResponseHours =
      responseHours.length > 0
        ? Math.round((responseHours.reduce((a, b) => a + b, 0) / responseHours.length) * 10) / 10
        : null;

    return {
      period,
      summary: {
        totalRequests,
        approvalRate: totalRequests > 0 ? Math.round((approvedCount / totalRequests) * 100) : 0,
        rejectionRate: totalRequests > 0 ? Math.round((rejectedCount / totalRequests) * 100) : 0,
        pendingAdminAction,
        withoutAssignedDonor,
        emergencyRequests: emergencyCount,
        cancelledRequests: cancelledCount,
        expiredRequests: expiredCount,
        avgDonorResponseHours,
      },
      periodBreakdown: [...periodMap.values()].sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey),
      ),
      notificationSummary: notificationGroups.map((n) => ({
        channel: n.channel,
        status: n.status,
        count: n._count._all,
      })),
      recentDeliveryLogs: recentFailedNotifications,
      recentAdminActivity: auditLogs.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        actorName: a.actorUser?.displayName ?? a.actorRole ?? 'System',
        createdAt: a.createdAt,
      })),
    };
  }

  async getSupplyDemandReport() {
    const now = new Date();
    const cooldownCutoff = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
    const [bloodGroups, donors, requests] = await Promise.all([
      this.prisma.bloodGroup.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.donor.findMany({
        where: { approvalStatus: DonorApprovalStatus.APPROVED, isDeleted: false },
        select: {
          bloodGroupId: true,
          availabilityStatus: true,
          availabilityMode: true,
          availableWeekdays: true,
          availableDates: true,
          availableFromDate: true,
          availableToDate: true,
          lastDonationDate: true,
        },
      }),
      this.prisma.bloodRequest.findMany({
        select: {
          bloodGroupId: true,
          status: true,
          unitsNeeded: true,
          expiresAt: true,
        },
      }),
    ]);

    const items = bloodGroups.map((bg) => {
      const groupDonors = donors.filter((d) => d.bloodGroupId === bg.id);
      const availableToday = groupDonors.filter(
        (d) => computeDonorScheduleStatus(d, now).isAvailableOnDate,
      ).length;
      const eligibleNow = groupDonors.filter(
        (d) => !d.lastDonationDate || d.lastDonationDate <= cooldownCutoff,
      ).length;

      const groupRequests = requests.filter((r) => r.bloodGroupId === bg.id);
      const activeRequests = groupRequests.filter(
        (r) =>
          (r.status === BloodRequestStatus.PENDING ||
            r.status === BloodRequestStatus.VERIFIED ||
            r.status === BloodRequestStatus.PUBLISHED ||
            r.status === BloodRequestStatus.DONOR_CONTACTED) &&
          r.expiresAt > now,
      ).length;
      const fulfilledRequests = groupRequests.filter(
        (r) => r.status === BloodRequestStatus.FULFILLED,
      ).length;
      const fulfillmentRate =
        groupRequests.length > 0
          ? Math.round((fulfilledRequests / groupRequests.length) * 100)
          : 100;

      return {
        bloodGroupId: bg.id,
        bloodGroupCode: bg.code,
        approvedDonors: groupDonors.length,
        availableToday,
        eligibleNow,
        totalRequests: groupRequests.length,
        activeRequests,
        fulfilledRequests,
        fulfillmentRate,
        shortageRisk:
          availableToday === 0 && activeRequests > 0
            ? 'HIGH'
            : availableToday < activeRequests
              ? 'MEDIUM'
              : 'LOW',
      };
    });

    return { items };
  }

  async getEligibilityForecastReport() {
    const donors = await this.prisma.donor.findMany({
      where: { approvalStatus: DonorApprovalStatus.APPROVED, isDeleted: false },
      include: {
        bloodGroup: { select: { code: true } },
        upazila: { select: { nameEn: true } },
        district: { select: { nameEn: true } },
      },
      orderBy: { lastDonationDate: 'asc' },
      take: 1000,
    });

    const nowMs = Date.now();
    const cooldownMs = 120 * 24 * 60 * 60 * 1000;

    const items = donors.map((d) => {
      const nextEligibleMs = d.lastDonationDate
        ? d.lastDonationDate.getTime() + cooldownMs
        : nowMs;
      const daysRemaining = Math.max(
        0,
        Math.ceil((nextEligibleMs - nowMs) / (24 * 60 * 60 * 1000)),
      );
      return {
        id: d.id,
        fullName: d.fullName,
        phone: d.phoneE164,
        bloodGroupCode: d.bloodGroup.code,
        location: `${d.upazila.nameEn}, ${d.district.nameEn}`,
        availabilityStatus: d.availabilityStatus,
        lastDonationDate: d.lastDonationDate,
        nextEligibleDate: d.lastDonationDate ? new Date(nextEligibleMs) : null,
        daysRemaining,
        eligibilityState:
          daysRemaining === 0
            ? 'ELIGIBLE_NOW'
            : daysRemaining <= 30
              ? 'ELIGIBLE_WITHIN_30_DAYS'
              : 'IN_COOLDOWN',
      };
    });

    return {
      eligibleNowCount: items.filter((i) => i.eligibilityState === 'ELIGIBLE_NOW').length,
      upcoming30DaysCount: items.filter((i) => i.eligibilityState === 'ELIGIBLE_WITHIN_30_DAYS').length,
      inCooldownCount: items.filter((i) => i.eligibilityState === 'IN_COOLDOWN').length,
      items,
    };
  }

  private async buildDatasetForExport(type: string, filters: ReportFilterInput) {
    if (type === 'donors-detailed' || type === 'donors') {
      const report = await this.getDetailedDonorReport(filters, true);
      return {
        title: 'Nurnagar Blood Bank - Detailed Donors Report',
        filePrefix: 'nbb-donors-report',
        summaryPairs: [
          ['Total Donors', report.summary.total],
          ['Approved', report.summary.approved],
          ['Pending', report.summary.pending],
          ['Available', report.summary.available],
        ] as Array<[string, string | number]>,
        headers: [
          'Full Name',
          'Blood Group',
          'Phone',
          'WhatsApp',
          'Division',
          'District',
          'Upazila',
          'Union',
          'Local Area',
          'Approval Status',
          'Availability',
          'Effective Status',
          'Schedule',
          'Eligible By Date',
          'Last Donation Date',
          'Total Donations',
          'Registered At',
        ],
        rows: report.items.map((r) => [
          r.fullName,
          r.bloodGroupCode,
          r.phone,
          r.whatsapp ?? '',
          r.division,
          r.district,
          r.upazila,
          r.union ?? '',
          r.localArea ?? '',
          r.approvalStatus,
          r.availabilityStatus,
          r.effectiveStatus,
          r.scheduleSummaryEn,
          r.isEligibleByDate ? 'YES' : 'COOLDOWN',
          r.lastDonationDate ? new Date(r.lastDonationDate).toISOString().slice(0, 10) : '',
          r.totalDonationsCount,
          new Date(r.createdAt).toISOString().slice(0, 10),
        ]),
      };
    }

    if (type === 'receivers') {
      const report = await this.getReceiversReport(filters, true);
      return {
        title: 'Nurnagar Blood Bank - Blood Receivers & Applications Report',
        filePrefix: 'nbb-receivers-report',
        summaryPairs: [
          ['Total Requests', report.summary.total],
          ['Pending', report.summary.pending],
          ['Fulfilled', report.summary.fulfilled],
          ['Without Donor', report.summary.withoutAssignedDonor],
        ] as Array<[string, string | number]>,
        headers: [
          'Tracking Number',
          'Patient Name',
          'Contact Person',
          'Contact Phone',
          'Blood Group',
          'Units',
          'Hospital',
          'Location',
          'Urgency',
          'Status',
          'Tracking Stage',
          'Assigned Donor',
          'Assigned Donor Phone',
          'Required At',
          'Blood Received At',
        ],
        rows: report.items.map((r) => [
          r.trackingNumber,
          r.patientName,
          r.contactPersonName,
          r.contactPhone,
          r.bloodGroupCode,
          r.unitsNeeded,
          r.hospitalName,
          r.location,
          r.urgencyLevel,
          r.status,
          r.trackingStage,
          r.assignedDonorName ?? '',
          r.assignedDonorPhone ?? '',
          new Date(r.requiredAt).toISOString(),
          r.bloodReceivedAt ? new Date(r.bloodReceivedAt).toISOString() : '',
        ]),
      };
    }

    if (type === 'donations') {
      const report = await this.getDonationsLedgerReport(filters, true);
      return {
        title: 'Nurnagar Blood Bank - Verified Donations Report',
        filePrefix: 'nbb-donations-ledger',
        summaryPairs: [
          ['Completed Donations', report.summary.totalCompletedDonations],
          ['Total Units', report.summary.totalUnits],
          ['Avg Hours Submit->Assign', report.summary.avgHoursSubmissionToAssignment ?? 'N/A'],
          ['Avg Hours Assign->Receive', report.summary.avgHoursAssignmentToReceived ?? 'N/A'],
        ] as Array<[string, string | number]>,
        headers: [
          'Donation Date',
          'Blood Group',
          'Units',
          'Donor Name',
          'Donor Phone',
          'Tracking Number',
          'Patient / Receiver',
          'Receiver Phone',
          'Hospital',
          'Location',
          'Confirmation Method',
          'Notes',
        ],
        rows: report.items.map((r) => [
          new Date(r.donationDate).toISOString().slice(0, 10),
          r.bloodGroupCode,
          r.units,
          r.donorName,
          r.donorPhone,
          r.requestNumber ?? '',
          r.patientName,
          r.patientPhone ?? '',
          r.hospitalName ?? '',
          r.location ?? '',
          r.confirmationMethod,
          r.notes ?? '',
        ]),
      };
    }

    if (type === 'operations') {
      const report = await this.getOperationsReport(filters);
      return {
        title: 'Nurnagar Blood Bank - Operational Performance Report',
        filePrefix: 'nbb-operations-report',
        summaryPairs: [
          ['Total Requests', report.summary.totalRequests],
          ['Approval Rate (%)', report.summary.approvalRate],
          ['Rejection Rate (%)', report.summary.rejectionRate],
          ['Avg Donor Response (hrs)', report.summary.avgDonorResponseHours ?? 'N/A'],
        ] as Array<[string, string | number]>,
        headers: [
          'Period',
          'Total Requests',
          'Approved / Active',
          'Fulfilled',
          'Rejected',
          'Cancelled',
          'Expired',
        ],
        rows: report.periodBreakdown.map((p) => [
          p.periodKey,
          p.totalRequests,
          p.approvedOrActive,
          p.fulfilled,
          p.rejected,
          p.cancelled,
          p.expired,
        ]),
      };
    }

    if (type === 'supply-demand') {
      const report = await this.getSupplyDemandReport();
      return {
        title: 'Nurnagar Blood Bank - Supply vs Demand Report',
        filePrefix: 'nbb-supply-demand',
        summaryPairs: [['Blood Groups Covered', report.items.length]] as Array<[string, string | number]>,
        headers: [
          'Blood Group',
          'Approved Donors',
          'Available Today',
          'Eligible Now',
          'Total Requests',
          'Active Requests',
          'Fulfilled Requests',
          'Fulfillment Rate (%)',
          'Shortage Risk',
        ],
        rows: report.items.map((r) => [
          r.bloodGroupCode,
          r.approvedDonors,
          r.availableToday,
          r.eligibleNow,
          r.totalRequests,
          r.activeRequests,
          r.fulfilledRequests,
          r.fulfillmentRate,
          r.shortageRisk,
        ]),
      };
    }

    if (type === 'eligibility-forecast') {
      const report = await this.getEligibilityForecastReport();
      return {
        title: 'Nurnagar Blood Bank - Donor Eligibility Forecast Report',
        filePrefix: 'nbb-eligibility-forecast',
        summaryPairs: [
          ['Eligible Now', report.eligibleNowCount],
          ['Within 30 Days', report.upcoming30DaysCount],
          ['In Cooldown', report.inCooldownCount],
        ] as Array<[string, string | number]>,
        headers: [
          'Donor Name',
          'Phone',
          'Blood Group',
          'Location',
          'Availability',
          'Last Donation Date',
          'Next Eligible Date',
          'Days Remaining',
          'Eligibility State',
        ],
        rows: report.items.map((r) => [
          r.fullName,
          r.phone,
          r.bloodGroupCode,
          r.location,
          r.availabilityStatus,
          r.lastDonationDate ? new Date(r.lastDonationDate).toISOString().slice(0, 10) : '',
          r.nextEligibleDate ? new Date(r.nextEligibleDate).toISOString().slice(0, 10) : '',
          r.daysRemaining,
          r.eligibilityState,
        ]),
      };
    }

    throw new BadRequestException(`Unsupported report export type: ${type}`);
  }

  async exportReport(
    type: string,
    format: 'csv' | 'xlsx',
    filters: ReportFilterInput = {},
    actorUserId?: string,
  ): Promise<{ filename: string; contentType: string; buffer: Buffer }> {
    const stamp = new Date().toISOString().slice(0, 10);
    const dataset = await this.buildDatasetForExport(type, filters);
    const filename = `${dataset.filePrefix}-${stamp}.${format}`;
    const filterSummary = Object.entries(filters)
      .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      .map(([k, v]) => `${k}=${String(v)}`)
      .join('; ') || 'None';

    if (this.prisma.reportExportJob?.create) {
      await this.prisma.reportExportJob.create({
        data: {
          requestedByUserId: actorUserId ?? null,
          reportType: type,
          format,
          fileName: filename,
          filtersJson: filters as Prisma.InputJsonValue,
          rowCount: dataset.rows.length,
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });
    }

    if (actorUserId) {
      await this.auditService.log({
        actorUserId,
        action: 'REPORT_EXPORTED',
        entityType: 'ReportExportJob',
        newData: { type, format, rowCount: dataset.rows.length },
      });
    }

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Nurnagar Blood Bank';
      workbook.created = new Date();
      const sheet = workbook.addWorksheet('Report', {
        views: [{ state: 'frozen', ySplit: 6 }],
      });

      sheet.addRow([dataset.title]);
      sheet.getRow(1).font = { bold: true, size: 14, color: { argb: 'FFB91C1C' } };
      sheet.addRow(['Generated At', formatDhakaTimestamp()]);
      sheet.addRow(['Applied Filters', filterSummary]);
      sheet.addRow([
        'Summary',
        ...dataset.summaryPairs.map(([k, v]) => `${k}: ${v}`),
      ]);
      sheet.addRow([]);

      const headerRow = sheet.addRow(dataset.headers);
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF991B1B' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      });

      for (const row of dataset.rows) {
        sheet.addRow(row);
      }

      sheet.columns.forEach((col) => {
        let maxLen = 14;
        col.eachCell?.({ includeEmpty: false }, (cell) => {
          const val = String(cell.value ?? '');
          if (val.length + 2 > maxLen) {
            maxLen = Math.min(44, val.length + 2);
          }
        });
        col.width = maxLen;
      });

      const arrayBuf = await workbook.xlsx.writeBuffer();
      return {
        filename: `${dataset.filePrefix}-${stamp}.xlsx`,
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from(arrayBuf),
      };
    }

    const csv = toCsvWithMeta(
      dataset.title,
      [
        ['Generated At', formatDhakaTimestamp()],
        ['Applied Filters', filterSummary],
        ...dataset.summaryPairs,
      ],
      dataset.headers,
      dataset.rows,
    );

    return {
      filename: `${dataset.filePrefix}-${stamp}.csv`,
      contentType: 'text/csv; charset=utf-8',
      buffer: Buffer.from(csv, 'utf8'),
    };
  }

  async exportReportCsv(
    type: string,
    filters: ReportFilterInput = {},
  ): Promise<{ filename: string; csv: string }> {
    const dataset = await this.buildDatasetForExport(type, filters);
    const stamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `${dataset.filePrefix}-${stamp}.csv`,
      csv: toCsv(dataset.headers, dataset.rows),
    };
  }

  async getSystemSettings(publicOnly = false) {
    return this.prisma.systemSetting.findMany({
      where: publicOnly ? { isPublic: true } : undefined,
      orderBy: { key: 'asc' },
    });
  }

  async updateSystemSetting(
    key: string,
    valueJson: Prisma.InputJsonValue,
    actorUserId: string,
  ) {
    const existing = await this.prisma.systemSetting.findUnique({ where: { key } });
    const updated = await this.prisma.systemSetting.upsert({
      where: { key },
      update: { valueJson, updatedById: actorUserId },
      create: {
        key,
        valueJson,
        description: `Admin configured setting: ${key}`,
        isPublic: false,
        updatedById: actorUserId,
      },
    });
    await this.auditService.log({
      actorUserId,
      action: 'SYSTEM_SETTING_UPDATED',
      entityType: 'SystemSetting',
      entityId: updated.id,
      previousData: existing?.valueJson ?? null,
      newData: valueJson,
    });
    return updated;
  }
}
