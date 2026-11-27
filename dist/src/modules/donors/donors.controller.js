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
exports.DonorsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const donors_service_1 = require("./donors.service");
const donor_dto_1 = require("./dto/donor.dto");
let DonorsController = class DonorsController {
    donorsService;
    constructor(donorsService) {
        this.donorsService = donorsService;
    }
    search(query) {
        return this.donorsService.searchPublicDonors(query);
    }
    findOne(id) {
        return this.donorsService.getPublicDonorById(id);
    }
    register(dto, req) {
        return this.donorsService.registerDonor(dto, {
            ipAddress: req.ip || req.socket.remoteAddress,
            userAgent: req.headers['user-agent'],
            correlationId: req.headers['x-correlation-id'],
        });
    }
};
exports.DonorsController = DonorsController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('search'),
    (0, swagger_1.ApiOperation)({
        summary: 'Search approved, available blood donors (phone numbers are never exposed in search results)',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [donor_dto_1.SearchDonorsQueryDto]),
    __metadata("design:returntype", void 0)
], DonorsController.prototype, "search", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get approved donor public profile and consented contact actions only',
    }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DonorsController.prototype, "findOne", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('register'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, swagger_1.ApiOperation)({
        summary: 'Register a new volunteer blood donor (remains PENDING until admin approval)',
    }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [donor_dto_1.RegisterDonorDto, Object]),
    __metadata("design:returntype", void 0)
], DonorsController.prototype, "register", null);
exports.DonorsController = DonorsController = __decorate([
    (0, swagger_1.ApiTags)('Public Donors'),
    (0, common_1.Controller)('donors'),
    __metadata("design:paramtypes", [donors_service_1.DonorsService])
], DonorsController);
//# sourceMappingURL=donors.controller.js.map