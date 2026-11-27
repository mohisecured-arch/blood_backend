import { CampaignStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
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
export declare class CampaignsService {
    private readonly prisma;
    private readonly auditService;
    constructor(prisma: PrismaService, auditService: AuditService);
    listPublicCampaigns(page?: number, limit?: number): Promise<{
        items: ({
            upazila: {
                id: string;
                nameEn: string;
                nameBn: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            slug: string;
            titleBn: string;
            titleEn: string;
            summaryBn: string;
            summaryEn: string;
            descriptionBn: string;
            descriptionEn: string;
            locationTextBn: string;
            locationTextEn: string;
            upazilaId: string | null;
            startsAt: Date;
            endsAt: Date;
            status: import(".prisma/client").$Enums.CampaignStatus;
            isPublished: boolean;
            imageUrl: string | null;
            createdById: string | null;
        })[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    listAdminCampaigns(page?: number, limit?: number): Promise<{
        items: ({
            upazila: {
                id: string;
                nameEn: string;
                nameBn: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            slug: string;
            titleBn: string;
            titleEn: string;
            summaryBn: string;
            summaryEn: string;
            descriptionBn: string;
            descriptionEn: string;
            locationTextBn: string;
            locationTextEn: string;
            upazilaId: string | null;
            startsAt: Date;
            endsAt: Date;
            status: import(".prisma/client").$Enums.CampaignStatus;
            isPublished: boolean;
            imageUrl: string | null;
            createdById: string | null;
        })[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    createCampaign(input: UpsertCampaignInput, actorUserId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        titleBn: string;
        titleEn: string;
        summaryBn: string;
        summaryEn: string;
        descriptionBn: string;
        descriptionEn: string;
        locationTextBn: string;
        locationTextEn: string;
        upazilaId: string | null;
        startsAt: Date;
        endsAt: Date;
        status: import(".prisma/client").$Enums.CampaignStatus;
        isPublished: boolean;
        imageUrl: string | null;
        createdById: string | null;
    }>;
    updateCampaign(id: string, input: Partial<UpsertCampaignInput>, actorUserId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        slug: string;
        titleBn: string;
        titleEn: string;
        summaryBn: string;
        summaryEn: string;
        descriptionBn: string;
        descriptionEn: string;
        locationTextBn: string;
        locationTextEn: string;
        upazilaId: string | null;
        startsAt: Date;
        endsAt: Date;
        status: import(".prisma/client").$Enums.CampaignStatus;
        isPublished: boolean;
        imageUrl: string | null;
        createdById: string | null;
    }>;
}
