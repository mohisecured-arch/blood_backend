import { Request } from 'express';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../common/utils/pagination.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { DonorsService } from './donors.service';
import { UpdateDonorAvailabilityDto, UpdateDonorConsentDto, UpdateDonorProfileDto } from './dto/donor.dto';
export declare class DonorPortalController {
    private readonly donorsService;
    private readonly notificationsService;
    constructor(donorsService: DonorsService, notificationsService: NotificationsService);
    private assertDonorId;
    getProfile(user: AuthenticatedUser): Promise<{
        currentConsent: {
            id: string;
            ipAddress: string | null;
            createdAt: Date;
            updatedAt: Date;
            donorId: string;
            isCurrent: boolean;
            allowEmergencyNotifications: boolean;
            sharePhonePublicly: boolean;
            shareWhatsappPublicly: boolean;
            acceptedTerms: boolean;
            consentVersion: string;
            grantedAt: Date;
            withdrawnAt: Date | null;
        };
        consents: undefined;
        eligibility: {
            isEligibleByDate: boolean;
            nextEligibleDate: string | null;
        };
        bloodGroup: {
            code: string;
            id: string;
            nameEn: string;
            nameBn: string;
        };
        upazila: {
            id: string;
            nameEn: string;
            nameBn: string;
        };
        division: {
            id: string;
            nameEn: string;
            nameBn: string;
        };
        district: {
            id: string;
            nameEn: string;
            nameBn: string;
        };
        union: {
            id: string;
            nameEn: string;
            nameBn: string;
        } | null;
        id: string;
        createdAt: Date;
        phoneE164: string;
        displayName: string;
        updatedAt: Date;
        upazilaId: string;
        divisionId: string;
        districtId: string;
        bloodGroupId: string;
        unionId: string | null;
        rejectionReason: string | null;
        approvalStatus: import(".prisma/client").$Enums.DonorApprovalStatus;
        isDeleted: boolean;
        availabilityStatus: import(".prisma/client").$Enums.DonorAvailabilityStatus;
        userId: string;
        fullName: string;
        whatsappE164: string | null;
        dateOfBirth: Date;
        gender: import(".prisma/client").$Enums.Gender | null;
        localArea: string | null;
        addressLine: string;
        lastDonationDate: Date | null;
        totalDonationsCount: number;
        reviewedById: string | null;
        reviewedAt: Date | null;
        pendingCorrectionNote: string | null;
        deletedAt: Date | null;
    }>;
    updateProfile(user: AuthenticatedUser, dto: UpdateDonorProfileDto): Promise<{
        id: string;
        createdAt: Date;
        phoneE164: string;
        displayName: string;
        updatedAt: Date;
        upazilaId: string;
        divisionId: string;
        districtId: string;
        bloodGroupId: string;
        unionId: string | null;
        rejectionReason: string | null;
        approvalStatus: import(".prisma/client").$Enums.DonorApprovalStatus;
        isDeleted: boolean;
        availabilityStatus: import(".prisma/client").$Enums.DonorAvailabilityStatus;
        userId: string;
        fullName: string;
        whatsappE164: string | null;
        dateOfBirth: Date;
        gender: import(".prisma/client").$Enums.Gender | null;
        localArea: string | null;
        addressLine: string;
        lastDonationDate: Date | null;
        totalDonationsCount: number;
        reviewedById: string | null;
        reviewedAt: Date | null;
        pendingCorrectionNote: string | null;
        deletedAt: Date | null;
    }>;
    updateAvailability(user: AuthenticatedUser, dto: UpdateDonorAvailabilityDto): Promise<{
        id: string;
        availabilityStatus: import(".prisma/client").$Enums.DonorAvailabilityStatus;
    }>;
    getDonationHistory(user: AuthenticatedUser, query: PaginationQueryDto): Promise<{
        items: ({
            bloodGroup: {
                code: string;
                nameEn: string;
                nameBn: string;
            };
            bloodRequest: {
                hospitalName: string;
                requestNumber: string;
            } | null;
            locationUpazila: {
                nameEn: string;
                nameBn: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            bloodGroupId: string;
            hospitalName: string | null;
            bloodRequestId: string | null;
            verified: boolean;
            units: number;
            donorId: string;
            locationUpazilaId: string | null;
            donationDate: Date;
            notes: string | null;
            recordedById: string | null;
        })[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    getNotifications(user: AuthenticatedUser, query: PaginationQueryDto): Promise<{
        items: {
            id: string;
            createdAt: Date;
            titleBn: string;
            titleEn: string;
            status: import(".prisma/client").$Enums.NotificationStatus;
            channel: import(".prisma/client").$Enums.NotificationChannel;
            templateKey: string;
            locale: string;
            messageBn: string;
            messageEn: string;
            readAt: Date | null;
        }[];
        meta: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
            hasNext: boolean;
            hasPrev: boolean;
        };
    }>;
    markNotificationRead(user: AuthenticatedUser, id: string): Promise<import(".prisma/client").Prisma.BatchPayload>;
    updateConsents(user: AuthenticatedUser, dto: UpdateDonorConsentDto, req: Request): Promise<{
        id: string;
        ipAddress: string | null;
        createdAt: Date;
        updatedAt: Date;
        donorId: string;
        isCurrent: boolean;
        allowEmergencyNotifications: boolean;
        sharePhonePublicly: boolean;
        shareWhatsappPublicly: boolean;
        acceptedTerms: boolean;
        consentVersion: string;
        grantedAt: Date;
        withdrawnAt: Date | null;
    }>;
    requestDeletion(user: AuthenticatedUser): Promise<{
        deleted: boolean;
        message: string;
    }>;
}
