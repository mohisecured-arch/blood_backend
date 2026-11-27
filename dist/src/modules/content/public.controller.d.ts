import { BloodGroupsService } from '../blood-groups/blood-groups.service';
import { BloodRequestsService } from '../blood-requests/blood-requests.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { LocationsService } from '../locations/locations.service';
import { ReportsService } from '../reports/reports.service';
import { ContentService } from './content.service';
export declare class PublicController {
    private readonly reportsService;
    private readonly bloodGroupsService;
    private readonly locationsService;
    private readonly bloodRequestsService;
    private readonly campaignsService;
    private readonly contentService;
    constructor(reportsService: ReportsService, bloodGroupsService: BloodGroupsService, locationsService: LocationsService, bloodRequestsService: BloodRequestsService, campaignsService: CampaignsService, contentService: ContentService);
    getStatistics(): Promise<{
        approvedDonors: number;
        availableDonors: number;
        totalDonations: number;
        activeRequests: number;
        fulfilledRequests: number;
        coveredDistricts: number;
        coveredUpazilas: number;
        isDemoEnvironment: boolean;
        computedAt: string;
    }>;
    getHomeData(): Promise<{
        statistics: {
            approvedDonors: number;
            availableDonors: number;
            totalDonations: number;
            activeRequests: number;
            fulfilledRequests: number;
            coveredDistricts: number;
            coveredUpazilas: number;
            isDemoEnvironment: boolean;
            computedAt: string;
        };
        bloodGroups: {
            id: string;
            code: string;
            nameEn: string;
            nameBn: string;
            rhFactor: string;
            sortOrder: number;
        }[];
        defaultLocation: {
            division: {
                code: string;
                id: string;
                nameEn: string;
                nameBn: string;
            } | null;
            district: {
                code: string;
                id: string;
                parentId: string | null;
                nameEn: string;
                nameBn: string;
            } | null;
            upazila: {
                code: string;
                id: string;
                parentId: string | null;
                nameEn: string;
                nameBn: string;
            } | null;
        };
        urgentRequests: {
            id: string;
            requestNumber: string;
            patientName: string;
            contactPersonName: string;
            bloodGroup: {
                id: string;
                code: string;
                nameEn: string;
                nameBn: string;
            };
            unitsNeeded: number;
            hospitalName: string;
            addressDetails: string | null;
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
            };
            requiredAt: Date;
            expiresAt: Date;
            urgencyLevel: string;
            description: string | null;
            status: import(".prisma/client").$Enums.BloodRequestStatus;
            publishedAt: Date | null;
            contactPermissions: {
                allowContact: boolean;
            };
            contactActions: {
                phoneNumber: string | null;
                telUrl: string | null;
                whatsappUrl: string | null;
                prefilledMessageBn: string | null;
            };
        }[];
        campaigns: ({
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
        faqs: {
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
        }[];
        content: {
            about: {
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
            } | null;
            guide: {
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
            } | null;
            contact: {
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
            } | null;
        };
        settings: Record<string, unknown>;
    }>;
}
