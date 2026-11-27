"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BloodGroupsModule = void 0;
const common_1 = require("@nestjs/common");
const blood_groups_controller_1 = require("./blood-groups.controller");
const blood_groups_service_1 = require("./blood-groups.service");
let BloodGroupsModule = class BloodGroupsModule {
};
exports.BloodGroupsModule = BloodGroupsModule;
exports.BloodGroupsModule = BloodGroupsModule = __decorate([
    (0, common_1.Module)({
        controllers: [blood_groups_controller_1.BloodGroupsController],
        providers: [blood_groups_service_1.BloodGroupsService],
        exports: [blood_groups_service_1.BloodGroupsService],
    })
], BloodGroupsModule);
//# sourceMappingURL=blood-groups.module.js.map