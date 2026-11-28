import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  DonorApprovalStatus,
  DonorAssignmentStatus,
  DonorAvailabilityStatus,
  NotificationChannel,
  Prisma,
  RoleName,
} from '@prisma/client';
import {
  computeDonorScheduleStatus,
  computeNearestDonorScore,
  resolveDonorPhotoUrl,
} from '../../common/utils/donor-availability.util';
import { buildTrackingUrl, hashTrackingToken } from '../../common/utils/tracking.util';
import { normalizeBangladeshPhone } from '../../common/utils/phone.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { sanitizePhotoUrl } from '../donors/donors.service';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import {
  AdminAssignDonorDto,
  AdminAssignDonorsDto,
  AdminAssignmentsQueryDto,
  AdminConfirmBloodReceiptDto,
  AdminDonorsQueryDto,
  AdminRequestsQueryDto,
  AdminTrackingQueryDto,
  AdminUpdateAssignmentDto,
  AdminUpdateDonorDto,
  AdminUpdateTrackingStageDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Optional()
    private readonly locationsService?: LocationsService,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly storageService?: StorageService,
  ) {}

  async listDonors(query: AdminDonorsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const where: Prisma.DonorWhereInput = { isDeleted: false };

    if (query.approvalStatus) where.approvalStatus = query.approvalStatus;
    if (query.availabilityStatus) where.availabilityStatus = query.availabilityStatus;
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
      items: items.map((d) => ({
        ...d,
        photoUrl: resolveDonorPhotoUrl(d),
        schedule: computeDonorScheduleStatus(d),
      })),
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
          take: 30,
          include: {
            bloodGroup: { select: { code: true } },
            bloodRequest: {
              select: {
                id: true,
                requestNumber: true,
                patientName: true,
                contactPersonName: true,
                contactPhoneE164: true,
                hospitalName: true,
              },
            },
          },
        },
      },
    });
    if (!donor) {
      throw new NotFoundException('Donor not found');
    }
    return {
      ...donor,
      photoUrl: resolveDonorPhotoUrl(donor),
      schedule: computeDonorScheduleStatus(donor),
    };
  }

  async updateDonorDetails(
    donorId: string,
    dto: AdminUpdateDonorDto,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    const existing = await this.prisma.donor.findUnique({ where: { id: donorId } });
    if (!existing || existing.isDeleted) {
      throw new NotFoundException('Donor not found');
    }

    const phoneE164 = dto.phone?.trim()
      ? normalizeBangladeshPhone(dto.phone)
      : existing.phoneE164;
    if (phoneE164 !== existing.phoneE164) {
      const dupDonor = await this.prisma.donor.findUnique({ where: { phoneE164 } });
      if (dupDonor && dupDonor.id !== donorId) {
        throw new ConflictException('Another donor already uses this phone number');
      }
    }

    const whatsappE164 =
      dto.whatsappNumber !== undefined
        ? dto.whatsappNumber.trim()
          ? normalizeBangladeshPhone(dto.whatsappNumber)
          : null
        : existing.whatsappE164;

    const divisionId = dto.divisionId ?? existing.divisionId;
    const districtId = dto.districtId ?? existing.districtId;
    const upazilaId = dto.upazilaId ?? existing.upazilaId;
    const unionId = dto.unionId !== undefined ? dto.unionId || null : existing.unionId;

    if (
      (dto.divisionId || dto.districtId || dto.upazilaId || dto.unionId) &&
      this.locationsService
    ) {
      await this.locationsService.validateLocationHierarchy({
        divisionId,
        districtId,
        upazilaId,
        unionId: unionId ?? undefined,
      });
    }

    let dateOfBirth = existing.dateOfBirth;
    if (dto.dateOfBirth) {
      const dob = new Date(dto.dateOfBirth);
      if (Number.isNaN(dob.getTime())) {
        throw new BadRequestException('Invalid date of birth');
      }
      dateOfBirth = dob;
    }

    let lastDonationDate = existing.lastDonationDate;
    if (dto.lastDonationDate !== undefined) {
      lastDonationDate = dto.lastDonationDate ? new Date(dto.lastDonationDate) : null;
      if (lastDonationDate && Number.isNaN(lastDonationDate.getTime())) {
        throw new BadRequestException('Invalid last donation date');
      }
    }

    if (dto.photoUrl !== undefined) {
      throw new BadRequestException(
        'Admins cannot replace donor profile photos directly. Use the audited photo removal endpoint if moderation is required.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.donor.update({
        where: { id: donorId },
        data: {
          fullName: dto.fullName?.trim() || existing.fullName,
          displayName: dto.displayName?.trim() || existing.displayName,
          phoneE164,
          whatsappE164,
          bloodGroupId: dto.bloodGroupId ?? existing.bloodGroupId,
          gender: dto.gender ?? existing.gender,
          dateOfBirth,
          divisionId,
          districtId,
          upazilaId,
          unionId,
          localArea:
            dto.localArea !== undefined ? dto.localArea.trim() || null : existing.localArea,
          addressLine: dto.addressLine?.trim() || existing.addressLine,
          lastDonationDate,
          availabilityStatus: dto.availabilityStatus ?? existing.availabilityStatus,
        },
      });

      await tx.appUser.update({
        where: { id: existing.userId },
        data: {
          displayName: saved.displayName,
          phoneE164: saved.phoneE164,
          photoUrl: saved.photoUrl,
        },
      });

      await this.auditService.log(
        {
          actorUserId,
          actorRole,
          action: 'DONOR_ADMIN_UPDATED',
          entityType: 'Donor',
          entityId: donorId,
          newData: {
            fullName: saved.fullName,
            displayName: saved.displayName,
            bloodGroupId: saved.bloodGroupId,
            availabilityStatus: saved.availabilityStatus,
          },
        },
        tx,
      );

      return saved;
    });

    return this.getDonorDetails(updated.id);
  }

  async removeDonorPhotoByAdmin(
    donorId: string,
    reason: string,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    if (!reason?.trim() || reason.trim().length < 3) {
      throw new BadRequestException(
        'An audit reason (minimum 3 characters) is required when removing a donor photo',
      );
    }

    const existing = await this.prisma.donor.findUnique({
      where: { id: donorId },
    });
    if (!existing || existing.isDeleted) {
      throw new NotFoundException('Donor not found');
    }

    const oldKey = existing.photoStorageKey;
    await this.prisma.$transaction(async (tx) => {
      await tx.donor.update({
        where: { id: donorId },
        data: { photoUrl: null, photoStorageKey: null },
      });
      await tx.appUser.update({
        where: { id: existing.userId },
        data: { photoUrl: null },
      });
      await this.auditService.log(
        {
          actorUserId,
          actorRole,
          action: 'ADMIN_DONOR_PHOTO_REMOVED',
          entityType: 'Donor',
          entityId: donorId,
          newData: { reason: reason.trim(), removedStorageKey: oldKey },
        },
        tx,
      );
    });

    if (oldKey && this.storageService) {
      await this.storageService.deleteStoredObject(oldKey);
    }

    return { removed: true, photoUrl: null };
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
        tracking: true,
        assignedDonor: {
          select: {
            id: true,
            fullName: true,
            displayName: true,
            phoneE164: true,
            photoUrl: true,
            gender: true,
            availabilityStatus: true,
            bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
            upazila: { select: { id: true, nameEn: true, nameBn: true } },
            district: { select: { id: true, nameEn: true, nameBn: true } },
          },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          include: {
            donor: {
              select: {
                id: true,
                fullName: true,
                displayName: true,
                phoneE164: true,
                photoUrl: true,
                gender: true,
                availabilityStatus: true,
                bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
                upazila: { select: { id: true, nameEn: true, nameBn: true } },
                district: { select: { id: true, nameEn: true, nameBn: true } },
              },
            },
            assignedBy: { select: { id: true, displayName: true, email: true } },
            statusHistory: {
              orderBy: { createdAt: 'asc' },
              include: {
                actorUser: { select: { id: true, displayName: true, email: true } },
              },
            },
          },
        },
        confirmations: {
          orderBy: { confirmedAt: 'desc' },
          include: {
            confirmedByUser: { select: { id: true, displayName: true, email: true } },
          },
        },
        donations: {
          include: {
            donor: { select: { id: true, fullName: true, phoneE164: true } },
            confirmation: true,
          },
        },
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
    return {
      ...req,
      assignedDonor: req.assignedDonor
        ? {
            ...req.assignedDonor,
            photoUrl: resolveDonorPhotoUrl(req.assignedDonor),
          }
        : null,
      assignments: (req.assignments ?? []).map((a) => ({
        ...a,
        donor: a.donor
          ? {
              ...a.donor,
              photoUrl: resolveDonorPhotoUrl(a.donor),
            }
          : null,
      })),
    };
  }

  async listTrackingOverview(query: AdminTrackingQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.BloodRequestWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.trackingStage) where.trackingStage = query.trackingStage;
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
    const [
      items,
      total,
      pendingAdminAction,
      awaitingDonorResponse,
      acceptedOrOngoing,
      completedCount,
      withoutDonorCount,
    ] = await Promise.all([
      this.prisma.bloodRequest.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
          district: { select: { id: true, nameEn: true, nameBn: true } },
          tracking: true,
          assignedDonor: {
            select: { id: true, fullName: true, phoneE164: true, photoUrl: true, gender: true },
          },
          assignments: {
            where: { isActive: true },
            orderBy: { assignedAt: 'desc' },
            include: {
              donor: { select: { id: true, fullName: true, phoneE164: true } },
            },
          },
        },
      }),
      this.prisma.bloodRequest.count({ where }),
      this.prisma.bloodRequest.count({ where: { status: BloodRequestStatus.PENDING } }),
      this.prisma.bloodRequest.count({
        where: {
          trackingStage: {
            in: [
              BloodRequestTrackingStage.DONOR_ASSIGNED,
              BloodRequestTrackingStage.DONOR_NOTIFIED,
            ],
          },
        },
      }),
      this.prisma.bloodRequest.count({
        where: {
          trackingStage: {
            in: [
              BloodRequestTrackingStage.DONOR_ACCEPTED,
              BloodRequestTrackingStage.DONOR_ON_THE_WAY,
            ],
          },
        },
      }),
      this.prisma.bloodRequest.count({
        where: { trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED },
      }),
      this.prisma.bloodRequest.count({
        where: {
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

    return {
      summary: {
        pendingAdminAction,
        awaitingDonorResponse,
        acceptedOrOngoing,
        completedCount,
        withoutDonorCount,
      },
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async listDonorAssignments(query: AdminAssignmentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.DonorAssignmentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { donor: { fullName: { contains: q, mode: 'insensitive' } } },
        { donor: { phoneE164: { contains: q } } },
        { bloodRequest: { requestNumber: { contains: q, mode: 'insensitive' } } },
        { bloodRequest: { patientName: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.donorAssignment.findMany({
        where,
        orderBy: [{ assignedAt: 'desc' }],
        skip,
        take: limit,
        include: {
          donor: {
            select: {
              id: true,
              fullName: true,
              displayName: true,
              phoneE164: true,
              photoUrl: true,
              gender: true,
              bloodGroup: { select: { code: true } },
              upazila: { select: { nameEn: true, nameBn: true } },
            },
          },
          bloodRequest: {
            select: {
              id: true,
              requestNumber: true,
              patientName: true,
              hospitalName: true,
              trackingStage: true,
              status: true,
              urgencyLevel: true,
              bloodGroup: { select: { code: true } },
            },
          },
          assignedBy: { select: { id: true, displayName: true } },
          statusHistory: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      }),
      this.prisma.donorAssignment.count({ where }),
    ]);

    return {
      items: items.map((a) => ({
        ...a,
        donor: a.donor
          ? { ...a.donor, photoUrl: resolveDonorPhotoUrl(a.donor) }
          : null,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getEligibleDonorsDropdown(
    requestId: string,
    params?: {
      search?: string;
      page?: number;
      limit?: number;
      areaScope?: string;
    },
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        bloodGroupId: true,
        divisionId: true,
        districtId: true,
        upazilaId: true,
        unionId: true,
        hospitalName: true,
        addressDetails: true,
        requiredAt: true,
        assignedDonorId: true,
        bloodGroup: { select: { code: true } },
      },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    const activeAssignments = this.prisma.donorAssignment
      ? await this.prisma.donorAssignment.findMany({
          where: { bloodRequestId: requestId, isActive: true },
          select: { donorId: true },
        })
      : [];
    const excludedIds = [
      ...new Set(
        [
          ...activeAssignments.map((a) => a.donorId),
          ...(req.assignedDonorId ? [req.assignedDonorId] : []),
        ].filter(Boolean),
      ),
    ];

    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(50, Math.max(1, params?.limit ?? 15));

    const where: Prisma.DonorWhereInput = {
      bloodGroupId: req.bloodGroupId,
      approvalStatus: DonorApprovalStatus.APPROVED,
      availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
      isDeleted: false,
      ...(excludedIds.length > 0 ? { id: { notIn: excludedIds } } : {}),
      ...(params?.areaScope === 'upazila'
        ? { upazilaId: req.upazilaId }
        : params?.areaScope === 'district'
          ? { districtId: req.districtId }
          : params?.areaScope === 'division'
            ? { divisionId: req.divisionId }
            : {}),
    };

    if (params?.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { displayName: { contains: q, mode: 'insensitive' } },
        { phoneE164: { contains: q } },
        { localArea: { contains: q, mode: 'insensitive' } },
      ];
    }

    const selectFields = {
      id: true,
      fullName: true,
      displayName: true,
      phoneE164: true,
      photoUrl: true,
      gender: true,
      availabilityStatus: true,
      availabilityMode: true,
      availableWeekdays: true,
      availableDates: true,
      availableFromDate: true,
      availableToDate: true,
      availabilityNote: true,
      lastDonationDate: true,
      totalDonationsCount: true,
      localArea: true,
      divisionId: true,
      districtId: true,
      upazilaId: true,
      unionId: true,
      bloodGroup: { select: { id: true, code: true } },
      district: { select: { id: true, nameEn: true, nameBn: true } },
      upazila: { select: { id: true, nameEn: true, nameBn: true } },
      union: { select: { id: true, nameEn: true, nameBn: true } },
    } satisfies Prisma.DonorSelect;

    const [eligibleCount, candidates] = await Promise.all([
      this.prisma.donor.count({ where }),
      this.prisma.donor.findMany({
        where,
        take: 150,
        orderBy: [{ totalDonationsCount: 'desc' }, { createdAt: 'desc' }],
        select: selectFields,
      }),
    ]);

    const cooldownCutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
    const targetDate = req.requiredAt > new Date() ? req.requiredAt : new Date();

    const sorted = candidates
      .map((d) => {
        const schedule = computeDonorScheduleStatus(d, targetDate);
        const isEligibleByDate =
          !d.lastDonationDate || d.lastDonationDate.getTime() <= cooldownCutoff;
        const proximity = computeNearestDonorScore(d, req, schedule, isEligibleByDate);
        return {
          ...d,
          photoUrl: resolveDonorPhotoUrl(d),
          schedule,
          isEligibleByDate,
          ...proximity,
        };
      })
      .sort((a, b) => b.score - a.score || b.totalDonationsCount - a.totalDonationsCount);

    const start = (page - 1) * limit;
    return {
      bloodGroupCode: req.bloodGroup?.code ?? '',
      eligibleCount,
      items: sorted.slice(start, start + limit),
      meta: buildPaginationMeta(page, limit, eligibleCount),
    };
  }

  async getMatchingDonorsForRequest(
    requestId: string,
    params?: { search?: string; onlyAvailable?: boolean; areaScope?: string },
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        bloodGroupId: true,
        divisionId: true,
        districtId: true,
        upazilaId: true,
        unionId: true,
        hospitalName: true,
        addressDetails: true,
        requiredAt: true,
      },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    const activeAssignments = this.prisma.donorAssignment
      ? await this.prisma.donorAssignment.findMany({
          where: { bloodRequestId: requestId, isActive: true },
          select: { donorId: true },
        })
      : [];
    const excludedIds = activeAssignments.map((a) => a.donorId);

    const where: Prisma.DonorWhereInput = {
      bloodGroupId: req.bloodGroupId,
      approvalStatus: DonorApprovalStatus.APPROVED,
      availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
      isDeleted: false,
      ...(excludedIds.length > 0 ? { id: { notIn: excludedIds } } : {}),
      ...(params?.areaScope === 'upazila'
        ? { upazilaId: req.upazilaId }
        : params?.areaScope === 'district'
          ? { districtId: req.districtId }
          : params?.areaScope === 'division'
            ? { divisionId: req.divisionId }
            : {}),
    };

    if (params?.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { displayName: { contains: q, mode: 'insensitive' } },
        { phoneE164: { contains: q } },
        { localArea: { contains: q, mode: 'insensitive' } },
      ];
    }

    const selectFields = {
      id: true,
      fullName: true,
      displayName: true,
      phoneE164: true,
      photoUrl: true,
      gender: true,
      availabilityStatus: true,
      availabilityMode: true,
      availableWeekdays: true,
      availableDates: true,
      availableFromDate: true,
      availableToDate: true,
      availabilityNote: true,
      lastDonationDate: true,
      totalDonationsCount: true,
      localArea: true,
      divisionId: true,
      districtId: true,
      upazilaId: true,
      unionId: true,
      bloodGroup: { select: { id: true, code: true } },
      district: { select: { id: true, nameEn: true, nameBn: true } },
      upazila: { select: { id: true, nameEn: true, nameBn: true } },
      union: { select: { id: true, nameEn: true, nameBn: true } },
    } satisfies Prisma.DonorSelect;

    // Fetch local district/division donors first so nearest matches are never truncated
    const [localDonors, fallbackDonors] = await Promise.all([
      this.prisma.donor.findMany({
        where: {
          ...where,
          OR: [
            ...(where.OR ? where.OR : []),
            { districtId: req.districtId },
            { divisionId: req.divisionId },
          ],
          ...(where.OR
            ? {
                AND: [
                  { OR: where.OR },
                  { OR: [{ districtId: req.districtId }, { divisionId: req.divisionId }] },
                ],
              }
            : {}),
        },
        take: 120,
        orderBy: [{ availabilityStatus: 'asc' }, { totalDonationsCount: 'desc' }],
        select: selectFields,
      }),
      this.prisma.donor.findMany({
        where,
        take: 120,
        orderBy: [{ availabilityStatus: 'asc' }, { totalDonationsCount: 'desc' }],
        select: selectFields,
      }),
    ]);

    const mergedMap = new Map<string, (typeof localDonors)[number]>();
    for (const d of [...localDonors, ...fallbackDonors]) {
      if (!mergedMap.has(d.id)) mergedMap.set(d.id, d);
    }

    const cooldownCutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
    const targetDate = req.requiredAt > new Date() ? req.requiredAt : new Date();

    return [...mergedMap.values()]
      .map((d) => {
        const schedule = computeDonorScheduleStatus(d, targetDate);
        const isEligibleByDate =
          !d.lastDonationDate || d.lastDonationDate.getTime() <= cooldownCutoff;
        const proximity = computeNearestDonorScore(d, req, schedule, isEligibleByDate);
        return {
          ...d,
          photoUrl: resolveDonorPhotoUrl(d),
          schedule,
          isEligibleByDate,
          ...proximity,
        };
      })
      .sort((a, b) => b.score - a.score || b.totalDonationsCount - a.totalDonationsCount);
  }

  private getAppBaseUrl(): string {
    return (
      this.configService?.get<string>('APP_BASE_URL') ||
      this.configService?.get<string>('BASE_URL') ||
      process.env.APP_BASE_URL ||
      process.env.BASE_URL ||
      'http://localhost:4200'
    );
  }

  private async ensureDonationForFulfilledRequest(
    tx: Prisma.TransactionClient,
    req: {
      id: string;
      requestNumber: string;
      patientName: string;
      bloodGroupId: string;
      upazilaId: string;
      hospitalName: string;
      unitsNeeded: number;
    },
    donorId: string,
    actorUserId: string,
    units?: number,
    notes?: string,
    assignmentId?: string,
    recipientConsentGranted = true,
  ) {
    const existing = await tx.donation.findFirst({
      where: { bloodRequestId: req.id, donorId },
    });
    if (existing) return existing;

    const donor = await tx.donor.findUnique({ where: { id: donorId } });
    if (!donor) return null;

    const now = new Date();
    const donation = await tx.donation.create({
      data: {
        donorId: donor.id,
        bloodRequestId: req.id,
        assignmentId: assignmentId ?? null,
        bloodGroupId: donor.bloodGroupId,
        locationUpazilaId: req.upazilaId,
        hospitalName: req.hospitalName,
        donationDate: now,
        units: units ?? req.unitsNeeded ?? 1,
        notes:
          notes?.trim() ||
          `Fulfilled request ${req.requestNumber} for ${req.patientName}`,
        recordedById: actorUserId,
        verified: true,
        recipientConsentGranted,
      },
    });

    await tx.donationConfirmation?.create({
      data: {
        donationId: donation.id,
        bloodRequestId: req.id,
        assignmentId: assignmentId ?? null,
        confirmedByRole: 'ADMIN',
        confirmedByUserId: actorUserId,
        confirmationMethod: 'ADMIN_VERIFIED',
        recipientConsentGranted,
        notes: notes?.trim() || null,
        confirmedAt: now,
      },
    });

    const shouldUpdateLastDate =
      !donor.lastDonationDate || now > donor.lastDonationDate;
    await tx.donor.update({
      where: { id: donor.id },
      data: {
        totalDonationsCount: { increment: 1 },
        lastDonationDate: shouldUpdateLastDate ? now : donor.lastDonationDate,
      },
    });

    return donation;
  }

  async assignDonorToRequest(
    requestId: string,
    dto: AdminAssignDonorDto,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    return this.assignDonorsToRequest(
      requestId,
      {
        donorIds: [dto.donorId],
        reason: dto.reason,
        publishIfPending: dto.publishIfPending,
      },
      actorUserId,
      actorRole,
    );
  }

  async assignDonorsToRequest(
    requestId: string,
    dto: AdminAssignDonorsDto,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      include: { bloodGroup: true, upazila: true, district: true, tracking: true },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }
    if (
      req.status === BloodRequestStatus.FULFILLED ||
      req.status === BloodRequestStatus.REJECTED ||
      req.status === BloodRequestStatus.CANCELLED ||
      req.status === BloodRequestStatus.EXPIRED
    ) {
      throw new BadRequestException('Cannot assign donors to a closed request');
    }

    const uniqueDonorIds = [...new Set(dto.donorIds)];
    const donors = await this.prisma.donor.findMany({
      where: {
        id: { in: uniqueDonorIds },
        approvalStatus: DonorApprovalStatus.APPROVED,
        availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
        isDeleted: false,
      },
      select: {
        id: true,
        userId: true,
        fullName: true,
        displayName: true,
        phoneE164: true,
        bloodGroupId: true,
        approvalStatus: true,
        availabilityStatus: true,
      },
    });

    if (donors.length !== uniqueDonorIds.length) {
      throw new BadRequestException(
        'One or more selected donors are not eligible (must be approved, available, and active)',
      );
    }

    for (const donor of donors) {
      if (donor.bloodGroupId !== req.bloodGroupId) {
        throw new BadRequestException(
          `Donor ${donor.fullName} blood group does not match the blood request`,
        );
      }
      if (
        donor.availabilityStatus &&
        donor.availabilityStatus !== DonorAvailabilityStatus.AVAILABLE
      ) {
        throw new BadRequestException(
          `Donor ${donor.fullName} is currently unavailable and cannot be assigned`,
        );
      }
    }

    const now = new Date();
    const nextStatus =
      req.status === BloodRequestStatus.PENDING
        ? dto.publishIfPending && req.publicationConsent
          ? BloodRequestStatus.PUBLISHED
          : BloodRequestStatus.VERIFIED
        : req.status;

    const primaryDonor = donors[0];
    const trackingUrl =
      req.tracking?.trackingUrl ||
      buildTrackingUrl(this.getAppBaseUrl(), req.requestNumber);

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const donor of donors) {
        const existingActive = tx.donorAssignment
          ? await tx.donorAssignment.findFirst({
              where: {
                bloodRequestId: req.id,
                donorId: donor.id,
                isActive: true,
              },
            })
          : null;

        if (existingActive) {
          throw new ConflictException(
            `Donor ${donor.fullName} is already actively assigned to this blood request`,
          );
        }

        if (tx.donorAssignment) {
          const assignment = await tx.donorAssignment.create({
            data: {
              bloodRequestId: req.id,
              donorId: donor.id,
              assignedById: actorUserId,
              status: DonorAssignmentStatus.NOTIFIED,
              isActive: true,
              assignedAt: now,
              notifiedAt: now,
              notes: dto.reason?.trim() || null,
            },
          });

          await tx.donorAssignmentStatusHistory?.create({
            data: {
              assignmentId: assignment.id,
              actorUserId,
              changedByType: 'ADMIN',
              previousStatus: null,
              newStatus: DonorAssignmentStatus.NOTIFIED,
              reason: dto.reason?.trim() || 'Assigned and notified by admin',
            },
          });
        }
      }

      const saved = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          assignedDonorId: req.assignedDonorId ?? primaryDonor.id,
          status: nextStatus,
          trackingStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
          donorAssignedAt: req.donorAssignedAt ?? now,
          donorNotifiedAt: now,
          verifiedById: req.verifiedById ?? actorUserId,
          verifiedAt: req.verifiedAt ?? now,
          publishedAt:
            nextStatus === BloodRequestStatus.PUBLISHED
              ? req.publishedAt ?? now
              : req.publishedAt,
        },
      });

      if (tx.bloodRequestTracking) {
        await tx.bloodRequestTracking.upsert({
          where: { bloodRequestId: req.id },
          update: {
            currentStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
            approvedAt: req.verifiedAt ?? now,
            donorAssignedAt: req.donorAssignedAt ?? now,
            donorNotifiedAt: now,
            lastChangedByType: 'ADMIN',
            lastChangedByUserId: actorUserId,
          },
          create: {
            bloodRequestId: req.id,
            trackingNumber: req.requestNumber,
            trackingTokenHash: hashTrackingToken(`${req.id}-${req.requestNumber}`),
            trackingUrl,
            currentStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
            submittedAt: req.createdAt,
            approvedAt: req.verifiedAt ?? now,
            donorAssignedAt: req.donorAssignedAt ?? now,
            donorNotifiedAt: now,
            lastChangedByType: 'ADMIN',
            lastChangedByUserId: actorUserId,
          },
        });
      }

      const namesSummary = donors
        .map((d) => `${d.fullName} (${d.phoneE164})`)
        .join(', ');

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId,
          changedByType: 'ADMIN',
          previousStatus: req.status,
          newStatus: nextStatus,
          previousStage: req.trackingStage,
          newStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
          reason:
            [dto.reason?.trim(), `Assigned & notified donor(s): ${namesSummary}`]
              .filter(Boolean)
              .join(' · '),
        },
      });

      await this.auditService.log(
        {
          actorUserId,
          actorRole,
          action: 'BLOOD_REQUEST_DONOR_ASSIGNED',
          entityType: 'BloodRequest',
          entityId: req.id,
          previousData: {
            assignedDonorId: req.assignedDonorId,
            trackingStage: req.trackingStage,
          },
          newData: {
            assignedDonorIds: donors.map((d) => d.id),
            trackingStage: BloodRequestTrackingStage.DONOR_NOTIFIED,
          },
        },
        tx,
      );

      return saved;
    });

    await Promise.all(
      donors.map((donor) =>
        this.notificationsService.enqueueNotification({
          recipientUserId: donor.userId,
          recipientDonorId: donor.id,
          recipientPhone: donor.phoneE164,
          channel: NotificationChannel.IN_APP,
          templateKey: 'DONOR_ASSIGNED_TO_REQUEST',
          vars: {
            donorName: donor.displayName,
            bloodGroup: req.bloodGroup.code,
            unitsNeeded: req.unitsNeeded,
            location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
            hospital: req.hospitalName,
            requestNumber: req.requestNumber,
          },
        }),
      ),
    );

    if (req.contactPhoneE164) {
      await this.notificationsService
        .enqueueNotification({
          recipientPhone: req.contactPhoneE164,
          channel: NotificationChannel.SMS,
          templateKey: 'APPLICANT_DONOR_ASSIGNED',
          locale: 'bn',
          vars: {
            trackingNumber: req.requestNumber,
            bloodGroup: req.bloodGroup.code,
            trackingUrl,
          },
        })
        .catch(() => undefined);
    }

    return updated;
  }

  async updateDonorAssignment(
    requestId: string,
    assignmentId: string,
    dto: AdminUpdateAssignmentDto,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      include: { bloodGroup: true, upazila: true, district: true },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    const assignment = await this.prisma.donorAssignment.findFirst({
      where: { id: assignmentId, bloodRequestId: requestId },
      include: { donor: true },
    });
    if (!assignment) {
      throw new NotFoundException('Donor assignment not found');
    }

    if (dto.action === 'REPLACE' && !dto.replacementDonorId) {
      throw new BadRequestException(
        'replacementDonorId is required when action is REPLACE',
      );
    }

    let replacementDonor: {
      id: string;
      userId: string;
      fullName: string;
      displayName: string;
      phoneE164: string;
      bloodGroupId: string;
    } | null = null;
    if (dto.replacementDonorId) {
      replacementDonor = await this.prisma.donor.findFirst({
        where: {
          id: dto.replacementDonorId,
          approvalStatus: DonorApprovalStatus.APPROVED,
          availabilityStatus: DonorAvailabilityStatus.AVAILABLE,
          isDeleted: false,
        },
        select: {
          id: true,
          userId: true,
          fullName: true,
          displayName: true,
          phoneE164: true,
          bloodGroupId: true,
        },
      });
      if (!replacementDonor) {
        throw new NotFoundException(
          'Replacement donor must be approved, currently available, and active',
        );
      }
      if (replacementDonor.bloodGroupId !== req.bloodGroupId) {
        throw new BadRequestException(
          'Replacement donor blood group does not match the blood request',
        );
      }
    }

    const now = new Date();
    const nextAssignmentStatus =
      dto.action === 'REPLACE'
        ? DonorAssignmentStatus.REASSIGNED
        : dto.action === 'MARK_UNAVAILABLE'
          ? DonorAssignmentStatus.UNAVAILABLE
          : DonorAssignmentStatus.CANCELLED;

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.donorAssignment.update({
        where: { id: assignment.id },
        data: {
          isActive: false,
          status: nextAssignmentStatus,
          declineReason: dto.reason.trim(),
        },
      });

      await tx.donorAssignmentStatusHistory.create({
        data: {
          assignmentId: assignment.id,
          actorUserId,
          changedByType: 'ADMIN',
          previousStatus: assignment.status,
          newStatus: nextAssignmentStatus,
          reason: dto.reason.trim(),
        },
      });

      let newAssignment = null;
      let nextStage: BloodRequestTrackingStage =
        dto.action === 'MARK_UNAVAILABLE'
          ? BloodRequestTrackingStage.DONOR_UNAVAILABLE
          : dto.action === 'REPLACE'
            ? BloodRequestTrackingStage.DONOR_NOTIFIED
            : BloodRequestTrackingStage.DONOR_REASSIGNED;

      let nextAssignedDonorId: string | null = null;

      if (replacementDonor) {
        newAssignment = await tx.donorAssignment.create({
          data: {
            bloodRequestId: req.id,
            donorId: replacementDonor.id,
            assignedById: actorUserId,
            status: DonorAssignmentStatus.NOTIFIED,
            isActive: true,
            assignedAt: now,
            notifiedAt: now,
            notes: dto.reason.trim(),
          },
        });
        await tx.donorAssignmentStatusHistory.create({
          data: {
            assignmentId: newAssignment.id,
            actorUserId,
            changedByType: 'ADMIN',
            previousStatus: null,
            newStatus: DonorAssignmentStatus.NOTIFIED,
            reason: `Reassigned by admin: ${dto.reason.trim()}`,
          },
        });
        nextAssignedDonorId = replacementDonor.id;
        nextStage = BloodRequestTrackingStage.DONOR_NOTIFIED;
      } else {
        const remainingActive = await tx.donorAssignment.findFirst({
          where: { bloodRequestId: req.id, isActive: true },
          orderBy: { assignedAt: 'asc' },
        });
        nextAssignedDonorId = remainingActive?.donorId ?? null;
        if (remainingActive) {
          nextStage = req.trackingStage;
        }
      }

      const updatedReq = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          assignedDonorId: nextAssignedDonorId,
          trackingStage: nextStage,
          ...(replacementDonor
            ? {
                donorAssignedAt: now,
                donorNotifiedAt: now,
                donorAcceptedAt: null,
                donorOnTheWayAt: null,
              }
            : {}),
        },
      });

      await tx.bloodRequestTracking?.updateMany({
        where: { bloodRequestId: req.id },
        data: {
          currentStage: nextStage,
          lastChangedByType: 'ADMIN',
          lastChangedByUserId: actorUserId,
          ...(replacementDonor
            ? {
                donorAssignedAt: now,
                donorNotifiedAt: now,
                donorAcceptedAt: null,
                donorOnTheWayAt: null,
              }
            : {}),
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId,
          changedByType: 'ADMIN',
          previousStatus: req.status,
          newStatus: req.status,
          previousStage: req.trackingStage,
          newStage: nextStage,
          reason: `Admin ${dto.action}: ${dto.reason.trim()}`,
        },
      });

      await this.auditService.log(
        {
          actorUserId,
          actorRole,
          action: `DONOR_ASSIGNMENT_${dto.action}`,
          entityType: 'DonorAssignment',
          entityId: assignment.id,
          previousData: { donorId: assignment.donorId, status: assignment.status },
          newData: {
            status: nextAssignmentStatus,
            replacementDonorId: replacementDonor?.id ?? null,
            reason: dto.reason.trim(),
          },
        },
        tx,
      );

      return { updatedReq, newAssignment };
    });

    if (replacementDonor) {
      await this.notificationsService.enqueueNotification({
        recipientUserId: replacementDonor.userId,
        recipientDonorId: replacementDonor.id,
        recipientPhone: replacementDonor.phoneE164,
        channel: NotificationChannel.IN_APP,
        templateKey: 'DONOR_ASSIGNED_TO_REQUEST',
        vars: {
          donorName: replacementDonor.displayName,
          bloodGroup: req.bloodGroup.code,
          unitsNeeded: req.unitsNeeded,
          location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
          hospital: req.hospitalName,
          requestNumber: req.requestNumber,
        },
      });
    }

    return result;
  }

  async confirmBloodReceipt(
    requestId: string,
    dto: AdminConfirmBloodReceiptDto,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      include: {
        bloodGroup: true,
        tracking: true,
        assignments: { where: { isActive: true }, orderBy: { assignedAt: 'asc' } },
      },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }
    if (
      req.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED ||
      req.status === BloodRequestStatus.FULFILLED
    ) {
      throw new ConflictException('Blood receipt has already been confirmed for this request');
    }
    if (
      req.status === BloodRequestStatus.REJECTED ||
      req.status === BloodRequestStatus.CANCELLED ||
      req.status === BloodRequestStatus.EXPIRED
    ) {
      throw new BadRequestException(
        'Cannot confirm blood receipt on a rejected, cancelled, or expired request',
      );
    }

    const targetAssignment = dto.assignmentId
      ? req.assignments.find((a) => a.id === dto.assignmentId)
      : req.assignments.find(
          (a) =>
            a.status === DonorAssignmentStatus.ON_THE_WAY ||
            a.status === DonorAssignmentStatus.ACCEPTED,
        ) ?? req.assignments[0];

    const targetDonorId =
      dto.donorId ?? targetAssignment?.donorId ?? req.assignedDonorId;
    if (!targetDonorId) {
      throw new BadRequestException(
        'Please specify or assign a donor before confirming blood receipt',
      );
    }

    const now = new Date();
    const consentGranted = dto.recipientConsentGranted ?? true;

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.donation.findFirst({
        where: { bloodRequestId: req.id, donorId: targetDonorId },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException(
          'A confirmed donation record already exists for this request and donor',
        );
      }

      const donation = await this.ensureDonationForFulfilledRequest(
        tx,
        req,
        targetDonorId,
        actorUserId,
        dto.units,
        dto.notes,
        targetAssignment?.id,
        consentGranted,
      );

      if (targetAssignment && tx.donorAssignment) {
        await tx.donorAssignment.update({
          where: { id: targetAssignment.id },
          data: { status: DonorAssignmentStatus.COMPLETED, completedAt: now },
        });
        await tx.donorAssignmentStatusHistory?.create({
          data: {
            assignmentId: targetAssignment.id,
            actorUserId,
            changedByType: 'ADMIN',
            previousStatus: targetAssignment.status,
            newStatus: DonorAssignmentStatus.COMPLETED,
            reason: dto.notes?.trim() || 'Admin confirmed blood receipt',
          },
        });
      }

      const savedReq = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: BloodRequestStatus.FULFILLED,
          trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
          assignedDonorId: targetDonorId,
          bloodReceivedAt: req.bloodReceivedAt ?? now,
          fulfilledAt: req.fulfilledAt ?? now,
          verifiedById: req.verifiedById ?? actorUserId,
          verifiedAt: req.verifiedAt ?? now,
        },
      });

      await tx.bloodRequestTracking?.updateMany({
        where: { bloodRequestId: req.id },
        data: {
          currentStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
          bloodReceivedAt: now,
          lastChangedByType: 'ADMIN',
          lastChangedByUserId: actorUserId,
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId,
          changedByType: 'ADMIN',
          previousStatus: req.status,
          newStatus: BloodRequestStatus.FULFILLED,
          previousStage: req.trackingStage,
          newStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
          reason: dto.notes?.trim() || 'Admin confirmed blood receipt',
        },
      });

      await this.auditService.log(
        {
          actorUserId,
          actorRole,
          action: 'ADMIN_CONFIRMED_BLOOD_RECEIPT',
          entityType: 'BloodRequest',
          entityId: req.id,
          newData: {
            donorId: targetDonorId,
            donationId: donation?.id,
            recipientConsentGranted: consentGranted,
          },
        },
        tx,
      );

      return { request: savedReq, donation };
    });

    const donorRow = await this.prisma.donor.findUnique({
      where: { id: targetDonorId },
      select: { userId: true, id: true },
    });
    if (donorRow) {
      await this.notificationsService.enqueueNotification({
        recipientUserId: donorRow.userId,
        recipientDonorId: donorRow.id,
        channel: NotificationChannel.IN_APP,
        templateKey: 'DONATION_VERIFIED_THANK_YOU',
        locale: 'bn',
        vars: {
          requestNumber: req.requestNumber,
          donationDate: now.toISOString().slice(0, 10),
        },
      });
    }

    if (req.contactPhoneE164) {
      await this.notificationsService
        .enqueueNotification({
          recipientPhone: req.contactPhoneE164,
          channel: NotificationChannel.SMS,
          templateKey: 'APPLICANT_BLOOD_RECEIVED',
          locale: 'bn',
          vars: {
            trackingNumber: req.requestNumber,
            hospital: req.hospitalName,
          },
        })
        .catch(() => undefined);
    }

    return result;
  }

  async updateRequestTrackingStage(
    requestId: string,
    dto: AdminUpdateTrackingStageDto,
    actorUserId: string,
    actorRole: RoleName,
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      include: { bloodGroup: true, upazila: true, district: true },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    if (
      (dto.trackingStage === BloodRequestTrackingStage.APPLICATION_REJECTED ||
        dto.trackingStage === BloodRequestTrackingStage.APPLICATION_CANCELLED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_UNAVAILABLE ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_REASSIGNED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_DECLINED) &&
      !dto.reason?.trim()
    ) {
      throw new BadRequestException(
        'A mandatory reason is required for rejection, cancellation, or exceptional stage overrides',
      );
    }

    let selectedDonor: {
      id: string;
      userId: string;
      fullName: string;
      displayName: string;
      phoneE164: string;
      bloodGroupId: string;
    } | null = null;

    const targetDonorId = dto.assignedDonorId ?? req.assignedDonorId ?? undefined;
    if (dto.assignedDonorId) {
      selectedDonor = await this.prisma.donor.findFirst({
        where: { id: dto.assignedDonorId, isDeleted: false },
        select: {
          id: true,
          userId: true,
          fullName: true,
          displayName: true,
          phoneE164: true,
          bloodGroupId: true,
        },
      });
      if (!selectedDonor) {
        throw new NotFoundException('Selected donor not found');
      }
      if (selectedDonor.bloodGroupId !== req.bloodGroupId) {
        throw new BadRequestException(
          'Selected donor blood group does not match the blood request',
        );
      }
    }

    if (
      (dto.trackingStage === BloodRequestTrackingStage.DONOR_ASSIGNED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_NOTIFIED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_ACCEPTED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_ON_THE_WAY) &&
      !targetDonorId
    ) {
      throw new BadRequestException(
        'Please select a donor before advancing to this stage',
      );
    }

    const now = new Date();
    let nextStatus = req.status;
    if (
      dto.trackingStage === BloodRequestTrackingStage.APPROVED_BY_ADMIN &&
      req.status === BloodRequestStatus.PENDING
    ) {
      nextStatus = BloodRequestStatus.VERIFIED;
    } else if (
      dto.trackingStage === BloodRequestTrackingStage.DONOR_ACCEPTED ||
      dto.trackingStage === BloodRequestTrackingStage.DONOR_ON_THE_WAY
    ) {
      nextStatus = BloodRequestStatus.DONOR_CONTACTED;
    } else if (dto.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED) {
      nextStatus = BloodRequestStatus.FULFILLED;
    } else if (dto.trackingStage === BloodRequestTrackingStage.APPLICATION_CANCELLED) {
      nextStatus = BloodRequestStatus.CANCELLED;
    } else if (dto.trackingStage === BloodRequestTrackingStage.APPLICATION_REJECTED) {
      nextStatus = BloodRequestStatus.REJECTED;
    } else if (dto.trackingStage === BloodRequestTrackingStage.APPLICATION_EXPIRED) {
      nextStatus = BloodRequestStatus.EXPIRED;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const stageData: Prisma.BloodRequestUpdateInput = {
        status: nextStatus,
        trackingStage: dto.trackingStage,
        ...(selectedDonor ? { assignedDonor: { connect: { id: selectedDonor.id } } } : {}),
      };

      if (dto.trackingStage === BloodRequestTrackingStage.APPROVED_BY_ADMIN) {
        stageData.verifiedBy = { connect: { id: actorUserId } };
        stageData.verifiedAt = req.verifiedAt ?? now;
      } else if (dto.trackingStage === BloodRequestTrackingStage.DONOR_ASSIGNED) {
        stageData.verifiedAt = req.verifiedAt ?? now;
        stageData.donorAssignedAt = req.donorAssignedAt ?? now;
      } else if (dto.trackingStage === BloodRequestTrackingStage.DONOR_NOTIFIED) {
        stageData.verifiedAt = req.verifiedAt ?? now;
        stageData.donorAssignedAt = req.donorAssignedAt ?? now;
        stageData.donorNotifiedAt = now;
      } else if (dto.trackingStage === BloodRequestTrackingStage.DONOR_ACCEPTED) {
        stageData.verifiedAt = req.verifiedAt ?? now;
        stageData.donorAssignedAt = req.donorAssignedAt ?? now;
        stageData.donorNotifiedAt = req.donorNotifiedAt ?? now;
        stageData.donorAcceptedAt = req.donorAcceptedAt ?? now;
      } else if (dto.trackingStage === BloodRequestTrackingStage.DONOR_ON_THE_WAY) {
        stageData.verifiedAt = req.verifiedAt ?? now;
        stageData.donorAssignedAt = req.donorAssignedAt ?? now;
        stageData.donorNotifiedAt = req.donorNotifiedAt ?? now;
        stageData.donorAcceptedAt = req.donorAcceptedAt ?? now;
        stageData.donorOnTheWayAt = req.donorOnTheWayAt ?? now;
      } else if (dto.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED) {
        stageData.verifiedAt = req.verifiedAt ?? now;
        stageData.donorAssignedAt = req.donorAssignedAt ?? now;
        stageData.donorNotifiedAt = req.donorNotifiedAt ?? now;
        stageData.donorAcceptedAt = req.donorAcceptedAt ?? now;
        stageData.donorOnTheWayAt = req.donorOnTheWayAt ?? now;
        stageData.bloodReceivedAt = now;
        stageData.fulfilledAt = now;

        if (targetDonorId) {
          await this.ensureDonationForFulfilledRequest(
            tx,
            req,
            targetDonorId,
            actorUserId,
            dto.units,
            dto.reason,
          );
        }
      } else if (
        dto.trackingStage === BloodRequestTrackingStage.DONOR_DECLINED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_UNAVAILABLE ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_REASSIGNED
      ) {
        stageData.assignedDonor = { disconnect: true };
      } else if (
        dto.trackingStage === BloodRequestTrackingStage.APPLICATION_REJECTED ||
        dto.trackingStage === BloodRequestTrackingStage.APPLICATION_CANCELLED
      ) {
        stageData.rejectionReason = dto.reason?.trim() ?? req.rejectionReason;
      }

      const saved = await tx.bloodRequest.update({
        where: { id: req.id },
        data: stageData,
      });

      await tx.bloodRequestTracking?.updateMany({
        where: { bloodRequestId: req.id },
        data: {
          currentStage: dto.trackingStage,
          lastChangedByType: 'ADMIN',
          lastChangedByUserId: actorUserId,
          ...(dto.trackingStage === BloodRequestTrackingStage.APPROVED_BY_ADMIN
            ? { approvedAt: now }
            : {}),
          ...(dto.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED
            ? { bloodReceivedAt: now }
            : {}),
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId,
          changedByType: 'ADMIN',
          previousStatus: req.status,
          newStatus: nextStatus,
          previousStage: req.trackingStage,
          newStage: dto.trackingStage,
          reason:
            dto.reason?.trim() ||
            `Admin updated tracking stage to ${dto.trackingStage}`,
        },
      });

      await this.auditService.log(
        {
          actorUserId,
          actorRole,
          action: `BLOOD_REQUEST_STAGE_${dto.trackingStage}`,
          entityType: 'BloodRequest',
          entityId: req.id,
          previousData: { trackingStage: req.trackingStage, status: req.status },
          newData: { trackingStage: dto.trackingStage, status: nextStatus, reason: dto.reason },
        },
        tx,
      );

      return saved;
    });

    if (selectedDonor && dto.trackingStage === BloodRequestTrackingStage.DONOR_NOTIFIED) {
      await this.notificationsService.enqueueNotification({
        recipientUserId: selectedDonor.userId,
        recipientDonorId: selectedDonor.id,
        recipientPhone: selectedDonor.phoneE164,
        channel: NotificationChannel.IN_APP,
        templateKey: 'DONOR_ASSIGNED_TO_REQUEST',
        vars: {
          donorName: selectedDonor.displayName,
          bloodGroup: req.bloodGroup.code,
          unitsNeeded: req.unitsNeeded,
          location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
          hospital: req.hospitalName,
          requestNumber: req.requestNumber,
        },
      });
    }

    return updated;
  }

  async transitionBloodRequestStatus(params: {
    requestId: string;
    newStatus: BloodRequestStatus;
    actorUserId: string;
    actorRole: RoleName;
    reason?: string;
    assignedDonorId?: string;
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

    let selectedDonor: {
      id: string;
      userId: string;
      fullName: string;
      displayName: string;
      phoneE164: string;
      bloodGroupId: string;
    } | null = null;
    if (params.assignedDonorId) {
      selectedDonor = await this.prisma.donor.findFirst({
        where: { id: params.assignedDonorId, isDeleted: false },
        select: {
          id: true,
          userId: true,
          fullName: true,
          displayName: true,
          phoneE164: true,
          bloodGroupId: true,
        },
      });
      if (!selectedDonor) {
        throw new NotFoundException('Selected donor not found');
      }
      if (selectedDonor.bloodGroupId !== req.bloodGroupId) {
        throw new BadRequestException(
          'Selected donor blood group does not match the blood request',
        );
      }
    }

    const now = new Date();
    let nextTrackingStage = req.trackingStage;
    if (params.newStatus === BloodRequestStatus.FULFILLED) {
      nextTrackingStage = BloodRequestTrackingStage.BLOOD_RECEIVED;
    } else if (params.newStatus === BloodRequestStatus.REJECTED) {
      nextTrackingStage = BloodRequestTrackingStage.APPLICATION_REJECTED;
    } else if (params.newStatus === BloodRequestStatus.CANCELLED) {
      nextTrackingStage = BloodRequestTrackingStage.APPLICATION_CANCELLED;
    } else if (params.newStatus === BloodRequestStatus.EXPIRED) {
      nextTrackingStage = BloodRequestTrackingStage.APPLICATION_EXPIRED;
    } else if (selectedDonor) {
      nextTrackingStage = BloodRequestTrackingStage.DONOR_NOTIFIED;
    } else if (
      (params.newStatus === BloodRequestStatus.VERIFIED ||
        params.newStatus === BloodRequestStatus.PUBLISHED) &&
      (req.trackingStage === BloodRequestTrackingStage.APPLICATION_SUBMITTED ||
        !req.trackingStage)
    ) {
      nextTrackingStage = BloodRequestTrackingStage.APPROVED_BY_ADMIN;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (selectedDonor && tx.donorAssignment) {
        const assignment = await tx.donorAssignment.create({
          data: {
            bloodRequestId: req.id,
            donorId: selectedDonor.id,
            assignedById: params.actorUserId,
            status: DonorAssignmentStatus.NOTIFIED,
            isActive: true,
            assignedAt: now,
            notifiedAt: now,
            notes: params.reason?.trim() || null,
          },
        });
        await tx.donorAssignmentStatusHistory?.create({
          data: {
            assignmentId: assignment.id,
            actorUserId: params.actorUserId,
            changedByType: 'ADMIN',
            previousStatus: null,
            newStatus: DonorAssignmentStatus.NOTIFIED,
            reason: params.reason?.trim() || 'Assigned during admin approval',
          },
        });
      }

      const saved = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: params.newStatus,
          trackingStage: nextTrackingStage,
          ...(selectedDonor
            ? {
                assignedDonorId: selectedDonor.id,
                donorAssignedAt: now,
                donorNotifiedAt: now,
              }
            : {}),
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
          bloodReceivedAt:
            params.newStatus === BloodRequestStatus.FULFILLED
              ? req.bloodReceivedAt ?? now
              : req.bloodReceivedAt,
          rejectionReason:
            params.newStatus === BloodRequestStatus.REJECTED
              ? params.reason?.trim() ?? null
              : req.rejectionReason,
        },
      });

      await tx.bloodRequestTracking?.updateMany({
        where: { bloodRequestId: req.id },
        data: {
          currentStage: nextTrackingStage,
          lastChangedByType: 'ADMIN',
          lastChangedByUserId: params.actorUserId,
          ...(params.newStatus === BloodRequestStatus.VERIFIED ||
          params.newStatus === BloodRequestStatus.PUBLISHED
            ? { approvedAt: now }
            : {}),
          ...(selectedDonor
            ? { donorAssignedAt: now, donorNotifiedAt: now }
            : {}),
          ...(params.newStatus === BloodRequestStatus.FULFILLED
            ? { bloodReceivedAt: now }
            : {}),
        },
      });

      if (params.newStatus === BloodRequestStatus.FULFILLED) {
        const donorForDonation = selectedDonor?.id ?? req.assignedDonorId;
        if (donorForDonation) {
          await this.ensureDonationForFulfilledRequest(
            tx,
            req,
            donorForDonation,
            params.actorUserId,
            req.unitsNeeded,
            params.reason,
          );
        }
      }

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId: params.actorUserId,
          changedByType: 'ADMIN',
          previousStatus: req.status,
          newStatus: params.newStatus,
          previousStage: req.trackingStage,
          newStage: nextTrackingStage,
          reason:
            [
              params.reason?.trim() || `Admin transitioned status to ${params.newStatus}`,
              selectedDonor ? `Selected donor: ${selectedDonor.fullName} (${selectedDonor.phoneE164})` : '',
            ]
              .filter(Boolean)
              .join(' · '),
        },
      });

      await this.auditService.log(
        {
          actorUserId: params.actorUserId,
          actorRole: params.actorRole,
          action: `BLOOD_REQUEST_${params.newStatus}`,
          entityType: 'BloodRequest',
          entityId: req.id,
          previousData: { status: req.status, assignedDonorId: req.assignedDonorId },
          newData: {
            requestNumber: req.requestNumber,
            status: params.newStatus,
            trackingStage: nextTrackingStage,
            assignedDonorId: selectedDonor?.id ?? req.assignedDonorId,
            reason: params.reason,
          },
        },
        tx,
      );

      return saved;
    });

    if (selectedDonor) {
      await this.notificationsService.enqueueNotification({
        recipientUserId: selectedDonor.userId,
        recipientDonorId: selectedDonor.id,
        recipientPhone: selectedDonor.phoneE164,
        channel: NotificationChannel.IN_APP,
        templateKey: 'DONOR_ASSIGNED_TO_REQUEST',
        vars: {
          donorName: selectedDonor.displayName,
          bloodGroup: req.bloodGroup.code,
          unitsNeeded: req.unitsNeeded,
          location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
          hospital: req.hospitalName,
          requestNumber: req.requestNumber,
        },
      });
    }

    if (req.contactPhoneE164) {
      if (
        params.newStatus === BloodRequestStatus.VERIFIED ||
        params.newStatus === BloodRequestStatus.PUBLISHED
      ) {
        await this.notificationsService
          .enqueueNotification({
            recipientPhone: req.contactPhoneE164,
            channel: NotificationChannel.SMS,
            templateKey: 'APPLICANT_REQUEST_APPROVED',
            locale: 'bn',
            vars: {
              trackingNumber: req.requestNumber,
              bloodGroup: req.bloodGroup.code,
              hospital: req.hospitalName,
            },
          })
          .catch(() => undefined);
      } else if (params.newStatus === BloodRequestStatus.REJECTED) {
        await this.notificationsService
          .enqueueNotification({
            recipientPhone: req.contactPhoneE164,
            channel: NotificationChannel.SMS,
            templateKey: 'APPLICANT_REQUEST_REJECTED',
            locale: 'bn',
            vars: {
              trackingNumber: req.requestNumber,
              reason: params.reason ?? '',
            },
          })
          .catch(() => undefined);
      }
    }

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
