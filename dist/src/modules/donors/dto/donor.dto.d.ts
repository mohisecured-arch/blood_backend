import { DonorAvailabilityStatus, Gender } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/utils/pagination.dto';
export declare class SearchDonorsQueryDto extends PaginationQueryDto {
    bloodGroupId?: string;
    bloodGroupCode?: string;
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    unionId?: string;
    availabilityStatus?: DonorAvailabilityStatus;
    preferredUpazilaId?: string;
}
export declare class RegisterDonorDto {
    fullName: string;
    displayName?: string;
    phone: string;
    whatsappNumber?: string;
    bloodGroupId: string;
    dateOfBirth: string;
    gender?: Gender;
    divisionId: string;
    districtId: string;
    upazilaId: string;
    unionId?: string;
    localArea?: string;
    addressLine: string;
    lastDonationDate?: string;
    availabilityStatus?: DonorAvailabilityStatus;
    sharePhonePublicly: boolean;
    shareWhatsappPublicly: boolean;
    allowEmergencyNotifications?: boolean;
    acceptedTerms: boolean;
}
export declare class UpdateDonorProfileDto {
    fullName?: string;
    displayName?: string;
    whatsappNumber?: string;
    bloodGroupId?: string;
    gender?: Gender;
    divisionId?: string;
    districtId?: string;
    upazilaId?: string;
    unionId?: string;
    localArea?: string;
    addressLine?: string;
    lastDonationDate?: string;
    correctionNote?: string;
}
export declare class UpdateDonorAvailabilityDto {
    availabilityStatus: DonorAvailabilityStatus;
    reason?: string;
}
export declare class UpdateDonorConsentDto {
    sharePhonePublicly: boolean;
    shareWhatsappPublicly: boolean;
    allowEmergencyNotifications: boolean;
}
