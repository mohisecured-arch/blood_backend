import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildPaginationMeta } from '../../common/utils/pagination.dto';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'otp',
  'code',
  'codehash',
  'accesstoken',
  'refreshtoken',
  'token',
  'tokenhash',
  'phonee164',
  'whatsappe164',
  'contactphonee164',
  'contactwhatsappe164',
]);

function redactSensitiveData(input: unknown): Prisma.InputJsonValue | undefined {
  if (input === null || input === undefined) return undefined;
  if (typeof input !== 'object') return input as Prisma.InputJsonValue;
  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveData(item) ?? null);
  }
  const result: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      result[k] = '[REDACTED]';
    } else if (v !== undefined) {
      result[k] = (redactSensitiveData(v) ?? null) as Prisma.InputJsonValue | null;
    }
  }
  return result;
}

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

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(
    input: AuditLogInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    try {
      await client.auditLog.create({
        data: {
          actorUserId: input.actorUserId ?? null,
          actorRole: input.actorRole ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          previousData: redactSensitiveData(input.previousData),
          newData: redactSensitiveData(input.newData),
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent?.slice(0, 500) ?? null,
          correlationId: input.correlationId ?? null,
        },
      });
    } catch (err) {
      this.logger.error(
        `Failed to write audit log for ${input.action} on ${input.entityType}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async queryLogs(params: {
    page: number;
    limit: number;
    action?: string;
    entityType?: string;
    actorUserId?: string;
  }) {
    const where: Prisma.AuditLogWhereInput = {};
    if (params.action) {
      where.action = { contains: params.action, mode: 'insensitive' };
    }
    if (params.entityType) {
      where.entityType = params.entityType;
    }
    if (params.actorUserId) {
      where.actorUserId = params.actorUserId;
    }

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: params.limit,
        include: {
          actorUser: {
            select: {
              id: true,
              displayName: true,
              email: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(params.page, params.limit, total),
    };
  }
}
