import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BloodRequestStatus, Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LocationsService } from '../locations/locations.service';
import {
  buildTelUrl,
  buildWhatsAppClickToChatUrl,
  normalizeBangladeshPhone,
} from '../../common/utils/phone.util';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';
import {
  CreateBloodRequestDto,
  UrgentBloodRequestsQueryDto,
} from './dto/blood-request.dto';

@Injectable()
export class BloodRequestsService {
  private readonly logger = new Logger(BloodRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly locationsService: LocationsService,
    private readonly auditService: AuditService,
  ) {}

  private generateRequestNumber(): string {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `NBB-${y}${m}${d}-${suffix}`;
  }

  async createRequest(
    dto: CreateBloodRequestDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ) {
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

    const requestNumber = this.generateRequestNumber();

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.bloodRequest.create({
        data: {
          requestNumber,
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
          contactSharingConsent: dto.contactSharingConsent,
          status: BloodRequestStatus.PENDING,
        },
      });

      await tx.bloodRequestStatusHistory.create({
        data: {
          bloodRequestId: req.id,
          previousStatus: null,
          newStatus: BloodRequestStatus.PENDING,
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
            bloodGroupCode: bloodGroup.code,
            unitsNeeded: req.unitsNeeded,
            urgencyLevel: req.urgencyLevel,
            status: BloodRequestStatus.PENDING,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );

      return req;
    });

    return {
      id: created.id,
      requestNumber: created.requestNumber,
      status: created.status,
      expiresAt: created.expiresAt,
      message:
        'Blood request submitted successfully. It will be published after admin verification.',
    };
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
    const canShare = req.contactSharingConsent;
    const waNumber = req.contactWhatsappE164 || req.contactPhoneE164;
    const prefilledBn = `আসসালামু আলাইকুম, নুরনগর ব্লাড ব্যাংকের ${req.requestNumber} নং রক্তের আবেদনের (${req.bloodGroup.code}, ${req.hospitalName}) বিষয়ে যোগাযোগ করছি।`;

    return {
      id: req.id,
      requestNumber: req.requestNumber,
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
        allowContact: canShare,
      },
      contactActions: {
        phoneNumber: canShare ? req.contactPhoneE164 : null,
        telUrl: canShare ? buildTelUrl(req.contactPhoneE164) : null,
        whatsappUrl: canShare
          ? buildWhatsAppClickToChatUrl(waNumber, prefilledBn)
          : null,
        prefilledMessageBn: canShare ? prefilledBn : null,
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
      select: { id: true, status: true },
    });

    if (candidates.length === 0) return 0;

    await this.prisma.$transaction(async (tx) => {
      for (const req of candidates) {
        await tx.bloodRequest.update({
          where: { id: req.id },
          data: { status: BloodRequestStatus.EXPIRED },
        });
        await tx.bloodRequestStatusHistory.create({
          data: {
            bloodRequestId: req.id,
            previousStatus: req.status,
            newStatus: BloodRequestStatus.EXPIRED,
            reason: 'Automatically expired after expiration window elapsed',
          },
        });
      }
    });

    this.logger.log(`Expired ${candidates.length} stale blood requests`);
    return candidates.length;
  }
}
