import { Injectable, NotFoundException } from '@nestjs/common';
import {
  BloodRequestStatus,
  DonorApprovalStatus,
  DonorAvailabilityStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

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
      demoDonorCount,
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
      this.prisma.donor.count({
        where: { fullName: { startsWith: '[DEMO]' }, isDeleted: false },
      }),
    ]);

    const bloodGroupCounts: Record<string, number> = {};
    for (const row of bloodGroupCountsRaw) {
      bloodGroupCounts[row.bloodGroupId] = row._count._all;
    }

    return {
      approvedDonors,
      availableDonors,
      totalDonations,
      activeRequests,
      fulfilledRequests,
      coveredDistricts: coveredDistrictGroups.length,
      coveredUpazilas: coveredUpazilaGroups.length,
      bloodGroupCounts,
      isDemoEnvironment:
        process.env.NODE_ENV !== 'production' &&
        process.env.SEED_DEMO_DATA === 'true',
      computedAt: now.toISOString(),
    };
  }

  async getAdminDashboardSummary() {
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
