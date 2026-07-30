import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export function createSessionToken({
  subject = 'admin',
  secret,
  ttlSeconds = 60 * 60 * 8,
  now = Date.now,
}) {
  if (!secret) throw new TypeError('session secret required');
  const payload = {
    sub: subject,
    exp: Math.floor(now() / 1000) + ttlSeconds,
    nonce: randomBytes(8).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function verifySessionToken(token, secret, { now = Date.now } = {}) {
  if (!token || !secret || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const [body, signature] = token.split('.');
  const expected = sign(body, secret);
  if (!safeEqual(signature, expected)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.exp || payload.exp * 1000 < now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function createCsrfToken(secret) {
  const nonce = randomBytes(16).toString('base64url');
  return `${nonce}.${sign(nonce, secret)}`;
}

export function verifyCsrfToken(token, secret) {
  if (!token || !token.includes('.')) return false;
  const [nonce, signature] = token.split('.');
  return safeEqual(signature, sign(nonce, secret));
}
