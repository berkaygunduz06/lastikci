import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';

function requireSecret(secret, label) {
  if (
    !(
      typeof secret === 'string' ||
      Buffer.isBuffer(secret) ||
      secret instanceof Uint8Array
    ) ||
    Buffer.byteLength(secret) === 0
  ) {
    throw new TypeError(`${label} must be an injected non-empty secret`);
  }
  return secret;
}

function requireAesKey(secret) {
  if (Buffer.isBuffer(secret) || secret instanceof Uint8Array) {
    const key = Buffer.from(secret);
    if (key.length !== 32) {
      throw new RangeError('AES-256-GCM key must be exactly 32 bytes');
    }
    return key;
  }

  requireSecret(secret, 'AES key');
  if (typeof secret !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(secret.trim())) {
    throw new TypeError(
      'AES-256-GCM key must be a base64-encoded 32-byte value',
    );
  }

  const key = Buffer.from(secret.trim(), 'base64');
  if (key.length !== 32) {
    throw new RangeError(
      'AES-256-GCM key must decode from base64 to exactly 32 bytes',
    );
  }
  return key;
}

export function hmacSha256(value, secret) {
  requireSecret(secret, 'HMAC secret');
  return createHmac('sha256', secret).update(String(value), 'utf8').digest('hex');
}

export function encryptAes256Gcm(value, secret, options = {}) {
  const key = requireAesKey(secret);
  const iv = options.iv ? Buffer.from(options.iv) : randomBytes(12);
  if (iv.length !== 12) {
    throw new RangeError('AES-256-GCM IV must be exactly 12 bytes');
  }

  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(String(value), 'utf8'),
    cipher.final(),
  ]);

  return {
    iv: iv.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptAes256Gcm(encrypted, secret) {
  const key = requireAesKey(secret);
  if (
    !encrypted ||
    typeof encrypted.iv !== 'string' ||
    typeof encrypted.ciphertext !== 'string' ||
    typeof encrypted.authTag !== 'string'
  ) {
    throw new TypeError('Invalid AES-256-GCM payload');
  }

  const iv = Buffer.from(encrypted.iv, 'base64');
  const authTag = Buffer.from(encrypted.authTag, 'base64');
  if (iv.length !== 12 || authTag.length !== 16) {
    throw new TypeError('Invalid AES-256-GCM payload');
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
