import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BloodRequestStatus,
  BloodRequestTrackingStage,
  DonorAssignmentStatus,
  NotificationChannel,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';

export interface RecordDonationInput {
  donorId: string;
  bloodRequestId?: string;
  locationUpazilaId?: string;
  hospitalName?: string;
  donationDate: string;
  units?: number;
  notes?: string;
  markRequestFulfilled?: boolean;
  recipientConsentGranted?: boolean;
}

export interface CorrectDonationInput {
  units?: number;
  hospitalName?: string;
  donationDate?: string;
  verified?: boolean;
  recipientConsentGranted?: boolean;
  notes?: string;
  correctionReason: string;
}

@Injectable()
export class DonationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async listDonations(params: {
    page: number;
    limit: number;
    donorId?: string;
    bloodGroupId?: string;
  }) {
    const where: Prisma.DonationWhereInput = {};
    if (params.donorId) where.donorId = params.donorId;
    if (params.bloodGroupId) where.bloodGroupId = params.bloodGroupId;

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.donation.findMany({
        where,
        orderBy: { donationDate: 'desc' },
        skip,
        take: params.limit,
        include: {
          donor: { select: { id: true, fullName: true, displayName: true, phoneE164: true } },
          bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
          locationUpazila: { select: { id: true, nameEn: true, nameBn: true } },
          bloodRequest: {
            select: {
              id: true,
              requestNumber: true,
              patientName: true,
              hospitalName: true,
              trackingStage: true,
            },
          },
          confirmation: {
            select: {
              id: true,
              confirmedByRole: true,
              confirmationMethod: true,
              confirmedAt: true,
              recipientConsentGranted: true,
            },
          },
        },
      }),
      this.prisma.donation.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(params.page, params.limit, total),
    };
  }

  async recordDonation(input: RecordDonationInput, actorUserId: string) {
    const donor = await this.prisma.donor.findUnique({
      where: { id: input.donorId },
    });
    if (!donor || donor.isDeleted) {
      throw new NotFoundException('Donor not found');
    }

    const donationDate = new Date(input.donationDate);
    if (Number.isNaN(donationDate.getTime()) || donationDate > new Date()) {
      throw new BadRequestException('Invalid donation date');
    }

    const units = input.units ?? 1;
    const consentGranted = input.recipientConsentGranted ?? true;

    const donation = await this.prisma.$transaction(async (tx) => {
      let linkedReq: {
        id: string;
        status: BloodRequestStatus;
        trackingStage: BloodRequestTrackingStage;
        requestNumber: string;
      } | null = null;

      if (input.bloodRequestId) {
        const existingForReq = await tx.donation.findFirst({
          where: { bloodRequestId: input.bloodRequestId, donorId: donor.id },
          select: { id: true },
        });
        if (existingForReq) {
          throw new ConflictException(
            'A donation record already exists for this blood request and donor',
          );
        }

        const req = await tx.bloodRequest.findUnique({
          where: { id: input.bloodRequestId },
        });
        if (!req) {
          throw new NotFoundException('Linked blood request not found');
        }
        linkedReq = req;

        if (input.markRequestFulfilled && req.status !== BloodRequestStatus.FULFILLED) {
          const now = new Date();
          await tx.bloodRequest.update({
            where: { id: req.id },
            data: {
              status: BloodRequestStatus.FULFILLED,
              trackingStage: BloodRequestTrackingStage.BLOOD_RECEIVED,
              bloodReceivedAt: req.bloodReceivedAt ?? now,
              fulfilledAt: req.fulfilledAt ?? now,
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
          await tx.donorAssignment?.updateMany({
            where: { bloodRequestId: req.id, donorId: donor.id, isActive: true },
            data: { status: DonorAssignmentStatus.COMPLETED, completedAt: now },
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
              reason: 'Fulfilled upon recording donation',
            },
          });
        }
      }

      const created = await tx.donation.create({
        data: {
          donorId: donor.id,
          bloodRequestId: input.bloodRequestId ?? null,
          bloodGroupId: donor.bloodGroupId,
          locationUpazilaId: input.locationUpazilaId ?? donor.upazilaId,
          hospitalName: input.hospitalName?.trim() || null,
          donationDate,
          units,
          notes: input.notes?.trim() || null,
          recordedById: actorUserId,
          verified: true,
          recipientConsentGranted: consentGranted,
        },
      });

      if (linkedReq) {
        await tx.donationConfirmation?.create({
          data: {
            donationId: created.id,
            bloodRequestId: linkedReq.id,
            confirmedByRole: 'ADMIN',
            confirmedByUserId: actorUserId,
            confirmationMethod: 'ADMIN_RECORDED',
            recipientConsentGranted: consentGranted,
            notes: input.notes?.trim() || null,
          },
        });
      }

      const shouldUpdateLastDate =
        !donor.lastDonationDate || donationDate > donor.lastDonationDate;

      await tx.donor.update({
        where: { id: donor.id },
        data: {
          totalDonationsCount: { increment: 1 },
          lastDonationDate: shouldUpdateLastDate
            ? donationDate
            : donor.lastDonationDate,
        },
      });

      await this.auditService.log(
        {
          actorUserId,
          action: 'DONATION_RECORDED',
          entityType: 'Donation',
          entityId: created.id,
          newData: {
            donorId: donor.id,
            bloodRequestId: input.bloodRequestId ?? null,
            units,
            recipientConsentGranted: consentGranted,
          },
        },
        tx,
      );

      return created;
    });

    await this.notificationsService.enqueueNotification({
      recipientUserId: donor.userId,
      recipientDonorId: donor.id,
      channel: NotificationChannel.IN_APP,
      templateKey: 'DONATION_RECORDED',
      vars: { units },
    });

    return donation;
  }

  async correctDonation(
    id: string,
    input: CorrectDonationInput,
    actorUserId: string,
  ) {
    if (!input.correctionReason?.trim()) {
      throw new BadRequestException('A correction reason is required');
    }

    const existing = await this.prisma.donation.findUnique({
      where: { id },
      include: { donor: true, confirmation: true },
    });
    if (!existing) {
      throw new NotFoundException('Donation record not found');
    }

    let nextDate = existing.donationDate;
    if (input.donationDate) {
      nextDate = new Date(input.donationDate);
      if (Number.isNaN(nextDate.getTime()) || nextDate > new Date()) {
        throw new BadRequestException('Invalid corrected donation date');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.donation.update({
        where: { id: existing.id },
        data: {
          ...(input.units !== undefined ? { units: input.units } : {}),
          ...(input.hospitalName !== undefined
            ? { hospitalName: input.hospitalName.trim() || null }
            : {}),
          ...(input.donationDate ? { donationDate: nextDate } : {}),
          ...(input.verified !== undefined ? { verified: input.verified } : {}),
          ...(input.recipientConsentGranted !== undefined
            ? { recipientConsentGranted: input.recipientConsentGranted }
            : {}),
          ...(input.notes !== undefined
            ? { notes: input.notes.trim() || null }
            : {}),
          correctionReason: input.correctionReason.trim(),
        },
      });

      if (
        existing.confirmation &&
        input.recipientConsentGranted !== undefined
      ) {
        await tx.donationConfirmation?.update({
          where: { id: existing.confirmation.id },
          data: { recipientConsentGranted: input.recipientConsentGranted },
        });
      }

      if (input.verified !== undefined && input.verified !== existing.verified) {
        const verifiedCount = await tx.donation.count({
          where: { donorId: existing.donorId, verified: true },
        });
        await tx.donor.update({
          where: { id: existing.donorId },
          data: { totalDonationsCount: verifiedCount },
        });
      }

      await this.auditService.log(
        {
          actorUserId,
          action: 'DONATION_CORRECTED',
          entityType: 'Donation',
          entityId: existing.id,
          previousData: {
            units: existing.units,
            verified: existing.verified,
            hospitalName: existing.hospitalName,
            recipientConsentGranted: existing.recipientConsentGranted,
          },
          newData: {
            units: saved.units,
            verified: saved.verified,
            hospitalName: saved.hospitalName,
            recipientConsentGranted: saved.recipientConsentGranted,
            correctionReason: saved.correctionReason,
          },
        },
        tx,
      );

      return saved;
    });

    return updated;
  }
}
