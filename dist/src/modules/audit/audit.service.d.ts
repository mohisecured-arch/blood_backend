import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
export interface AuditLogInput {
    actorUserId?: string | null;
    actorRole?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    previousData?: unknown;
    newData?: unknown;
    ipAddress?: string | null;
    userAgent?: string | null;
    correlationId?: string | null;
}
export declare class AuditService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    log(input: AuditLogInput, tx?: Prisma.TransactionClient): Promise<void>;
    queryLogs(params: {
        page: number;
        limit: number;
        action?: string;
        entityType?: string;
        actorUserId?: string;
    }): Promise<{
        items: ({
            actorUser: {
                id: string;
                email: string | null;
                displayName: string;
            } | null;
        } & {
            id: string;
            actorRole: string | null;
            action: string;
            entityType: string;
            entityId: string | null;
            previousData: Prisma.JsonValue | null;
            newData: Prisma.JsonValue | null;
            ipAddress: string | null;
            userAgent: string | null;
            correlationId: string | null;
            createdAt: Date;
            actorUserId: string | null;
        })[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
}
