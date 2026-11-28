import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  DonorAssignmentStatus,
  NotificationChannel,
  OtpPurpose,
  Prisma,
  RoleName,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { randomInt } from 'crypto';
import {
  computeDonorScheduleStatus,
  resolveDonorPhotoUrl,
} from '../../common/utils/donor-availability.util';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import {
  buildTelUrl,
  buildWhatsAppClickToChatUrl,
  maskPhone,
  normalizeBangladeshPhone,
} from '../../common/utils/phone.util';
import {
  buildTrackingUrl,
  generateTrackingNumber,
  generateTrackingToken,
  hashTrackingToken,
  signApplicantOtpToken,
  verifyApplicantOtpToken,
} from '../../common/utils/tracking.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConfigurableNotificationProviders } from '../notifications/providers/configurable-providers.service';
import {
  ApplicantCancelRequestDto,
  ApplicantConfirmReceiptDto,
  CreateBloodRequestDto,
  TrackingRequestOtpDto,
  TrackingVerifyOtpDto,
  UrgentBloodRequestsQueryDto,
} from './dto/blood-request.dto';

export interface RequestTrackingMeta {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
}

const CANONICAL_STAGES: ReadonlyArray<{
  stage: BloodRequestTrackingStage;
  key: string;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
}> = [
  {
    stage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
    key: 'APPLICATION_SUBMITTED',
    titleBn: 'আবেদন জমা হয়েছে',
    titleEn: 'Application Submitted',
    descBn: 'আপনার রক্তের আবেদন সফলভাবে গ্রহণ করা হয়েছে এবং যাচাইয়ের অপেক্ষায় রয়েছে।',
    descEn: 'Your blood request has been submitted and is awaiting admin review.',
  },
  {
    stage: BloodRequestTrackingStage.APPROVED_BY_ADMIN,
    key: 'APPROVED_BY_ADMIN',
    titleBn: 'অ্যাডমিন কর্তৃক অনুমোদিত',
    titleEn: 'Approved by Admin',
    descBn: 'অ্যাডমিন আবেদনটি যাচাই ও অনুমোদন করেছেন। উপযুক্ত রক্তদাতা খোঁজা হচ্ছে।',
    descEn: 'An administrator verified and approved your request.',
  },
  {
    stage: BloodRequestTrackingStage.DONOR_ASSIGNED,
    key: 'DONOR_ASSIGNED',
    titleBn: 'রক্তদাতা নির্ধারিত',
    titleEn: 'Donor Assigned',
    descBn: 'একজন উপযুক্ত রক্তদাতা আবেদনের সাথে যুক্ত করা হয়েছে।',
    descEn: 'A matching donor has been assigned to your request.',
  },
  {
    stage: BloodRequestTrackingStage.DONOR_NOTIFIED,
    key: 'DONOR_NOTIFIED',
    titleBn: 'রক্তদাতাকে জানানো হয়েছে',
    titleEn: 'Donor Notified',
    descBn: 'নির্ধারিত রক্তদাতার কাছে রক্তদানের অনুরোধ পৌঁছে দেওয়া হয়েছে।',
    descEn: 'The assigned donor has been notified of the blood request.',
  },
  {
    stage: BloodRequestTrackingStage.DONOR_ACCEPTED,
    key: 'DONOR_ACCEPTED',
    titleBn: 'রক্তদাতা সম্মতি দিয়েছেন',
    titleEn: 'Donor Accepted',
    descBn: 'রক্তদাতা অনুরোধটি গ্রহণ করেছেন এবং রক্তদানের জন্য প্রস্তুত হচ্ছেন।',
    descEn: 'The donor has accepted the assignment.',
  },
  {
    stage: BloodRequestTrackingStage.DONOR_ON_THE_WAY,
    key: 'DONOR_ON_THE_WAY',
    titleBn: 'রক্তদাতা রওনা দিয়েছেন',
    titleEn: 'Donor On the Way',
    descBn: 'রক্তদাতা হাসপাতালের উদ্দেশ্যে রওনা দিয়েছেন।',
    descEn: 'The donor confirmed they are on the way to the hospital.',
  },
  {
    stage: BloodRequestTrackingStage.BLOOD_RECEIVED,
    key: 'BLOOD_RECEIVED',
    titleBn: 'রক্ত গ্রহণ সম্পন্ন',
    titleEn: 'Blood Received',
    descBn: 'রক্ত গ্রহণ নিশ্চিত হয়েছে এবং আবেদনটি সফলভাবে সম্পন্ন হয়েছে।',
    descEn: 'Blood receipt has been confirmed and the request is completed.',
  },
];

const EXCEPTIONAL_STAGE_LABELS: Record<
  string,
  { titleBn: string; titleEn: string; descBn: string; descEn: string }
> = {
  APPLICATION_REJECTED: {
    titleBn: 'আবেদন প্রত্যাখ্যাত',
    titleEn: 'Application Rejected',
    descBn: 'অ্যাডমিন আবেদনটি অনুমোদন করেননি। নিচে কারণ দেখুন।',
    descEn: 'The application was rejected by admin review.',
  },
  DONOR_DECLINED: {
    titleBn: 'রক্তদাতা অপারগতা জানিয়েছেন',
    titleEn: 'Donor Declined',
    descBn: 'নির্ধারিত রক্তদাতা এই মুহূর্তে রক্ত দিতে পারছেন না। নতুন দাতা নির্ধারণ করা হচ্ছে।',
    descEn: 'The assigned donor declined; another donor can be assigned.',
  },
  DONOR_UNAVAILABLE: {
    titleBn: 'রক্তদাতা অনুপলব্ধ',
    titleEn: 'Donor Unavailable',
    descBn: 'রক্তদাতা অনুপলব্ধ হিসেবে চিহ্নিত হয়েছেন। বিকল্প দাতা খোঁজা হচ্ছে।',
    descEn: 'The assigned donor is unavailable; reassignment pending.',
  },
  DONOR_REASSIGNED: {
    titleBn: 'রক্তদাতা পরিবর্তন করা হয়েছে',
    titleEn: 'Donor Reassigned',
    descBn: 'পূর্ববর্তী দাতা পরিবর্তন করে নতুন রক্তদাতা নির্ধারণের প্রক্রিয়া চলছে।',
    descEn: 'Donor assignment is being reassigned.',
  },
  APPLICATION_CANCELLED: {
    titleBn: 'আবেদন বাতিল হয়েছে',
    titleEn: 'Application Cancelled',
    descBn: 'আবেদনটি বাতিল করা হয়েছে।',
    descEn: 'This blood request has been cancelled.',
  },
  APPLICATION_EXPIRED: {
    titleBn: 'আবেদনের মেয়াদ শেষ',
    titleEn: 'Application Expired',
    descBn: 'নির্ধারিত সময়সীমা পার হওয়ায় আবেদনের মেয়াদ শেষ হয়েছে।',
    descEn: 'The blood request expired after its validity window elapsed.',
  },
};

@Injectable()
export class BloodRequestsService {
  private readonly logger = new Logger(BloodRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly locationsService: LocationsService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly notificationProviders?: ConfigurableNotificationProviders,
  ) {}

  private getAppBaseUrl(): string {
    return (
      this.configService?.get<string>('APP_BASE_URL') ||
      this.configService?.get<string>('BASE_URL') ||
      process.env.APP_BASE_URL ||
      process.env.BASE_URL ||
      'http://localhost:4200'
    );
  }

  private getTrackingSecret(): string {
    return (
      this.configService?.get<string>('JWT_ACCESS_SECRET') ||
      process.env.JWT_ACCESS_SECRET ||
      'nurnagar-blood-bank-tracking-secret'
    );
  }

  private async generateUniqueTrackingNumber(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateTrackingNumber();
      const existing = await this.prisma.bloodRequest.findUnique?.({
        where: { requestNumber: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
    }
    return generateTrackingNumber();
  }

  async createRequest(dto: CreateBloodRequestDto, meta: RequestTrackingMeta) {
    const contactPhoneE164 = normalizeBangladeshPhone(dto.contactPhone);
    const contactWhatsappE164 = dto.contactWhatsapp?.trim()
      ? normalizeBangladeshPhone(dto.contactWhatsapp)
      : null;

    const requiredAt = new Date(dto.requiredAt);
    if (Number.isNaN(requiredAt.getTime())) {
      throw new BadRequestException('Invalid required date/time');
    }

    const bloodGroup = await this.prisma.bloodGroup.findUnique({
      where: { id: dto.bloodGroupId },
    });
    if (!bloodGroup || !bloodGroup.isActive) {
      throw new BadRequestException('Invalid blood group selection');
    }

    await this.locationsService.validateLocationHierarchy({
      divisionId: dto.divisionId,
      districtId: dto.districtId,
      upazilaId: dto.upazilaId,
      unionId: dto.unionId,
    });

    const expiryHoursSetting = await this.prisma.systemSetting.findUnique({
      where: { key: 'request_default_expiry_hours' },
    });
    const expiryHours =
      (expiryHoursSetting?.valueJson as { hours?: number } | null)?.hours ?? 72;

    const baseExpiryDate =
      requiredAt.getTime() > Date.now() ? requiredAt : new Date();
    const expiresAt = new Date(
      baseExpiryDate.getTime() + expiryHours * 60 * 60 * 1000,
    );

    const trackingNumber = await this.generateUniqueTrackingNumber();
    const rawTrackingToken = generateTrackingToken();
    const trackingTokenHash = hashTrackingToken(rawTrackingToken);
    const trackingUrl = buildTrackingUrl(this.getAppBaseUrl(), trackingNumber);
    const submittedAt = new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.bloodRequest.create({
        data: {
          requestNumber: trackingNumber,
          patientName: dto.patientName.trim(),
          contactPersonName: dto.contactPersonName.trim(),
          contactPhoneE164,
          contactWhatsappE164,
          bloodGroupId: dto.bloodGroupId,
          unitsNeeded: dto.unitsNeeded,
          hospitalName: dto.hospitalName.trim(),
          divisionId: dto.divisionId,
          districtId: dto.districtId,
          upazilaId: dto.upazilaId,
          unionId: dto.unionId ?? null,
          addressDetails: dto.addressDetails?.trim() || null,
          requiredAt,
          expiresAt,
          urgencyLevel: dto.urgencyLevel,
          description: dto.description?.trim() || null,
          publicationConsent: dto.publicationConsent,
          contactSharingConsent: dto.contactSharingConsent ?? true,
          status: BloodRequestStatus.PENDING,
          trackingStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
        },
      });

      await tx.bloodRequestTracking?.create({
        data: {
          bloodRequestId: req.id,
          trackingNumber,
          trackingTokenHash,
          trackingUrl,
          currentStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
          submittedAt,
          lastChangedByType: 'APPLICANT',
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          changedByType: 'APPLICANT',
          changedByLabel: dto.contactPersonName.trim(),
          previousStatus: null,
          newStatus: BloodRequestStatus.PENDING,
          previousStage: null,
          newStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
          reason: 'Public blood request submitted; awaiting admin verification',
        },
      });

      await this.auditService.log(
        {
          action: 'BLOOD_REQUEST_SUBMITTED',
          entityType: 'BloodRequest',
          entityId: req.id,
          newData: {
            requestNumber: req.requestNumber,
            trackingNumber,
            bloodGroupCode: bloodGroup.code,
            unitsNeeded: req.unitsNeeded,
            urgencyLevel: req.urgencyLevel,
            status: BloodRequestStatus.PENDING,
            trackingStage: BloodRequestTrackingStage.APPLICATION_SUBMITTED,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );

      return req;
    });

    await this.notifyAdminOnNewRequest({
      requestNumber: created.requestNumber,
      patientName: created.patientName,
      contactPersonName: created.contactPersonName,
      contactPhone: contactPhoneE164,
      bloodGroupCode: bloodGroup.code,
      unitsNeeded: created.unitsNeeded,
      hospitalName: created.hospitalName,
      urgencyLevel: created.urgencyLevel,
      districtId: dto.districtId,
      upazilaId: dto.upazilaId,
      trackingUrl,
    });

    await this.notifyApplicant(
      contactPhoneE164,
      'APPLICANT_REQUEST_SUBMITTED',
      {
        trackingNumber,
        bloodGroup: bloodGroup.code,
        hospital: created.hospitalName,
        trackingUrl,
      },
    );

    return {
      id: created.id,
      requestNumber: created.requestNumber,
      trackingNumber,
      trackingToken: rawTrackingToken,
      trackingUrl,
      trackingAccessUrl: `${trackingUrl}?token=${encodeURIComponent(rawTrackingToken)}`,
      status: created.status,
      trackingStage: created.trackingStage,
      expiresAt: created.expiresAt,
      message:
        'Blood request submitted successfully. Save your tracking number and private tracking link to track progress.',
    };
  }

  private async findRequestForTracking(trackingNumber: string) {
    const normalizedReqNum = trackingNumber.trim().toUpperCase();
    if (!normalizedReqNum) {
      throw new BadRequestException('Tracking number is required');
    }

    const include = {
      bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
      division: { select: { id: true, nameEn: true, nameBn: true } },
      district: { select: { id: true, nameEn: true, nameBn: true } },
      upazila: { select: { id: true, nameEn: true, nameBn: true } },
      union: { select: { id: true, nameEn: true, nameBn: true } },
      tracking: true,
      assignedDonor: {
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
          localArea: true,
          bloodGroup: { select: { id: true, code: true } },
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
          district: { select: { id: true, nameEn: true, nameBn: true } },
          consents: {
            where: { isCurrent: true },
            take: 1,
            select: { sharePhonePublicly: true, shareWhatsappPublicly: true },
          },
        },
      },
      assignments: {
        where: { isActive: true },
        orderBy: { assignedAt: 'desc' as const },
        include: {
          donor: {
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
              localArea: true,
              bloodGroup: { select: { id: true, code: true } },
              upazila: { select: { id: true, nameEn: true, nameBn: true } },
              district: { select: { id: true, nameEn: true, nameBn: true } },
              consents: {
                where: { isCurrent: true },
                take: 1,
                select: { sharePhonePublicly: true, shareWhatsappPublicly: true },
              },
            },
          },
        },
      },
      confirmations: {
        orderBy: { confirmedAt: 'desc' as const },
        take: 1,
        select: {
          id: true,
          confirmedByRole: true,
          confirmationMethod: true,
          confirmedAt: true,
          recipientConsentGranted: true,
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' as const },
        select: {
          id: true,
          changedByType: true,
          changedByLabel: true,
          previousStatus: true,
          newStatus: true,
          previousStage: true,
          newStage: true,
          reason: true,
          createdAt: true,
        },
      },
    };

    const req = this.prisma.bloodRequest.findFirst
      ? await this.prisma.bloodRequest.findFirst({
          where: {
            OR: [
              { requestNumber: normalizedReqNum },
              { tracking: { is: { trackingNumber: normalizedReqNum } } },
            ],
          },
          include,
        })
      : await this.prisma.bloodRequest.findUnique({
          where: { requestNumber: normalizedReqNum },
          include,
        });

    if (!req) {
      throw new NotFoundException('No blood request found with that tracking number');
    }

    return req;
  }

  private verifyApplicantAccess(
    req: { id: string; requestNumber: string; tracking?: { trackingNumber?: string; trackingTokenHash?: string } | null },
    token?: string,
    otpToken?: string,
  ): boolean {
    if (token?.trim() && req.tracking?.trackingTokenHash) {
      if (hashTrackingToken(token) === req.tracking.trackingTokenHash) {
        return true;
      }
    }

    if (otpToken?.trim()) {
      const payload = verifyApplicantOtpToken(otpToken, this.getTrackingSecret());
      const reqTrackNum = req.tracking?.trackingNumber ?? req.requestNumber;
      if (
        payload &&
        payload.requestId === req.id &&
        payload.trackingNumber === reqTrackNum
      ) {
        return true;
      }
    }

    return false;
  }

  async trackPublicRequest(
    trackingNumber: string,
    token?: string,
    otpToken?: string,
  ) {
    const req = await this.findRequestForTracking(trackingNumber);
    const trackingNo = req.tracking?.trackingNumber ?? req.requestNumber;
    const isVerified = this.verifyApplicantAccess(req, token, otpToken);
    const trackingUrl =
      req.tracking?.trackingUrl ||
      buildTrackingUrl(this.getAppBaseUrl(), trackingNo);

    const stageOrder = CANONICAL_STAGES.map((s) => s.stage);
    const currentIdx = stageOrder.indexOf(req.trackingStage);
    const isExceptional =
      currentIdx === -1 ||
      req.status === BloodRequestStatus.REJECTED ||
      req.status === BloodRequestStatus.CANCELLED ||
      req.status === BloodRequestStatus.EXPIRED;

    const stageTimestampMap: Record<string, Date | null | undefined> = {
      APPLICATION_SUBMITTED: req.tracking?.submittedAt ?? req.createdAt,
      APPROVED_BY_ADMIN: req.tracking?.approvedAt ?? req.verifiedAt,
      DONOR_ASSIGNED: req.tracking?.donorAssignedAt ?? req.donorAssignedAt,
      DONOR_NOTIFIED: req.tracking?.donorNotifiedAt ?? req.donorNotifiedAt,
      DONOR_ACCEPTED: req.tracking?.donorAcceptedAt ?? req.donorAcceptedAt,
      DONOR_ON_THE_WAY: req.tracking?.donorOnTheWayAt ?? req.donorOnTheWayAt,
      BLOOD_RECEIVED:
        req.tracking?.bloodReceivedAt ?? req.bloodReceivedAt ?? req.fulfilledAt,
    };

    const steps = CANONICAL_STAGES.map((def, idx) => {
      const ts = stageTimestampMap[def.stage] ?? null;
      const completed =
        !isExceptional &&
        (currentIdx >= idx ||
          Boolean(ts) ||
          (def.stage === BloodRequestTrackingStage.BLOOD_RECEIVED &&
            req.status === BloodRequestStatus.FULFILLED));
      const active = !isExceptional && req.trackingStage === def.stage;

      return {
        stage: def.stage,
        key: def.key,
        titleBn: def.titleBn,
        titleEn: def.titleEn,
        descBn: def.descBn,
        descEn: def.descEn,
        completed,
        active,
        timestamp: ts,
      };
    });

    const formatDonor = (
      donor: NonNullable<typeof req.assignedDonor>,
      assignmentStatus?: DonorAssignmentStatus,
    ) => {
      const consent = donor.consents?.[0];
      const canExposePhone =
        Boolean(consent?.sharePhonePublicly) || isVerified;
      const canExposeWa =
        Boolean(consent?.shareWhatsappPublicly) || isVerified;

      return {
        id: donor.id,
        displayName: donor.displayName,
        photoUrl: resolveDonorPhotoUrl(donor),
        bloodGroup: donor.bloodGroup,
        assignmentStatus: assignmentStatus ?? null,
        localArea: isVerified || consent?.sharePhonePublicly ? donor.localArea : null,
        upazila: donor.upazila,
        district: donor.district,
        schedule: computeDonorScheduleStatus(donor),
        phoneNumber: canExposePhone ? donor.phoneE164 : null,
        telUrl: canExposePhone ? buildTelUrl(donor.phoneE164) : null,
        whatsappUrl: canExposeWa
          ? buildWhatsAppClickToChatUrl(
              donor.whatsappE164 || donor.phoneE164,
              `আসসালামু আলাইকুম, ${trackingNo} নং রক্তের আবেদনের বিষয়ে যোগাযোগ করছি।`,
            )
          : null,
      };
    };

    const activeAssignments = (req.assignments ?? [])
      .filter((a) => a.donor)
      .map((a) => formatDonor(a.donor, a.status));
    const fallbackDonor =
      activeAssignments.length === 0 && req.assignedDonor
        ? [formatDonor(req.assignedDonor)]
        : [];
    const assignedDonors = [...activeAssignments, ...fallbackDonor];
    const primaryDonor = assignedDonors[0] ?? null;

    const exceptionalMeta = EXCEPTIONAL_STAGE_LABELS[req.trackingStage] ?? null;
    const isTerminal =
      req.status === BloodRequestStatus.FULFILLED ||
      req.status === BloodRequestStatus.REJECTED ||
      req.status === BloodRequestStatus.CANCELLED ||
      req.status === BloodRequestStatus.EXPIRED ||
      req.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED;

    return {
      trackingNumber: trackingNo,
      requestNumber: req.requestNumber,
      trackingUrl,
      status: req.status,
      trackingStage: req.trackingStage,
      isExceptional,
      exceptionalStatus: exceptionalMeta
        ? { stage: req.trackingStage, ...exceptionalMeta }
        : null,
      isVerified,
      requiresVerificationForDetails: !isVerified,
      bloodGroup: req.bloodGroup,
      unitsNeeded: req.unitsNeeded,
      urgencyLevel: req.urgencyLevel,
      requiredAt: req.requiredAt,
      expiresAt: req.expiresAt,
      location: {
        division: req.division,
        district: req.district,
        upazila: req.upazila,
        union: req.union,
      },
      // Sensitive fields strictly gated behind tracking token or OTP verification
      hospitalName: isVerified ? req.hospitalName : null,
      patientName: isVerified ? req.patientName : null,
      contactPersonName: isVerified ? req.contactPersonName : null,
      contactPhoneMasked: maskPhone(req.contactPhoneE164),
      contactPhoneE164: isVerified ? req.contactPhoneE164 : null,
      addressDetails: isVerified ? req.addressDetails : null,
      description: isVerified ? req.description : null,
      rejectionReason: req.rejectionReason,
      donorResponseNote: req.donorResponseNote,
      canConfirmReceipt:
        isVerified &&
        !isTerminal &&
        assignedDonors.length > 0,
      canCancel: isVerified && !isTerminal,
      confirmation: req.confirmations?.[0] ?? null,
      assignedDonor: primaryDonor,
      assignedDonors,
      steps,
      statusHistory: (req.statusHistory ?? []).map((h) => ({
        id: h.id,
        changedByType: h.changedByType ?? 'SYSTEM',
        changedByLabel: isVerified ? h.changedByLabel : h.changedByType ?? 'SYSTEM',
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        previousStage: h.previousStage,
        newStage: h.newStage,
        reason: h.reason,
        createdAt: h.createdAt,
      })),
      support: {
        organizationNameBn: 'নুরনগর ব্লাড ব্যাংক',
        organizationNameEn: 'Nurnagar Blood Bank',
        hotlinePhone: '+8801711000000',
        whatsappHelpUrl: buildWhatsAppClickToChatUrl(
          '+8801711000000',
          `নুরনগর ব্লাড ব্যাংক সহায়তা: ট্র্যাকিং নম্বর ${trackingNo}`,
        ),
      },
      createdAt: req.createdAt,
    };
  }

  async requestTrackingOtp(
    trackingNumber: string,
    dto: TrackingRequestOtpDto,
    meta: RequestTrackingMeta,
  ) {
    const req = await this.findRequestForTracking(trackingNumber);
    const phoneE164 = normalizeBangladeshPhone(dto.phone);
    const trackingNo = req.tracking?.trackingNumber ?? req.requestNumber;
    const ttlSeconds = Number(this.configService?.get('OTP_TTL_SECONDS', 300) ?? 300);
    const maxAttempts = Number(this.configService?.get('OTP_MAX_ATTEMPTS', 5) ?? 5);
    const otpProvider =
      this.configService?.get<string>('OTP_PROVIDER', 'mock') ??
      process.env.OTP_PROVIDER ??
      'mock';
    const isProd =
      (this.configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV) ===
      'production';

    if (phoneE164 !== req.contactPhoneE164) {
      return {
        sent: true,
        expiresInSeconds: ttlSeconds,
        message:
          'If this mobile number matches the application contact number, a verification OTP has been sent.',
      };
    }

    const otpCode = String(randomInt(100000, 1000000));
    const codeHash = await argon2.hash(otpCode, {
      type: argon2.argon2id,
      memoryCost: 16384,
      timeCost: 2,
      parallelism: 1,
    });

    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phoneE164,
        purpose: OtpPurpose.REQUEST_TRACKING,
        codeHash,
        maxAttempts,
        expiresAt,
        requestIp: meta.ipAddress ?? null,
      },
    });

    if (this.notificationProviders) {
      try {
        await this.notificationProviders.sendSms({
          notificationId: challenge.id,
          to: phoneE164,
          message: `নুরনগর ব্লাড ব্যাংক: ${trackingNo} আবেদনের তথ্য দেখার OTP কোড ${otpCode} (মেয়াদ ৫ মিনিট)।`,
        });
      } catch (err) {
        this.logger.warn(
          `Tracking OTP SMS dispatch failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    await this.auditService.log({
      action: 'TRACKING_OTP_REQUESTED',
      entityType: 'BloodRequest',
      entityId: req.id,
      newData: { trackingNumber: trackingNo, maskedPhone: maskPhone(phoneE164) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    return {
      sent: true,
      expiresInSeconds: ttlSeconds,
      message:
        'If this mobile number matches the application contact number, a verification OTP has been sent.',
      ...(!isProd && otpProvider === 'mock' ? { devOtpPreview: otpCode } : {}),
    };
  }

  async verifyTrackingOtp(
    trackingNumber: string,
    dto: TrackingVerifyOtpDto,
    meta: RequestTrackingMeta,
  ) {
    const req = await this.findRequestForTracking(trackingNumber);
    const phoneE164 = normalizeBangladeshPhone(dto.phone);
    const trackingNo = req.tracking?.trackingNumber ?? req.requestNumber;
    const now = new Date();

    if (phoneE164 !== req.contactPhoneE164) {
      throw new UnauthorizedException('Invalid mobile number or verification code');
    }

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        phoneE164,
        purpose: OtpPurpose.REQUEST_TRACKING,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt < now) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        'Maximum OTP verification attempts exceeded. Please request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const isValid = await argon2.verify(challenge.codeHash, dto.code.trim());
    if (!isValid) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    const consumed = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });

    if (consumed.count === 0) {
      throw new UnauthorizedException('Verification code has already been used');
    }

    const otpToken = signApplicantOtpToken(
      { requestId: req.id, trackingNumber: trackingNo },
      this.getTrackingSecret(),
      1800,
    );

    await this.auditService.log({
      action: 'TRACKING_OTP_VERIFIED',
      entityType: 'BloodRequest',
      entityId: req.id,
      newData: { trackingNumber: trackingNo },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    return {
      verified: true,
      otpToken,
      expiresInSeconds: 1800,
    };
  }

  async confirmReceiptByApplicant(
    trackingNumber: string,
    dto: ApplicantConfirmReceiptDto,
    meta: RequestTrackingMeta,
  ) {
    const req = await this.findRequestForTracking(trackingNumber);
    const trackingNo = req.tracking?.trackingNumber ?? req.requestNumber;

    if (!this.verifyApplicantAccess(req, dto.token, dto.otpToken)) {
      throw new ForbiddenException(
        'Valid tracking token or verified OTP session is required to confirm blood receipt',
      );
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
        'Cannot confirm receipt on a rejected, cancelled, or expired request',
      );
    }

    const activeAssignment =
      (req.assignments ?? []).find((a) =>
        (
          [
            DonorAssignmentStatus.ON_THE_WAY,
            DonorAssignmentStatus.ACCEPTED,
            DonorAssignmentStatus.NOTIFIED,
            DonorAssignmentStatus.ASSIGNED,
          ] as DonorAssignmentStatus[]
        ).includes(a.status),
      ) ?? null;

    const targetDonorId = activeAssignment?.donorId ?? req.assignedDonorId;
    if (!targetDonorId) {
      throw new BadRequestException(
        'No active donor is assigned to this blood request yet',
      );
    }

    const now = new Date();
    const consentGranted = dto.recipientConsentForDonor ?? true;
    const units = dto.units ?? req.unitsNeeded ?? 1;

    const result = await this.prisma.$transaction(async (tx) => {
      const existingDonation = await tx.donation?.findFirst({
        where: { bloodRequestId: req.id, donorId: targetDonorId },
        select: { id: true },
      });
      if (existingDonation) {
        throw new ConflictException(
          'A confirmed donation record already exists for this request and donor',
        );
      }

      const updatedReq = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: BloodRequestStatus.FULFILLED,
          trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
          bloodReceivedAt: req.bloodReceivedAt ?? now,
          fulfilledAt: req.fulfilledAt ?? now,
          donorResponseNote: dto.notes?.trim() || req.donorResponseNote,
        },
      });

      if (tx.bloodRequestTracking) {
        await tx.bloodRequestTracking.upsert({
          where: { bloodRequestId: req.id },
          update: {
            currentStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
            bloodReceivedAt: now,
            lastChangedByType: 'APPLICANT',
          },
          create: {
            bloodRequestId: req.id,
            trackingNumber: trackingNo,
            trackingTokenHash:
              req.tracking?.trackingTokenHash ?? hashTrackingToken(trackingNo),
            trackingUrl:
              req.tracking?.trackingUrl ??
              buildTrackingUrl(this.getAppBaseUrl(), trackingNo),
            currentStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
            submittedAt: req.createdAt,
            bloodReceivedAt: now,
            lastChangedByType: 'APPLICANT',
          },
        });
      }

      if (activeAssignment && tx.donorAssignment) {
        await tx.donorAssignment.update({
          where: { id: activeAssignment.id },
          data: {
            status: DonorAssignmentStatus.COMPLETED,
            completedAt: now,
            isActive: true,
          },
        });
        await tx.donorAssignmentStatusHistory?.create({
          data: {
            assignmentId: activeAssignment.id,
            changedByType: 'APPLICANT',
            previousStatus: activeAssignment.status,
            newStatus: DonorAssignmentStatus.COMPLETED,
            reason: dto.notes?.trim() || 'Applicant confirmed blood receipt',
          },
        });
      }

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          changedByType: 'APPLICANT',
          changedByLabel: req.contactPersonName,
          previousStatus: req.status,
          newStatus: BloodRequestStatus.FULFILLED,
          previousStage: req.trackingStage,
          newStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
          reason: dto.notes?.trim() || 'Applicant confirmed blood receipt',
        },
      });

      const donation = await tx.donation.create({
        data: {
          donorId: targetDonorId,
          bloodRequestId: req.id,
          assignmentId: activeAssignment?.id ?? null,
          bloodGroupId: req.bloodGroupId,
          locationUpazilaId: req.upazilaId,
          hospitalName: req.hospitalName,
          donationDate: now,
          units,
          notes: dto.notes?.trim() || `Confirmed for request ${trackingNo}`,
          verified: true,
          recipientConsentGranted: consentGranted,
        },
      });

      await tx.donationConfirmation?.create({
        data: {
          donationId: donation.id,
          bloodRequestId: req.id,
          assignmentId: activeAssignment?.id ?? null,
          confirmedByRole: 'APPLICANT',
          confirmationMethod: dto.otpToken ? 'APPLICANT_OTP' : 'APPLICANT_TOKEN',
          recipientConsentGranted: consentGranted,
          notes: dto.notes?.trim() || null,
          confirmedAt: now,
        },
      });

      const donorRow = await tx.donor.findUnique({
        where: { id: targetDonorId },
        select: { lastDonationDate: true, userId: true, phoneE164: true },
      });

      await tx.donor.update({
        where: { id: targetDonorId },
        data: {
          totalDonationsCount: { increment: 1 },
          lastDonationDate:
            !donorRow?.lastDonationDate || now > donorRow.lastDonationDate
              ? now
              : donorRow.lastDonationDate,
        },
      });

      await this.auditService.log(
        {
          action: 'APPLICANT_CONFIRMED_BLOOD_RECEIPT',
          entityType: 'BloodRequest',
          entityId: req.id,
          newData: {
            trackingNumber: trackingNo,
            donationId: donation.id,
            donorId: targetDonorId,
            recipientConsentGranted: consentGranted,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );

      return { updatedReq, donation, donorRow };
    });

    if (this.notificationsService && result.donorRow) {
      try {
        await this.notificationsService.enqueueNotification({
          recipientUserId: result.donorRow.userId,
          recipientDonorId: targetDonorId,
          channel: NotificationChannel.IN_APP,
          templateKey: 'DONATION_VERIFIED_THANK_YOU',
          locale: 'bn',
          vars: {
            requestNumber: trackingNo,
            donationDate: now.toISOString().slice(0, 10),
          },
        });
      } catch (err) {
        this.logger.warn(`Failed donor thank-you notification: ${String(err)}`);
      }
    }

    await this.notifyApplicant(
      req.contactPhoneE164,
      'APPLICANT_BLOOD_RECEIVED',
      { trackingNumber: trackingNo, hospital: req.hospitalName },
    );

    return {
      confirmed: true,
      trackingNumber: trackingNo,
      trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
      status: BloodRequestStatus.FULFILLED,
      donationId: result.donation.id,
      confirmedAt: now,
    };
  }

  async cancelByApplicant(
    trackingNumber: string,
    dto: ApplicantCancelRequestDto,
    meta: RequestTrackingMeta,
  ) {
    const req = await this.findRequestForTracking(trackingNumber);
    const trackingNo = req.tracking?.trackingNumber ?? req.requestNumber;

    if (!this.verifyApplicantAccess(req, dto.token, dto.otpToken)) {
      throw new ForbiddenException(
        'Valid tracking token or verified OTP session is required to cancel',
      );
    }

    if (
      req.status === BloodRequestStatus.FULFILLED ||
      req.status === BloodRequestStatus.REJECTED ||
      req.status === BloodRequestStatus.CANCELLED ||
      req.status === BloodRequestStatus.EXPIRED ||
      req.trackingStage === BloodRequestTrackingStage.BLOOD_RECEIVED
    ) {
      throw new BadRequestException('Request is already closed and cannot be cancelled');
    }

    const reason = dto.reason.trim();
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: BloodRequestStatus.CANCELLED,
          trackingStage: BloodRequestTrackingStage.APPLICATION_CANCELLED,
          rejectionReason: reason,
        },
      });

      await tx.bloodRequestTracking?.updateMany({
        where: { bloodRequestId: req.id },
        data: {
          currentStage: BloodRequestTrackingStage.APPLICATION_CANCELLED,
          lastChangedByType: 'APPLICANT',
        },
      });

      await tx.donorAssignment?.updateMany({
        where: { bloodRequestId: req.id, isActive: true },
        data: {
          isActive: false,
          status: DonorAssignmentStatus.CANCELLED,
          declineReason: reason,
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          changedByType: 'APPLICANT',
          changedByLabel: req.contactPersonName,
          previousStatus: req.status,
          newStatus: BloodRequestStatus.CANCELLED,
          previousStage: req.trackingStage,
          newStage: BloodRequestTrackingStage.APPLICATION_CANCELLED,
          reason,
        },
      });

      await this.auditService.log(
        {
          action: 'APPLICANT_CANCELLED_REQUEST',
          entityType: 'BloodRequest',
          entityId: req.id,
          newData: { trackingNumber: trackingNo, reason },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );

      return u;
    });

    return {
      cancelled: true,
      trackingNumber: trackingNo,
      status: updated.status,
      trackingStage: updated.trackingStage,
      reason,
    };
  }

  private async notifyApplicant(
    phone: string,
    templateKey: string,
    vars: Record<string, string | number>,
  ) {
    if (!this.notificationsService || !phone) return;
    try {
      await this.notificationsService.enqueueNotification({
        recipientPhone: phone,
        channel: NotificationChannel.SMS,
        templateKey,
        locale: 'bn',
        vars,
      });
    } catch (err) {
      this.logger.warn(
        `Applicant notification (${templateKey}) skipped/failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async notifyAdminOnNewRequest(params: {
    requestNumber: string;
    patientName: string;
    contactPersonName: string;
    contactPhone: string;
    bloodGroupCode: string;
    unitsNeeded: number;
    hospitalName: string;
    urgencyLevel: string;
    districtId: string;
    upazilaId: string;
    trackingUrl?: string;
  }) {
    if (!this.notificationsService) return;
    try {
      const setting = await this.prisma.systemSetting?.findUnique({
        where: { key: 'admin_notification_email' },
      });
      const settingVal = setting?.valueJson as {
        email?: string;
        enabled?: boolean;
      } | null;

      if (settingVal?.enabled === false) return;

      let recipients: string[] = [];
      if (settingVal?.email?.trim()) {
        recipients = settingVal.email
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (this.prisma.appUser?.findMany) {
        const admins = await this.prisma.appUser.findMany({
          where: {
            isActive: true,
            email: { not: null },
            userRoles: {
              some: {
                role: { name: { in: [RoleName.SUPER_ADMIN, RoleName.ADMIN] } },
              },
            },
          },
          select: { email: true },
          take: 5,
        });
        recipients = admins
          .map((a) => a.email)
          .filter((e): e is string => Boolean(e));
      }

      if (recipients.length === 0) return;

      let locationLabel = 'Bangladesh';
      if (this.prisma.location?.findMany) {
        const locs = await this.prisma.location.findMany({
          where: { id: { in: [params.upazilaId, params.districtId] } },
          select: { id: true, nameEn: true },
        });
        const upz = locs.find((l) => l.id === params.upazilaId)?.nameEn;
        const dist = locs.find((l) => l.id === params.districtId)?.nameEn;
        locationLabel = [upz, dist].filter(Boolean).join(', ') || 'Bangladesh';
      }

      await Promise.all(
        recipients.map((email) =>
          this.notificationsService!.enqueueNotification({
            recipientEmail: email,
            channel: NotificationChannel.EMAIL,
            templateKey: 'ADMIN_NEW_BLOOD_REQUEST',
            locale: 'en',
            vars: {
              requestNumber: params.requestNumber,
              patientName: params.patientName,
              contactPersonName: params.contactPersonName,
              contactPhone: params.contactPhone,
              bloodGroup: params.bloodGroupCode,
              unitsNeeded: params.unitsNeeded,
              hospital: params.hospitalName,
              urgencyLevel: params.urgencyLevel,
              location: locationLabel,
            },
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Admin blood-request notification failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private mapPublicRequest(req: {
    id: string;
    requestNumber: string;
    patientName: string;
    contactPersonName: string;
    contactPhoneE164: string;
    contactWhatsappE164: string | null;
    unitsNeeded: number;
    hospitalName: string;
    addressDetails: string | null;
    requiredAt: Date;
    expiresAt: Date;
    urgencyLevel: string;
    description: string | null;
    status: BloodRequestStatus;
    contactSharingConsent: boolean;
    publishedAt: Date | null;
    createdAt: Date;
    bloodGroup: { id: string; code: string; nameEn: string; nameBn: string };
    division: { id: string; nameEn: string; nameBn: string };
    district: { id: string; nameEn: string; nameBn: string };
    upazila: { id: string; nameEn: string; nameBn: string };
    union: { id: string; nameEn: string; nameBn: string } | null;
  }) {
    const waNumber = req.contactWhatsappE164 || req.contactPhoneE164;
    const prefilledBn = `আসসালামু আলাইকুম, নুরনগর ব্লাড ব্যাংকের ${req.requestNumber} নং রক্তের আবেদনের (${req.bloodGroup.code}, ${req.hospitalName}) বিষয়ে যোগাযোগ করছি।`;

    return {
      id: req.id,
      requestNumber: req.requestNumber,
      trackingNumber: req.requestNumber,
      patientName: req.patientName,
      contactPersonName: req.contactPersonName,
      bloodGroup: req.bloodGroup,
      unitsNeeded: req.unitsNeeded,
      hospitalName: req.hospitalName,
      addressDetails: req.addressDetails,
      location: {
        division: req.division,
        district: req.district,
        upazila: req.upazila,
        union: req.union,
      },
      requiredAt: req.requiredAt,
      expiresAt: req.expiresAt,
      urgencyLevel: req.urgencyLevel,
      description: req.description,
      status: req.status,
      publishedAt: req.publishedAt,
      contactPermissions: {
        allowContact: true,
      },
      contactActions: {
        phoneNumber: req.contactPhoneE164,
        telUrl: buildTelUrl(req.contactPhoneE164),
        whatsappUrl: buildWhatsAppClickToChatUrl(waNumber, prefilledBn),
        prefilledMessageBn: prefilledBn,
      },
    };
  }

  async listUrgentPublicRequests(query: UrgentBloodRequestsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const now = new Date();

    const where: Prisma.BloodRequestWhereInput = {
      status: {
        in: [BloodRequestStatus.PUBLISHED, BloodRequestStatus.DONOR_CONTACTED],
      },
      publicationConsent: true,
      expiresAt: { gt: now },
    };

    if (query.bloodGroupId) where.bloodGroupId = query.bloodGroupId;
    if (query.divisionId) where.divisionId = query.divisionId;
    if (query.districtId) where.districtId = query.districtId;
    if (query.upazilaId) where.upazilaId = query.upazilaId;
    if (query.urgencyLevel) where.urgencyLevel = query.urgencyLevel;

    const skip = (page - 1) * limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.bloodRequest.findMany({
        where,
        orderBy: [
          { urgencyLevel: 'asc' },
          { requiredAt: 'asc' },
          { publishedAt: 'desc' },
        ],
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
      this.prisma.bloodRequest.count({ where }),
    ]);

    return {
      items: rows.map((r) => this.mapPublicRequest(r)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getPublicRequestById(id: string) {
    const now = new Date();
    const req = await this.prisma.bloodRequest.findFirst({
      where: {
        id,
        status: {
          in: [BloodRequestStatus.PUBLISHED, BloodRequestStatus.DONOR_CONTACTED],
        },
        publicationConsent: true,
        expiresAt: { gt: now },
      },
      include: {
        bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
        division: { select: { id: true, nameEn: true, nameBn: true } },
        district: { select: { id: true, nameEn: true, nameBn: true } },
        upazila: { select: { id: true, nameEn: true, nameBn: true } },
        union: { select: { id: true, nameEn: true, nameBn: true } },
      },
    });

    if (!req) {
      throw new NotFoundException('Active blood request not found');
    }

    return this.mapPublicRequest(req);
  }

  @Cron('*/15 * * * *')
  async expireStaleRequests(): Promise<number> {
    const now = new Date();
    const candidates = await this.prisma.bloodRequest.findMany({
      where: {
        status: {
          in: [
            BloodRequestStatus.PENDING,
            BloodRequestStatus.VERIFIED,
            BloodRequestStatus.PUBLISHED,
            BloodRequestStatus.DONOR_CONTACTED,
          ],
        },
        expiresAt: { lte: now },
      },
      select: { id: true, status: true, trackingStage: true },
    });

    if (candidates.length === 0) return 0;

    await this.prisma.$transaction(async (tx) => {
      for (const req of candidates) {
        await tx.bloodRequest.update({
          where: { id: req.id },
          data: {
            status: BloodRequestStatus.EXPIRED,
            trackingStage: BloodRequestTrackingStage.APPLICATION_EXPIRED,
          },
        });
        await tx.bloodRequestTracking?.updateMany({
          where: { bloodRequestId: req.id },
          data: {
            currentStage: BloodRequestTrackingStage.APPLICATION_EXPIRED,
            lastChangedByType: 'SYSTEM',
          },
        });
        await tx.donorAssignment?.updateMany({
          where: { bloodRequestId: req.id, isActive: true },
          data: {
            isActive: false,
            status: DonorAssignmentStatus.CANCELLED,
            declineReason: 'Application expired automatically',
          },
        });
        await tx.bloodRequestStatusHistory.create({
          data: {
            bloodRequestId: req.id,
            changedByType: 'SYSTEM',
            changedByLabel: 'Expiry Scheduler',
            previousStatus: req.status,
            newStatus: BloodRequestStatus.EXPIRED,
            previousStage: req.trackingStage,
            newStage: BloodRequestTrackingStage.APPLICATION_EXPIRED,
            reason: 'Automatically expired after expiration window elapsed',
          },
        });
      }
    });

    this.logger.log(`Expired ${candidates.length} stale blood requests`);
    return candidates.length;
  }
}
