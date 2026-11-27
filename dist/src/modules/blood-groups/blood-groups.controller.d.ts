import { BloodGroupsService } from './blood-groups.service';
export declare class BloodGroupsController {
    private readonly bloodGroupsService;
    constructor(bloodGroupsService: BloodGroupsService);
    findAll(): Promise<{
        id: string;
        code: string;
        nameEn: string;
        nameBn: string;
        rhFactor: string;
        sortOrder: number;
    }[]>;
}
