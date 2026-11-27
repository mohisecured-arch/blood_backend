"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var AllExceptionsFilter_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AllExceptionsFilter = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
let AllExceptionsFilter = AllExceptionsFilter_1 = class AllExceptionsFilter {
    logger = new common_1.Logger(AllExceptionsFilter_1.name);
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse();
        const request = ctx.getRequest();
        const correlationId = request.headers['x-correlation-id'] ?? 'unknown';
        let status = common_1.HttpStatus.INTERNAL_SERVER_ERROR;
        let message = 'An unexpected error occurred. Please try again.';
        let errorCode = 'INTERNAL_SERVER_ERROR';
        if (exception instanceof common_1.HttpException) {
            status = exception.getStatus();
            const resBody = exception.getResponse();
            if (typeof resBody === 'string') {
                message = resBody;
            }
            else if (typeof resBody === 'object' && resBody !== null) {
                const obj = resBody;
                message = obj.message ?? exception.message;
                errorCode = obj.error ?? common_1.HttpStatus[status] ?? 'HTTP_ERROR';
            }
        }
        else if (exception instanceof client_1.Prisma.PrismaClientKnownRequestError) {
            if (exception.code === 'P2002') {
                status = common_1.HttpStatus.CONFLICT;
                message = 'A record with this unique value already exists.';
                errorCode = 'CONFLICT';
            }
            else if (exception.code === 'P2025') {
                status = common_1.HttpStatus.NOT_FOUND;
                message = 'Requested resource was not found.';
                errorCode = 'NOT_FOUND';
            }
            else if (exception.code === 'P2003') {
                status = common_1.HttpStatus.BAD_REQUEST;
                message = 'Referenced entity does not exist or cannot be removed.';
                errorCode = 'BAD_REQUEST';
            }
        }
        if (status >= 500) {
            this.logger.error({
                correlationId,
                method: request.method,
                path: request.url,
                err: exception instanceof Error ? exception.message : String(exception),
                stack: process.env.NODE_ENV !== 'production' && exception instanceof Error
                    ? exception.stack
                    : undefined,
            }, 'Unhandled server error');
            if (process.env.NODE_ENV === 'production') {
                message = 'An internal error occurred. Please try again later.';
            }
        }
        else {
            this.logger.warn({
                correlationId,
                method: request.method,
                path: request.url,
                status,
                errorCode,
            });
        }
        response.status(status).json({
            success: false,
            statusCode: status,
            error: errorCode,
            message,
            correlationId,
            timestamp: new Date().toISOString(),
        });
    }
};
exports.AllExceptionsFilter = AllExceptionsFilter;
exports.AllExceptionsFilter = AllExceptionsFilter = AllExceptionsFilter_1 = __decorate([
    (0, common_1.Catch)()
], AllExceptionsFilter);
//# sourceMappingURL=http-exception.filter.js.map