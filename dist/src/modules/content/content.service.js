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
exports.ContentService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
let ContentService = class ContentService {
    prisma;
    auditService;
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    async getContentByKey(key) {
        const item = await this.prisma.websiteContent.findFirst({
            where: { key, isPublished: true },
        });
        if (!item) {
            throw new common_1.NotFoundException(`Content '${key}' not found`);
        }
        return item;
    }
    async listAllContents() {
        return this.prisma.websiteContent.findMany({ orderBy: { key: 'asc' } });
    }
    async upsertContent(key, input, actorUserId) {
        const saved = await this.prisma.websiteContent.upsert({
            where: { key },
            update: {
                titleBn: input.titleBn.trim(),
                titleEn: input.titleEn.trim(),
                bodyBn: input.bodyBn.trim(),
                bodyEn: input.bodyEn.trim(),
                metadataJson: input.metadataJson,
                isPublished: input.isPublished ?? true,
                updatedById: actorUserId,
            },
            create: {
                key,
                titleBn: input.titleBn.trim(),
                titleEn: input.titleEn.trim(),
                bodyBn: input.bodyBn.trim(),
                bodyEn: input.bodyEn.trim(),
                metadataJson: input.metadataJson,
                isPublished: input.isPublished ?? true,
                updatedById: actorUserId,
            },
        });
        await this.auditService.log({
            actorUserId,
            action: 'WEBSITE_CONTENT_UPDATED',
            entityType: 'WebsiteContent',
            entityId: saved.id,
            newData: { key },
        });
        return saved;
    }
    async listFaqs(includeUnpublished = false) {
        return this.prisma.faq.findMany({
            where: includeUnpublished ? undefined : { isPublished: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        });
    }
    async createFaq(input, actorUserId) {
        const created = await this.prisma.faq.create({
            data: {
                questionBn: input.questionBn.trim(),
                questionEn: input.questionEn.trim(),
                answerBn: input.answerBn.trim(),
                answerEn: input.answerEn.trim(),
                category: input.category?.trim() || 'general',
                sortOrder: input.sortOrder ?? 0,
                isPublished: input.isPublished ?? true,
            },
        });
        await this.auditService.log({
            actorUserId,
            action: 'FAQ_CREATED',
            entityType: 'Faq',
            entityId: created.id,
        });
        return created;
    }
    async updateFaq(id, input, actorUserId) {
        const existing = await this.prisma.faq.findUnique({ where: { id } });
        if (!existing)
            throw new common_1.NotFoundException('FAQ not found');
        const updated = await this.prisma.faq.update({
            where: { id },
            data: {
                questionBn: input.questionBn?.trim(),
                questionEn: input.questionEn?.trim(),
                answerBn: input.answerBn?.trim(),
                answerEn: input.answerEn?.trim(),
                category: input.category?.trim(),
                sortOrder: input.sortOrder,
                isPublished: input.isPublished,
            },
        });
        await this.auditService.log({
            actorUserId,
            action: 'FAQ_UPDATED',
            entityType: 'Faq',
            entityId: id,
        });
        return updated;
    }
    async deleteFaq(id, actorUserId) {
        const existing = await this.prisma.faq.findUnique({ where: { id } });
        if (!existing)
            throw new common_1.NotFoundException('FAQ not found');
        await this.prisma.faq.delete({ where: { id } });
        await this.auditService.log({
            actorUserId,
            action: 'FAQ_DELETED',
            entityType: 'Faq',
            entityId: id,
        });
        return { deleted: true };
    }
};
exports.ContentService = ContentService;
exports.ContentService = ContentService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], ContentService);
//# sourceMappingURL=content.service.js.map