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
exports.BloodRequestsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const blood_requests_service_1 = require("./blood-requests.service");
const blood_request_dto_1 = require("./dto/blood-request.dto");
let BloodRequestsController = class BloodRequestsController {
    bloodRequestsService;
    constructor(bloodRequestsService) {
        this.bloodRequestsService = bloodRequestsService;
    }
    create(dto, req) {
        return this.bloodRequestsService.createRequest(dto, {
            ipAddress: req.ip || req.socket.remoteAddress,
            userAgent: req.headers['user-agent'],
            correlationId: req.headers['x-correlation-id'],
        });
    }
    listUrgent(query) {
        return this.bloodRequestsService.listUrgentPublicRequests(query);
    }
    findOne(id) {
        return this.bloodRequestsService.getPublicRequestById(id);
    }
};
exports.BloodRequestsController = BloodRequestsController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)(),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    (0, swagger_1.ApiOperation)({
        summary: 'Submit a blood request (remains PENDING until verified and published by admin)',
    }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [blood_request_dto_1.CreateBloodRequestDto, Object]),
    __metadata("design:returntype", void 0)
], BloodRequestsController.prototype, "create", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('urgent'),
    (0, swagger_1.ApiOperation)({
        summary: 'List verified, published, non-expired public urgent blood requests',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [blood_request_dto_1.UrgentBloodRequestsQueryDto]),
    __metadata("design:returntype", void 0)
], BloodRequestsController.prototype, "listUrgent", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get a single verified, published, non-expired blood request',
    }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BloodRequestsController.prototype, "findOne", null);
exports.BloodRequestsController = BloodRequestsController = __decorate([
    (0, swagger_1.ApiTags)('Public Blood Requests'),
    (0, common_1.Controller)('blood-requests'),
    __metadata("design:paramtypes", [blood_requests_service_1.BloodRequestsService])
], BloodRequestsController);
//# sourceMappingURL=blood-requests.controller.js.map