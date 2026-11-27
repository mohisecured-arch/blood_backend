import { RoleName } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
export declare class UsersService {
    private readonly prisma;
    private readonly auditService;
    constructor(prisma: PrismaService, auditService: AuditService);
    listAdminUsers(page: number, limit: number): Promise<{
        items: {
            roles: import(".prisma/client").$Enums.RoleName[];
            userRoles: undefined;
            id: string;
            createdAt: Date;
            email: string | null;
            displayName: string;
            preferredLocale: string;
            isActive: boolean;
            isLocked: boolean;
            lastLoginAt: Date | null;
        }[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    createAdminUser(input: {
        email: string;
        password: string;
        displayName: string;
        role: RoleName;
    }, actorUserId: string): Promise<{
        id: string;
        email: string | null;
        displayName: string;
        roles: ("SUPER_ADMIN" | "ADMIN")[];
        isActive: boolean;
    }>;
    updateAdminStatus(targetUserId: string, isActive: boolean, actorUserId: string): Promise<{
        id: string;
        email: string | null;
        displayName: string;
        isActive: boolean;
        isLocked: boolean;
    }>;
}
