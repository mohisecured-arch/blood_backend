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
var AuditService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma/prisma.service");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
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
function redactSensitiveData(input) {
    if (input === null || input === undefined)
        return undefined;
    if (typeof input !== 'object')
        return input;
    if (Array.isArray(input)) {
        return input.map((item) => redactSensitiveData(item) ?? null);
    }
    const result = {};
    for (const [k, v] of Object.entries(input)) {
        if (REDACTED_KEYS.has(k.toLowerCase())) {
            result[k] = '[REDACTED]';
        }
        else if (v !== undefined) {
            result[k] = (redactSensitiveData(v) ?? null);
        }
    }
    return result;
}
let AuditService = AuditService_1 = class AuditService {
    prisma;
    logger = new common_1.Logger(AuditService_1.name);
    constructor(prisma) {
        this.prisma = prisma;
    }
    async log(input, tx) {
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
        }
        catch (err) {
            this.logger.error(`Failed to write audit log for ${input.action} on ${input.entityType}: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    async queryLogs(params) {
        const where = {};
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
            meta: (0, pagination_dto_1.buildPaginationMeta)(params.page, params.limit, total),
        };
    }
};
exports.AuditService = AuditService;
exports.AuditService = AuditService = AuditService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AuditService);
//# sourceMappingURL=audit.service.js.map