import test from 'node:test';
import assert from 'node:assert/strict';

import {
  decryptAes256Gcm,
  encryptAes256Gcm,
  hmacSha256,
} from '../lib/crypto.js';

const KEY = Buffer.alloc(32, 7).toString('base64');

test('hmacSha256 is deterministic and secret-dependent', () => {
  assert.equal(hmacSha256('1.2.3.4', 'a'), hmacSha256('1.2.3.4', 'a'));
  assert.notEqual(hmacSha256('1.2.3.4', 'a'), hmacSha256('1.2.3.4', 'b'));
});

test('encrypts and decrypts with AES-256-GCM using base64 key', () => {
  const encrypted = encryptAes256Gcm('10.0.0.1', KEY, {
    iv: Buffer.alloc(12, 1),
  });
  assert.equal(decryptAes256Gcm(encrypted, KEY), '10.0.0.1');
  assert.throws(() => encryptAes256Gcm('x', 'not-base64'), /base64/);
});
