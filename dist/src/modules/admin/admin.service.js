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
exports.AdminService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
const notifications_service_1 = require("../notifications/notifications.service");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
let AdminService = class AdminService {
    prisma;
    auditService;
    notificationsService;
    constructor(prisma, auditService, notificationsService) {
        this.prisma = prisma;
        this.auditService = auditService;
        this.notificationsService = notificationsService;
    }
    async listDonors(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 15;
        const where = { isDeleted: false };
        if (query.approvalStatus)
            where.approvalStatus = query.approvalStatus;
        if (query.bloodGroupId)
            where.bloodGroupId = query.bloodGroupId;
        if (query.districtId)
            where.districtId = query.districtId;
        if (query.upazilaId)
            where.upazilaId = query.upazilaId;
        if (query.search?.trim()) {
            const q = query.search.trim();
            where.OR = [
                { fullName: { contains: q, mode: 'insensitive' } },
                { displayName: { contains: q, mode: 'insensitive' } },
                { phoneE164: { contains: q } },
                { localArea: { contains: q, mode: 'insensitive' } },
            ];
        }
        const skip = (page - 1) * limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.donor.findMany({
                where,
                orderBy: [{ createdAt: 'desc' }],
                skip,
                take: limit,
                include: {
                    bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
                    division: { select: { id: true, nameEn: true, nameBn: true } },
                    district: { select: { id: true, nameEn: true, nameBn: true } },
                    upazila: { select: { id: true, nameEn: true, nameBn: true } },
                    union: { select: { id: true, nameEn: true, nameBn: true } },
                    consents: { where: { isCurrent: true }, take: 1 },
                },
            }),
            this.prisma.donor.count({ where }),
        ]);
        return {
            items,
            meta: (0, pagination_dto_1.buildPaginationMeta)(page, limit, total),
        };
    }
    async getDonorDetails(id) {
        const donor = await this.prisma.donor.findUnique({
            where: { id },
            include: {
                bloodGroup: true,
                division: true,
                district: true,
                upazila: true,
                union: true,
                consents: { orderBy: { createdAt: 'desc' } },
                statusHistory: {
                    orderBy: { createdAt: 'desc' },
                    include: {
                        actorUser: { select: { id: true, displayName: true, email: true } },
                    },
                },
                donations: {
                    orderBy: { donationDate: 'desc' },
                    take: 20,
                },
            },
        });
        if (!donor) {
            throw new common_1.NotFoundException('Donor not found');
        }
        return donor;
    }
    async transitionDonorStatus(params) {
        const donor = await this.prisma.donor.findUnique({
            where: { id: params.donorId },
        });
        if (!donor || donor.isDeleted) {
            throw new common_1.NotFoundException('Donor not found');
        }
        if (params.newStatus === client_1.DonorApprovalStatus.REJECTED &&
            !params.reason?.trim()) {
            throw new common_1.BadRequestException('A rejection reason is required');
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.donor.update({
                where: { id: donor.id },
                data: {
                    approvalStatus: params.newStatus,
                    reviewedById: params.actorUserId,
                    reviewedAt: new Date(),
                    rejectionReason: params.newStatus === client_1.DonorApprovalStatus.REJECTED ||
                        params.newStatus === client_1.DonorApprovalStatus.SUSPENDED
                        ? params.reason?.trim() ?? null
                        : null,
                    pendingCorrectionNote: params.newStatus === client_1.DonorApprovalStatus.APPROVED
                        ? null
                        : donor.pendingCorrectionNote,
                },
            });
            await tx.donorStatusHistory.create({
                data: {
                    donorId: donor.id,
                    actorUserId: params.actorUserId,
                    previousApprovalStatus: donor.approvalStatus,
                    newApprovalStatus: params.newStatus,
                    reason: params.reason?.trim() || `Admin marked ${params.newStatus}`,
                },
            });
            await this.auditService.log({
                actorUserId: params.actorUserId,
                actorRole: params.actorRole,
                action: `DONOR_${params.newStatus}`,
                entityType: 'Donor',
                entityId: donor.id,
                previousData: { approvalStatus: donor.approvalStatus },
                newData: { approvalStatus: params.newStatus, reason: params.reason },
            }, tx);
            return saved;
        });
        const templateMap = {
            [client_1.DonorApprovalStatus.APPROVED]: 'DONOR_APPROVED',
            [client_1.DonorApprovalStatus.REJECTED]: 'DONOR_REJECTED',
            [client_1.DonorApprovalStatus.SUSPENDED]: 'DONOR_SUSPENDED',
            [client_1.DonorApprovalStatus.PENDING]: null,
        };
        const templateKey = templateMap[params.newStatus];
        if (templateKey) {
            await this.notificationsService.enqueueNotification({
                recipientUserId: donor.userId,
                recipientDonorId: donor.id,
                channel: client_1.NotificationChannel.IN_APP,
                templateKey,
                vars: {
                    name: donor.displayName,
                    reason: params.reason ?? '',
                },
            });
        }
        return updated;
    }
    async listBloodRequests(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 15;
        const where = {};
        if (query.status)
            where.status = query.status;
        if (query.bloodGroupId)
            where.bloodGroupId = query.bloodGroupId;
        if (query.search?.trim()) {
            const q = query.search.trim();
            where.OR = [
                { requestNumber: { contains: q, mode: 'insensitive' } },
                { patientName: { contains: q, mode: 'insensitive' } },
                { hospitalName: { contains: q, mode: 'insensitive' } },
                { contactPhoneE164: { contains: q } },
            ];
        }
        const skip = (page - 1) * limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.bloodRequest.findMany({
                where,
                orderBy: [{ createdAt: 'desc' }],
                skip,
                take: limit,
                include: {
                    bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
                    division: { select: { id: true, nameEn: true, nameBn: true } },
                    district: { select: { id: true, nameEn: true, nameBn: true } },
                    upazila: { select: { id: true, nameEn: true, nameBn: true } },
                },
            }),
            this.prisma.bloodRequest.count({ where }),
        ]);
        return {
            items,
            meta: (0, pagination_dto_1.buildPaginationMeta)(page, limit, total),
        };
    }
    async getBloodRequestDetails(id) {
        const req = await this.prisma.bloodRequest.findUnique({
            where: { id },
            include: {
                bloodGroup: true,
                division: true,
                district: true,
                upazila: true,
                union: true,
                statusHistory: {
                    orderBy: { createdAt: 'desc' },
                    include: {
                        actorUser: { select: { id: true, displayName: true, email: true } },
                    },
                },
            },
        });
        if (!req) {
            throw new common_1.NotFoundException('Blood request not found');
        }
        return req;
    }
    async transitionBloodRequestStatus(params) {
        const req = await this.prisma.bloodRequest.findUnique({
            where: { id: params.requestId },
            include: {
                bloodGroup: true,
                upazila: true,
                district: true,
            },
        });
        if (!req) {
            throw new common_1.NotFoundException('Blood request not found');
        }
        if (params.newStatus === client_1.BloodRequestStatus.PUBLISHED &&
            !req.publicationConsent) {
            throw new common_1.BadRequestException('Cannot publish a blood request without patient/attendant publication consent');
        }
        if (params.newStatus === client_1.BloodRequestStatus.REJECTED &&
            !params.reason?.trim()) {
            throw new common_1.BadRequestException('A rejection reason is required');
        }
        const now = new Date();
        const updated = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.bloodRequest.update({
                where: { id: req.id },
                data: {
                    status: params.newStatus,
                    verifiedById: params.newStatus === client_1.BloodRequestStatus.VERIFIED ||
                        params.newStatus === client_1.BloodRequestStatus.PUBLISHED
                        ? params.actorUserId
                        : req.verifiedById,
                    verifiedAt: params.newStatus === client_1.BloodRequestStatus.VERIFIED ||
                        (params.newStatus === client_1.BloodRequestStatus.PUBLISHED && !req.verifiedAt)
                        ? now
                        : req.verifiedAt,
                    publishedAt: params.newStatus === client_1.BloodRequestStatus.PUBLISHED
                        ? now
                        : req.publishedAt,
                    fulfilledAt: params.newStatus === client_1.BloodRequestStatus.FULFILLED
                        ? now
                        : req.fulfilledAt,
                    rejectionReason: params.newStatus === client_1.BloodRequestStatus.REJECTED
                        ? params.reason?.trim() ?? null
                        : req.rejectionReason,
                },
            });
            await tx.bloodRequestStatusHistory.create({
                data: {
                    bloodRequestId: req.id,
                    actorUserId: params.actorUserId,
                    previousStatus: req.status,
                    newStatus: params.newStatus,
                    reason: params.reason?.trim() || `Admin transitioned status to ${params.newStatus}`,
                },
            });
            await this.auditService.log({
                actorUserId: params.actorUserId,
                actorRole: params.actorRole,
                action: `BLOOD_REQUEST_${params.newStatus}`,
                entityType: 'BloodRequest',
                entityId: req.id,
                previousData: { status: req.status },
                newData: {
                    requestNumber: req.requestNumber,
                    status: params.newStatus,
                    reason: params.reason,
                },
            }, tx);
            return saved;
        });
        if (params.newStatus === client_1.BloodRequestStatus.PUBLISHED) {
            const matchingDonors = await this.prisma.donor.findMany({
                where: {
                    bloodGroupId: req.bloodGroupId,
                    districtId: req.districtId,
                    approvalStatus: client_1.DonorApprovalStatus.APPROVED,
                    availabilityStatus: 'AVAILABLE',
                    isDeleted: false,
                    consents: {
                        some: {
                            isCurrent: true,
                            allowEmergencyNotifications: true,
                        },
                    },
                },
                take: 25,
                select: { id: true, userId: true },
            });
            await Promise.all(matchingDonors.map((d) => this.notificationsService.enqueueNotification({
                recipientUserId: d.userId,
                recipientDonorId: d.id,
                channel: client_1.NotificationChannel.IN_APP,
                templateKey: 'URGENT_BLOOD_MATCH',
                vars: {
                    bloodGroup: req.bloodGroup.code,
                    location: `${req.upazila.nameBn}, ${req.district.nameBn}`,
                    hospital: req.hospitalName,
                    requestNumber: req.requestNumber,
                },
            })));
        }
        return updated;
    }
};
exports.AdminService = AdminService;
exports.AdminService = AdminService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService,
        notifications_service_1.NotificationsService])
], AdminService);
//# sourceMappingURL=admin.service.js.map