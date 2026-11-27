"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const phone_util_1 = require("./phone.util");
describe('phone.util', () => {
    it('normalizes local 017XXXXXXXX numbers to +88017XXXXXXXX', () => {
        expect((0, phone_util_1.normalizeBangladeshPhone)('01712345678')).toBe('+8801712345678');
        expect((0, phone_util_1.normalizeBangladeshPhone)('8801812-345678')).toBe('+8801812345678');
        expect((0, phone_util_1.normalizeBangladeshPhone)('+880 1912 345 678')).toBe('+8801912345678');
    });
    it('rejects invalid or non-Bangladesh numbers', () => {
        expect(() => (0, phone_util_1.normalizeBangladeshPhone)('01112345678')).toThrow(common_1.BadRequestException);
        expect(() => (0, phone_util_1.normalizeBangladeshPhone)('+14155551234')).toThrow(common_1.BadRequestException);
        expect(() => (0, phone_util_1.normalizeBangladeshPhone)('abc')).toThrow(common_1.BadRequestException);
    });
    it('masks phone numbers safely and builds WhatsApp & tel links', () => {
        expect((0, phone_util_1.maskPhone)('+8801712345678')).toBe('+88017****78');
        expect((0, phone_util_1.buildTelUrl)('+8801712345678')).toBe('tel:+8801712345678');
        const waUrl = (0, phone_util_1.buildWhatsAppClickToChatUrl)('+8801712345678', 'রক্তের প্রয়োজন');
        expect(waUrl).toContain('https://wa.me/8801712345678?text=');
    });
});
//# sourceMappingURL=phone.util.spec.js.map