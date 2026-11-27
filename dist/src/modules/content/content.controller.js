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
exports.ContentController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/decorators/auth.decorators");
const pagination_dto_1 = require("../../common/utils/pagination.dto");
const campaigns_service_1 = require("../campaigns/campaigns.service");
const content_service_1 = require("./content.service");
let ContentController = class ContentController {
    contentService;
    campaignsService;
    constructor(contentService, campaignsService) {
        this.contentService = contentService;
        this.campaignsService = campaignsService;
    }
    getAbout() {
        return this.contentService.getContentByKey('about_us');
    }
    getGuide() {
        return this.contentService.getContentByKey('blood_donation_guide');
    }
    getContact() {
        return this.contentService.getContentByKey('contact_info');
    }
    getFaqs() {
        return this.contentService.listFaqs(false);
    }
    getCampaigns(query) {
        return this.campaignsService.listPublicCampaigns(query.page ?? 1, query.limit ?? 10);
    }
};
exports.ContentController = ContentController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('about'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=120'),
    (0, swagger_1.ApiOperation)({ summary: 'Get About Nurnagar Blood Bank content' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ContentController.prototype, "getAbout", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('guide'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=120'),
    (0, swagger_1.ApiOperation)({ summary: 'Get Blood Donation Guide & Safety information' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ContentController.prototype, "getGuide", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('contact'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=120'),
    (0, swagger_1.ApiOperation)({ summary: 'Get public contact information' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ContentController.prototype, "getContact", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('faqs'),
    (0, common_1.Header)('Cache-Control', 'public, max-age=120'),
    (0, swagger_1.ApiOperation)({ summary: 'List published FAQs' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ContentController.prototype, "getFaqs", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Get)('campaigns'),
    (0, swagger_1.ApiOperation)({ summary: 'List published blood donation campaigns' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [pagination_dto_1.PaginationQueryDto]),
    __metadata("design:returntype", void 0)
], ContentController.prototype, "getCampaigns", null);
exports.ContentController = ContentController = __decorate([
    (0, swagger_1.ApiTags)('Public Content'),
    (0, common_1.Controller)('content'),
    __metadata("design:paramtypes", [content_service_1.ContentService,
        campaigns_service_1.CampaignsService])
], ContentController);
//# sourceMappingURL=content.controller.js.map