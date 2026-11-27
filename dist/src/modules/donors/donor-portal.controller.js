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
exports.DonorPortalController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const current_user_decorator_1 = require("../../common/decorators/current-user.decorator");
const roles_guard_1 = require("../../common/guards/roles.guard");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
const notifications_service_1 = require("../notifications/notifications.service");
const donors_service_1 = require("./donors.service");
const donor_dto_1 = require("./dto/donor.dto");
let DonorPortalController = class DonorPortalController {
    donorsService;
    notificationsService;
    constructor(donorsService, notificationsService) {
        this.donorsService = donorsService;
        this.notificationsService = notificationsService;
    }
    assertDonorId(user) {
        if (!user.donorId) {
            throw new common_1.ForbiddenException('No active donor profile associated with this account');
        }
        return user.donorId;
    }
    getProfile(user) {
        this.assertDonorId(user);
        return this.donorsService.getOwnProfile(user.userId);
    }
    updateProfile(user, dto) {
        this.assertDonorId(user);
        return this.donorsService.updateOwnProfile(user.userId, dto);
    }
    updateAvailability(user, dto) {
        this.assertDonorId(user);
        return this.donorsService.updateOwnAvailability(user.userId, dto);
    }
    getDonationHistory(user, query) {
        this.assertDonorId(user);
        return this.donorsService.getOwnDonationHistory(user.userId, query.page ?? 1, query.limit ?? 12);
    }
    getNotifications(user, query) {
        const donorId = this.assertDonorId(user);
        return this.notificationsService.getDonorNotifications(donorId, query.page ?? 1, query.limit ?? 12);
    }
    markNotificationRead(user, id) {
        const donorId = this.assertDonorId(user);
        return this.notificationsService.markAsRead(id, donorId);
    }
    updateConsents(user, dto, req) {
        this.assertDonorId(user);
        return this.donorsService.updateOwnConsents(user.userId, dto, req.ip || req.socket.remoteAddress);
    }
    requestDeletion(user) {
        this.assertDonorId(user);
        return this.donorsService.requestAccountDeletion(user.userId);
    }
};
exports.DonorPortalController = DonorPortalController;
__decorate([
    (0, common_1.Get)('profile'),
    (0, swagger_1.ApiOperation)({ summary: 'Get authenticated donor own profile' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "getProfile", null);
__decorate([
    (0, common_1.Put)('profile'),
    (0, swagger_1.ApiOperation)({ summary: 'Update authenticated donor own profile' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, donor_dto_1.UpdateDonorProfileDto]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "updateProfile", null);
__decorate([
    (0, common_1.Patch)('availability'),
    (0, swagger_1.ApiOperation)({ summary: 'Toggle donor availability status' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, donor_dto_1.UpdateDonorAvailabilityDto]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "updateAvailability", null);
__decorate([
    (0, common_1.Get)('donation-history'),
    (0, swagger_1.ApiOperation)({ summary: 'Get authenticated donor donation history' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "getDonationHistory", null);
__decorate([
    (0, common_1.Get)('notifications'),
    (0, swagger_1.ApiOperation)({ summary: 'Get authenticated donor notifications' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "getNotifications", null);
__decorate([
    (0, common_1.Patch)('notifications/:id/read'),
    (0, swagger_1.ApiOperation)({ summary: 'Mark a donor notification as read' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "markNotificationRead", null);
__decorate([
    (0, common_1.Put)('consents'),
    (0, swagger_1.ApiOperation)({ summary: 'Update or withdraw donor contact sharing consent' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, donor_dto_1.UpdateDonorConsentDto, Object]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "updateConsents", null);
__decorate([
    (0, common_1.Post)('deletion-request'),
    (0, swagger_1.ApiOperation)({ summary: 'Withdraw all consents and deactivate donor profile' }),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DonorPortalController.prototype, "requestDeletion", null);
exports.DonorPortalController = DonorPortalController = __decorate([
    (0, swagger_1.ApiTags)('Donor Portal'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, auth_decorators_1.Roles)(client_1.RoleName.DONOR),
    (0, common_1.Controller)('donor'),
    __metadata("design:paramtypes", [donors_service_1.DonorsService,
        notifications_service_1.NotificationsService])
], DonorPortalController);
//# sourceMappingURL=donor-portal.controller.js.map