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
exports.BloodGroupsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const blood_groups_service_1 = require("./blood-groups.service");
let BloodGroupsController = class BloodGroupsController {
    bloodGroupsService;
    constructor(bloodGroupsService) {
        this.bloodGroupsService = bloodGroupsService;
    }
    findAll() {
        return this.bloodGroupsService.findAllActive();
    }
};
exports.BloodGroupsController = BloodGroupsController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)(),
    (0, common_1.Header)('Cache-Control', 'public, max-age=300'),
    (0, swagger_1.ApiOperation)({ summary: 'List all active blood groups in display order' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], BloodGroupsController.prototype, "findAll", null);
exports.BloodGroupsController = BloodGroupsController = __decorate([
    (0, swagger_1.ApiTags)('Blood Groups'),
    (0, common_1.Controller)('blood-groups'),
    __metadata("design:paramtypes", [blood_groups_service_1.BloodGroupsService])
], BloodGroupsController);
//# sourceMappingURL=blood-groups.controller.js.map