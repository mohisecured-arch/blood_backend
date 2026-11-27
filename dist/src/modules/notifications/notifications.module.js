"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsModule = void 0;
const bullmq_1 = require("@nestjs/bullmq");
const common_1 = require("@nestjs/common");
const notifications_processor_1 = require("./notifications.processor");
const notifications_service_1 = require("./notifications.service");
const configurable_providers_service_1 = require("./providers/configurable-providers.service");
let NotificationsModule = class NotificationsModule {
};
exports.NotificationsModule = NotificationsModule;
exports.NotificationsModule = NotificationsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            bullmq_1.BullModule.registerQueue({
                name: notifications_processor_1.NOTIFICATION_QUEUE_NAME,
            }),
        ],
        providers: [
            configurable_providers_service_1.ConfigurableNotificationProviders,
            notifications_processor_1.NotificationsProcessor,
            notifications_service_1.NotificationsService,
        ],
        exports: [notifications_service_1.NotificationsService, configurable_providers_service_1.ConfigurableNotificationProviders],
    })
], NotificationsModule);
//# sourceMappingURL=notifications.module.js.map