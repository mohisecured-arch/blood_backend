import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
export declare class ReportsService {
    private readonly prisma;
    private readonly auditService;
    constructor(prisma: PrismaService, auditService: AuditService);
    getPublicStatistics(): Promise<{
        approvedDonors: number;
        availableDonors: number;
        totalDonations: number;
        activeRequests: number;
        fulfilledRequests: number;
        coveredDistricts: number;
        coveredUpazilas: number;
        isDemoEnvironment: boolean;
        computedAt: string;
    }>;
    getAdminDashboardSummary(): Promise<{
        donors: {
            total: number;
            pending: number;
            approved: number;
            available: number;
            suspended: number;
        };
        requests: {
            pending: number;
            activePublished: number;
            fulfilled: number;
        };
        donations: {
            total: number;
        };
        recentAuditLogs: ({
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
    }>;
    getDonorReport(): Promise<{
        byBloodGroup: {
            bloodGroup: {
                code: string;
                id: string;
                createdAt: Date;
                isActive: boolean;
                updatedAt: Date;
                nameEn: string;
                nameBn: string;
                sortOrder: number;
                rhFactor: string;
            } | null;
            count: number;
        }[];
        byApprovalStatus: {
            status: import(".prisma/client").$Enums.DonorApprovalStatus;
            count: number;
        }[];
        byAvailability: {
            status: import(".prisma/client").$Enums.DonorAvailabilityStatus;
            count: number;
        }[];
    }>;
    getRequestReport(): Promise<{
        byStatus: {
            status: import(".prisma/client").$Enums.BloodRequestStatus;
            count: number;
        }[];
        byUrgency: {
            urgencyLevel: import(".prisma/client").$Enums.UrgencyLevel;
            count: number;
        }[];
    }>;
    getSystemSettings(publicOnly?: boolean): Promise<{
        isPublic: boolean;
        description: string | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        key: string;
        valueJson: Prisma.JsonValue;
        updatedById: string | null;
    }[]>;
    updateSystemSetting(key: string, valueJson: Prisma.InputJsonValue, actorUserId: string): Promise<{
        isPublic: boolean;
        description: string | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        key: string;
        valueJson: Prisma.JsonValue;
        updatedById: string | null;
    }>;
}
