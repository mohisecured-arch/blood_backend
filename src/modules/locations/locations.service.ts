import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LocationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateLocationDto, UpdateLocationDto } from './dto/location.dto';
import { AuditService } from '../audit/audit.service';

export interface LocationItem {
  id: string;
  parentId: string | null;
  type: LocationType;
  code: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  isDefaultSearch: boolean;
  sortOrder: number;
}

@Injectable()
export class LocationsService {
  private readonly cache = new Map<string, { expiresAt: number; data: LocationItem[] }>();
  private readonly CACHE_TTL_MS = 5 * 60 * 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private invalidateCache(): void {
    this.cache.clear();
  }

  private async getCachedOrFetch(
    cacheKey: string,
    query: () => Promise<LocationItem[]>,
  ): Promise<LocationItem[]> {
    const hit = this.cache.get(cacheKey);
    if (hit && Date.now() < hit.expiresAt) {
      return hit.data;
    }
    const data = await query();
    this.cache.set(cacheKey, { expiresAt: Date.now() + this.CACHE_TTL_MS, data });
    return data;
  }

  async getDivisions(): Promise<LocationItem[]> {
    return this.getCachedOrFetch('divisions', () =>
      this.prisma.location.findMany({
        where: { type: LocationType.DIVISION, isActive: true },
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
      }),
    );
  }

  async getDistricts(divisionId: string): Promise<LocationItem[]> {
    return this.getCachedOrFetch(`districts:${divisionId}`, () =>
      this.prisma.location.findMany({
        where: {
          type: LocationType.DISTRICT,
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
      }),
    );
  }

  async getUpazilas(districtId: string): Promise<LocationItem[]> {
    return this.getCachedOrFetch(`upazilas:${districtId}`, () =>
      this.prisma.location.findMany({
        where: {
          type: LocationType.UPAZILA,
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
      }),
    );
  }

  async getUnions(upazilaId: string): Promise<LocationItem[]> {
    return this.getCachedOrFetch(`unions:${upazilaId}`, () =>
      this.prisma.location.findMany({
        where: {
          type: LocationType.UNION,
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
      }),
    );
  }

  async getDefaultSearchLocation() {
    const [division, district, upazila] = await Promise.all([
      this.prisma.location.findFirst({
        where: { type: LocationType.DIVISION, isDefaultSearch: true, isActive: true },
        select: { id: true, nameEn: true, nameBn: true, code: true },
      }),
      this.prisma.location.findFirst({
        where: { type: LocationType.DISTRICT, isDefaultSearch: true, isActive: true },
        select: { id: true, nameEn: true, nameBn: true, code: true, parentId: true },
      }),
      this.prisma.location.findFirst({
        where: { type: LocationType.UPAZILA, isDefaultSearch: true, isActive: true },
        select: { id: true, nameEn: true, nameBn: true, code: true, parentId: true },
      }),
    ]);

    return { division, district, upazila };
  }

  async validateLocationHierarchy(ids: {
    divisionId: string;
    districtId: string;
    upazilaId: string;
    unionId?: string | null;
  }): Promise<void> {
    const [division, district, upazila, union] = await Promise.all([
      this.prisma.location.findUnique({ where: { id: ids.divisionId } }),
      this.prisma.location.findUnique({ where: { id: ids.districtId } }),
      this.prisma.location.findUnique({ where: { id: ids.upazilaId } }),
      ids.unionId
        ? this.prisma.location.findUnique({ where: { id: ids.unionId } })
        : Promise.resolve(null),
    ]);

    if (!division || division.type !== LocationType.DIVISION || !division.isActive) {
      throw new BadRequestException('Invalid division selection');
    }
    if (
      !district ||
      district.type !== LocationType.DISTRICT ||
      district.parentId !== division.id ||
      !district.isActive
    ) {
      throw new BadRequestException('Selected district does not belong to selected division');
    }
    if (
      !upazila ||
      upazila.type !== LocationType.UPAZILA ||
      upazila.parentId !== district.id ||
      !upazila.isActive
    ) {
      throw new BadRequestException('Selected upazila does not belong to selected district');
    }
    if (ids.unionId) {
      if (
        !union ||
        union.type !== LocationType.UNION ||
        union.parentId !== upazila.id ||
        !union.isActive
      ) {
        throw new BadRequestException('Selected union does not belong to selected upazila');
      }
    }
  }

  async adminList(params: {
    type?: LocationType;
    parentId?: string;
    search?: string;
    page: number;
    limit: number;
  }) {
    const where: Prisma.LocationWhereInput = {};
    if (params.type) where.type = params.type;
    if (params.parentId) where.parentId = params.parentId;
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

  async createLocation(dto: CreateLocationDto, actorUserId: string) {
    if (dto.parentId) {
      const parent = await this.prisma.location.findUnique({ where: { id: dto.parentId } });
      if (!parent) {
        throw new NotFoundException('Parent location not found');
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

  async updateLocation(id: string, dto: UpdateLocationDto, actorUserId: string) {
    const existing = await this.prisma.location.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Location not found');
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
}
