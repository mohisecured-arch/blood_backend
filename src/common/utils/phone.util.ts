import { BadRequestException } from '@nestjs/common';

const BD_MOBILE_REGEX = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes Bangladeshi mobile numbers into strict E.164 format (+8801XXXXXXXXX).
 * Accepts formats: 017XXXXXXXX, 88017XXXXXXXX, +88017XXXXXXXX, with spaces/dashes.
 */
export function normalizeBangladeshPhone(raw: string): string {
  if (!raw || typeof raw !== 'string') {
    throw new BadRequestException('Invalid Bangladesh mobile number');
  }
  const cleaned = raw.replace(/[\s\-().]/g, '');
  let normalized = cleaned;

  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+880${cleaned.slice(1)}`;
  } else if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+${cleaned}`;
  } else if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
    normalized = cleaned;
  }

  if (!BD_MOBILE_REGEX.test(normalized)) {
    throw new BadRequestException(
      'Mobile number must be a valid Bangladesh number (e.g. +88017XXXXXXXX or 017XXXXXXXX)',
    );
  }
  return normalized;
}

export function isValidBangladeshPhone(raw: string): boolean {
  try {
    normalizeBangladeshPhone(raw);
    return true;
  } catch {
    return false;
  }
}

export function maskPhone(phoneE164: string): string {
  if (!phoneE164 || phoneE164.length < 8) return '***';
  return `${phoneE164.slice(0, 6)}****${phoneE164.slice(-2)}`;
}

export function buildWhatsAppClickToChatUrl(
  phoneE164: string,
  prefilledMessageBn: string,
): string {
  const digits = phoneE164.replace(/\D/g, '');
  const encodedText = encodeURIComponent(prefilledMessageBn);
  return `https://wa.me/${digits}?text=${encodedText}`;
}

export function buildTelUrl(phoneE164: string): string {
  return `tel:${phoneE164}`;
}
