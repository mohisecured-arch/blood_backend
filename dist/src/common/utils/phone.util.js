"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeBangladeshPhone = normalizeBangladeshPhone;
exports.isValidBangladeshPhone = isValidBangladeshPhone;
exports.maskPhone = maskPhone;
exports.buildWhatsAppClickToChatUrl = buildWhatsAppClickToChatUrl;
exports.buildTelUrl = buildTelUrl;
const common_1 = require("@nestjs/common");
const BD_MOBILE_REGEX = /^\+8801[3-9]\d{8}$/;
function normalizeBangladeshPhone(raw) {
    if (!raw || typeof raw !== 'string') {
        throw new common_1.BadRequestException('Invalid Bangladesh mobile number');
    }
    const cleaned = raw.replace(/[\s\-().]/g, '');
    let normalized = cleaned;
    if (/^01[3-9]\d{8}$/.test(cleaned)) {
        normalized = `+880${cleaned.slice(1)}`;
    }
    else if (/^8801[3-9]\d{8}$/.test(cleaned)) {
        normalized = `+${cleaned}`;
    }
    else if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
        normalized = cleaned;
    }
    if (!BD_MOBILE_REGEX.test(normalized)) {
        throw new common_1.BadRequestException('Mobile number must be a valid Bangladesh number (e.g. +88017XXXXXXXX or 017XXXXXXXX)');
    }
    return normalized;
}
function isValidBangladeshPhone(raw) {
    try {
        normalizeBangladeshPhone(raw);
        return true;
    }
    catch {
        return false;
    }
}
function maskPhone(phoneE164) {
    if (!phoneE164 || phoneE164.length < 8)
        return '***';
    return `${phoneE164.slice(0, 6)}****${phoneE164.slice(-2)}`;
}
function buildWhatsAppClickToChatUrl(phoneE164, prefilledMessageBn) {
    const digits = phoneE164.replace(/\D/g, '');
    const encodedText = encodeURIComponent(prefilledMessageBn);
    return `https://wa.me/${digits}?text=${encodedText}`;
}
function buildTelUrl(phoneE164) {
    return `tel:${phoneE164}`;
}
//# sourceMappingURL=phone.util.js.map