import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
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
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import {
  computeDonorScheduleStatus,
  resolveDonorPhotoUrl,
  VALID_WEEKDAYS,
} from '../../common/utils/donor-availability.util';
import {
  buildTelUrl,
  buildWhatsAppClickToChatUrl,
  normalizeBangladeshPhone,
} from '../../common/utils/phone.util';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import {
  DonorAssignedRequestStageDto,
  DonorAssignmentResponseDto,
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
    trimmed.startsWith('/api/v1/media/') ||
    /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)
  ) {
    return trimmed;
  }
  throw new BadRequestException(
    'Direct base64 images are not stored in the database. Upload images via the profile photo upload endpoint.',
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
    @Optional()
    private readonly storageService?: StorageService,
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
    let targetDate = new Date();
    if (query.neededDate) {
      const parsed = new Date(query.neededDate);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('Invalid neededDate filter');
      }
      targetDate = parsed;
    }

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

    const mapped = rows.map((d) => {
      const consent = d.consents[0];
      const eligibility = computeEligibility(d.lastDonationDate);
      const schedule = computeDonorScheduleStatus(d, targetDate);
      return {
        row: d,
        item: {
          id: d.id,
          displayName: d.displayName,
          photoUrl: resolveDonorPhotoUrl(d),
          bloodGroup: d.bloodGroup,
          availabilityStatus: d.availabilityStatus,
          schedule,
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
        },
      };
    });

    const filtered = query.onlyAvailableOnDate
      ? mapped.filter((entry) => entry.item.schedule.isAvailableOnDate)
      : mapped;

    // Relevance sorting: preferredUpazilaId first, then available on targetDate
    const sorted = [...filtered].sort((a, b) => {
      if (query.preferredUpazilaId) {
        const aLoc = a.row.upazilaId === query.preferredUpazilaId ? 0 : 1;
        const bLoc = b.row.upazilaId === query.preferredUpazilaId ? 0 : 1;
        if (aLoc !== bLoc) return aLoc - bLoc;
      }
      const aAvail = a.item.schedule.isAvailableOnDate ? 0 : 1;
      const bAvail = b.item.schedule.isAvailableOnDate ? 0 : 1;
      return aAvail - bAvail;
    });

    return {
      items: sorted.map((entry) => entry.item),
      meta: buildPaginationMeta(page, limit, query.onlyAvailableOnDate ? sorted.length : total),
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
        gender: true,
        phoneE164: true,
        whatsappE164: true,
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
      photoUrl: resolveDonorPhotoUrl(donor),
      bloodGroup: donor.bloodGroup,
      availabilityStatus: donor.availabilityStatus,
      schedule: computeDonorScheduleStatus(donor),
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

    const email = dto.email?.trim() ? dto.email.trim().toLowerCase() : null;
    const passwordHash = dto.password?.trim()
      ? await argon2.hash(dto.password.trim(), {
          type: argon2.argon2id,
          memoryCost: 16384,
          timeCost: 2,
          parallelism: 1,
        })
      : null;

    const [bloodGroup, existingDonor, existingUser, existingEmailUser] =
      await Promise.all([
        this.prisma.bloodGroup.findUnique({ where: { id: dto.bloodGroupId } }),
        this.prisma.donor.findUnique({ where: { phoneE164 } }),
        this.prisma.appUser.findUnique({ where: { phoneE164 } }),
        email
          ? this.prisma.appUser.findUnique({ where: { email } })
          : Promise.resolve(null),
      ]);

    if (!bloodGroup || !bloodGroup.isActive) {
      throw new BadRequestException('Invalid blood group selection');
    }

    if (existingDonor || existingUser) {
      throw new ConflictException(
        'A donor with this mobile number is already registered',
      );
    }

    if (existingEmailUser) {
      throw new ConflictException(
        'An account with this email address is already registered',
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
          email,
          passwordHash,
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
      photoUrl: resolveDonorPhotoUrl(donor),
      currentConsent: donor.consents[0] ?? null,
      consents: undefined,
      eligibility: computeEligibility(donor.lastDonationDate),
      schedule: computeDonorScheduleStatus(donor),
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

  async uploadOwnPhoto(
    userId: string,
    file: { buffer: Buffer; originalname?: string; mimetype?: string } | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Please select a JPG, PNG, or WebP image file');
    }
    if (!this.storageService) {
      throw new BadRequestException('Image storage service is unavailable');
    }

    const existing = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!existing) {
      throw new NotFoundException('Donor profile not found');
    }

    const uploaded = await this.storageService.uploadDonorAvatar(existing.id, file);
    const oldKey = existing.photoStorageKey;

    const updated = await this.prisma.$transaction(async (tx) => {
      const donor = await tx.donor.update({
        where: { id: existing.id },
        data: {
          photoUrl: uploaded.url,
          photoStorageKey: uploaded.key,
        },
        select: { id: true, photoUrl: true, photoStorageKey: true },
      });

      await tx.appUser.update({
        where: { id: userId },
        data: { photoUrl: uploaded.url },
      });

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: 'DONOR_PROFILE_PHOTO_UPDATED',
          entityType: 'Donor',
          entityId: existing.id,
          newData: {
            storageProvider: uploaded.storageProvider,
            photoStorageKey: uploaded.key,
          },
        },
        tx,
      );

      return donor;
    });

    if (oldKey && oldKey !== uploaded.key) {
      await this.storageService.deleteStoredObject(oldKey);
    }

    return {
      photoUrl: updated.photoUrl,
      storageProvider: uploaded.storageProvider,
    };
  }

  async removeOwnPhoto(userId: string) {
    const existing = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!existing) {
      throw new NotFoundException('Donor profile not found');
    }

    const oldKey = existing.photoStorageKey;
    await this.prisma.$transaction(async (tx) => {
      await tx.donor.update({
        where: { id: existing.id },
        data: { photoUrl: null, photoStorageKey: null },
      });
      await tx.appUser.update({
        where: { id: userId },
        data: { photoUrl: null },
      });
      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: 'DONOR_PROFILE_PHOTO_REMOVED',
          entityType: 'Donor',
          entityId: existing.id,
        },
        tx,
      );
    });

    if (oldKey && this.storageService) {
      await this.storageService.deleteStoredObject(oldKey);
    }

    return { removed: true, photoUrl: null };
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

    const availableWeekdays =
      dto.availableWeekdays !== undefined
        ? [...new Set(dto.availableWeekdays.map((w) => w.toUpperCase()))].filter((w) =>
            (VALID_WEEKDAYS as readonly string[]).includes(w),
          )
        : existing.availableWeekdays;

    const availableDates =
      dto.availableDates !== undefined
        ? [...new Set(dto.availableDates.map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort()
        : existing.availableDates;

    let availableFromDate = existing.availableFromDate;
    if (dto.availableFromDate !== undefined) {
      availableFromDate = dto.availableFromDate.trim()
        ? new Date(`${dto.availableFromDate.trim().slice(0, 10)}T00:00:00.000Z`)
        : null;
      if (availableFromDate && Number.isNaN(availableFromDate.getTime())) {
        throw new BadRequestException('Invalid availableFromDate');
      }
    }

    let availableToDate = existing.availableToDate;
    if (dto.availableToDate !== undefined) {
      availableToDate = dto.availableToDate.trim()
        ? new Date(`${dto.availableToDate.trim().slice(0, 10)}T00:00:00.000Z`)
        : null;
      if (availableToDate && Number.isNaN(availableToDate.getTime())) {
        throw new BadRequestException('Invalid availableToDate');
      }
    }

    if (availableFromDate && availableToDate && availableFromDate > availableToDate) {
      throw new BadRequestException('availableFromDate cannot be after availableToDate');
    }

    const availabilityMode =
      dto.availabilityMode ??
      (availableWeekdays.length > 0
        ? 'WEEKDAYS'
        : availableDates.length > 0 || availableFromDate || availableToDate
          ? 'DATES'
          : 'ALWAYS');

    const availabilityNote =
      dto.availabilityNote !== undefined
        ? dto.availabilityNote.trim() || null
        : existing.availabilityNote;

    const updated = await this.prisma.$transaction(async (tx) => {
      const donor = await tx.donor.update({
        where: { id: existing.id },
        data: {
          availabilityStatus: dto.availabilityStatus,
          availabilityMode,
          availableWeekdays,
          availableDates,
          availableFromDate,
          availableToDate,
          availabilityNote,
        },
      });

      await tx.donorStatusHistory.create({
        data: {
          donorId: existing.id,
          actorUserId: userId,
          previousAvailabilityStatus: existing.availabilityStatus,
          newAvailabilityStatus: dto.availabilityStatus,
          reason: dto.reason?.trim() || 'Availability & schedule updated by donor',
        },
      });

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: 'DONOR_AVAILABILITY_CHANGED',
          entityType: 'Donor',
          entityId: existing.id,
          previousData: {
            availabilityStatus: existing.availabilityStatus,
            availabilityMode: existing.availabilityMode,
          },
          newData: {
            availabilityStatus: dto.availabilityStatus,
            availabilityMode,
            availableWeekdays,
            availableDates,
          },
        },
        tx,
      );

      return donor;
    });

    return {
      id: updated.id,
      availabilityStatus: updated.availabilityStatus,
      schedule: computeDonorScheduleStatus(updated),
    };
  }

  private formatPrivacySafeDonationItem(d: {
    id: string;
    donorId: string;
    bloodRequestId: string | null;
    assignmentId?: string | null;
    donationDate: Date;
    units: number;
    hospitalName: string | null;
    notes: string | null;
    verified: boolean;
    recipientConsentGranted?: boolean;
    bloodGroup: { code: string; nameEn: string; nameBn: string };
    locationUpazila: { nameEn: string; nameBn: string } | null;
    confirmation?: {
      confirmedByRole: string;
      confirmationMethod: string;
      confirmedAt: Date;
      recipientConsentGranted: boolean;
    } | null;
    bloodRequest: {
      id: string;
      requestNumber: string;
      patientName: string;
      hospitalName: string;
      unitsNeeded: number;
      urgencyLevel?: string;
      trackingStage: BloodRequestTrackingStage;
      status: BloodRequestStatus;
      bloodReceivedAt: Date | null;
      fulfilledAt?: Date | null;
      upazila: { nameEn: string; nameBn: string };
      district: { nameEn: string; nameBn: string };
    } | null;
  }) {
    const consentGranted = Boolean(
      d.recipientConsentGranted || d.confirmation?.recipientConsentGranted,
    );
    const upz = d.bloodRequest?.upazila ?? d.locationUpazila;
    const dist = d.bloodRequest?.district;
    const locationLabelEn =
      [upz?.nameEn, dist?.nameEn].filter(Boolean).join(', ') || 'Bangladesh';
    const locationLabelBn =
      [upz?.nameBn, dist?.nameBn].filter(Boolean).join(', ') || 'বাংলাদেশ';

    return {
      id: d.id,
      assignmentId: d.assignmentId ?? null,
      bloodRequestId: d.bloodRequestId,
      trackingReference: d.bloodRequest?.requestNumber ?? null,
      requestNumber: d.bloodRequest?.requestNumber ?? null,
      recipientConsentGranted: consentGranted,
      recipientName: consentGranted
        ? (d.bloodRequest?.patientName ?? 'স্বীকৃত রক্তগ্রহীতা / Verified Recipient')
        : null,
      patientName: consentGranted ? (d.bloodRequest?.patientName ?? null) : null,
      recipientDisplayName: consentGranted
        ? (d.bloodRequest?.patientName ?? 'Verified Recipient')
        : 'গোপন (রোগীর সম্মতি সীমিত) / Confidential',
      hospitalName: d.hospitalName ?? d.bloodRequest?.hospitalName ?? null,
      locationLabelEn,
      locationLabelBn,
      bloodGroup: d.bloodGroup,
      bloodGroupCode: d.bloodGroup.code,
      units: d.units,
      donationDate: d.bloodRequest?.bloodReceivedAt ?? d.donationDate,
      receivedAt: d.bloodRequest?.bloodReceivedAt ?? d.donationDate,
      verified: d.verified,
      confirmationStatus: d.confirmation
        ? {
            confirmed: true,
            confirmedByRole: d.confirmation.confirmedByRole,
            confirmationMethod: d.confirmation.confirmationMethod,
            confirmedAt: d.confirmation.confirmedAt,
          }
        : {
            confirmed: d.verified,
            confirmedByRole: 'ADMIN',
            confirmationMethod: 'VERIFIED_RECORD',
            confirmedAt: d.donationDate,
          },
      notes: d.notes,
    };
  }

  async getOwnDashboard(userId: string) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
      include: {
        bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
        division: { select: { id: true, nameEn: true, nameBn: true } },
        district: { select: { id: true, nameEn: true, nameBn: true } },
        upazila: { select: { id: true, nameEn: true, nameBn: true } },
        union: { select: { id: true, nameEn: true, nameBn: true } },
      },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const [
      confirmedDonationsCount,
      totalAssignments,
      acceptedCount,
      declinedCount,
      pendingCount,
      recentAssignments,
      recentDonations,
    ] = await Promise.all([
      this.prisma.donation.count({
        where: { donorId: donor.id, verified: true },
      }),
      this.prisma.donorAssignment
        ? this.prisma.donorAssignment.count({ where: { donorId: donor.id } })
        : this.prisma.bloodRequest.count({ where: { assignedDonorId: donor.id } }),
      this.prisma.donorAssignment
        ? this.prisma.donorAssignment.count({
            where: {
              donorId: donor.id,
              status: {
                in: [
                  DonorAssignmentStatus.ACCEPTED,
                  DonorAssignmentStatus.ON_THE_WAY,
                  DonorAssignmentStatus.COMPLETED,
                ],
              },
            },
          })
        : Promise.resolve(0),
      this.prisma.donorAssignment
        ? this.prisma.donorAssignment.count({
            where: {
              donorId: donor.id,
              status: {
                in: [
                  DonorAssignmentStatus.DECLINED,
                  DonorAssignmentStatus.UNAVAILABLE,
                ],
              },
            },
          })
        : Promise.resolve(0),
      this.prisma.donorAssignment
        ? this.prisma.donorAssignment.count({
            where: {
              donorId: donor.id,
              isActive: true,
              status: {
                in: [
                  DonorAssignmentStatus.ASSIGNED,
                  DonorAssignmentStatus.NOTIFIED,
                ],
              },
            },
          })
        : Promise.resolve(0),
      this.getOwnAssignedRequests(userId).then((items) => items.slice(0, 5)),
      this.getOwnDonationHistory(userId, 1, 5),
    ]);

    return {
      donor: {
        id: donor.id,
        fullName: donor.fullName,
        displayName: donor.displayName,
        photoUrl: resolveDonorPhotoUrl(donor),
        bloodGroup: donor.bloodGroup,
        availabilityStatus: donor.availabilityStatus,
        schedule: computeDonorScheduleStatus(donor),
        eligibility: computeEligibility(donor.lastDonationDate),
        lastDonationDate: donor.lastDonationDate,
        location: {
          division: donor.division,
          district: donor.district,
          upazila: donor.upazila,
          union: donor.union,
          localArea: donor.localArea,
        },
      },
      kpis: {
        totalSuccessfulDonations: Math.max(
          confirmedDonationsCount,
          donor.totalDonationsCount,
        ),
        confirmedDonationsCount,
        totalRequestsReceived: totalAssignments,
        acceptedAssignments: acceptedCount,
        declinedAssignments: declinedCount,
        pendingResponses: pendingCount,
        lastDonationDate: donor.lastDonationDate,
        availabilityStatus: donor.availabilityStatus,
      },
      recentAssignments,
      recentDonations: recentDonations.items,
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
    const where: Prisma.DonationWhereInput = {
      donorId: donor.id,
      verified: true,
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.donation.findMany({
        where,
        orderBy: { donationDate: 'desc' },
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { code: true, nameEn: true, nameBn: true } },
          locationUpazila: { select: { nameEn: true, nameBn: true } },
          confirmation: {
            select: {
              confirmedByRole: true,
              confirmationMethod: true,
              confirmedAt: true,
              recipientConsentGranted: true,
            },
          },
          bloodRequest: {
            select: {
              id: true,
              requestNumber: true,
              patientName: true,
              hospitalName: true,
              unitsNeeded: true,
              urgencyLevel: true,
              trackingStage: true,
              status: true,
              bloodReceivedAt: true,
              fulfilledAt: true,
              upazila: { select: { nameEn: true, nameBn: true } },
              district: { select: { nameEn: true, nameBn: true } },
            },
          },
        },
      }),
      this.prisma.donation.count({ where }),
    ]);

    return {
      items: items.map((d) => this.formatPrivacySafeDonationItem(d)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getOwnReceivers(userId: string, page = 1, limit = 20) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
      include: {
        bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
        division: { select: { id: true, nameEn: true, nameBn: true } },
        district: { select: { id: true, nameEn: true, nameBn: true } },
        upazila: { select: { id: true, nameEn: true, nameBn: true } },
        union: { select: { id: true, nameEn: true, nameBn: true } },
      },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const skip = (page - 1) * limit;
    const where: Prisma.DonationWhereInput = {
      donorId: donor.id,
      verified: true,
    };

    const [donations, total] = await this.prisma.$transaction([
      this.prisma.donation.findMany({
        where,
        orderBy: { donationDate: 'desc' },
        skip,
        take: limit,
        include: {
          bloodGroup: { select: { code: true, nameEn: true, nameBn: true } },
          locationUpazila: { select: { nameEn: true, nameBn: true } },
          confirmation: {
            select: {
              confirmedByRole: true,
              confirmationMethod: true,
              confirmedAt: true,
              recipientConsentGranted: true,
            },
          },
          bloodRequest: {
            select: {
              id: true,
              requestNumber: true,
              patientName: true,
              hospitalName: true,
              unitsNeeded: true,
              trackingStage: true,
              status: true,
              bloodReceivedAt: true,
              upazila: { select: { nameEn: true, nameBn: true } },
              district: { select: { nameEn: true, nameBn: true } },
            },
          },
        },
      }),
      this.prisma.donation.count({ where }),
    ]);

    const receivers = donations.map((d) =>
      this.formatPrivacySafeDonationItem(d),
    );

    return {
      donor: {
        id: donor.id,
        fullName: donor.fullName,
        displayName: donor.displayName,
        photoUrl: resolveDonorPhotoUrl(donor),
        phoneE164: donor.phoneE164,
        whatsappE164: donor.whatsappE164,
        bloodGroup: donor.bloodGroup,
        totalDonationsCount: Math.max(total, donor.totalDonationsCount),
        lastDonationDate: donor.lastDonationDate,
        availabilityStatus: donor.availabilityStatus,
        schedule: computeDonorScheduleStatus(donor),
        eligibility: computeEligibility(donor.lastDonationDate),
        location: {
          division: donor.division,
          district: donor.district,
          upazila: donor.upazila,
          union: donor.union,
          localArea: donor.localArea,
          addressLine: donor.addressLine,
        },
      },
      receivers,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  private mapAssignedRequestItem(
    req: {
      id: string;
      requestNumber: string;
      patientName: string;
      contactPersonName: string;
      contactPhoneE164: string;
      contactWhatsappE164: string | null;
      hospitalName: string;
      unitsNeeded: number;
      urgencyLevel: string;
      requiredAt: Date;
      expiresAt: Date;
      status: BloodRequestStatus;
      trackingStage: BloodRequestTrackingStage;
      contactSharingConsent: boolean;
      description: string | null;
      bloodGroup: { id: string; code: string; nameEn: string; nameBn: string };
      division: { id: string; nameEn: string; nameBn: string };
      district: { id: string; nameEn: string; nameBn: string };
      upazila: { id: string; nameEn: string; nameBn: string };
      union: { id: string; nameEn: string; nameBn: string } | null;
      statusHistory?: Array<{
        id: string;
        previousStage: BloodRequestTrackingStage | null;
        newStage: BloodRequestTrackingStage | null;
        previousStatus: BloodRequestStatus | null;
        newStatus: BloodRequestStatus;
        reason: string | null;
        createdAt: Date;
      }>;
    },
    assignment?: {
      id: string;
      status: DonorAssignmentStatus;
      isActive: boolean;
      assignedAt: Date;
      notifiedAt: Date | null;
      respondedAt: Date | null;
      onTheWayAt: Date | null;
      completedAt: Date | null;
      declineReason: string | null;
      notes: string | null;
    } | null,
  ) {
    const canShareContact =
      req.contactSharingConsent !== false &&
      assignment?.status !== DonorAssignmentStatus.DECLINED &&
      assignment?.status !== DonorAssignmentStatus.CANCELLED &&
      assignment?.status !== DonorAssignmentStatus.UNAVAILABLE;
    const waNumber = req.contactWhatsappE164 || req.contactPhoneE164;
    const prefilledBn = `আসসালামু আলাইকুম, আমি নুরনগর ব্লাড ব্যাংকের নির্ধারিত রক্তদাতা (${req.requestNumber} নং আবেদন) হিসেবে যোগাযোগ করছি।`;

    return {
      id: req.id,
      assignmentId: assignment?.id ?? null,
      assignmentStatus: assignment?.status ?? null,
      isAssignmentActive: assignment?.isActive ?? true,
      assignedAt: assignment?.assignedAt ?? null,
      notifiedAt: assignment?.notifiedAt ?? null,
      respondedAt: assignment?.respondedAt ?? null,
      onTheWayAt: assignment?.onTheWayAt ?? null,
      completedAt: assignment?.completedAt ?? null,
      declineReason: assignment?.declineReason ?? null,
      assignmentNotes: assignment?.notes ?? null,
      requestNumber: req.requestNumber,
      trackingNumber: req.requestNumber,
      patientDisplayLabel: req.contactSharingConsent
        ? req.patientName
        : 'রোগী (গোপনীয়তা সংরক্ষিত)',
      hospitalName: req.hospitalName,
      unitsNeeded: req.unitsNeeded,
      urgencyLevel: req.urgencyLevel,
      requiredAt: req.requiredAt,
      expiresAt: req.expiresAt,
      status: req.status,
      trackingStage: req.trackingStage,
      description: req.description,
      bloodGroup: req.bloodGroup,
      location: {
        division: req.division,
        district: req.district,
        upazila: req.upazila,
        union: req.union,
      },
      division: req.division,
      district: req.district,
      upazila: req.upazila,
      union: req.union,
      statusHistory: req.statusHistory ?? [],
      contactPersonName: canShareContact ? req.contactPersonName : null,
      contactActions: canShareContact
        ? {
            phoneNumber: req.contactPhoneE164,
            telUrl: buildTelUrl(req.contactPhoneE164),
            whatsappUrl: buildWhatsAppClickToChatUrl(waNumber, prefilledBn),
          }
        : null,
    };
  }

  async getOwnAssignedRequests(userId: string) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const requestInclude = {
      bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
      division: { select: { id: true, nameEn: true, nameBn: true } },
      district: { select: { id: true, nameEn: true, nameBn: true } },
      upazila: { select: { id: true, nameEn: true, nameBn: true } },
      union: { select: { id: true, nameEn: true, nameBn: true } },
      statusHistory: {
        orderBy: { createdAt: 'desc' as const },
        take: 10,
        select: {
          id: true,
          previousStage: true,
          newStage: true,
          previousStatus: true,
          newStatus: true,
          reason: true,
          createdAt: true,
        },
      },
    };

    const assignments = this.prisma.donorAssignment
      ? await this.prisma.donorAssignment.findMany({
          where: { donorId: donor.id },
          orderBy: [{ assignedAt: 'desc' }],
          include: {
            bloodRequest: { include: requestInclude },
          },
        })
      : [];

    const seenReqIds = new Set(assignments.map((a) => a.bloodRequestId));
    const legacyRequests = await this.prisma.bloodRequest.findMany({
      where: {
        assignedDonorId: donor.id,
        id: { notIn: [...seenReqIds] },
      },
      orderBy: [{ createdAt: 'desc' }],
      include: requestInclude,
    });

    const mappedAssignments = assignments
      .filter((a) => Boolean(a.bloodRequest))
      .map((a) => this.mapAssignedRequestItem(a.bloodRequest, a));
    const mappedLegacy = legacyRequests.map((r) =>
      this.mapAssignedRequestItem(r, null),
    );

    return [...mappedAssignments, ...mappedLegacy];
  }

  async getOwnAssignedRequestById(userId: string, id: string) {
    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const requestInclude = {
      bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
      division: { select: { id: true, nameEn: true, nameBn: true } },
      district: { select: { id: true, nameEn: true, nameBn: true } },
      upazila: { select: { id: true, nameEn: true, nameBn: true } },
      union: { select: { id: true, nameEn: true, nameBn: true } },
      statusHistory: {
        orderBy: { createdAt: 'asc' as const },
        select: {
          id: true,
          previousStage: true,
          newStage: true,
          previousStatus: true,
          newStatus: true,
          reason: true,
          createdAt: true,
        },
      },
    };

    if (this.prisma.donorAssignment) {
      const assignment = await this.prisma.donorAssignment.findFirst({
        where: {
          OR: [{ id }, { bloodRequestId: id }],
          donorId: donor.id,
        },
        include: { bloodRequest: { include: requestInclude } },
      });

      if (assignment) {
        return this.mapAssignedRequestItem(assignment.bloodRequest, assignment);
      }
    }

    const req = await this.prisma.bloodRequest.findUnique({
      where: { id },
      include: requestInclude,
    });
    if (!req) {
      throw new NotFoundException('Assigned blood request not found');
    }
    if (req.assignedDonorId !== donor.id) {
      throw new ForbiddenException('You are not assigned to this blood request');
    }

    return this.mapAssignedRequestItem(req, null);
  }

  async respondToAssignment(
    userId: string,
    id: string,
    dto: DonorAssignmentResponseDto,
  ) {
    const map: Record<DonorAssignmentResponseDto['action'], BloodRequestTrackingStage> = {
      ACCEPT: BloodRequestTrackingStage.DONOR_ACCEPTED,
      DECLINE: BloodRequestTrackingStage.DONOR_DECLINED,
      ON_THE_WAY: BloodRequestTrackingStage.DONOR_ON_THE_WAY,
      UNAVAILABLE: BloodRequestTrackingStage.DONOR_UNAVAILABLE,
    };

    return this.updateAssignedRequestStage(userId, id, {
      trackingStage: map[dto.action],
      note: dto.reason,
    });
  }

  async updateAssignedRequestStage(
    userId: string,
    requestOrAssignmentId: string,
    dto: DonorAssignedRequestStageDto,
  ) {
    const allowedDonorStages: BloodRequestTrackingStage[] = [
      BloodRequestTrackingStage.DONOR_ACCEPTED,
      BloodRequestTrackingStage.DONOR_DECLINED,
      BloodRequestTrackingStage.DONOR_ON_THE_WAY,
      BloodRequestTrackingStage.DONOR_UNAVAILABLE,
    ];

    if (!allowedDonorStages.includes(dto.trackingStage)) {
      throw new ForbiddenException(
        'Donors cannot set admin-only or completion stages such as APPROVED_BY_ADMIN or BLOOD_RECEIVED',
      );
    }

    const note = dto.note?.trim() || null;
    if (
      (dto.trackingStage === BloodRequestTrackingStage.DONOR_DECLINED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_UNAVAILABLE) &&
      !note
    ) {
      throw new BadRequestException(
        'A reason is mandatory when declining an assignment or marking unavailable',
      );
    }

    const donor = await this.prisma.donor.findFirst({
      where: { userId, isDeleted: false },
    });
    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    let assignmentRecord = this.prisma.donorAssignment
      ? await this.prisma.donorAssignment.findFirst({
          where: {
            OR: [
              { id: requestOrAssignmentId },
              { bloodRequestId: requestOrAssignmentId, donorId: donor.id },
            ],
          },
          orderBy: { assignedAt: 'desc' },
        })
      : null;

    if (assignmentRecord && assignmentRecord.donorId !== donor.id) {
      throw new ForbiddenException('You cannot modify another donor assignment');
    }

    const targetRequestId =
      assignmentRecord?.bloodRequestId ?? requestOrAssignmentId;

    const req = await this.prisma.bloodRequest.findUnique({
      where: { id: targetRequestId },
      include: { bloodGroup: true },
    });
    if (!req) {
      throw new NotFoundException('Blood request not found');
    }

    if (!assignmentRecord && req.assignedDonorId !== donor.id) {
      throw new ForbiddenException('You are not assigned to this blood request');
    }

    if (
      req.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED ||
      req.status === BloodRequestStatus.FULFILLED ||
      req.status === BloodRequestStatus.REJECTED ||
      req.status === BloodRequestStatus.CANCELLED ||
      req.status === BloodRequestStatus.EXPIRED
    ) {
      throw new BadRequestException('This blood request is already closed');
    }

    if (assignmentRecord && !assignmentRecord.isActive) {
      throw new BadRequestException('This assignment is no longer active');
    }

    const now = new Date();
    const stageLabels: Record<string, { bn: string; en: string }> = {
      DONOR_ACCEPTED: { bn: 'রক্তদাতা গ্রহণ করেছেন', en: 'Donor Accepted' },
      DONOR_DECLINED: { bn: 'রক্তদাতা অপারগতা জানিয়েছেন', en: 'Donor Declined' },
      DONOR_ON_THE_WAY: { bn: 'রক্তদাতা রওনা দিয়েছেন', en: 'Donor On the Way' },
      DONOR_UNAVAILABLE: { bn: 'রক্তদাতা অনুপলব্ধ', en: 'Donor Unavailable' },
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        (dto.trackingStage === BloodRequestTrackingStage.DONOR_ACCEPTED ||
          dto.trackingStage === BloodRequestTrackingStage.DONOR_ON_THE_WAY) &&
        tx.donorAssignment
      ) {
        const competingAccepted = await tx.donorAssignment.findFirst({
          where: {
            bloodRequestId: req.id,
            donorId: { not: donor.id },
            isActive: true,
            status: {
              in: [
                DonorAssignmentStatus.ACCEPTED,
                DonorAssignmentStatus.ON_THE_WAY,
                DonorAssignmentStatus.COMPLETED,
              ],
            },
          },
          select: { id: true },
        });
        if (competingAccepted) {
          throw new ConflictException(
            'Another assigned donor has already accepted this blood request',
          );
        }
      }

      let nextStatus = req.status;
      let nextStage = dto.trackingStage;
      let nextAssignedDonorId: string | null = donor.id;
      const timestamps: Record<string, Date | null> = {};

      if (dto.trackingStage === BloodRequestTrackingStage.DONOR_ACCEPTED) {
        nextStatus = BloodRequestStatus.DONOR_CONTACTED;
        timestamps.donorAcceptedAt = req.donorAcceptedAt ?? now;

        if (assignmentRecord && tx.donorAssignment) {
          const res = await tx.donorAssignment.updateMany({
            where: {
              id: assignmentRecord.id,
              donorId: donor.id,
              isActive: true,
              status: {
                in: [
                  DonorAssignmentStatus.ASSIGNED,
                  DonorAssignmentStatus.NOTIFIED,
                ],
              },
            },
            data: {
              status: DonorAssignmentStatus.ACCEPTED,
              respondedAt: now,
            },
          });
          if (res.count === 0) {
            throw new ConflictException(
              'This assignment was already responded to or reassigned',
            );
          }
          await tx.donorAssignmentStatusHistory?.create({
            data: {
              assignmentId: assignmentRecord.id,
              actorUserId: userId,
              changedByType: 'DONOR',
              previousStatus: assignmentRecord.status,
              newStatus: DonorAssignmentStatus.ACCEPTED,
              reason: note || 'Donor accepted the assignment',
            },
          });
        }
      } else if (dto.trackingStage === BloodRequestTrackingStage.DONOR_ON_THE_WAY) {
        nextStatus = BloodRequestStatus.DONOR_CONTACTED;
        timestamps.donorAcceptedAt = req.donorAcceptedAt ?? now;
        timestamps.donorOnTheWayAt = req.donorOnTheWayAt ?? now;

        if (assignmentRecord && tx.donorAssignment) {
          const res = await tx.donorAssignment.updateMany({
            where: {
              id: assignmentRecord.id,
              donorId: donor.id,
              isActive: true,
              status: {
                in: [
                  DonorAssignmentStatus.ASSIGNED,
                  DonorAssignmentStatus.NOTIFIED,
                  DonorAssignmentStatus.ACCEPTED,
                ],
              },
            },
            data: {
              status: DonorAssignmentStatus.ON_THE_WAY,
              respondedAt: assignmentRecord.respondedAt ?? now,
              onTheWayAt: now,
            },
          });
          if (res.count === 0) {
            throw new ConflictException(
              'Cannot mark on the way; assignment state is no longer active',
            );
          }
          await tx.donorAssignmentStatusHistory?.create({
            data: {
              assignmentId: assignmentRecord.id,
              actorUserId: userId,
              changedByType: 'DONOR',
              previousStatus: assignmentRecord.status,
              newStatus: DonorAssignmentStatus.ON_THE_WAY,
              reason: note || 'Donor confirmed on the way',
            },
          });
        }
      } else if (
        dto.trackingStage === BloodRequestTrackingStage.DONOR_DECLINED ||
        dto.trackingStage === BloodRequestTrackingStage.DONOR_UNAVAILABLE
      ) {
        const nextAssignStatus =
          dto.trackingStage === BloodRequestTrackingStage.DONOR_UNAVAILABLE
            ? DonorAssignmentStatus.UNAVAILABLE
            : DonorAssignmentStatus.DECLINED;

        if (assignmentRecord && tx.donorAssignment) {
          await tx.donorAssignment.update({
            where: { id: assignmentRecord.id },
            data: {
              isActive: false,
              status: nextAssignStatus,
              respondedAt: now,
              declineReason: note,
            },
          });
          await tx.donorAssignmentStatusHistory?.create({
            data: {
              assignmentId: assignmentRecord.id,
              actorUserId: userId,
              changedByType: 'DONOR',
              previousStatus: assignmentRecord.status,
              newStatus: nextAssignStatus,
              reason: note,
            },
          });
        }

        const otherActive = tx.donorAssignment
          ? await tx.donorAssignment.findFirst({
              where: {
                bloodRequestId: req.id,
                isActive: true,
                donorId: { not: donor.id },
              },
              orderBy: { assignedAt: 'asc' },
            })
          : null;

        if (otherActive) {
          nextAssignedDonorId = otherActive.donorId;
          nextStage = req.trackingStage;
          nextStatus = req.status;
        } else {
          nextAssignedDonorId = null;
          nextStage = dto.trackingStage;
          nextStatus = req.publishedAt
            ? BloodRequestStatus.PUBLISHED
            : BloodRequestStatus.VERIFIED;
        }
      }

      const saved = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: nextStatus,
          trackingStage: nextStage,
          assignedDonorId: nextAssignedDonorId,
          donorResponseNote: note ?? req.donorResponseNote,
          ...timestamps,
        },
      });

      await tx.bloodRequestTracking?.updateMany({
        where: { bloodRequestId: req.id },
        data: {
          currentStage: nextStage,
          lastChangedByType: 'DONOR',
          lastChangedByUserId: userId,
          ...(timestamps.donorAcceptedAt
            ? { donorAcceptedAt: timestamps.donorAcceptedAt }
            : {}),
          ...(timestamps.donorOnTheWayAt
            ? { donorOnTheWayAt: timestamps.donorOnTheWayAt }
            : {}),
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          actorUserId: userId,
          changedByType: 'DONOR',
          changedByLabel: donor.fullName,
          previousStatus: req.status,
          newStatus: nextStatus,
          previousStage: req.trackingStage,
          newStage: nextStage,
          reason:
            note ||
            `${donor.fullName}: ${stageLabels[dto.trackingStage]?.en ?? dto.trackingStage}`,
        },
      });

      await this.auditService.log(
        {
          actorUserId: userId,
          actorRole: RoleName.DONOR,
          action: `BLOOD_REQUEST_${dto.trackingStage}`,
          entityType: 'BloodRequest',
          entityId: req.id,
          previousData: { status: req.status, trackingStage: req.trackingStage },
          newData: { status: nextStatus, trackingStage: nextStage, note },
        },
        tx,
      );

      return saved;
    });

    // Notify configured admins via email and IN_APP alert
    try {
      const label = stageLabels[dto.trackingStage] ?? {
        bn: dto.trackingStage,
        en: dto.trackingStage,
      };
      const setting = await this.prisma.systemSetting?.findUnique({
        where: { key: 'admin_notification_email' },
      });
      const settingVal = setting?.valueJson as {
        email?: string;
        enabled?: boolean;
      } | null;

      if (settingVal?.enabled !== false && settingVal?.email?.trim()) {
        const emails = settingVal.email
          .split(',')
          .map((e) => e.trim())
          .filter(Boolean);
        await Promise.all(
          emails.map((email) =>
            this.notificationsService.enqueueNotification({
              recipientEmail: email,
              channel: NotificationChannel.EMAIL,
              templateKey: 'ADMIN_DONOR_STAGE_UPDATE',
              locale: 'en',
              vars: {
                requestNumber: req.requestNumber,
                donorName: donor.fullName,
                donorPhone: donor.phoneE164,
                stage: dto.trackingStage,
                stageLabelBn: label.bn,
                stageLabelEn: label.en,
                note: note ?? '',
              },
            }),
          ),
        );
      }

      if (this.prisma.appUser?.findMany) {
        const adminUsers = await this.prisma.appUser.findMany({
          where: {
            isActive: true,
            userRoles: {
              some: {
                role: { name: { in: [RoleName.SUPER_ADMIN, RoleName.ADMIN] } },
              },
            },
          },
          select: { id: true },
          take: 5,
        });
        await Promise.all(
          adminUsers.map((admin) =>
            this.notificationsService.enqueueNotification({
              recipientUserId: admin.id,
              channel: NotificationChannel.IN_APP,
              templateKey: 'ADMIN_DONOR_STAGE_UPDATE',
              locale: 'bn',
              vars: {
                requestNumber: req.requestNumber,
                donorName: donor.fullName,
                donorPhone: donor.phoneE164,
                stage: dto.trackingStage,
                stageLabelBn: label.bn,
                stageLabelEn: label.en,
                note: note ?? '',
              },
            }),
          ),
        );
      }
    } catch {
      // Non-blocking notification failure
    }

    return updated;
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
