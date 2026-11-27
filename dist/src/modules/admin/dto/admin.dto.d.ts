import { BloodRequestStatus, CampaignStatus, DonorApprovalStatus, RoleName } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/utils/pagination.dto';
export declare class AdminDonorsQueryDto extends PaginationQueryDto {
    approvalStatus?: DonorApprovalStatus;
    bloodGroupId?: string;
    districtId?: string;
    upazilaId?: string;
    search?: string;
}
export declare class AdminDecisionDto {
    reason?: string;
}
export declare class AdminRejectDto {
    reason: string;
}
export declare class AdminRequestsQueryDto extends PaginationQueryDto {
    status?: BloodRequestStatus;
    bloodGroupId?: string;
    search?: string;
}
export declare class AdminRecordDonationDto {
    donorId: string;
    bloodRequestId?: string;
    locationUpazilaId?: string;
    hospitalName?: string;
    donationDate: string;
    units?: number;
    notes?: string;
    markRequestFulfilled?: boolean;
}
export declare class AdminUpsertCampaignDto {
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
export declare class AdminUpsertFaqDto {
    questionBn: string;
    questionEn: string;
    answerBn: string;
    answerEn: string;
    category?: string;
    sortOrder?: number;
    isPublished?: boolean;
}
export declare class AdminUpdateContentDto {
    titleBn: string;
    titleEn: string;
    bodyBn: string;
    bodyEn: string;
    metadataJson?: Record<string, unknown>;
    isPublished?: boolean;
}
export declare class AdminCreateUserDto {
    email: string;
    password: string;
    displayName: string;
    role: RoleName;
}
export declare class AdminUpdateUserStatusDto {
    isActive: boolean;
}
export declare class AdminUpdateSettingDto {
    valueJson: Record<string, unknown>;
}
export declare class AdminAuditQueryDto extends PaginationQueryDto {
    action?: string;
    entityType?: string;
    actorUserId?: string;
}
