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
exports.DonationsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
const notifications_service_1 = require("../notifications/notifications.service");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
let DonationsService = class DonationsService {
    prisma;
    auditService;
    notificationsService;
    constructor(prisma, auditService, notificationsService) {
        this.prisma = prisma;
        this.auditService = auditService;
        this.notificationsService = notificationsService;
    }
    async listDonations(params) {
        const where = {};
        if (params.donorId)
            where.donorId = params.donorId;
        if (params.bloodGroupId)
            where.bloodGroupId = params.bloodGroupId;
        const skip = (params.page - 1) * params.limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.donation.findMany({
                where,
                orderBy: { donationDate: 'desc' },
                skip,
                take: params.limit,
                include: {
                    donor: { select: { id: true, fullName: true, displayName: true } },
                    bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
                    locationUpazila: { select: { id: true, nameEn: true, nameBn: true } },
                    bloodRequest: { select: { id: true, requestNumber: true, hospitalName: true } },
                },
            }),
            this.prisma.donation.count({ where }),
        ]);
        return {
            items,
            meta: (0, pagination_dto_1.buildPaginationMeta)(params.page, params.limit, total),
        };
    }
    async recordDonation(input, actorUserId) {
        const donor = await this.prisma.donor.findUnique({
            where: { id: input.donorId },
        });
        if (!donor || donor.isDeleted) {
            throw new common_1.NotFoundException('Donor not found');
        }
        const donationDate = new Date(input.donationDate);
        if (Number.isNaN(donationDate.getTime()) || donationDate > new Date()) {
            throw new common_1.BadRequestException('Invalid donation date');
        }
        const units = input.units ?? 1;
        const donation = await this.prisma.$transaction(async (tx) => {
            if (input.bloodRequestId) {
                const req = await tx.bloodRequest.findUnique({
                    where: { id: input.bloodRequestId },
                });
                if (!req) {
                    throw new common_1.NotFoundException('Linked blood request not found');
                }
                if (input.markRequestFulfilled && req.status !== client_1.BloodRequestStatus.FULFILLED) {
                    await tx.bloodRequest.update({
                        where: { id: req.id },
                        data: {
                            status: client_1.BloodRequestStatus.FULFILLED,
                            fulfilledAt: new Date(),
                        },
                    });
                    await tx.bloodRequestStatusHistory.create({
                        data: {
                            bloodRequestId: req.id,
                            actorUserId,
                            previousStatus: req.status,
                            newStatus: client_1.BloodRequestStatus.FULFILLED,
                            reason: 'Fulfilled upon recording donation',
                        },
                    });
                }
            }
            const created = await tx.donation.create({
                data: {
                    donorId: donor.id,
                    bloodRequestId: input.bloodRequestId ?? null,
                    bloodGroupId: donor.bloodGroupId,
                    locationUpazilaId: input.locationUpazilaId ?? donor.upazilaId,
                    hospitalName: input.hospitalName?.trim() || null,
                    donationDate,
                    units,
                    notes: input.notes?.trim() || null,
                    recordedById: actorUserId,
                    verified: true,
                },
            });
            const shouldUpdateLastDate = !donor.lastDonationDate || donationDate > donor.lastDonationDate;
            await tx.donor.update({
                where: { id: donor.id },
                data: {
                    totalDonationsCount: { increment: 1 },
                    lastDonationDate: shouldUpdateLastDate
                        ? donationDate
                        : donor.lastDonationDate,
                },
            });
            await this.auditService.log({
                actorUserId,
                action: 'DONATION_RECORDED',
                entityType: 'Donation',
                entityId: created.id,
                newData: {
                    donorId: donor.id,
                    bloodRequestId: input.bloodRequestId ?? null,
                    units,
                },
            }, tx);
            return created;
        });
        await this.notificationsService.enqueueNotification({
            recipientUserId: donor.userId,
            recipientDonorId: donor.id,
            channel: client_1.NotificationChannel.IN_APP,
            templateKey: 'DONATION_RECORDED',
            vars: { units },
        });
        return donation;
    }
};
exports.DonationsService = DonationsService;
exports.DonationsService = DonationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService,
        notifications_service_1.NotificationsService])
], DonationsService);
//# sourceMappingURL=donations.service.js.map