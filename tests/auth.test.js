import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createCsrfToken,
  createSessionToken,
  safeEqual,
  verifyCsrfToken,
  verifySessionToken,
} from '../lib/auth.js';

test('timing-safe compare and signed session cookies', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);

  const token = createSessionToken({ secret: 'session-secret', ttlSeconds: 60 });
  assert.ok(verifySessionToken(token, 'session-secret'));
  assert.equal(verifySessionToken(token, 'wrong'), null);
  assert.equal(
    verifySessionToken(token, 'session-secret', { now: () => Date.now() + 120_000 }),
    null,
  );
});

test('csrf tokens verify with secret', () => {
  const token = createCsrfToken('csrf-secret');
  assert.equal(verifyCsrfToken(token, 'csrf-secret'), true);
  assert.equal(verifyCsrfToken(token, 'other'), false);
});
