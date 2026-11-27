import { LocationsService } from './locations.service';
export declare class LocationsController {
    private readonly locationsService;
    constructor(locationsService: LocationsService);
    getDefault(): Promise<{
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
    getDivisions(): Promise<import("./locations.service").LocationItem[]>;
    getDistricts(divisionId: string): Promise<import("./locations.service").LocationItem[]>;
    getUpazilas(districtId: string): Promise<import("./locations.service").LocationItem[]>;
    getUnions(upazilaId: string): Promise<import("./locations.service").LocationItem[]>;
}
