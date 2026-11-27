import { PaginationQueryDto } from '../../common/utils/pagination.dto';
import { CampaignsService } from '../campaigns/campaigns.service';
import { ContentService } from './content.service';
export declare class ContentController {
    private readonly contentService;
    private readonly campaignsService;
    constructor(contentService: ContentService, campaignsService: CampaignsService);
    getAbout(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        isPublished: boolean;
        key: string;
        updatedById: string | null;
        bodyBn: string;
        bodyEn: string;
        metadataJson: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    getGuide(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        isPublished: boolean;
        key: string;
        updatedById: string | null;
        bodyBn: string;
        bodyEn: string;
        metadataJson: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    getContact(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        isPublished: boolean;
        key: string;
        updatedById: string | null;
        bodyBn: string;
        bodyEn: string;
        metadataJson: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    getFaqs(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isPublished: boolean;
        sortOrder: number;
        questionBn: string;
        questionEn: string;
        answerBn: string;
        answerEn: string;
        category: string;
    }[]>;
    getCampaigns(query: PaginationQueryDto): Promise<{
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
}
