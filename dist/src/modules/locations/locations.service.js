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
exports.LocationsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
let LocationsService = class LocationsService {
    prisma;
    auditService;
    cache = new Map();
    CACHE_TTL_MS = 5 * 60 * 1000;
    constructor(prisma, auditService) {
        this.prisma = prisma;
        this.auditService = auditService;
    }
    invalidateCache() {
        this.cache.clear();
    }
    async getCachedOrFetch(cacheKey, query) {
        const hit = this.cache.get(cacheKey);
        if (hit && Date.now() < hit.expiresAt) {
            return hit.data;
        }
        const data = await query();
        this.cache.set(cacheKey, { expiresAt: Date.now() + this.CACHE_TTL_MS, data });
        return data;
    }
    async getDivisions() {
        return this.getCachedOrFetch('divisions', () => this.prisma.location.findMany({
            where: { type: client_1.LocationType.DIVISION, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
            select: {
                id: true,
                parentId: true,
                type: true,
                code: true,
                slug: true,
                nameEn: true,
                nameBn: true,
                isDefaultSearch: true,
                sortOrder: true,
            },
        }));
    }
    async getDistricts(divisionId) {
        return this.getCachedOrFetch(`districts:${divisionId}`, () => this.prisma.location.findMany({
            where: {
                type: client_1.LocationType.DISTRICT,
                parentId: divisionId,
                isActive: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
            select: {
                id: true,
                parentId: true,
                type: true,
                code: true,
                slug: true,
                nameEn: true,
                nameBn: true,
                isDefaultSearch: true,
                sortOrder: true,
            },
        }));
    }
    async getUpazilas(districtId) {
        return this.getCachedOrFetch(`upazilas:${districtId}`, () => this.prisma.location.findMany({
            where: {
                type: client_1.LocationType.UPAZILA,
                parentId: districtId,
                isActive: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
            select: {
                id: true,
                parentId: true,
                type: true,
                code: true,
                slug: true,
                nameEn: true,
                nameBn: true,
                isDefaultSearch: true,
                sortOrder: true,
            },
        }));
    }
    async getUnions(upazilaId) {
        return this.getCachedOrFetch(`unions:${upazilaId}`, () => this.prisma.location.findMany({
            where: {
                type: client_1.LocationType.UNION,
                parentId: upazilaId,
                isActive: true,
            },
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
            select: {
                id: true,
                parentId: true,
                type: true,
                code: true,
                slug: true,
                nameEn: true,
                nameBn: true,
                isDefaultSearch: true,
                sortOrder: true,
            },
        }));
    }
    async getDefaultSearchLocation() {
        const [division, district, upazila] = await Promise.all([
            this.prisma.location.findFirst({
                where: { type: client_1.LocationType.DIVISION, isDefaultSearch: true, isActive: true },
                select: { id: true, nameEn: true, nameBn: true, code: true },
            }),
            this.prisma.location.findFirst({
                where: { type: client_1.LocationType.DISTRICT, isDefaultSearch: true, isActive: true },
                select: { id: true, nameEn: true, nameBn: true, code: true, parentId: true },
            }),
            this.prisma.location.findFirst({
                where: { type: client_1.LocationType.UPAZILA, isDefaultSearch: true, isActive: true },
                select: { id: true, nameEn: true, nameBn: true, code: true, parentId: true },
            }),
        ]);
        return { division, district, upazila };
    }
    async validateLocationHierarchy(ids) {
        const [division, district, upazila, union] = await Promise.all([
            this.prisma.location.findUnique({ where: { id: ids.divisionId } }),
            this.prisma.location.findUnique({ where: { id: ids.districtId } }),
            this.prisma.location.findUnique({ where: { id: ids.upazilaId } }),
            ids.unionId
                ? this.prisma.location.findUnique({ where: { id: ids.unionId } })
                : Promise.resolve(null),
        ]);
        if (!division || division.type !== client_1.LocationType.DIVISION || !division.isActive) {
            throw new common_1.BadRequestException('Invalid division selection');
        }
        if (!district ||
            district.type !== client_1.LocationType.DISTRICT ||
            district.parentId !== division.id ||
            !district.isActive) {
            throw new common_1.BadRequestException('Selected district does not belong to selected division');
        }
        if (!upazila ||
            upazila.type !== client_1.LocationType.UPAZILA ||
            upazila.parentId !== district.id ||
            !upazila.isActive) {
            throw new common_1.BadRequestException('Selected upazila does not belong to selected district');
        }
        if (ids.unionId) {
            if (!union ||
                union.type !== client_1.LocationType.UNION ||
                union.parentId !== upazila.id ||
                !union.isActive) {
                throw new common_1.BadRequestException('Selected union does not belong to selected upazila');
            }
        }
    }
    async adminList(params) {
        const where = {};
        if (params.type)
            where.type = params.type;
        if (params.parentId)
            where.parentId = params.parentId;
        if (params.search?.trim()) {
            const q = params.search.trim();
            where.OR = [
                { nameEn: { contains: q, mode: 'insensitive' } },
                { nameBn: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
            ];
        }
        const skip = (params.page - 1) * params.limit;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.location.findMany({
                where,
                orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }],
                skip,
                take: params.limit,
                include: {
                    parent: { select: { id: true, nameEn: true, nameBn: true, type: true } },
                },
            }),
            this.prisma.location.count({ where }),
        ]);
        return {
            items,
            meta: {
                page: params.page,
                limit: params.limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / params.limit)),
                hasNext: params.page * params.limit < total,
                hasPrev: params.page > 1,
            },
        };
    }
    async createLocation(dto, actorUserId) {
        if (dto.parentId) {
            const parent = await this.prisma.location.findUnique({ where: { id: dto.parentId } });
            if (!parent) {
                throw new common_1.NotFoundException('Parent location not found');
            }
        }
        const created = await this.prisma.location.create({
            data: {
                parentId: dto.parentId ?? null,
                type: dto.type,
                code: dto.code.trim(),
                slug: dto.slug.trim().toLowerCase(),
                nameEn: dto.nameEn.trim(),
                nameBn: dto.nameBn.trim(),
                isDefaultSearch: dto.isDefaultSearch ?? false,
                sortOrder: dto.sortOrder ?? 0,
            },
        });
        this.invalidateCache();
        await this.auditService.log({
            actorUserId,
            action: 'LOCATION_CREATED',
            entityType: 'Location',
            entityId: created.id,
            newData: created,
        });
        return created;
    }
    async updateLocation(id, dto, actorUserId) {
        const existing = await this.prisma.location.findUnique({ where: { id } });
        if (!existing) {
            throw new common_1.NotFoundException('Location not found');
        }
        const updated = await this.prisma.location.update({
            where: { id },
            data: {
                nameEn: dto.nameEn?.trim(),
                nameBn: dto.nameBn?.trim(),
                isActive: dto.isActive,
                isDefaultSearch: dto.isDefaultSearch,
                sortOrder: dto.sortOrder,
            },
        });
        this.invalidateCache();
        await this.auditService.log({
            actorUserId,
            action: 'LOCATION_UPDATED',
            entityType: 'Location',
            entityId: id,
            previousData: existing,
            newData: updated,
        });
        return updated;
    }
};
exports.LocationsService = LocationsService;
exports.LocationsService = LocationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], LocationsService);
//# sourceMappingURL=locations.service.js.map