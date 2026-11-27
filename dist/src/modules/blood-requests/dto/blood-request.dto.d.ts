import { UrgencyLevel } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/utils/pagination.dto';
export declare class CreateBloodRequestDto {
    patientName: string;
    contactPersonName: string;
    contactPhone: string;
    contactWhatsapp?: string;
    bloodGroupId: string;
    unitsNeeded: number;
    hospitalName: string;
    divisionId: string;
    districtId: string;
    upazilaId: string;
    unionId?: string;
    addressDetails?: string;
    requiredAt: string;
    urgencyLevel: UrgencyLevel;
    description?: string;
    publicationConsent: boolean;
    contactSharingConsent: boolean;
}
export declare class UrgentBloodRequestsQueryDto extends PaginationQueryDto {
    bloodGroupId?: string;
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    urgencyLevel?: UrgencyLevel;
}
