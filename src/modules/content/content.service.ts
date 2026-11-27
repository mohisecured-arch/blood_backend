import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getContentByKey(key: string) {
    const item = await this.prisma.websiteContent.findFirst({
      where: { key, isPublished: true },
    });
    if (!item) {
      throw new NotFoundException(`Content '${key}' not found`);
    }
    return item;
  }

  async listAllContents() {
    return this.prisma.websiteContent.findMany({ orderBy: { key: 'asc' } });
  }

  async upsertContent(
    key: string,
    input: {
      titleBn: string;
      titleEn: string;
      bodyBn: string;
      bodyEn: string;
      metadataJson?: Prisma.InputJsonValue;
      isPublished?: boolean;
    },
    actorUserId: string,
  ) {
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

  async createFaq(
    input: {
      questionBn: string;
      questionEn: string;
      answerBn: string;
      answerEn: string;
      category?: string;
      sortOrder?: number;
      isPublished?: boolean;
    },
    actorUserId: string,
  ) {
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

  async updateFaq(
    id: string,
    input: Partial<{
      questionBn: string;
      questionEn: string;
      answerBn: string;
      answerEn: string;
      category: string;
      sortOrder: number;
      isPublished: boolean;
    }>,
    actorUserId: string,
  ) {
    const existing = await this.prisma.faq.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('FAQ not found');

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

  async deleteFaq(id: string, actorUserId: string) {
    const existing = await this.prisma.faq.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('FAQ not found');
    await this.prisma.faq.delete({ where: { id } });
    await this.auditService.log({
      actorUserId,
      action: 'FAQ_DELETED',
      entityType: 'Faq',
      entityId: id,
    });
    return { deleted: true };
  }
}
