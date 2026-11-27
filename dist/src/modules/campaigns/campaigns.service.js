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
exports.CampaignsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
let CampaignsService = class CampaignsService {
    prisma;
    auditService;
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    async listPublicCampaigns(page = 1, limit = 10) {
        const where = { isPublished: true };
        const skip = (page - 1) * limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.campaign.findMany({
                where,
                orderBy: [{ startsAt: 'desc' }],
                skip,
                take: limit,
                include: {
                    upazila: { select: { id: true, nameEn: true, nameBn: true } },
                },
            }),
            this.prisma.campaign.count({ where }),
        ]);
        return {
            items,
            meta: (0, pagination_dto_1.buildPaginationMeta)(page, limit, total),
        };
    }
    async listAdminCampaigns(page = 1, limit = 20) {
        const skip = (page - 1) * limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.campaign.findMany({
                orderBy: [{ createdAt: 'desc' }],
                skip,
                take: limit,
                include: {
                    upazila: { select: { id: true, nameEn: true, nameBn: true } },
                },
            }),
            this.prisma.campaign.count(),
        ]);
        return {
            items,
            meta: (0, pagination_dto_1.buildPaginationMeta)(page, limit, total),
        };
    }
    async createCampaign(input, actorUserId) {
        const created = await this.prisma.campaign.create({
            data: {
                slug: input.slug.trim().toLowerCase(),
                titleBn: input.titleBn.trim(),
                titleEn: input.titleEn.trim(),
                summaryBn: input.summaryBn.trim(),
                summaryEn: input.summaryEn.trim(),
                descriptionBn: input.descriptionBn.trim(),
                descriptionEn: input.descriptionEn.trim(),
                locationTextBn: input.locationTextBn.trim(),
                locationTextEn: input.locationTextEn.trim(),
                upazilaId: input.upazilaId ?? null,
                startsAt: new Date(input.startsAt),
                endsAt: new Date(input.endsAt),
                status: input.status ?? client_1.CampaignStatus.UPCOMING,
                isPublished: input.isPublished ?? false,
                imageUrl: input.imageUrl?.trim() || null,
                createdById: actorUserId,
            },
        });
        await this.auditService.log({
            actorUserId,
            action: 'CAMPAIGN_CREATED',
            entityType: 'Campaign',
            entityId: created.id,
            newData: { slug: created.slug, isPublished: created.isPublished },
        });
        return created;
    }
    async updateCampaign(id, input, actorUserId) {
        const existing = await this.prisma.campaign.findUnique({ where: { id } });
        if (!existing) {
            throw new common_1.NotFoundException('Campaign not found');
        }
        const updated = await this.prisma.campaign.update({
            where: { id },
            data: {
                titleBn: input.titleBn?.trim(),
                titleEn: input.titleEn?.trim(),
                summaryBn: input.summaryBn?.trim(),
                summaryEn: input.summaryEn?.trim(),
                descriptionBn: input.descriptionBn?.trim(),
                descriptionEn: input.descriptionEn?.trim(),
                locationTextBn: input.locationTextBn?.trim(),
                locationTextEn: input.locationTextEn?.trim(),
                upazilaId: input.upazilaId,
                startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
                endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
                status: input.status,
                isPublished: input.isPublished,
                imageUrl: input.imageUrl?.trim(),
            },
        });
        await this.auditService.log({
            actorUserId,
            action: 'CAMPAIGN_UPDATED',
            entityType: 'Campaign',
            entityId: id,
            newData: { isPublished: updated.isPublished, status: updated.status },
        });
        return updated;
    }
};
exports.CampaignsService = CampaignsService;
exports.CampaignsService = CampaignsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], CampaignsService);
//# sourceMappingURL=campaigns.service.js.map