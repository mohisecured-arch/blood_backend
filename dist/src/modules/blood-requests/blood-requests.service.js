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
var BloodRequestsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.BloodRequestsService = void 0;
const common_1 = require("@nestjs/common");
const schedule_1 = require("@nestjs/schedule");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../prisma/prisma.service");
const audit_service_1 = require("../audit/audit.service");
const locations_service_1 = require("../locations/locations.service");
const phone_util_1 = require("../../common/utils/phone.util");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
let BloodRequestsService = BloodRequestsService_1 = class BloodRequestsService {
    prisma;
    locationsService;
    auditService;
    logger = new common_1.Logger(BloodRequestsService_1.name);
    constructor(prisma, locationsService, auditService) {
        this.prisma = prisma;
        this.locationsService = locationsService;
        this.auditService = auditService;
    }
    generateRequestNumber() {
        const now = new Date();
        const y = now.getUTCFullYear();
        const m = String(now.getUTCMonth() + 1).padStart(2, '0');
        const d = String(now.getUTCDate()).padStart(2, '0');
        const suffix = (0, crypto_1.randomBytes)(3).toString('hex').toUpperCase();
        return `NBB-${y}${m}${d}-${suffix}`;
    }
    async createRequest(dto, meta) {
        const contactPhoneE164 = (0, phone_util_1.normalizeBangladeshPhone)(dto.contactPhone);
        const contactWhatsappE164 = dto.contactWhatsapp?.trim()
            ? (0, phone_util_1.normalizeBangladeshPhone)(dto.contactWhatsapp)
            : null;
        const requiredAt = new Date(dto.requiredAt);
        if (Number.isNaN(requiredAt.getTime())) {
            throw new common_1.BadRequestException('Invalid required date/time');
        }
        const bloodGroup = await this.prisma.bloodGroup.findUnique({
            where: { id: dto.bloodGroupId },
        });
        if (!bloodGroup || !bloodGroup.isActive) {
            throw new common_1.BadRequestException('Invalid blood group selection');
        }
        await this.locationsService.validateLocationHierarchy({
            divisionId: dto.divisionId,
            districtId: dto.districtId,
            upazilaId: dto.upazilaId,
            unionId: dto.unionId,
        });
        const expiryHoursSetting = await this.prisma.systemSetting.findUnique({
            where: { key: 'request_default_expiry_hours' },
        });
        const expiryHours = expiryHoursSetting?.valueJson?.hours ?? 72;
        const baseExpiryDate = requiredAt.getTime() > Date.now() ? requiredAt : new Date();
        const expiresAt = new Date(baseExpiryDate.getTime() + expiryHours * 60 * 60 * 1000);
        const requestNumber = this.generateRequestNumber();
        const created = await this.prisma.$transaction(async (tx) => {
            const req = await tx.bloodRequest.create({
                data: {
                    requestNumber,
                    patientName: dto.patientName.trim(),
                    contactPersonName: dto.contactPersonName.trim(),
                    contactPhoneE164,
                    contactWhatsappE164,
                    bloodGroupId: dto.bloodGroupId,
                    unitsNeeded: dto.unitsNeeded,
                    hospitalName: dto.hospitalName.trim(),
                    divisionId: dto.divisionId,
                    districtId: dto.districtId,
                    upazilaId: dto.upazilaId,
                    unionId: dto.unionId ?? null,
                    addressDetails: dto.addressDetails?.trim() || null,
                    requiredAt,
                    expiresAt,
                    urgencyLevel: dto.urgencyLevel,
                    description: dto.description?.trim() || null,
                    publicationConsent: dto.publicationConsent,
                    contactSharingConsent: dto.contactSharingConsent,
                    status: client_1.BloodRequestStatus.PENDING,
                },
            });
            await tx.bloodRequestStatusHistory.create({
                data: {
                    bloodRequestId: req.id,
                    previousStatus: null,
                    newStatus: client_1.BloodRequestStatus.PENDING,
                    reason: 'Public blood request submitted; awaiting admin verification',
                },
            });
            await this.auditService.log({
                action: 'BLOOD_REQUEST_SUBMITTED',
                entityType: 'BloodRequest',
                entityId: req.id,
                newData: {
                    requestNumber: req.requestNumber,
                    bloodGroupCode: bloodGroup.code,
                    unitsNeeded: req.unitsNeeded,
                    urgencyLevel: req.urgencyLevel,
                    status: client_1.BloodRequestStatus.PENDING,
                },
                ipAddress: meta.ipAddress,
                userAgent: meta.userAgent,
                correlationId: meta.correlationId,
            }, tx);
            return req;
        });
        return {
            id: created.id,
            requestNumber: created.requestNumber,
            status: created.status,
            expiresAt: created.expiresAt,
            message: 'Blood request submitted successfully. It will be published after admin verification.',
        };
    }
    mapPublicRequest(req) {
        const canShare = req.contactSharingConsent;
        const waNumber = req.contactWhatsappE164 || req.contactPhoneE164;
        const prefilledBn = `আসসালামু আলাইকুম, নুরনগর ব্লাড ব্যাংকের ${req.requestNumber} নং রক্তের আবেদনের (${req.bloodGroup.code}, ${req.hospitalName}) বিষয়ে যোগাযোগ করছি।`;
        return {
            id: req.id,
            requestNumber: req.requestNumber,
            patientName: req.patientName,
            contactPersonName: req.contactPersonName,
            bloodGroup: req.bloodGroup,
            unitsNeeded: req.unitsNeeded,
            hospitalName: req.hospitalName,
            addressDetails: req.addressDetails,
            location: {
                division: req.division,
                district: req.district,
                upazila: req.upazila,
                union: req.union,
            },
            requiredAt: req.requiredAt,
            expiresAt: req.expiresAt,
            urgencyLevel: req.urgencyLevel,
            description: req.description,
            status: req.status,
            publishedAt: req.publishedAt,
            contactPermissions: {
                allowContact: canShare,
            },
            contactActions: {
                phoneNumber: canShare ? req.contactPhoneE164 : null,
                telUrl: canShare ? (0, phone_util_1.buildTelUrl)(req.contactPhoneE164) : null,
                whatsappUrl: canShare
                    ? (0, phone_util_1.buildWhatsAppClickToChatUrl)(waNumber, prefilledBn)
                    : null,
                prefilledMessageBn: canShare ? prefilledBn : null,
            },
        };
    }
    async listUrgentPublicRequests(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 12;
        const now = new Date();
        const where = {
            status: {
                in: [client_1.BloodRequestStatus.PUBLISHED, client_1.BloodRequestStatus.DONOR_CONTACTED],
            },
            publicationConsent: true,
            expiresAt: { gt: now },
        };
        if (query.bloodGroupId)
            where.bloodGroupId = query.bloodGroupId;
        if (query.divisionId)
            where.divisionId = query.divisionId;
        if (query.districtId)
            where.districtId = query.districtId;
        if (query.upazilaId)
            where.upazilaId = query.upazilaId;
        if (query.urgencyLevel)
            where.urgencyLevel = query.urgencyLevel;
        const skip = (page - 1) * limit;
        const [rows, total] = await this.prisma.$transaction([
            this.prisma.bloodRequest.findMany({
                where,
                orderBy: [
                    { urgencyLevel: 'asc' },
                    { requiredAt: 'asc' },
                    { publishedAt: 'desc' },
                ],
                skip,
                take: limit,
                include: {
                    bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
                    division: { select: { id: true, nameEn: true, nameBn: true } },
                    district: { select: { id: true, nameEn: true, nameBn: true } },
                    upazila: { select: { id: true, nameEn: true, nameBn: true } },
                    union: { select: { id: true, nameEn: true, nameBn: true } },
                },
            }),
            this.prisma.bloodRequest.count({ where }),
        ]);
        return {
            items: rows.map((r) => this.mapPublicRequest(r)),
            meta: (0, pagination_dto_1.buildPaginationMeta)(page, limit, total),
        };
    }
    async getPublicRequestById(id) {
        const now = new Date();
        const req = await this.prisma.bloodRequest.findFirst({
            where: {
                id,
                status: {
                    in: [client_1.BloodRequestStatus.PUBLISHED, client_1.BloodRequestStatus.DONOR_CONTACTED],
                },
                publicationConsent: true,
                expiresAt: { gt: now },
            },
            include: {
                bloodGroup: { select: { id: true, code: true, nameEn: true, nameBn: true } },
                division: { select: { id: true, nameEn: true, nameBn: true } },
                district: { select: { id: true, nameEn: true, nameBn: true } },
                upazila: { select: { id: true, nameEn: true, nameBn: true } },
                union: { select: { id: true, nameEn: true, nameBn: true } },
            },
        });
        if (!req) {
            throw new common_1.NotFoundException('Active blood request not found');
        }
        return this.mapPublicRequest(req);
    }
    async expireStaleRequests() {
        const now = new Date();
        const candidates = await this.prisma.bloodRequest.findMany({
            where: {
                status: {
                    in: [
                        client_1.BloodRequestStatus.PENDING,
                        client_1.BloodRequestStatus.VERIFIED,
                        client_1.BloodRequestStatus.PUBLISHED,
                        client_1.BloodRequestStatus.DONOR_CONTACTED,
                    ],
                },
                expiresAt: { lte: now },
            },
            select: { id: true, status: true },
        });
        if (candidates.length === 0)
            return 0;
        await this.prisma.$transaction(async (tx) => {
            for (const req of candidates) {
                await tx.bloodRequest.update({
                    where: { id: req.id },
                    data: { status: client_1.BloodRequestStatus.EXPIRED },
                });
                await tx.bloodRequestStatusHistory.create({
                    data: {
                        bloodRequestId: req.id,
                        previousStatus: req.status,
                        newStatus: client_1.BloodRequestStatus.EXPIRED,
                        reason: 'Automatically expired after expiration window elapsed',
                    },
                });
            }
        });
        this.logger.log(`Expired ${candidates.length} stale blood requests`);
        return candidates.length;
    }
};
exports.BloodRequestsService = BloodRequestsService;
__decorate([
    (0, schedule_1.Cron)('*/15 * * * *'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BloodRequestsService.prototype, "expireStaleRequests", null);
exports.BloodRequestsService = BloodRequestsService = BloodRequestsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        locations_service_1.LocationsService,
        audit_service_1.AuditService])
], BloodRequestsService);
//# sourceMappingURL=blood-requests.service.js.map