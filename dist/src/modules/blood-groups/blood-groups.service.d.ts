import { PrismaService } from '../../prisma/prisma.service';
export declare class BloodGroupsService {
    private readonly prisma;
    private cachedGroups;
    private cacheExpiresAt;
    constructor(prisma: PrismaService);
    findAllActive(): Promise<{
        id: string;
        code: string;
        nameEn: string;
        nameBn: string;
        rhFactor: string;
        sortOrder: number;
    }[]>;
}
