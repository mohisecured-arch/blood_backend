"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
let ReportsService = class ReportsService {
    prisma;
    auditService;
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    async getPublicStatistics() {
        const now = new Date();
        const [approvedDonors, availableDonors, totalDonations, activeRequests, fulfilledRequests, coveredDistrictGroups, coveredUpazilaGroups,] = await Promise.all([
            this.prisma.donor.count({
                where: { approvalStatus: client_1.DonorApprovalStatus.APPROVED, isDeleted: false },
            }),
            this.prisma.donor.count({
                where: {
                    approvalStatus: client_1.DonorApprovalStatus.APPROVED,
                    availabilityStatus: client_1.DonorAvailabilityStatus.AVAILABLE,
                    isDeleted: false,
                },
            }),
            this.prisma.donation.count({ where: { verified: true } }),
            this.prisma.bloodRequest.count({
                where: {
                    status: {
                        in: [client_1.BloodRequestStatus.PUBLISHED, client_1.BloodRequestStatus.DONOR_CONTACTED],
                    },
                    publicationConsent: true,
                    expiresAt: { gt: now },
                },
            }),
            this.prisma.bloodRequest.count({
                where: { status: client_1.BloodRequestStatus.FULFILLED },
            }),
            this.prisma.donor.groupBy({
                by: ['districtId'],
                where: { approvalStatus: client_1.DonorApprovalStatus.APPROVED, isDeleted: false },
            }),
            this.prisma.donor.groupBy({
                by: ['upazilaId'],
                where: { approvalStatus: client_1.DonorApprovalStatus.APPROVED, isDeleted: false },
            }),
        ]);
        return {
            approvedDonors,
            availableDonors,
            totalDonations,
            activeRequests,
            fulfilledRequests,
            coveredDistricts: coveredDistrictGroups.length,
            coveredUpazilas: coveredUpazilaGroups.length,
            isDemoEnvironment: process.env.NODE_ENV !== 'production' &&
                process.env.SEED_DEMO_DATA === 'true',
            computedAt: now.toISOString(),
        };
    }
    async getAdminDashboardSummary() {
        const now = new Date();
        const [totalDonors, pendingDonors, approvedDonors, availableDonors, suspendedDonors, pendingRequests, publishedRequests, fulfilledRequests, totalDonations, recentAuditLogs,] = await Promise.all([
            this.prisma.donor.count({ where: { isDeleted: false } }),
            this.prisma.donor.count({
                where: { approvalStatus: client_1.DonorApprovalStatus.PENDING, isDeleted: false },
            }),
            this.prisma.donor.count({
                where: { approvalStatus: client_1.DonorApprovalStatus.APPROVED, isDeleted: false },
            }),
            this.prisma.donor.count({
                where: {
                    approvalStatus: client_1.DonorApprovalStatus.APPROVED,
                    availabilityStatus: client_1.DonorAvailabilityStatus.AVAILABLE,
                    isDeleted: false,
                },
            }),
            this.prisma.donor.count({
                where: { approvalStatus: client_1.DonorApprovalStatus.SUSPENDED, isDeleted: false },
            }),
            this.prisma.bloodRequest.count({
                where: { status: client_1.BloodRequestStatus.PENDING },
            }),
            this.prisma.bloodRequest.count({
                where: {
                    status: {
                        in: [client_1.BloodRequestStatus.PUBLISHED, client_1.BloodRequestStatus.DONOR_CONTACTED],
                    },
                    expiresAt: { gt: now },
                },
            }),
            this.prisma.bloodRequest.count({
                where: { status: client_1.BloodRequestStatus.FULFILLED },
            }),
            this.prisma.donation.count(),
            this.prisma.auditLog.findMany({
                orderBy: { createdAt: 'desc' },
                take: 10,
                include: {
                    actorUser: { select: { id: true, displayName: true, email: true } },
                },
            }),
        ]);
        return {
            donors: {
                total: totalDonors,
                pending: pendingDonors,
                approved: approvedDonors,
                available: availableDonors,
                suspended: suspendedDonors,
            },
            requests: {
                pending: pendingRequests,
                activePublished: publishedRequests,
                fulfilled: fulfilledRequests,
            },
            donations: {
                total: totalDonations,
            },
            recentAuditLogs,
        };
    }
    async getDonorReport() {
        const [byBloodGroup, byApprovalStatus, byAvailability] = await Promise.all([
            this.prisma.donor.groupBy({
                by: ['bloodGroupId'],
                where: { isDeleted: false },
                _count: { _all: true },
            }),
            this.prisma.donor.groupBy({
                by: ['approvalStatus'],
                where: { isDeleted: false },
                _count: { _all: true },
            }),
            this.prisma.donor.groupBy({
                by: ['availabilityStatus'],
                where: { isDeleted: false, approvalStatus: client_1.DonorApprovalStatus.APPROVED },
                _count: { _all: true },
            }),
        ]);
        const bloodGroups = await this.prisma.bloodGroup.findMany({
            orderBy: { sortOrder: 'asc' },
        });
        const bgMap = new Map(bloodGroups.map((b) => [b.id, b]));
        return {
            byBloodGroup: byBloodGroup.map((row) => ({
                bloodGroup: bgMap.get(row.bloodGroupId) ?? null,
                count: row._count._all,
            })),
            byApprovalStatus: byApprovalStatus.map((row) => ({
                status: row.approvalStatus,
                count: row._count._all,
            })),
            byAvailability: byAvailability.map((row) => ({
                status: row.availabilityStatus,
                count: row._count._all,
            })),
        };
    }
    async getRequestReport() {
        const [byStatus, byUrgency] = await Promise.all([
            this.prisma.bloodRequest.groupBy({
                by: ['status'],
                _count: { _all: true },
            }),
            this.prisma.bloodRequest.groupBy({
                by: ['urgencyLevel'],
                _count: { _all: true },
            }),
        ]);
        return {
            byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all })),
            byUrgency: byUrgency.map((r) => ({
                urgencyLevel: r.urgencyLevel,
                count: r._count._all,
            })),
        };
    }
    async getSystemSettings(publicOnly = false) {
        return this.prisma.systemSetting.findMany({
            where: publicOnly ? { isPublic: true } : undefined,
            orderBy: { key: 'asc' },
        });
    }
    async updateSystemSetting(key, valueJson, actorUserId) {
        const existing = await this.prisma.systemSetting.findUnique({ where: { key } });
        if (!existing) {
            throw new common_1.NotFoundException(`Setting '${key}' not found`);
        }
        const updated = await this.prisma.systemSetting.update({
            where: { key },
            data: { valueJson, updatedById: actorUserId },
        });
        await this.auditService.log({
            actorUserId,
            action: 'SYSTEM_SETTING_UPDATED',
            entityType: 'SystemSetting',
            entityId: updated.id,
            previousData: existing.valueJson,
            newData: valueJson,
        });
        return updated;
    }
};
exports.ReportsService = ReportsService;
exports.ReportsService = ReportsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], ReportsService);
//# sourceMappingURL=reports.service.js.map