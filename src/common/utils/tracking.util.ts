import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

export function generateTrackingNumber(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `NBB-${year}-${suffix}`;
}

export function generateTrackingToken(): string {
  return randomBytes(24).toString('base64url');
}

export function hashTrackingToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function buildTrackingUrl(
  baseUrl: string | undefined,
  trackingNumber: string,
): string {
  const cleanBase = (baseUrl?.trim() || 'http://localhost:4200').replace(/\/$/, '');
  return `${cleanBase}/track/${encodeURIComponent(trackingNumber)}`;
}

export interface ApplicantOtpTokenPayload {
  requestId: string;
  trackingNumber: string;
  exp: number;
}

export function signApplicantOtpToken(
  payload: { requestId: string; trackingNumber: string },
  secret: string,
  ttlSeconds = 1800,
): string {
  const body: ApplicantOtpTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyApplicantOtpToken(
  token: string,
  secret: string,
): ApplicantOtpTokenPayload | null {
  try {
    const parts = token.trim().split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = createHmac('sha256', secret)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as ApplicantOtpTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
