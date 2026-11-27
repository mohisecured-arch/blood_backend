import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LocationsService } from '../locations/locations.service';
import { CreateBloodRequestDto, UrgentBloodRequestsQueryDto } from './dto/blood-request.dto';
export declare class BloodRequestsService {
    private readonly prisma;
    private readonly locationsService;
    private readonly auditService;
    private readonly logger;
    constructor(prisma: PrismaService, locationsService: LocationsService, auditService: AuditService);
    private generateRequestNumber;
    createRequest(dto: CreateBloodRequestDto, meta: {
        ipAddress?: string;
        userAgent?: string;
        correlationId?: string;
    }): Promise<{
        id: string;
        requestNumber: string;
        status: import(".prisma/client").$Enums.BloodRequestStatus;
        expiresAt: Date;
        message: string;
    }>;
    private mapPublicRequest;
    listUrgentPublicRequests(query: UrgentBloodRequestsQueryDto): Promise<{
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
    getPublicRequestById(id: string): Promise<{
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
    expireStaleRequests(): Promise<number>;
}
