import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BloodRequestStatus,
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
          donor: { select: { id: true, fullName: true, displayName: true } },
          bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
          locationUpazila: { select: { id: true, nameEn: true, nameBn: true } },
          bloodRequest: { select: { id: true, requestNumber: true, hospitalName: true } },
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

    const donation = await this.prisma.$transaction(async (tx) => {
      if (input.bloodRequestId) {
        const req = await tx.bloodRequest.findUnique({
          where: { id: input.bloodRequestId },
        });
        if (!req) {
          throw new NotFoundException('Linked blood request not found');
        }
        if (input.markRequestFulfilled && req.status !== BloodRequestStatus.FULFILLED) {
          await tx.bloodRequest.update({
            where: { id: req.id },
            data: {
              status: BloodRequestStatus.FULFILLED,
              fulfilledAt: new Date(),
            },
          });
          await tx.bloodRequestStatusHistory.create({
            data: {
              bloodRequestId: req.id,
              actorUserId,
              previousStatus: req.status,
              newStatus: BloodRequestStatus.FULFILLED,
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
        },
      });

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
}
