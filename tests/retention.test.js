import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { runRetention } from '../scripts/run-retention.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('retention trigger requires URL and secret before making a request', async () => {
  let requestCount = 0;
  const fetchImpl = async () => {
    requestCount += 1;
  };

  await assert.rejects(
    runRetention({
      env: { MAINTENANCE_URL: '', CRON_SECRET: 'secret-value' },
      fetchImpl,
    }),
    /MAINTENANCE_URL|CRON_SECRET/,
  );
  await assert.rejects(
    runRetention({
      env: {
        MAINTENANCE_URL: 'https://example.com/api/maintenance',
        CRON_SECRET: '',
      },
      fetchImpl,
    }),
    /MAINTENANCE_URL|CRON_SECRET/,
  );
  assert.equal(requestCount, 0);
});

test('retention trigger posts with Bearer authentication', async () => {
  let request;
  const result = await runRetention({
    env: {
      MAINTENANCE_URL: 'https://example.com/api/maintenance',
      CRON_SECRET: 'secret-value',
    },
    fetchImpl: async (...args) => {
      request = args;
      return { ok: true, status: 204 };
    },
  });

  assert.equal(request[0], 'https://example.com/api/maintenance');
  assert.equal(request[1].method, 'POST');
  assert.equal(request[1].headers.authorization, 'Bearer secret-value');
  assert.deepEqual(result, { ok: true, status: 204 });
});

test('retention trigger allows localhost HTTP and rejects other plaintext HTTP', async () => {
  let localhostCalls = 0;
  await runRetention({
    env: {
      MAINTENANCE_URL: 'http://127.0.0.1:3000/api/maintenance',
      CRON_SECRET: 'secret-value',
    },
    fetchImpl: async () => {
      localhostCalls += 1;
      return { ok: true, status: 204 };
    },
  });
  assert.equal(localhostCalls, 1);

  await assert.rejects(
    runRetention({
      env: {
        MAINTENANCE_URL: 'http://example.com/api/maintenance',
        CRON_SECRET: 'secret-value',
      },
      fetchImpl: async () => ({ ok: true, status: 204 }),
    }),
    /https|localhost/i,
  );
});

test('retention trigger fails safely on non-2xx and network errors', async () => {
  const secret = 'must-never-appear';

  await assert.rejects(
    runRetention({
      env: {
        MAINTENANCE_URL: 'https://example.com/api/maintenance',
        CRON_SECRET: secret,
      },
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        async text() {
          return `upstream leaked ${secret}`;
        },
      }),
    }),
    (error) => {
      assert.match(error.message, /503/);
      assert.doesNotMatch(error.message, new RegExp(secret));
      return true;
    },
  );

  await assert.rejects(
    runRetention({
      env: {
        MAINTENANCE_URL: 'https://example.com/api/maintenance',
        CRON_SECRET: secret,
      },
      fetchImpl: async () => {
        throw new Error(`network leaked ${secret}`);
      },
    }),
    (error) => {
      assert.match(error.message, /Retention request failed/);
      assert.doesNotMatch(error.message, new RegExp(secret));
      return true;
    },
  );
});

test('direct invocation exits safely without logging secrets', () => {
  const secret = 'cli-secret-marker';
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'scripts', 'run-retention.mjs')],
    {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        MAINTENANCE_URL: '',
        CRON_SECRET: secret,
      },
    },
  );

  assert.equal(result.status, 1);
  assert.match(`${result.stdout}${result.stderr}`, /MAINTENANCE_URL|CRON_SECRET|failed/i);
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, new RegExp(secret));
});
