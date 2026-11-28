import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  BloodRequestStatus,
  DonorApprovalStatus,
  NotificationChannel,
  Prisma,
  RoleName,
} from '@prisma/client';
import { normalizeBangladeshPhone } from '../../common/utils/phone.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { sanitizePhotoUrl } from '../donors/donors.service';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import {
  AdminDonorsQueryDto,
  AdminRequestsQueryDto,
  AdminUpdateDonorDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Optional()
    private readonly locationsService?: LocationsService,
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

    const nextPhotoUrl = sanitizePhotoUrl(dto.photoUrl);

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
          photoUrl: nextPhotoUrl !== undefined ? nextPhotoUrl : existing.photoUrl,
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
        assignedDonor: {
          select: {
            id: true,
            fullName: true,
            displayName: true,
            phoneE164: true,
            photoUrl: true,
            availabilityStatus: true,
            bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
            upazila: { select: { id: true, nameEn: true, nameBn: true } },
            district: { select: { id: true, nameEn: true, nameBn: true } },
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
    return req;
  }

  async getMatchingDonorsForRequest(
    requestId: string,
    params?: { search?: string; onlyAvailable?: boolean },
  ) {
    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: requestId },
      select: { id: true, bloodGroupId: true, districtId: true, upazilaId: true },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    const where: Prisma.DonorWhereInput = {
      bloodGroupId: req.bloodGroupId,
      approvalStatus: DonorApprovalStatus.APPROVED,
      isDeleted: false,
      ...(params?.onlyAvailable ? { availabilityStatus: 'AVAILABLE' } : {}),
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

    const donors = await this.prisma.donor.findMany({
      where,
      take: 60,
      orderBy: [{ availabilityStatus: 'asc' }, { totalDonationsCount: 'desc' }],
      select: {
        id: true,
        fullName: true,
        displayName: true,
        phoneE164: true,
        photoUrl: true,
        availabilityStatus: true,
        lastDonationDate: true,
        localArea: true,
        districtId: true,
        upazilaId: true,
        bloodGroup: { select: { id: true, code: true } },
        district: { select: { id: true, nameEn: true, nameBn: true } },
        upazila: { select: { id: true, nameEn: true, nameBn: true } },
      },
    });

    return donors.sort((a, b) => {
      const score = (d: (typeof donors)[number]) =>
        (d.upazilaId === req.upazilaId ? 4 : d.districtId === req.districtId ? 2 : 0) +
        (d.availabilityStatus === 'AVAILABLE' ? 1 : 0);
      return score(b) - score(a);
    });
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
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: params.newStatus,
          ...(selectedDonor ? { assignedDonorId: selectedDonor.id } : {}),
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
        channel: NotificationChannel.IN_APP,
        templateKey: 'URGENT_BLOOD_MATCH',
        vars: {
          bloodGroup: req.bloodGroup.code,
          location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
          hospital: req.hospitalName,
          requestNumber: req.requestNumber,
        },
      });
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
