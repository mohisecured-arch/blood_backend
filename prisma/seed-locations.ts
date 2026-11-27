import * as fs from 'fs';
import * as path from 'path';
import { LocationType, PrismaClient } from '@prisma/client';
import { v5 as uuidv5 } from 'uuid';

// Deterministic UUID v5 namespace for reproducible administrative location IDs across environments
const LOCATION_UUID_NAMESPACE = '9e7b1a4e-8f4d-4d62-9b1c-3f0a7e4a0001';

interface RawDivision {
  id: string;
  name: string;
  bn_name: string;
  bbs_code?: string;
}

interface RawDistrict {
  id: string;
  division_id: string;
  name: string;
  bn_name: string;
  bbs_code?: string;
}

interface RawUpazila {
  id: string;
  district_id: string;
  name: string;
  bn_name: string;
  bbs_code?: string;
}

interface RawUnion {
  id: string;
  upazilla_id: string;
  name: string;
  bn_name: string;
  bbs_code?: string;
}

function toSlug(input: string, fallbackId: string): string {
  const normalized = input
    .toLowerCase()
    .trim()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || `loc-${fallbackId}`;
}

function extractTableData<T>(filePath: string, expectedTable: string): T[] {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing geocode data file: ${filePath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Array<{
    type?: string;
    name?: string;
    data?: T[];
  }>;
  const tableEntry = parsed.find((entry) => entry.type === 'table' && entry.name === expectedTable);
  if (!tableEntry || !Array.isArray(tableEntry.data)) {
    throw new Error(`Invalid geocode JSON format in ${filePath}: missing table '${expectedTable}'`);
  }
  return tableEntry.data;
}

function validateRecord(
  record: { id?: string; name?: string; bn_name?: string },
  kind: string,
): asserts record is { id: string; name: string; bn_name: string } {
  if (!record.id || !record.name?.trim() || !record.bn_name?.trim()) {
    throw new Error(`Invalid ${kind} geocode record: ${JSON.stringify(record)}`);
  }
}

export async function seedLocations(prisma: PrismaClient): Promise<{
  divisions: number;
  districts: number;
  upazilas: number;
  unions: number;
  defaultUpazilaCode: string;
}> {
  const dataDir = path.join(__dirname, 'data');
  const rawDivisions = extractTableData<RawDivision>(
    path.join(dataDir, 'divisions.json'),
    'divisions',
  );
  const rawDistricts = extractTableData<RawDistrict>(
    path.join(dataDir, 'districts.json'),
    'districts',
  );
  const rawUpazilas = extractTableData<RawUpazila>(
    path.join(dataDir, 'upazilas.json'),
    'upazilas',
  );
  const rawUnions = extractTableData<RawUnion>(path.join(dataDir, 'unions.json'), 'unions');

  if (rawDivisions.length < 8 || rawDistricts.length < 64 || rawUpazilas.length < 480) {
    throw new Error(
      `Incomplete Bangladesh dataset detected: divisions=${rawDivisions.length}, districts=${rawDistricts.length}, upazilas=${rawUpazilas.length}`,
    );
  }

  const divisionUuidByRawId = new Map<string, string>();
  const districtUuidByRawId = new Map<string, string>();
  const upazilaUuidByRawId = new Map<string, string>();

  const locationRows: Array<{
    id: string;
    parentId: string | null;
    type: LocationType;
    code: string;
    slug: string;
    nameEn: string;
    nameBn: string;
    isDefaultSearch: boolean;
    isActive: boolean;
    sortOrder: number;
  }> = [];

  // 1. Divisions
  rawDivisions.forEach((div, idx) => {
    validateRecord(div, 'division');
    const code = `DIV-${div.id}`;
    const id = uuidv5(code, LOCATION_UUID_NAMESPACE);
    divisionUuidByRawId.set(div.id, id);
    const isKhulna = div.name.trim().toLowerCase() === 'khulna';
    locationRows.push({
      id,
      parentId: null,
      type: LocationType.DIVISION,
      code,
      slug: toSlug(div.name, div.id),
      nameEn: div.name.trim(),
      nameBn: div.bn_name.trim(),
      isDefaultSearch: isKhulna,
      isActive: true,
      sortOrder: idx + 1,
    });
  });

  // 2. Districts
  const seenDistrictSlugs = new Set<string>();
  rawDistricts.forEach((dist, idx) => {
    validateRecord(dist, 'district');
    const parentId = divisionUuidByRawId.get(dist.division_id);
    if (!parentId) {
      throw new Error(`District ${dist.name} references unknown division_id=${dist.division_id}`);
    }
    const code = `DIST-${dist.id}`;
    const id = uuidv5(code, LOCATION_UUID_NAMESPACE);
    districtUuidByRawId.set(dist.id, id);

    let slug = toSlug(dist.name, dist.id);
    const slugKey = `${parentId}:${slug}`;
    if (seenDistrictSlugs.has(slugKey)) {
      slug = `${slug}-${dist.id}`;
    }
    seenDistrictSlugs.add(slugKey);

    const isSatkhira = dist.name.trim().toLowerCase() === 'satkhira';
    locationRows.push({
      id,
      parentId,
      type: LocationType.DISTRICT,
      code,
      slug,
      nameEn: dist.name.trim(),
      nameBn: dist.bn_name.trim(),
      isDefaultSearch: isSatkhira,
      isActive: true,
      sortOrder: idx + 1,
    });
  });

  // 3. Upazilas
  let defaultUpazilaCode = '';
  const seenUpazilaSlugs = new Set<string>();
  rawUpazilas.forEach((upz, idx) => {
    validateRecord(upz, 'upazila');
    const parentId = districtUuidByRawId.get(upz.district_id);
    if (!parentId) {
      throw new Error(`Upazila ${upz.name} references unknown district_id=${upz.district_id}`);
    }
    const code = `UPZ-${upz.id}`;
    const id = uuidv5(code, LOCATION_UUID_NAMESPACE);
    upazilaUuidByRawId.set(upz.id, id);

    let slug = toSlug(upz.name, upz.id);
    const slugKey = `${parentId}:${slug}`;
    if (seenUpazilaSlugs.has(slugKey)) {
      slug = `${slug}-${upz.id}`;
    }
    seenUpazilaSlugs.add(slugKey);

    const isShyamnagar =
      upz.name.trim().toLowerCase() === 'shyamnagar' && upz.district_id === '21';
    if (isShyamnagar) {
      defaultUpazilaCode = code;
    }

    locationRows.push({
      id,
      parentId,
      type: LocationType.UPAZILA,
      code,
      slug,
      nameEn: upz.name.trim(),
      nameBn: upz.bn_name.trim(),
      isDefaultSearch: isShyamnagar,
      isActive: true,
      sortOrder: idx + 1,
    });
  });

  if (!defaultUpazilaCode) {
    throw new Error('Default upazila Shyamnagar (Satkhira) was not found in upazilas dataset');
  }

  // 4. Unions
  const seenUnionSlugs = new Set<string>();
  rawUnions.forEach((uni, idx) => {
    validateRecord(uni, 'union');
    const parentId = upazilaUuidByRawId.get(uni.upazilla_id);
    if (!parentId) {
      throw new Error(`Union ${uni.name} references unknown upazilla_id=${uni.upazilla_id}`);
    }
    const code = `UNI-${uni.id}`;
    const id = uuidv5(code, LOCATION_UUID_NAMESPACE);

    let slug = toSlug(uni.name, uni.id);
    const slugKey = `${parentId}:${slug}`;
    if (seenUnionSlugs.has(slugKey)) {
      slug = `${slug}-${uni.id}`;
    }
    seenUnionSlugs.add(slugKey);

    const isNurnagar =
      uni.name.trim().toLowerCase() === 'nurnagar' && code === `UNI-${uni.id}` && uni.upazilla_id === '183';

    locationRows.push({
      id,
      parentId,
      type: LocationType.UNION,
      code,
      slug,
      nameEn: uni.name.trim(),
      nameBn: uni.bn_name.trim(),
      isDefaultSearch: isNurnagar,
      isActive: true,
      sortOrder: idx + 1,
    });
  });

  // Insert in parent-first chunks idempotently
  const byLevel = [
    locationRows.filter((r) => r.type === LocationType.DIVISION),
    locationRows.filter((r) => r.type === LocationType.DISTRICT),
    locationRows.filter((r) => r.type === LocationType.UPAZILA),
    locationRows.filter((r) => r.type === LocationType.UNION),
  ];

  for (const levelRows of byLevel) {
    const chunkSize = 500;
    for (let i = 0; i < levelRows.length; i += chunkSize) {
      const chunk = levelRows.slice(i, i + chunkSize);
      await prisma.location.createMany({
        data: chunk,
        skipDuplicates: true,
      });
    }
  }

  // Ensure default search flags are consistent even on re-seed
  await prisma.location.updateMany({
    where: { code: { in: ['DIV-3', 'DIST-21', defaultUpazilaCode, 'UNI-1650'] } },
    data: { isDefaultSearch: true },
  });

  return {
    divisions: byLevel[0].length,
    districts: byLevel[1].length,
    upazilas: byLevel[2].length,
    unions: byLevel[3].length,
    defaultUpazilaCode,
  };
}

// Allow running standalone via: npx tsx prisma/seed-locations.ts
if (require.main === module) {
  const prisma = new PrismaClient();
  seedLocations(prisma)
    .then((summary) => {
      console.log('Bangladesh locations imported successfully:', summary);
    })
    .catch((error) => {
      console.error('Failed to import Bangladesh locations:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
