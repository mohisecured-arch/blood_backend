import { Request } from 'express';
import { DonorsService } from './donors.service';
import { RegisterDonorDto, SearchDonorsQueryDto } from './dto/donor.dto';
export declare class DonorsController {
    private readonly donorsService;
    constructor(donorsService: DonorsService);
    search(query: SearchDonorsQueryDto): Promise<{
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
    findOne(id: string): Promise<{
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
    register(dto: RegisterDonorDto, req: Request): Promise<{
        id: string;
        displayName: string;
        approvalStatus: import(".prisma/client").$Enums.DonorApprovalStatus;
        message: string;
    }>;
}
