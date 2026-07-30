import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeAdminPath } from '../scripts/build.mjs';
import { runRetention } from '../scripts/run-retention.mjs';

test('admin path rejects reserved collisions', () => {
  assert.equal(normalizeAdminPath('/ops-monitor/'), 'ops-monitor');
  assert.throws(() => normalizeAdminPath('css'), /reserved/);
  assert.throws(() => normalizeAdminPath('../secret'), /invalid/);
});

test('retention refuses non-local http secrets', async () => {
  await assert.rejects(
    () =>
      runRetention({
        env: {
          MAINTENANCE_URL: 'http://example.com/api/maintenance',
          CRON_SECRET: 'super-secret',
        },
      }),
    /https/,
  );
});

test('retention posts bearer token to https endpoint', async () => {
  let seen;
  const result = await runRetention({
    env: {
      MAINTENANCE_URL: 'https://example.com/api/maintenance',
      CRON_SECRET: 'super-secret',
    },
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { ok: true, status: 200 };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.options.headers.authorization, 'Bearer super-secret');
});
