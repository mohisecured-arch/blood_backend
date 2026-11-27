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
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedLocations = seedLocations;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const client_1 = require("@prisma/client");
const uuid_1 = require("uuid");
const LOCATION_UUID_NAMESPACE = '9e7b1a4e-8f4d-4d62-9b1c-3f0a7e4a0001';
function toSlug(input, fallbackId) {
    const normalized = input
        .toLowerCase()
        .trim()
        .replace(/['’`]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return normalized || `loc-${fallbackId}`;
}
function extractTableData(filePath, expectedTable) {
    if (!fs.existsSync(filePath)) {
        throw new Error(`Missing geocode data file: ${filePath}`);
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const tableEntry = parsed.find((entry) => entry.type === 'table' && entry.name === expectedTable);
    if (!tableEntry || !Array.isArray(tableEntry.data)) {
        throw new Error(`Invalid geocode JSON format in ${filePath}: missing table '${expectedTable}'`);
    }
    return tableEntry.data;
}
function validateRecord(record, kind) {
    if (!record.id || !record.name?.trim() || !record.bn_name?.trim()) {
        throw new Error(`Invalid ${kind} geocode record: ${JSON.stringify(record)}`);
    }
}
async function seedLocations(prisma) {
    const dataDir = path.join(__dirname, 'data');
    const rawDivisions = extractTableData(path.join(dataDir, 'divisions.json'), 'divisions');
    const rawDistricts = extractTableData(path.join(dataDir, 'districts.json'), 'districts');
    const rawUpazilas = extractTableData(path.join(dataDir, 'upazilas.json'), 'upazilas');
    const rawUnions = extractTableData(path.join(dataDir, 'unions.json'), 'unions');
    if (rawDivisions.length < 8 || rawDistricts.length < 64 || rawUpazilas.length < 480) {
        throw new Error(`Incomplete Bangladesh dataset detected: divisions=${rawDivisions.length}, districts=${rawDistricts.length}, upazilas=${rawUpazilas.length}`);
    }
    const divisionUuidByRawId = new Map();
    const districtUuidByRawId = new Map();
    const upazilaUuidByRawId = new Map();
    const locationRows = [];
    rawDivisions.forEach((div, idx) => {
        validateRecord(div, 'division');
        const code = `DIV-${div.id}`;
        const id = (0, uuid_1.v5)(code, LOCATION_UUID_NAMESPACE);
        divisionUuidByRawId.set(div.id, id);
        const isKhulna = div.name.trim().toLowerCase() === 'khulna';
        locationRows.push({
            id,
            parentId: null,
            type: client_1.LocationType.DIVISION,
            code,
            slug: toSlug(div.name, div.id),
            nameEn: div.name.trim(),
            nameBn: div.bn_name.trim(),
            isDefaultSearch: isKhulna,
            isActive: true,
            sortOrder: idx + 1,
        });
    });
    const seenDistrictSlugs = new Set();
    rawDistricts.forEach((dist, idx) => {
        validateRecord(dist, 'district');
        const parentId = divisionUuidByRawId.get(dist.division_id);
        if (!parentId) {
            throw new Error(`District ${dist.name} references unknown division_id=${dist.division_id}`);
        }
        const code = `DIST-${dist.id}`;
        const id = (0, uuid_1.v5)(code, LOCATION_UUID_NAMESPACE);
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
            type: client_1.LocationType.DISTRICT,
            code,
            slug,
            nameEn: dist.name.trim(),
            nameBn: dist.bn_name.trim(),
            isDefaultSearch: isSatkhira,
            isActive: true,
            sortOrder: idx + 1,
        });
    });
    let defaultUpazilaCode = '';
    const seenUpazilaSlugs = new Set();
    rawUpazilas.forEach((upz, idx) => {
        validateRecord(upz, 'upazila');
        const parentId = districtUuidByRawId.get(upz.district_id);
        if (!parentId) {
            throw new Error(`Upazila ${upz.name} references unknown district_id=${upz.district_id}`);
        }
        const code = `UPZ-${upz.id}`;
        const id = (0, uuid_1.v5)(code, LOCATION_UUID_NAMESPACE);
        upazilaUuidByRawId.set(upz.id, id);
        let slug = toSlug(upz.name, upz.id);
        const slugKey = `${parentId}:${slug}`;
        if (seenUpazilaSlugs.has(slugKey)) {
            slug = `${slug}-${upz.id}`;
        }
        seenUpazilaSlugs.add(slugKey);
        const isShyamnagar = upz.name.trim().toLowerCase() === 'shyamnagar' && upz.district_id === '21';
        if (isShyamnagar) {
            defaultUpazilaCode = code;
        }
        locationRows.push({
            id,
            parentId,
            type: client_1.LocationType.UPAZILA,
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
    const seenUnionSlugs = new Set();
    rawUnions.forEach((uni, idx) => {
        validateRecord(uni, 'union');
        const parentId = upazilaUuidByRawId.get(uni.upazilla_id);
        if (!parentId) {
            throw new Error(`Union ${uni.name} references unknown upazilla_id=${uni.upazilla_id}`);
        }
        const code = `UNI-${uni.id}`;
        const id = (0, uuid_1.v5)(code, LOCATION_UUID_NAMESPACE);
        let slug = toSlug(uni.name, uni.id);
        const slugKey = `${parentId}:${slug}`;
        if (seenUnionSlugs.has(slugKey)) {
            slug = `${slug}-${uni.id}`;
        }
        seenUnionSlugs.add(slugKey);
        const isNurnagar = uni.name.trim().toLowerCase() === 'nurnagar' && code === `UNI-${uni.id}` && uni.upazilla_id === '183';
        locationRows.push({
            id,
            parentId,
            type: client_1.LocationType.UNION,
            code,
            slug,
            nameEn: uni.name.trim(),
            nameBn: uni.bn_name.trim(),
            isDefaultSearch: isNurnagar,
            isActive: true,
            sortOrder: idx + 1,
        });
    });
    const byLevel = [
        locationRows.filter((r) => r.type === client_1.LocationType.DIVISION),
        locationRows.filter((r) => r.type === client_1.LocationType.DISTRICT),
        locationRows.filter((r) => r.type === client_1.LocationType.UPAZILA),
        locationRows.filter((r) => r.type === client_1.LocationType.UNION),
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
if (require.main === module) {
    const prisma = new client_1.PrismaClient();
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
//# sourceMappingURL=seed-locations.js.map