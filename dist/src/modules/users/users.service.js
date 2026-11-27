"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UsersService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
let UsersService = class UsersService {
    prisma;
    auditService;
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    async listAdminUsers(page, limit) {
        const where = {
            userRoles: {
                some: {
                    role: {
                        name: { in: [client_1.RoleName.SUPER_ADMIN, client_1.RoleName.ADMIN] },
                    },
                },
            },
        };
        const skip = (page - 1) * limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.appUser.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
                select: {
                    id: true,
                    email: true,
                    displayName: true,
                    preferredLocale: true,
                    isActive: true,
                    isLocked: true,
                    lastLoginAt: true,
                    createdAt: true,
                    userRoles: { include: { role: { select: { name: true } } } },
                },
            }),
            this.prisma.appUser.count({ where }),
        ]);
        return {
            items: items.map((u) => ({
                ...u,
                roles: u.userRoles.map((ur) => ur.role.name),
                userRoles: undefined,
            })),
            meta: (0, pagination_dto_1.buildPaginationMeta)(page, limit, total),
        };
    }
    async createAdminUser(input, actorUserId) {
        if (input.role === client_1.RoleName.DONOR) {
            throw new common_1.BadRequestException('Use donor registration to create donor accounts');
        }
        const email = input.email.trim().toLowerCase();
        const existing = await this.prisma.appUser.findUnique({ where: { email } });
        if (existing) {
            throw new common_1.ConflictException('An account with this email already exists');
        }
        const roleRecord = await this.prisma.role.findUniqueOrThrow({
            where: { name: input.role },
        });
        const passwordHash = await argon2.hash(input.password, {
            type: argon2.argon2id,
            memoryCost: 65536,
            timeCost: 3,
            parallelism: 1,
        });
        const created = await this.prisma.$transaction(async (tx) => {
            const user = await tx.appUser.create({
                data: {
                    email,
                    passwordHash,
                    displayName: input.displayName.trim(),
                    preferredLocale: 'bn',
                    isActive: true,
                },
            });
            await tx.userRole.create({
                data: {
                    userId: user.id,
                    roleId: roleRecord.id,
                    assignedBy: actorUserId,
                },
            });
            return user;
        });
        await this.auditService.log({
            actorUserId,
            actorRole: client_1.RoleName.SUPER_ADMIN,
            action: 'ADMIN_USER_CREATED',
            entityType: 'AppUser',
            entityId: created.id,
            newData: { email: created.email, displayName: created.displayName, role: input.role },
        });
        return {
            id: created.id,
            email: created.email,
            displayName: created.displayName,
            roles: [input.role],
            isActive: created.isActive,
        };
    }
    async updateAdminStatus(targetUserId, isActive, actorUserId) {
        if (targetUserId === actorUserId && !isActive) {
            throw new common_1.ForbiddenException('You cannot deactivate your own admin account');
        }
        const target = await this.prisma.appUser.findUnique({
            where: { id: targetUserId },
        });
        if (!target) {
            throw new common_1.NotFoundException('User not found');
        }
        const updated = await this.prisma.appUser.update({
            where: { id: targetUserId },
            data: { isActive, isLocked: isActive ? false : target.isLocked },
            select: {
                id: true,
                email: true,
                displayName: true,
                isActive: true,
                isLocked: true,
            },
        });
        await this.auditService.log({
            actorUserId,
            actorRole: client_1.RoleName.SUPER_ADMIN,
            action: isActive ? 'ADMIN_USER_ACTIVATED' : 'ADMIN_USER_DEACTIVATED',
            entityType: 'AppUser',
            entityId: targetUserId,
            previousData: { isActive: target.isActive },
            newData: { isActive: updated.isActive },
        });
        return updated;
    }
};
exports.UsersService = UsersService;
exports.UsersService = UsersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], UsersService);
//# sourceMappingURL=users.service.js.map