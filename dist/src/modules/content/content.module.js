"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContentModule = void 0;
const common_1 = require("@nestjs/common");
const blood_groups_module_1 = require("../blood-groups/blood-groups.module");
const blood_requests_module_1 = require("../blood-requests/blood-requests.module");
const campaigns_module_1 = require("../campaigns/campaigns.module");
const locations_module_1 = require("../locations/locations.module");
const reports_module_1 = require("../reports/reports.module");
const content_controller_1 = require("./content.controller");
const content_service_1 = require("./content.service");
const public_controller_1 = require("./public.controller");
let ContentModule = class ContentModule {
};
exports.ContentModule = ContentModule;
exports.ContentModule = ContentModule = __decorate([
    (0, common_1.Module)({
        imports: [
            blood_groups_module_1.BloodGroupsModule,
            locations_module_1.LocationsModule,
            blood_requests_module_1.BloodRequestsModule,
            campaigns_module_1.CampaignsModule,
            reports_module_1.ReportsModule,
        ],
        controllers: [content_controller_1.ContentController, public_controller_1.PublicController],
        providers: [content_service_1.ContentService],
        exports: [content_service_1.ContentService],
    })
], ContentModule);
//# sourceMappingURL=content.module.js.map