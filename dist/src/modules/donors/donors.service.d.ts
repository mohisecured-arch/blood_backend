import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RegisterDonorDto, SearchDonorsQueryDto, UpdateDonorAvailabilityDto, UpdateDonorConsentDto, UpdateDonorProfileDto } from './dto/donor.dto';
export declare class DonorsService {
    private readonly prisma;
    private readonly locationsService;
    private readonly auditService;
    private readonly notificationsService;
    constructor(prisma: PrismaService, locationsService: LocationsService, auditService: AuditService, notificationsService: NotificationsService);
    searchPublicDonors(query: SearchDonorsQueryDto): Promise<{
        items: {
            id: string;
            displayName: string;
            bloodGroup: {
                code: string;
                id: string;
                nameEn: string;
                nameBn: string;
            };
            availabilityStatus: import(".prisma/client").$Enums.DonorAvailabilityStatus;
            lastDonationDate: Date | null;
            totalDonationsCount: number;
            eligibility: {
                isEligibleByDate: boolean;
                nextEligibleDate: string | null;
            };
            location: {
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
                upazila: {
                    id: string;
                    nameEn: string;
                    nameBn: string;
                };
                union: {
                    id: string;
                    nameEn: string;
                    nameBn: string;
                } | null;
                localArea: string | null;
            };
            contactPermissions: {
                allowCall: boolean;
                allowWhatsApp: boolean;
            };
        }[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    getPublicDonorById(id: string): Promise<{
        id: string;
        displayName: string;
        bloodGroup: {
            code: string;
            id: string;
            nameEn: string;
            nameBn: string;
        };
        availabilityStatus: import(".prisma/client").$Enums.DonorAvailabilityStatus;
        lastDonationDate: Date | null;
        totalDonationsCount: number;
        eligibility: {
            isEligibleByDate: boolean;
            nextEligibleDate: string | null;
        };
        location: {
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
            upazila: {
                id: string;
                nameEn: string;
                nameBn: string;
            };
            union: {
                id: string;
                nameEn: string;
                nameBn: string;
            } | null;
            localArea: string | null;
        };
        contactPermissions: {
            allowCall: boolean;
            allowWhatsApp: boolean;
        };
        contactActions: {
            phoneNumber: string | null;
            telUrl: string | null;
            whatsappUrl: string | null;
            prefilledMessageBn: string | null;
        };
    }>;
    registerDonor(dto: RegisterDonorDto, meta: {
        ipAddress?: string;
        userAgent?: string;
        correlationId?: string;
    }): Promise<{
        id: string;
        displayName: string;
        approvalStatus: import(".prisma/client").$Enums.DonorApprovalStatus;
        message: string;
    }>;
    getOwnProfile(userId: string): Promise<{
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
    updateOwnProfile(userId: string, dto: UpdateDonorProfileDto): Promise<{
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
    updateOwnAvailability(userId: string, dto: UpdateDonorAvailabilityDto): Promise<{
        id: string;
        availabilityStatus: import(".prisma/client").$Enums.DonorAvailabilityStatus;
    }>;
    getOwnDonationHistory(userId: string, page: number, limit: number): Promise<{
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
    updateOwnConsents(userId: string, dto: UpdateDonorConsentDto, ipAddress?: string): Promise<{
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
    requestAccountDeletion(userId: string): Promise<{
        deleted: boolean;
        message: string;
    }>;
}
