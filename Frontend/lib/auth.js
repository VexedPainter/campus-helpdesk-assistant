import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'hd_staff_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

function toBase64Url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function fromBase64Url(str) {
  return Buffer.from(str, 'base64url');
}

export function verifyPasscode(input, expected) {
  if (typeof input !== 'string' || typeof expected !== 'string' || !expected.length) {
    return false;
  }
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    // Compare against b anyway to avoid leaking length via early return timing
    crypto.timingSafeEqual(b, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function signSessionToken({ role = 'staff', iat = Math.floor(Date.now() / 1000) } = {}, secret = process.env.SESSION_SECRET) {
  if (!secret || typeof secret !== 'string') {
    throw new Error('SESSION_SECRET is not configured');
  }
  const payload = {
    role,
    iat,
    exp: iat + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token, secret = process.env.SESSION_SECRET, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!token || typeof token !== 'string' || !secret || typeof secret !== 'string') {
    return { valid: false, reason: 'missing' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'malformed' };
  }
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return { valid: false, reason: 'malformed' };
  }
  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest();
  let actualSig;
  try {
    actualSig = fromBase64Url(sigB64);
  } catch {
    return { valid: false, reason: 'malformed' };
  }
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return { valid: false, reason: 'invalid_signature' };
  }
  try {
    const payload = JSON.parse(fromBase64Url(payloadB64).toString('utf8'));
    if (!payload || typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'malformed_payload' };
  }
}

export function getSessionFromRequest(request, secret = process.env.SESSION_SECRET) {
  const token = request.cookies?.get?.(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token, secret);
}
