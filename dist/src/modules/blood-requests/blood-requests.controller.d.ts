import { Request } from 'express';
import { BloodRequestsService } from './blood-requests.service';
import { CreateBloodRequestDto, UrgentBloodRequestsQueryDto } from './dto/blood-request.dto';
export declare class BloodRequestsController {
    private readonly bloodRequestsService;
    constructor(bloodRequestsService: BloodRequestsService);
    create(dto: CreateBloodRequestDto, req: Request): Promise<{
        id: string;
        requestNumber: string;
        status: import(".prisma/client").$Enums.BloodRequestStatus;
        expiresAt: Date;
        message: string;
    }>;
    listUrgent(query: UrgentBloodRequestsQueryDto): Promise<{
        items: {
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
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    findOne(id: string): Promise<{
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
    }>;
}
