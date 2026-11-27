import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
export declare class ContentService {
    private readonly prisma;
    private readonly auditService;
    constructor(prisma: PrismaService, auditService: AuditService);
    getContentByKey(key: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        isPublished: boolean;
        key: string;
        updatedById: string | null;
        bodyBn: string;
        bodyEn: string;
        metadataJson: Prisma.JsonValue | null;
    }>;
    listAllContents(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        isPublished: boolean;
        key: string;
        updatedById: string | null;
        bodyBn: string;
        bodyEn: string;
        metadataJson: Prisma.JsonValue | null;
    }[]>;
    upsertContent(key: string, input: {
        titleBn: string;
        titleEn: string;
        bodyBn: string;
        bodyEn: string;
        metadataJson?: Prisma.InputJsonValue;
        isPublished?: boolean;
    }, actorUserId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        titleBn: string;
        titleEn: string;
        isPublished: boolean;
        key: string;
        updatedById: string | null;
        bodyBn: string;
        bodyEn: string;
        metadataJson: Prisma.JsonValue | null;
    }>;
    listFaqs(includeUnpublished?: boolean): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isPublished: boolean;
        sortOrder: number;
        questionBn: string;
        questionEn: string;
        answerBn: string;
        answerEn: string;
        category: string;
    }[]>;
    createFaq(input: {
        questionBn: string;
        questionEn: string;
        answerBn: string;
        answerEn: string;
        category?: string;
        sortOrder?: number;
        isPublished?: boolean;
    }, actorUserId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isPublished: boolean;
        sortOrder: number;
        questionBn: string;
        questionEn: string;
        answerBn: string;
        answerEn: string;
        category: string;
    }>;
    updateFaq(id: string, input: Partial<{
        questionBn: string;
        questionEn: string;
        answerBn: string;
        answerEn: string;
        category: string;
        sortOrder: number;
        isPublished: boolean;
    }>, actorUserId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isPublished: boolean;
        sortOrder: number;
        questionBn: string;
        questionEn: string;
        answerBn: string;
        answerEn: string;
        category: string;
    }>;
    deleteFaq(id: string, actorUserId: string): Promise<{
        deleted: boolean;
    }>;
}
