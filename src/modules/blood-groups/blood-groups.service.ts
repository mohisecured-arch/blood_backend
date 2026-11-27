import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class BloodGroupsService {
  private cachedGroups: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameBn: string;
    rhFactor: string;
    sortOrder: number;
  }> | null = null;
  private cacheExpiresAt = 0;

  constructor(private readonly prisma: PrismaService) {}

  async findAllActive() {
    const now = Date.now();
    if (this.cachedGroups && now < this.cacheExpiresAt) {
      return this.cachedGroups;
    }

    const groups = await this.prisma.bloodGroup.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        code: true,
        nameEn: true,
        nameBn: true,
        rhFactor: true,
        sortOrder: true,
      },
    });

    this.cachedGroups = groups;
    this.cacheExpiresAt = now + 5 * 60 * 1000;
    return groups;
  }
}
