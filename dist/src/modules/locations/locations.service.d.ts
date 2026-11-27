import { LocationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateLocationDto, UpdateLocationDto } from './dto/location.dto';
import { AuditService } from '../audit/audit.service';
export interface LocationItem {
    id: string;
    parentId: string | null;
    type: LocationType;
    code: string;
    slug: string;
    nameEn: string;
    nameBn: string;
    isDefaultSearch: boolean;
    sortOrder: number;
}
export declare class LocationsService {
    private readonly prisma;
    private readonly auditService;
    private readonly cache;
    private readonly CACHE_TTL_MS;
    constructor(prisma: PrismaService, auditService: AuditService);
    private invalidateCache;
    private getCachedOrFetch;
    getDivisions(): Promise<LocationItem[]>;
    getDistricts(divisionId: string): Promise<LocationItem[]>;
    getUpazilas(districtId: string): Promise<LocationItem[]>;
    getUnions(upazilaId: string): Promise<LocationItem[]>;
    getDefaultSearchLocation(): Promise<{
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
    }>;
    validateLocationHierarchy(ids: {
        divisionId: string;
        districtId: string;
        upazilaId: string;
        unionId?: string | null;
    }): Promise<void>;
    adminList(params: {
        type?: LocationType;
        parentId?: string;
        search?: string;
        page: number;
        limit: number;
    }): Promise<{
        items: ({
            parent: {
                type: import(".prisma/client").$Enums.LocationType;
                id: string;
                nameEn: string;
                nameBn: string;
            } | null;
        } & {
            type: import(".prisma/client").$Enums.LocationType;
            code: string;
            id: string;
            createdAt: Date;
            isActive: boolean;
            updatedAt: Date;
            slug: string;
            parentId: string | null;
            nameEn: string;
            nameBn: string;
            isDefaultSearch: boolean;
            sortOrder: number;
        })[];
        meta: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
            hasNext: boolean;
            hasPrev: boolean;
        };
    }>;
    createLocation(dto: CreateLocationDto, actorUserId: string): Promise<{
        type: import(".prisma/client").$Enums.LocationType;
        code: string;
        id: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        slug: string;
        parentId: string | null;
        nameEn: string;
        nameBn: string;
        isDefaultSearch: boolean;
        sortOrder: number;
    }>;
    updateLocation(id: string, dto: UpdateLocationDto, actorUserId: string): Promise<{
        type: import(".prisma/client").$Enums.LocationType;
        code: string;
        id: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        slug: string;
        parentId: string | null;
        nameEn: string;
        nameBn: string;
        isDefaultSearch: boolean;
        sortOrder: number;
    }>;
}
