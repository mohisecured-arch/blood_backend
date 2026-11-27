import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
export interface RecordDonationInput {
    donorId: string;
    bloodRequestId?: string;
    locationUpazilaId?: string;
    hospitalName?: string;
    donationDate: string;
    units?: number;
    notes?: string;
    markRequestFulfilled?: boolean;
}
export declare class DonationsService {
    private readonly prisma;
    private readonly auditService;
    private readonly notificationsService;
    constructor(prisma: PrismaService, auditService: AuditService, notificationsService: NotificationsService);
    listDonations(params: {
        page: number;
        limit: number;
        donorId?: string;
        bloodGroupId?: string;
    }): Promise<{
        items: ({
            bloodGroup: {
                code: string;
                id: string;
                nameEn: string;
                nameBn: string;
            };
            donor: {
                id: string;
                displayName: string;
                fullName: string;
            };
            bloodRequest: {
                id: string;
                hospitalName: string;
                requestNumber: string;
            } | null;
            locationUpazila: {
                id: string;
                nameEn: string;
                nameBn: string;
            } | null;
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            bloodGroupId: string;
            hospitalName: string | null;
            bloodRequestId: string | null;
            verified: boolean;
            units: number;
            donorId: string;
            locationUpazilaId: string | null;
            donationDate: Date;
            notes: string | null;
            recordedById: string | null;
        })[];
        meta: import("../../common/utils/pagination.dto").PaginationMeta;
    }>;
    recordDonation(input: RecordDonationInput, actorUserId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        bloodGroupId: string;
        hospitalName: string | null;
        bloodRequestId: string | null;
        verified: boolean;
        units: number;
        donorId: string;
        locationUpazilaId: string | null;
        donationDate: Date;
        notes: string | null;
        recordedById: string | null;
    }>;
}
