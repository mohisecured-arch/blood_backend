import { Injectable, NotFoundException } from '@nestjs/common';
import { CampaignStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';

export interface UpsertCampaignInput {
  slug: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  descriptionBn: string;
  descriptionEn: string;
  locationTextBn: string;
  locationTextEn: string;
  upazilaId?: string;
  startsAt: string;
  endsAt: string;
  status?: CampaignStatus;
  isPublished?: boolean;
  imageUrl?: string;
}

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPublicCampaigns(page = 1, limit = 10) {
    const where: Prisma.CampaignWhereInput = { isPublished: true };
    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.campaign.findMany({
        where,
        orderBy: [{ startsAt: 'desc' }],
        skip,
        take: limit,
        include: {
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
        },
      }),
      this.prisma.campaign.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async listAdminCampaigns(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.campaign.findMany({
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          upazila: { select: { id: true, nameEn: true, nameBn: true } },
        },
      }),
      this.prisma.campaign.count(),
    ]);
    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async createCampaign(input: UpsertCampaignInput, actorUserId: string) {
    const created = await this.prisma.campaign.create({
      data: {
        slug: input.slug.trim().toLowerCase(),
        titleBn: input.titleBn.trim(),
        titleEn: input.titleEn.trim(),
        summaryBn: input.summaryBn.trim(),
        summaryEn: input.summaryEn.trim(),
        descriptionBn: input.descriptionBn.trim(),
        descriptionEn: input.descriptionEn.trim(),
        locationTextBn: input.locationTextBn.trim(),
        locationTextEn: input.locationTextEn.trim(),
        upazilaId: input.upazilaId ?? null,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        status: input.status ?? CampaignStatus.UPCOMING,
        isPublished: input.isPublished ?? false,
        imageUrl: input.imageUrl?.trim() || null,
        createdById: actorUserId,
      },
    });
    await this.auditService.log({
      actorUserId,
      action: 'CAMPAIGN_CREATED',
      entityType: 'Campaign',
      entityId: created.id,
      newData: { slug: created.slug, isPublished: created.isPublished },
    });
    return created;
  }

  async updateCampaign(
    id: string,
    input: Partial<UpsertCampaignInput>,
    actorUserId: string,
  ) {
    const existing = await this.prisma.campaign.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Campaign not found');
    }
    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        titleBn: input.titleBn?.trim(),
        titleEn: input.titleEn?.trim(),
        summaryBn: input.summaryBn?.trim(),
        summaryEn: input.summaryEn?.trim(),
        descriptionBn: input.descriptionBn?.trim(),
        descriptionEn: input.descriptionEn?.trim(),
        locationTextBn: input.locationTextBn?.trim(),
        locationTextEn: input.locationTextEn?.trim(),
        upazilaId: input.upazilaId,
        startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
        endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
        status: input.status,
        isPublished: input.isPublished,
        imageUrl: input.imageUrl?.trim(),
      },
    });
    await this.auditService.log({
      actorUserId,
      action: 'CAMPAIGN_UPDATED',
      entityType: 'Campaign',
      entityId: id,
      newData: { isPublished: updated.isPublished, status: updated.status },
    });
    return updated;
  }
}
