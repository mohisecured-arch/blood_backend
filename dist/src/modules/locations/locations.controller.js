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
exports.LocationsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const locations_service_1 = require("./locations.service");
let LocationsController = class LocationsController {
    locationsService;
    constructor(locationsService) {
        this.locationsService = locationsService;
    }
    getDefault() {
        return this.locationsService.getDefaultSearchLocation();
    }
    getDivisions() {
        return this.locationsService.getDivisions();
    }
    getDistricts(divisionId) {
        return this.locationsService.getDistricts(divisionId);
    }
    getUpazilas(districtId) {
        return this.locationsService.getUpazilas(districtId);
    }
    getUnions(upazilaId) {
        return this.locationsService.getUnions(upazilaId);
    }
};
exports.LocationsController = LocationsController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('default'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=300'),
    (0, swagger_1.ApiOperation)({ summary: 'Get default search location (Shyamnagar, Satkhira)' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], LocationsController.prototype, "getDefault", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('divisions'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=300'),
    (0, swagger_1.ApiOperation)({ summary: 'List all active Bangladesh divisions' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], LocationsController.prototype, "getDivisions", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('districts/:divisionId'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=300'),
    (0, swagger_1.ApiOperation)({ summary: 'List districts for a division' }),
    __param(0, (0, common_1.Param)('divisionId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LocationsController.prototype, "getDistricts", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('upazilas/:districtId'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=300'),
    (0, swagger_1.ApiOperation)({ summary: 'List upazilas for a district' }),
    __param(0, (0, common_1.Param)('districtId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LocationsController.prototype, "getUpazilas", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('unions/:upazilaId'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=300'),
    (0, swagger_1.ApiOperation)({ summary: 'List unions for an upazila' }),
    __param(0, (0, common_1.Param)('upazilaId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LocationsController.prototype, "getUnions", null);
exports.LocationsController = LocationsController = __decorate([
    (0, swagger_1.ApiTags)('Locations'),
    (0, common_1.Controller)('locations'),
    __metadata("design:paramtypes", [locations_service_1.LocationsService])
], LocationsController);
//# sourceMappingURL=locations.controller.js.map