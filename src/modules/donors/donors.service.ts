import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DonorApprovalStatus,
  DonorAvailabilityStatus,
  NotificationChannel,
  Prisma,
  RoleName,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  buildTelUrl,
  buildWhatsAppClickToChatUrl,
  normalizeBangladeshPhone,
} from '../../common/utils/phone.util';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import {
  RegisterDonorDto,
  SearchDonorsQueryDto,
  UpdateDonorAvailabilityDto,
  UpdateDonorConsentDto,
  UpdateDonorProfileDto,
} from './dto/donor.dto';

const DONATION_COOLDOWN_DAYS = 120;

export function sanitizePhotoUrl(raw?: string | null): string | null | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) ||
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/images/')
  ) {
    return trimmed;
  }
  throw new BadRequestException(
    'Photo must be a valid JPEG, PNG, or WebP image (or HTTPS URL)',
  );
}

function computeEligibility(lastDonationDate: Date | null): {
  isEligibleByDate: boolean;
  nextEligibleDate: string | null;
} {
  if (!lastDonationDate) {
    return { isEligibleByDate: true, nextEligibleDate: null };
  }
  const nextEligible = new Date(
    lastDonationDate.getTime() + DONATION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
  );
  return {
    isEligibleByDate: Date.now() >= nextEligible.getTime(),
    nextEligibleDate: nextEligible.toISOString(),
  };
}

@Injectable()
export class DonorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly locationsService: LocationsService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async searchPublicDonors(query: SearchDonorsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const where: Prisma.DonorWhereInput = {
      approvalStatus: DonorApprovalStatus.APPROVED,
      isDeleted: false,
      availabilityStatus:
        query.availabilityStatus ?? DonorAvailabilityStatus.AVAILABLE,
    };

    if (query.bloodGroupId) {
      where.bloodGroupId = query.bloodGroupId;
    } else if (query.bloodGroupCode) {
      where.bloodGroup = { code: query.bloodGroupCode.trim().toUpperCase() };
    }

    if (query.divisionId) where.divisionId = query.divisionId;
    if (query.districtId) where.districtId = query.districtId;
    if (query.upazilaId) where.upazilaId = query.upazilaId;
    if (query.unionId) where.unionId = query.unionId;

    const skip = (page - 1) * limit;

    // Fetch matching rows; strictly omit phoneE164 and whatsappE164 from public search output
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.donor.findMany({
        where,
        orderBy: [
          { availabilityStatus: 'asc' },
          { totalDonationsCount: 'desc' },
          { updatedAt: 'desc' },
        ],
        skip,
        take: limit,
        select: {
          id: true,
          displayName: true,
          photoUrl: true,
          availabilityStatus: true,
          lastDonationDate: true,
          totalDonationsCount: true,
          upazilaId: true,
          districtId: true,
          localArea: true,
          bloodGroup: {
            select: { id: true, code: true, nameEn: true, nameBn: true },
          },
          division: { select: { id: true, nameEn: true, nameBn: true } },
          district: { select: { id: true, nameEn: true, nameBn: true } },
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
          union: { select: { id: true, nameEn: true, nameBn: true } },
          consents: {
            where: { isCurrent: true },
            take: 1,
            select: {
              sharePhonePublicly: true,
              shareWhatsappPublicly: true,
            },
          },
        },
      }),
      this.prisma.donor.count({ where }),
    ]);

    // Location relevance sorting within page when preferredUpazilaId is provided
    const sorted = query.preferredUpazilaId
      ? [...rows].sort((a, b) => {
          const aMatch = a.upazilaId === query.preferredUpazilaId ? 0 : 1;
          const bMatch = b.upazilaId === query.preferredUpazilaId ? 0 : 1;
          return aMatch - bMatch;
        })
      : rows;

    const items = sorted.map((d) => {
      const consent = d.consents[0];
      const eligibility = computeEligibility(d.lastDonationDate);
      return {
        id: d.id,
        displayName: d.displayName,
        photoUrl: d.photoUrl ?? null,
        bloodGroup: d.bloodGroup,
        availabilityStatus: d.availabilityStatus,
        lastDonationDate: d.lastDonationDate,
        totalDonationsCount: d.totalDonationsCount,
        eligibility,
        location: {
          division: d.division,
          district: d.district,
          upazila: d.upazila,
          union: d.union,
          localArea: d.localArea,
        },
        contactPermissions: {
          allowCall: Boolean(consent?.sharePhonePublicly),
          allowWhatsApp: Boolean(consent?.shareWhatsappPublicly),
        },
      };
    });

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getPublicDonorById(id: string) {
    const donor = await this.prisma.donor.findFirst({
      where: {
        id,
        approvalStatus: DonorApprovalStatus.APPROVED,
        isDeleted: false,
      },
      select: {
        id: true,
        displayName: true,
        photoUrl: true,
        phoneE164: true,
        whatsappE164: true,
        availabilityStatus: true,
        lastDonationDate: true,
        totalDonationsCount: true,
        localArea: true,
        createdAt: true,
        bloodGroup: {
          select: { id: true, code: true, nameEn: true, nameBn: true },
        },
        division: { select: { id: true, nameEn: true, nameBn: true } },
        district: { select: { id: true, nameEn: true, nameBn: true } },
        upazila: { select: { id: true, nameEn: true, nameBn: true } },
        union: { select: { id: true, nameEn: true, nameBn: true } },
        consents: {
          where: { isCurrent: true },
          take: 1,
          select: {
            sharePhonePublicly: true,
            shareWhatsappPublicly: true,
          },
        },
      },
    });

    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const consent = donor.consents[0];
    const allowCall = Boolean(consent?.sharePhonePublicly);
    const allowWhatsApp = Boolean(consent?.shareWhatsappPublicly);
    const waNumber = donor.whatsappE164 || donor.phoneE164;
    const prefilledBn = `আসসালামু আলাইকুম ${donor.displayName}, নুরনগর ব্লাড ব্যাংকের মাধ্যমে ${donor.bloodGroup.code} রক্তের জরুরি প্রয়োজনে আপনার সাথে যোগাযোগ করছি। আপনি কি রক্তদানে সক্ষম আছেন?`;

    return {
      id: donor.id,
      displayName: donor.displayName,
      photoUrl: donor.photoUrl ?? null,
      bloodGroup: donor.bloodGroup,
      availabilityStatus: donor.availabilityStatus,
      lastDonationDate: donor.lastDonationDate,
      totalDonationsCount: donor.totalDonationsCount,
      eligibility: computeEligibility(donor.lastDonationDate),
      location: {
        division: donor.division,
        district: donor.district,
        upazila: donor.upazila,
        union: donor.union,
        localArea: donor.localArea,
      },
      contactPermissions: {
        allowCall,
        allowWhatsApp,
      },
      // Contact info and direct actions are ONLY returned when explicitly consented
      contactActions: {
        phoneNumber: allowCall ? donor.phoneE164 : null,
        telUrl: allowCall ? buildTelUrl(donor.phoneE164) : null,
        whatsappUrl: allowWhatsApp
          ? buildWhatsAppClickToChatUrl(waNumber, prefilledBn)
          : null,
        prefilledMessageBn: allowWhatsApp ? prefilledBn : null,
      },
    };
  }

  async registerDonor(
    dto: RegisterDonorDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ) {
    if (!dto.acceptedTerms) {
      throw new BadRequestException(
        'You must accept the donor terms and privacy notice to register',
      );
    }

    const phoneE164 = normalizeBangladeshPhone(dto.phone);
    const whatsappE164 = dto.whatsappNumber?.trim()
      ? normalizeBangladeshPhone(dto.whatsappNumber)
      : null;

    const dob = new Date(dto.dateOfBirth);
    if (Number.isNaN(dob.getTime())) {
      throw new BadRequestException('Invalid date of birth');
    }
    const ageYears =
      (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (ageYears < 18 || ageYears > 65) {
      throw new BadRequestException(
        'Blood donors must be between 18 and 65 years old',
      );
    }

    let lastDonationDate: Date | null = null;
    if (dto.lastDonationDate) {
      lastDonationDate = new Date(dto.lastDonationDate);
      if (
        Number.isNaN(lastDonationDate.getTime()) ||
        lastDonationDate > new Date()
      ) {
        throw new BadRequestException('Invalid last donation date');
      }
    }

    const [bloodGroup, existingDonor, existingUser] = await Promise.all([
      this.prisma.bloodGroup.findUnique({ where: { id: dto.bloodGroupId } }),
      this.prisma.donor.findUnique({ where: { phoneE164 } }),
      this.prisma.appUser.findUnique({ where: { phoneE164 } }),
    ]);

    if (!bloodGroup || !bloodGroup.isActive) {
      throw new BadRequestException('Invalid blood group selection');
    }

    if (existingDonor || existingUser) {
      throw new ConflictException(
        'A donor with this mobile number is already registered',
      );
    }

    await this.locationsService.validateLocationHierarchy({
      divisionId: dto.divisionId,
      districtId: dto.districtId,
      upazilaId: dto.upazilaId,
      unionId: dto.unionId,
    });

    const donorRole = await this.prisma.role.findUniqueOrThrow({
      where: { name: RoleName.DONOR },
    });

    const displayName = (dto.displayName?.trim() || dto.fullName.trim()).slice(
      0,
      120,
    );
    const photoUrl = sanitizePhotoUrl(dto.photoUrl) ?? null;

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.appUser.create({
        data: {
          phoneE164,
          displayName,
          photoUrl,
          preferredLocale: 'bn',
          isActive: true,
          userRoles: {
            create: { roleId: donorRole.id },
          },
        },
      });

      const donor = await tx.donor.create({
        data: {
          userId: user.id,
          fullName: dto.fullName.trim(),
          displayName,
          photoUrl,
          phoneE164,
          whatsappE164,
          bloodGroupId: dto.bloodGroupId,
          dateOfBirth: dob,
          gender: dto.gender ?? null,
          divisionId: dto.divisionId,
          districtId: dto.districtId,
          upazilaId: dto.upazilaId,
          unionId: dto.unionId ?? null,
          localArea: dto.localArea?.trim() || null,
          addressLine: dto.addressLine.trim(),
          lastDonationDate,
          approvalStatus: DonorApprovalStatus.PENDING,
          availabilityStatus:
            dto.availabilityStatus ?? DonorAvailabilityStatus.AVAILABLE,
        },
      });

      await tx.donorConsent.create({
        data: {
          donorId: donor.id,
          sharePhonePublicly: dto.sharePhonePublicly,
          shareWhatsappPublicly: dto.shareWhatsappPublicly,
          allowEmergencyNotifications: dto.allowEmergencyNotifications ?? true,
          acceptedTerms: true,
          consentVersion: '1.0',
          isCurrent: true,
          ipAddress: meta.ipAddress ?? null,
        },
      });

      await tx.donorStatusHistory.create({
        data: {
          donorId: donor.id,
          actorUserId: user.id,
          previousApprovalStatus: null,
          newApprovalStatus: DonorApprovalStatus.PENDING,
          newAvailabilityStatus: donor.availabilityStatus,
          reason: 'Initial donor registration submitted for admin verification',
        },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          actorRole: RoleName.DONOR,
          action: 'DONOR_REGISTERED',
          entityType: 'Donor',
          entityId: donor.id,
          newData: {
            bloodGroupCode: bloodGroup.code,
            approvalStatus: DonorApprovalStatus.PENDING,
            sharePhonePublicly: dto.sharePhonePublicly,
            shareWhatsappPublicly: dto.shareWhatsappPublicly,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );

      return { user, donor };
    });

    await this.notificationsService.enqueueNotification({
      recipientUserId: created.user.id,
      recipientDonorId: created.donor.id,
      recipientPhone: phoneE164,
      channel: NotificationChannel.IN_APP,
      templateKey: 'DONOR_REGISTERED',
      vars: { name: created.donor.displayName },
    });

    return {
      id: created.donor.id,
      displayName: created.donor.displayName,
      approvalStatus: created.donor.approvalStatus,
      message:
        'Registration submitted successfully. Your profile will appear in public search after admin verification.',
    };
  }

  async getOwnProfile(userId: string) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
      include: {
        bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
        division: { select: { id: true, nameEn: true, nameBn: true } },
        district: { select: { id: true, nameEn: true, nameBn: true } },
        upazila: { select: { id: true, nameEn: true, nameBn: true } },
        union: { select: { id: true, nameEn: true, nameBn: true } },
        consents: { where: { isCurrent: true }, take: 1 },
      },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    return {
      ...donor,
      currentConsent: donor.consents[0] ?? null,
      consents: undefined,
      eligibility: computeEligibility(donor.lastDonationDate),
    };
  }

  async updateOwnProfile(userId: string, dto: UpdateDonorProfileDto) {
    const existing = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!existing) {
      throw new NotFoundException('Donor profile not found');
    }

    const divisionId = dto.divisionId ?? existing.divisionId;
    const districtId = dto.districtId ?? existing.districtId;
    const upazilaId = dto.upazilaId ?? existing.upazilaId;
    const unionId =
      dto.unionId !== undefined ? dto.unionId : existing.unionId;

    if (dto.divisionId || dto.districtId || dto.upazilaId || dto.unionId) {
      await this.locationsService.validateLocationHierarchy({
        divisionId,
        districtId,
        upazilaId,
        unionId,
      });
    }

    const whatsappE164 =
      dto.whatsappNumber !== undefined
        ? dto.whatsappNumber.trim()
          ? normalizeBangladeshPhone(dto.whatsappNumber)
          : null
        : existing.whatsappE164;

    let lastDonationDate = existing.lastDonationDate;
    if (dto.lastDonationDate !== undefined) {
      lastDonationDate = dto.lastDonationDate
        ? new Date(dto.lastDonationDate)
        : null;
      if (
        lastDonationDate &&
        (Number.isNaN(lastDonationDate.getTime()) ||
          lastDonationDate > new Date())
      ) {
        throw new BadRequestException('Invalid last donation date');
      }
    }

    // Changes to sensitive identity or blood group require admin re-verification
    const sensitiveChange =
      (dto.bloodGroupId && dto.bloodGroupId !== existing.bloodGroupId) ||
      (dto.fullName && dto.fullName.trim() !== existing.fullName);

    const nextApprovalStatus =
      sensitiveChange && existing.approvalStatus === DonorApprovalStatus.APPROVED
        ? DonorApprovalStatus.PENDING
        : existing.approvalStatus;
    const nextPhotoUrl = sanitizePhotoUrl(dto.photoUrl);

    const updated = await this.prisma.$transaction(async (tx) => {
      const donor = await tx.donor.update({
        where: { id: existing.id },
        data: {
          fullName: dto.fullName?.trim() ?? existing.fullName,
          displayName: dto.displayName?.trim() ?? existing.displayName,
          photoUrl: nextPhotoUrl !== undefined ? nextPhotoUrl : existing.photoUrl,
          whatsappE164,
          bloodGroupId: dto.bloodGroupId ?? existing.bloodGroupId,
          gender: dto.gender ?? existing.gender,
          divisionId,
          districtId,
          upazilaId,
          unionId,
          localArea:
            dto.localArea !== undefined
              ? dto.localArea.trim() || null
              : existing.localArea,
          addressLine: dto.addressLine?.trim() ?? existing.addressLine,
          lastDonationDate,
          approvalStatus: nextApprovalStatus,
          pendingCorrectionNote:
            dto.correctionNote?.trim() ??
            (sensitiveChange
              ? 'Sensitive profile details updated; pending admin verification'
              : existing.pendingCorrectionNote),
        },
      });

      if (dto.displayName?.trim()) {
        await tx.appUser.update({
          where: { id: userId },
          data: { displayName: dto.displayName.trim() },
        });
      }

      if (nextApprovalStatus !== existing.approvalStatus) {
        await tx.donorStatusHistory.create({
          data: {
            donorId: existing.id,
            actorUserId: userId,
            previousApprovalStatus: existing.approvalStatus,
            newApprovalStatus: nextApprovalStatus,
            reason: 'Sensitive profile detail updated by donor; queued for re-review',
          },
        });
      }

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: 'DONOR_PROFILE_UPDATED',
          entityType: 'Donor',
          entityId: existing.id,
          newData: {
            sensitiveChange,
            approvalStatus: nextApprovalStatus,
          },
        },
        tx,
      );

      return donor;
    });

    return updated;
  }

  async updateOwnAvailability(
    userId: string,
    dto: UpdateDonorAvailabilityDto,
  ) {
    const existing = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!existing) {
      throw new NotFoundException('Donor profile not found');
    }

    if (existing.approvalStatus === DonorApprovalStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Suspended profiles cannot change availability',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const donor = await tx.donor.update({
        where: { id: existing.id },
        data: { availabilityStatus: dto.availabilityStatus },
      });

      await tx.donorStatusHistory.create({
        data: {
          donorId: existing.id,
          actorUserId: userId,
          previousAvailabilityStatus: existing.availabilityStatus,
          newAvailabilityStatus: dto.availabilityStatus,
          reason: dto.reason?.trim() || 'Updated by donor',
        },
      });

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: 'DONOR_AVAILABILITY_CHANGED',
          entityType: 'Donor',
          entityId: existing.id,
          previousData: { availabilityStatus: existing.availabilityStatus },
          newData: { availabilityStatus: dto.availabilityStatus },
        },
        tx,
      );

      return donor;
    });

    return {
      id: updated.id,
      availabilityStatus: updated.availabilityStatus,
    };
  }

  async getOwnDonationHistory(userId: string, page: number, limit: number) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.donation.findMany({
        where: { donorId: donor.id },
        orderBy: { donationDate: 'desc' },
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { code: true, nameEn: true, nameBn: true } },
          locationUpazila: { select: { nameEn: true, nameBn: true } },
          bloodRequest: { select: { requestNumber: true, hospitalName: true } },
        },
      }),
      this.prisma.donation.count({ where: { donorId: donor.id } }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async updateOwnConsents(
    userId: string,
    dto: UpdateDonorConsentDto,
    ipAddress?: string,
  ) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const isWithdrawingAll =
      !dto.sharePhonePublicly &&
      !dto.shareWhatsappPublicly &&
      !dto.allowEmergencyNotifications;

    const consent = await this.prisma.$transaction(async (tx) => {
      await tx.donorConsent.updateMany({
        where: { donorId: donor.id, isCurrent: true },
        data: { isCurrent: false, withdrawnAt: new Date() },
      });

      const created = await tx.donorConsent.create({
        data: {
          donorId: donor.id,
          sharePhonePublicly: dto.sharePhonePublicly,
          shareWhatsappPublicly: dto.shareWhatsappPublicly,
          allowEmergencyNotifications: dto.allowEmergencyNotifications,
          acceptedTerms: true,
          consentVersion: '1.0',
          isCurrent: true,
          withdrawnAt: isWithdrawingAll ? new Date() : null,
          ipAddress: ipAddress ?? null,
        },
      });

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: isWithdrawingAll
            ? 'DONOR_CONSENT_WITHDRAWN'
            : 'DONOR_CONSENT_UPDATED',
          entityType: 'DonorConsent',
          entityId: created.id,
          newData: {
            sharePhonePublicly: dto.sharePhonePublicly,
            shareWhatsappPublicly: dto.shareWhatsappPublicly,
            allowEmergencyNotifications: dto.allowEmergencyNotifications,
          },
        },
        tx,
      );

      return created;
    });

    return consent;
  }

  async requestAccountDeletion(userId: string) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.donorConsent.updateMany({
        where: { donorId: donor.id, isCurrent: true },
        data: {
          sharePhonePublicly: false,
          shareWhatsappPublicly: false,
          allowEmergencyNotifications: false,
          isCurrent: false,
          withdrawnAt: new Date(),
        },
      });

      // Soft-delete & anonymize public visibility while retaining mandatory donation audit history
      await tx.donor.update({
        where: { id: donor.id },
        data: {
          availabilityStatus: DonorAvailabilityStatus.UNAVAILABLE,
          approvalStatus: DonorApprovalStatus.SUSPENDED,
          isDeleted: true,
          deletedAt: new Date(),
          pendingCorrectionNote: 'Account deletion & consent withdrawal requested by donor',
        },
      });

      await tx.appUser.update({
        where: { id: userId },
        data: { isActive: false },
      });

      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: 'DONOR_ACCOUNT_DELETION_PROCESSED',
          entityType: 'Donor',
          entityId: donor.id,
        },
        tx,
      );
    });

    return {
      deleted: true,
      message:
        'Your contact consent has been withdrawn and your public donor profile has been deactivated.',
    };
  }
}
