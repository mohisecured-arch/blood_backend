import { LocationType } from '@prisma/client';
export declare class CreateLocationDto {
    parentId?: string;
    type: LocationType;
    code: string;
    slug: string;
    nameEn: string;
    nameBn: string;
    isDefaultSearch?: boolean;
    sortOrder?: number;
}
export declare class UpdateLocationDto {
    nameEn?: string;
    nameBn?: string;
    isActive?: boolean;
    isDefaultSearch?: boolean;
    sortOrder?: number;
}
