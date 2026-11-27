"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminModule = void 0;
const common_1 = require("@nestjs/common");
const campaigns_module_1 = require("../campaigns/campaigns.module");
const content_module_1 = require("../content/content.module");
const donations_module_1 = require("../donations/donations.module");
const locations_module_1 = require("../locations/locations.module");
const notifications_module_1 = require("../notifications/notifications.module");
const reports_module_1 = require("../reports/reports.module");
const users_module_1 = require("../users/users.module");
const admin_controller_1 = require("./admin.controller");
const admin_service_1 = require("./admin.service");
let AdminModule = class AdminModule {
};
exports.AdminModule = AdminModule;
exports.AdminModule = AdminModule = __decorate([
    (0, common_1.Module)({
        imports: [
            notifications_module_1.NotificationsModule,
            reports_module_1.ReportsModule,
            donations_module_1.DonationsModule,
            campaigns_module_1.CampaignsModule,
            locations_module_1.LocationsModule,
            content_module_1.ContentModule,
            users_module_1.UsersModule,
        ],
        controllers: [admin_controller_1.AdminController],
        providers: [admin_service_1.AdminService],
    })
], AdminModule);
//# sourceMappingURL=admin.module.js.map