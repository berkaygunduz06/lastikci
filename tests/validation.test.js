import test from 'node:test';
import assert from 'node:assert/strict';

import { parseJsonBody, validateCollectPayload } from '../lib/validation.js';

test('rejects oversized and invalid JSON bodies', () => {
  assert.throws(() => parseJsonBody('{'), /Invalid JSON/);
  assert.throws(() => parseJsonBody('x'.repeat(20_000)), /too large/);
});

test('validates collect payload shape', () => {
  const payload = validateCollectPayload({
    type: 'page_view',
    sessionId: '123e4567-e89b-12d3-a456-426614174000',
    visitorId: '123e4567-e89b-12d3-a456-426614174001',
    path: '/',
    consentAnalytics: true,
  });
  assert.equal(payload.type, 'page_view');
  assert.throws(
    () =>
      validateCollectPayload({
        type: 'page_view',
        sessionId: 'bad',
        visitorId: 'bad',
      }),
    /UUID/,
  );
});
