import { BadRequestException } from '@nestjs/common';
import {
  buildTelUrl,
  buildWhatsAppClickToChatUrl,
  maskPhone,
  normalizeBangladeshPhone,
} from './phone.util';

describe('phone.util', () => {
  it('normalizes local 017XXXXXXXX numbers to +88017XXXXXXXX', () => {
    expect(normalizeBangladeshPhone('01712345678')).toBe('+8801712345678');
    expect(normalizeBangladeshPhone('8801812-345678')).toBe('+8801812345678');
    expect(normalizeBangladeshPhone('+880 1912 345 678')).toBe('+8801912345678');
  });

  it('rejects invalid or non-Bangladesh numbers', () => {
    expect(() => normalizeBangladeshPhone('01112345678')).toThrow(BadRequestException);
    expect(() => normalizeBangladeshPhone('+14155551234')).toThrow(BadRequestException);
    expect(() => normalizeBangladeshPhone('abc')).toThrow(BadRequestException);
  });

  it('masks phone numbers safely and builds WhatsApp & tel links', () => {
    expect(maskPhone('+8801712345678')).toBe('+88017****78');
    expect(buildTelUrl('+8801712345678')).toBe('tel:+8801712345678');
    const waUrl = buildWhatsAppClickToChatUrl('+8801712345678', 'রক্তের প্রয়োজন');
    expect(waUrl).toContain('https://wa.me/8801712345678?text=');
  });
});
