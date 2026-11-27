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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const current_user_decorator_1 = require("../../common/decorators/current-user.decorator");
const roles_guard_1 = require("../../common/guards/roles.guard");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
const audit_service_1 = require("../audit/audit.service");
const campaigns_service_1 = require("../campaigns/campaigns.service");
const content_service_1 = require("../content/content.service");
const donations_service_1 = require("../donations/donations.service");
const location_dto_1 = require("../locations/dto/location.dto");
const locations_service_1 = require("../locations/locations.service");
const reports_service_1 = require("../reports/reports.service");
const users_service_1 = require("../users/users.service");
const admin_service_1 = require("./admin.service");
const admin_dto_1 = require("./dto/admin.dto");
let AdminController = class AdminController {
    adminService;
    reportsService;
    donationsService;
    campaignsService;
    locationsService;
    contentService;
    usersService;
    auditService;
    constructor(adminService, reportsService, donationsService, campaignsService, locationsService, contentService, usersService, auditService) {
        this.adminService = adminService;
        this.reportsService = reportsService;
        this.donationsService = donationsService;
        this.campaignsService = campaignsService;
        this.locationsService = locationsService;
        this.contentService = contentService;
        this.usersService = usersService;
        this.auditService = auditService;
    }
    getDashboard() {
        return this.reportsService.getAdminDashboardSummary();
    }
    listDonors(query) {
        return this.adminService.listDonors(query);
    }
    listPendingDonors(query) {
        return this.adminService.listDonors({
            ...query,
            approvalStatus: client_1.DonorApprovalStatus.PENDING,
        });
    }
    getDonor(id) {
        return this.adminService.getDonorDetails(id);
    }
    approveDonor(id, dto, user) {
        return this.adminService.transitionDonorStatus({
            donorId: id,
            newStatus: client_1.DonorApprovalStatus.APPROVED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    rejectDonor(id, dto, user) {
        return this.adminService.transitionDonorStatus({
            donorId: id,
            newStatus: client_1.DonorApprovalStatus.REJECTED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    suspendDonor(id, dto, user) {
        return this.adminService.transitionDonorStatus({
            donorId: id,
            newStatus: client_1.DonorApprovalStatus.SUSPENDED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    listBloodRequests(query) {
        return this.adminService.listBloodRequests(query);
    }
    getBloodRequest(id) {
        return this.adminService.getBloodRequestDetails(id);
    }
    verifyRequest(id, dto, user) {
        return this.adminService.transitionBloodRequestStatus({
            requestId: id,
            newStatus: client_1.BloodRequestStatus.VERIFIED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    publishRequest(id, dto, user) {
        return this.adminService.transitionBloodRequestStatus({
            requestId: id,
            newStatus: client_1.BloodRequestStatus.PUBLISHED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    fulfillRequest(id, dto, user) {
        return this.adminService.transitionBloodRequestStatus({
            requestId: id,
            newStatus: client_1.BloodRequestStatus.FULFILLED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    rejectRequest(id, dto, user) {
        return this.adminService.transitionBloodRequestStatus({
            requestId: id,
            newStatus: client_1.BloodRequestStatus.REJECTED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    cancelRequest(id, dto, user) {
        return this.adminService.transitionBloodRequestStatus({
            requestId: id,
            newStatus: client_1.BloodRequestStatus.CANCELLED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    expireRequest(id, dto, user) {
        return this.adminService.transitionBloodRequestStatus({
            requestId: id,
            newStatus: client_1.BloodRequestStatus.EXPIRED,
            actorUserId: user.userId,
            actorRole: user.roles[0],
            reason: dto.reason,
        });
    }
    listDonations(query) {
        return this.donationsService.listDonations({
            page: query.page ?? 1,
            limit: query.limit ?? 15,
        });
    }
    recordDonation(dto, user) {
        return this.donationsService.recordDonation(dto, user.userId);
    }
    listCampaigns(query) {
        return this.campaignsService.listAdminCampaigns(query.page ?? 1, query.limit ?? 20);
    }
    createCampaign(dto, user) {
        return this.campaignsService.createCampaign(dto, user.userId);
    }
    updateCampaign(id, dto, user) {
        return this.campaignsService.updateCampaign(id, dto, user.userId);
    }
    listLocations(type, parentId, search, page = '1', limit = '20') {
        return this.locationsService.adminList({
            type,
            parentId,
            search,
            page: Math.max(1, Number(page) || 1),
            limit: Math.min(50, Math.max(1, Number(limit) || 20)),
        });
    }
    createLocation(dto, user) {
        return this.locationsService.createLocation(dto, user.userId);
    }
    updateLocation(id, dto, user) {
        return this.locationsService.updateLocation(id, dto, user.userId);
    }
    listFaqs() {
        return this.contentService.listFaqs(true);
    }
    createFaq(dto, user) {
        return this.contentService.createFaq(dto, user.userId);
    }
    updateFaq(id, dto, user) {
        return this.contentService.updateFaq(id, dto, user.userId);
    }
    deleteFaq(id, user) {
        return this.contentService.deleteFaq(id, user.userId);
    }
    listContents() {
        return this.contentService.listAllContents();
    }
    upsertContent(key, dto, user) {
        return this.contentService.upsertContent(key, {
            ...dto,
            metadataJson: dto.metadataJson,
        }, user.userId);
    }
    listAdminUsers(query) {
        return this.usersService.listAdminUsers(query.page ?? 1, query.limit ?? 20);
    }
    createAdminUser(dto, user) {
        return this.usersService.createAdminUser(dto, user.userId);
    }
    updateAdminUserStatus(id, dto, user) {
        return this.usersService.updateAdminStatus(id, dto.isActive, user.userId);
    }
    getDonorReport() {
        return this.reportsService.getDonorReport();
    }
    getRequestReport() {
        return this.reportsService.getRequestReport();
    }
    getSettings() {
        return this.reportsService.getSystemSettings(false);
    }
    updateSetting(key, dto, user) {
        return this.reportsService.updateSystemSetting(key, dto.valueJson, user.userId);
    }
    getAuditLogs(query) {
        return this.auditService.queryLogs({
            page: query.page ?? 1,
            limit: query.limit ?? 20,
            action: query.action,
            entityType: query.entityType,
            actorUserId: query.actorUserId,
        });
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Get)('dashboard'),
    (0, swagger_1.ApiOperation)({ summary: 'Get admin dashboard operational summary' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getDashboard", null);
__decorate([
    (0, common_1.Get)('donors'),
    (0, swagger_1.ApiOperation)({ summary: 'List all donors with admin filters' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminDonorsQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listDonors", null);
__decorate([
    (0, common_1.Get)('donors/pending'),
    (0, swagger_1.ApiOperation)({ summary: 'List donors awaiting verification approval' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listPendingDonors", null);
__decorate([
    (0, common_1.Get)('donors/:id'),
    (0, swagger_1.ApiOperation)({ summary: 'Get full donor details, consents, and status history' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getDonor", null);
__decorate([
    (0, common_1.Post)('donors/:id/approve'),
    (0, swagger_1.ApiOperation)({ summary: 'Approve a pending or suspended donor' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "approveDonor", null);
__decorate([
    (0, common_1.Post)('donors/:id/reject'),
    (0, swagger_1.ApiOperation)({ summary: 'Reject a donor application with reason' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminRejectDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "rejectDonor", null);
__decorate([
    (0, common_1.Post)('donors/:id/suspend'),
    (0, swagger_1.ApiOperation)({ summary: 'Suspend an approved donor profile' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "suspendDonor", null);
__decorate([
    (0, common_1.Get)('blood-requests'),
    (0, swagger_1.ApiOperation)({ summary: 'List all blood requests for admin review' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminRequestsQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listBloodRequests", null);
__decorate([
    (0, common_1.Get)('blood-requests/:id'),
    (0, swagger_1.ApiOperation)({ summary: 'Get full blood request details and status history' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getBloodRequest", null);
__decorate([
    (0, common_1.Post)('blood-requests/:id/verify'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark a blood request as VERIFIED' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "verifyRequest", null);
__decorate([
    (0, common_1.Post)('blood-requests/:id/publish'),
    (0, swagger_1.ApiOperation)({ summary: 'Verify and publish a blood request publicly' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "publishRequest", null);
__decorate([
    (0, common_1.Post)('blood-requests/:id/fulfill'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark a blood request as FULFILLED' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "fulfillRequest", null);
__decorate([
    (0, common_1.Post)('blood-requests/:id/reject'),
    (0, swagger_1.ApiOperation)({ summary: 'Reject a blood request with reason' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminRejectDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "rejectRequest", null);
__decorate([
    (0, common_1.Post)('blood-requests/:id/cancel'),
    (0, swagger_1.ApiOperation)({ summary: 'Cancel a blood request' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "cancelRequest", null);
__decorate([
    (0, common_1.Post)('blood-requests/:id/expire'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark a blood request as EXPIRED' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminDecisionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "expireRequest", null);
__decorate([
    (0, common_1.Get)('donations'),
    (0, swagger_1.ApiOperation)({ summary: 'List recorded donations' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listDonations", null);
__decorate([
    (0, common_1.Post)('donations'),
    (0, swagger_1.ApiOperation)({ summary: 'Record a verified blood donation transactionally' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminRecordDonationDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "recordDonation", null);
__decorate([
    (0, common_1.Get)('campaigns'),
    (0, swagger_1.ApiOperation)({ summary: 'List all campaigns (including unpublished)' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listCampaigns", null);
__decorate([
    (0, common_1.Post)('campaigns'),
    (0, swagger_1.ApiOperation)({ summary: 'Create a blood donation campaign' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminUpsertCampaignDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "createCampaign", null);
__decorate([
    (0, common_1.Put)('campaigns/:id'),
    (0, swagger_1.ApiOperation)({ summary: 'Update a blood donation campaign' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateCampaign", null);
__decorate([
    (0, common_1.Get)('locations'),
    (0, swagger_1.ApiOperation)({ summary: 'Search and manage administrative locations' }),
    __param(0, (0, common_1.Query)('type')),
    __param(1, (0, common_1.Query)('parentId')),
    __param(2, (0, common_1.Query)('search')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listLocations", null);
__decorate([
    (0, common_1.Post)('locations'),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN),
    (0, swagger_1.ApiOperation)({ summary: 'Create a new administrative location (SUPER_ADMIN)' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [location_dto_1.CreateLocationDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "createLocation", null);
__decorate([
    (0, common_1.Put)('locations/:id'),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN),
    (0, swagger_1.ApiOperation)({ summary: 'Update an administrative location (SUPER_ADMIN)' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, location_dto_1.UpdateLocationDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateLocation", null);
__decorate([
    (0, common_1.Get)('faqs'),
    (0, swagger_1.ApiOperation)({ summary: 'List all FAQs including drafts' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listFaqs", null);
__decorate([
    (0, common_1.Post)('faqs'),
    (0, swagger_1.ApiOperation)({ summary: 'Create an FAQ entry' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminUpsertFaqDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "createFaq", null);
__decorate([
    (0, common_1.Put)('faqs/:id'),
    (0, swagger_1.ApiOperation)({ summary: 'Update an FAQ entry' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateFaq", null);
__decorate([
    (0, common_1.Delete)('faqs/:id'),
    (0, swagger_1.ApiOperation)({ summary: 'Delete an FAQ entry' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "deleteFaq", null);
__decorate([
    (0, common_1.Get)('contents'),
    (0, swagger_1.ApiOperation)({ summary: 'List all CMS website content blocks' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listContents", null);
__decorate([
    (0, common_1.Put)('contents/:key'),
    (0, swagger_1.ApiOperation)({ summary: 'Update a CMS website content block' }),
    __param(0, (0, common_1.Param)('key')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminUpdateContentDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "upsertContent", null);
__decorate([
    (0, common_1.Get)('users'),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN),
    (0, swagger_1.ApiOperation)({ summary: 'List admin accounts (SUPER_ADMIN only)' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "listAdminUsers", null);
__decorate([
    (0, common_1.Post)('users'),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN),
    (0, swagger_1.ApiOperation)({ summary: 'Create an admin user (SUPER_ADMIN only)' }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminCreateUserDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "createAdminUser", null);
__decorate([
    (0, common_1.Patch)('users/:id/status'),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN),
    (0, swagger_1.ApiOperation)({ summary: 'Activate or deactivate an admin user (SUPER_ADMIN only)' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminUpdateUserStatusDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateAdminUserStatus", null);
__decorate([
    (0, common_1.Get)('reports/donors'),
    (0, swagger_1.ApiOperation)({ summary: 'Get donor analytics report' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getDonorReport", null);
__decorate([
    (0, common_1.Get)('reports/requests'),
    (0, swagger_1.ApiOperation)({ summary: 'Get blood request analytics report' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getRequestReport", null);
__decorate([
    (0, common_1.Get)('settings'),
    (0, swagger_1.ApiOperation)({ summary: 'Get all system settings' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getSettings", null);
__decorate([
    (0, common_1.Put)('settings/:key'),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN),
    (0, swagger_1.ApiOperation)({ summary: 'Update a system setting (SUPER_ADMIN only)' }),
    __param(0, (0, common_1.Param)('key')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, admin_dto_1.AdminUpdateSettingDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateSetting", null);
__decorate([
    (0, common_1.Get)('audit-logs'),
    (0, swagger_1.ApiOperation)({ summary: 'Query immutable audit logs' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [admin_dto_1.AdminAuditQueryDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getAuditLogs", null);
exports.AdminController = AdminController = __decorate([
    (0, swagger_1.ApiTags)('Administration'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, auth_decorators_1.Roles)(client_1.RoleName.SUPER_ADMIN, client_1.RoleName.ADMIN),
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [admin_service_1.AdminService,
        reports_service_1.ReportsService,
        donations_service_1.DonationsService,
        campaigns_service_1.CampaignsService,
        locations_service_1.LocationsService,
        content_service_1.ContentService,
        users_service_1.UsersService,
        audit_service_1.AuditService])
], AdminController);
//# sourceMappingURL=admin.controller.js.map