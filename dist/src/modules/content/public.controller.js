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
exports.PublicController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const blood_groups_service_1 = require("../blood-groups/blood-groups.service");
const blood_requests_service_1 = require("../blood-requests/blood-requests.service");
const campaigns_service_1 = require("../campaigns/campaigns.service");
const locations_service_1 = require("../locations/locations.service");
const reports_service_1 = require("../reports/reports.service");
const content_service_1 = require("./content.service");
let PublicController = class PublicController {
    reportsService;
    bloodGroupsService;
    locationsService;
    bloodRequestsService;
    campaignsService;
    contentService;
    constructor(reportsService, bloodGroupsService, locationsService, bloodRequestsService, campaignsService, contentService) {
        this.reportsService = reportsService;
        this.bloodGroupsService = bloodGroupsService;
        this.locationsService = locationsService;
        this.bloodRequestsService = bloodRequestsService;
        this.campaignsService = campaignsService;
        this.contentService = contentService;
    }
    getStatistics() {
        return this.reportsService.getPublicStatistics();
    }
    async getHomeData() {
        const [statistics, bloodGroups, defaultLocation, urgentRequests, campaigns, faqs, about, guide, contact, publicSettings,] = await Promise.all([
            this.reportsService.getPublicStatistics(),
            this.bloodGroupsService.findAllActive(),
            this.locationsService.getDefaultSearchLocation(),
            this.bloodRequestsService.listUrgentPublicRequests({ page: 1, limit: 6 }),
            this.campaignsService.listPublicCampaigns(1, 3),
            this.contentService.listFaqs(false),
            this.contentService.getContentByKey('about_us').catch(() => null),
            this.contentService.getContentByKey('blood_donation_guide').catch(() => null),
            this.contentService.getContentByKey('contact_info').catch(() => null),
            this.reportsService.getSystemSettings(true),
        ]);
        return {
            statistics,
            bloodGroups,
            defaultLocation,
            urgentRequests: urgentRequests.items,
            campaigns: campaigns.items,
            faqs,
            content: {
                about,
                guide,
                contact,
            },
            settings: publicSettings.reduce((acc, s) => {
                acc[s.key] = s.valueJson;
                return acc;
            }, {}),
        };
    }
};
exports.PublicController = PublicController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('statistics'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=60'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get real database-backed organization statistics',
    }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PublicController.prototype, "getStatistics", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('home'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get complete homepage data (stats, urgent requests, campaigns, FAQs, about, default location)',
    }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PublicController.prototype, "getHomeData", null);
exports.PublicController = PublicController = __decorate([
    (0, swagger_1.ApiTags)('Public Homepage & Statistics'),
    (0, common_1.Controller)('public'),
    __metadata("design:paramtypes", [reports_service_1.ReportsService,
        blood_groups_service_1.BloodGroupsService,
        locations_service_1.LocationsService,
        blood_requests_service_1.BloodRequestsService,
        campaigns_service_1.CampaignsService,
        content_service_1.ContentService])
], PublicController);
//# sourceMappingURL=public.controller.js.map