import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BloodRequestStatus,
  DonorApprovalStatus,
  NotificationChannel,
  Prisma,
  RoleName,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import { AdminDonorsQueryDto, AdminRequestsQueryDto } from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async listDonors(query: AdminDonorsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const where: Prisma.DonorWhereInput = { isDeleted: false };

    if (query.approvalStatus) where.approvalStatus = query.approvalStatus;
    if (query.bloodGroupId) where.bloodGroupId = query.bloodGroupId;
    if (query.districtId) where.districtId = query.districtId;
    if (query.upazilaId) where.upazilaId = query.upazilaId;
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { displayName: { contains: q, mode: 'insensitive' } },
        { phoneE164: { contains: q } },
        { localArea: { contains: q, mode: 'insensitive' } },
      ];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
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
          consents: { where: { isCurrent: true }, take: 1 },
        },
      }),
      this.prisma.donor.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getDonorDetails(id: string) {
    const donor = await this.prisma.donor.findUnique({
      where: { id },
      include: {
        bloodGroup: true,
        division: true,
        district: true,
        upazila: true,
        union: true,
        consents: { orderBy: { createdAt: 'desc' } },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          include: {
            actorUser: { select: { id: true, displayName: true, email: true } },
          },
        },
        donations: {
          orderBy: { donationDate: 'desc' },
          take: 20,
        },
      },
    });
    if (!donor) {
      throw new NotFoundException('Donor not found');
    }
    return donor;
  }

  async transitionDonorStatus(params: {
    donorId: string;
    newStatus: DonorApprovalStatus;
    actorUserId: string;
    actorRole: RoleName;
    reason?: string;
  }) {
    const donor = await this.prisma.donor.findUnique({
      where: { id: params.donorId },
    });
    if (!donor || donor.isDeleted) {
      throw new NotFoundException('Donor not found');
    }

    if (
      params.newStatus === DonorApprovalStatus.REJECTED &&
      !params.reason?.trim()
    ) {
      throw new BadRequestException('A rejection reason is required');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.donor.update({
        where: { id: donor.id },
        data: {
          approvalStatus: params.newStatus,
          reviewedById: params.actorUserId,
          reviewedAt: new Date(),
          rejectionReason:
            params.newStatus === DonorApprovalStatus.REJECTED ||
            params.newStatus === DonorApprovalStatus.SUSPENDED
              ? params.reason?.trim() ?? null
              : null,
          pendingCorrectionNote:
            params.newStatus === DonorApprovalStatus.APPROVED
              ? null
              : donor.pendingCorrectionNote,
        },
      });

      await tx.donorStatusHistory.create({
        data: {
          donorId: donor.id,
          actorUserId: params.actorUserId,
          previousApprovalStatus: donor.approvalStatus,
          newApprovalStatus: params.newStatus,
          reason: params.reason?.trim() || `Admin marked ${params.newStatus}`,
        },
      });

      await this.auditService.log(
        {
          actorUserId: params.actorUserId,
          actorRole: params.actorRole,
          action: `DONOR_${params.newStatus}`,
          entityType: 'Donor',
          entityId: donor.id,
          previousData: { approvalStatus: donor.approvalStatus },
          newData: { approvalStatus: params.newStatus, reason: params.reason },
        },
        tx,
      );

      return saved;
    });

    const templateMap: Record<DonorApprovalStatus, string | null> = {
      [DonorApprovalStatus.APPROVED]: 'DONOR_APPROVED',
      [DonorApprovalStatus.REJECTED]: 'DONOR_REJECTED',
      [DonorApprovalStatus.SUSPENDED]: 'DONOR_SUSPENDED',
      [DonorApprovalStatus.PENDING]: null,
    };

    const templateKey = templateMap[params.newStatus];
    if (templateKey) {
      await this.notificationsService.enqueueNotification({
        recipientUserId: donor.userId,
        recipientDonorId: donor.id,
        channel: NotificationChannel.IN_APP,
        templateKey,
        vars: {
          name: donor.displayName,
          reason: params.reason ?? '',
        },
      });
    }

    return updated;
  }

  async listBloodRequests(query: AdminRequestsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const where: Prisma.BloodRequestWhereInput = {};

    if (query.status) where.status = query.status;
    if (query.bloodGroupId) where.bloodGroupId = query.bloodGroupId;
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { requestNumber: { contains: q, mode: 'insensitive' } },
        { patientName: { contains: q, mode: 'insensitive' } },
        { hospitalName: { contains: q, mode: 'insensitive' } },
        { contactPhoneE164: { contains: q } },
      ];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.bloodRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
          division: { select: { id: true, nameEn: true, nameBn: true } },
          district: { select: { id: true, nameEn: true, nameBn: true } },
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
        },
      }),
      this.prisma.bloodRequest.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getBloodRequestDetails(id: string) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id },
      include: {
        bloodGroup: true,
        division: true,
        district: true,
        upazila: true,
        union: true,
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          include: {
            actorUser: { select: { id: true, displayName: true, email: true } },
          },
        },
      },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }
    return req;
  }

  async transitionBloodRequestStatus(params: {
    requestId: string;
    newStatus: BloodRequestStatus;
    actorUserId: string;
    actorRole: RoleName;
    reason?: string;
  }) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: params.requestId },
      include: {
        bloodGroup: true,
        upazila: true,
        district: true,
      },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    if (
      params.newStatus === BloodRequestStatus.PUBLISHED &&
      !req.publicationConsent
    ) {
      throw new BadRequestException(
        'Cannot publish a blood request without patient/attendant publication consent',
      );
    }

    if (
      params.newStatus === BloodRequestStatus.REJECTED &&
      !params.reason?.trim()
    ) {
      throw new BadRequestException('A rejection reason is required');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: params.newStatus,
          verifiedById:
            params.newStatus === BloodRequestStatus.VERIFIED ||
            params.newStatus === BloodRequestStatus.PUBLISHED
              ? params.actorUserId
              : req.verifiedById,
          verifiedAt:
            params.newStatus === BloodRequestStatus.VERIFIED ||
            (params.newStatus === BloodRequestStatus.PUBLISHED && !req.verifiedAt)
              ? now
              : req.verifiedAt,
          publishedAt:
            params.newStatus === BloodRequestStatus.PUBLISHED
              ? now
              : req.publishedAt,
          fulfilledAt:
            params.newStatus === BloodRequestStatus.FULFILLED
              ? now
              : req.fulfilledAt,
          rejectionReason:
            params.newStatus === BloodRequestStatus.REJECTED
              ? params.reason?.trim() ?? null
              : req.rejectionReason,
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId: params.actorUserId,
          previousStatus: req.status,
          newStatus: params.newStatus,
          reason:
            params.reason?.trim() || `Admin transitioned status to ${params.newStatus}`,
        },
      });

      await this.auditService.log(
        {
          actorUserId: params.actorUserId,
          actorRole: params.actorRole,
          action: `BLOOD_REQUEST_${params.newStatus}`,
          entityType: 'BloodRequest',
          entityId: req.id,
          previousData: { status: req.status },
          newData: {
            requestNumber: req.requestNumber,
            status: params.newStatus,
            reason: params.reason,
          },
        },
        tx,
      );

      return saved;
    });

    // Notify eligible consented local donors in-app when an urgent request is published
    if (params.newStatus === BloodRequestStatus.PUBLISHED) {
      const matchingDonors = await this.prisma.donor.findMany({
        where: {
          bloodGroupId: req.bloodGroupId,
          districtId: req.districtId,
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: 'AVAILABLE',
          isDeleted: false,
          consents: {
            some: {
              isCurrent: true,
              allowEmergencyNotifications: true,
            },
          },
        },
        take: 25,
        select: { id: true, userId: true },
      });

      await Promise.all(
        matchingDonors.map((d) =>
          this.notificationsService.enqueueNotification({
            recipientUserId: d.userId,
            recipientDonorId: d.id,
            channel: NotificationChannel.IN_APP,
            templateKey: 'URGENT_BLOOD_MATCH',
            vars: {
              bloodGroup: req.bloodGroup.code,
              location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
              hospital: req.hospitalName,
              requestNumber: req.requestNumber,
            },
          }),
        ),
      );
    }

    return updated;
  }
}
