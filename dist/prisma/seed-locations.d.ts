import { PrismaClient } from '@prisma/client';
export declare function seedLocations(prisma: PrismaClient): Promise<{
    divisions: number;
    districts: number;
    upazilas: number;
    unions: number;
    defaultUpazilaCode: string;
}>;
