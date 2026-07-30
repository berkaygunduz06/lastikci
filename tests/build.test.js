import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { buildSite, normalizeAdminPath } from '../scripts/build.mjs';
import {
  generateAppleRanges,
  parseAppleCsv,
  toCompact,
} from '../scripts/build-icloud-ranges.mjs';

test('Apple CSV generation preserves metadata', () => {
  const csv = [
    '2a01:b740::/29,US,CA,Los Angeles',
    '17.58.0.0/20,TR,68,Aksaray',
    '17.57.0.0/20,TR,34,Istanbul',
  ].join('\n');

  const ranges = parseAppleCsv(csv);
  assert.equal(ranges.length, 3);
  assert.deepEqual(
    ranges.find((range) => range.city === 'Aksaray'),
    {
      version: 4,
      start: ranges.find((range) => range.city === 'Aksaray').start,
      end: ranges.find((range) => range.city === 'Aksaray').end,
      city: 'Aksaray',
      region: '68',
      country: 'TR',
      network: '17.58.0.0/20',
    },
  );

  const compact = toCompact(ranges);
  assert.equal(compact.v4.length, 2);
  assert.equal(compact.v6.length, 1);
  assert.ok(compact.v4[0][0] <= compact.v4[1][0]);
});

test('admin path rejects collisions with public and reserved entries', () => {
  for (const reserved of [
    'css',
    'js',
    'images',
    'index.html',
    'api',
    'lib',
    'generated',
    'CSS',
    '/images/',
    'api/admin',
  ]) {
    assert.throws(
      () => normalizeAdminPath(reserved),
      /ADMIN_PANEL_PATH|reserved|collision/i,
    );
  }

  assert.equal(normalizeAdminPath('/ops-monitor/'), 'ops-monitor');
});

test('site build rejects unsafe admin paths and missing Apple artifact', () => {
  assert.throws(
    () =>
      buildSite({
        env: { ADMIN_PANEL_PATH: '../admin' },
        exists: () => true,
      }),
    /ADMIN_PANEL_PATH|invalid path/i,
  );
  assert.throws(
    () =>
      buildSite({
        env: { ADMIN_PANEL_PATH: 'ops-monitor' },
        exists: () => false,
      }),
    /icloud-egress-ranges\.json\.gz/,
  );
});

test('Apple range generator uses injected fetch and writes local artifacts', async () => {
  const writes = new Map();
  let requestedUrl;

  const result = await generateAppleRanges({
    fetchImpl: async (url) => {
      requestedUrl = url;
      return {
        ok: true,
        status: 200,
        async text() {
          return '17.58.0.0/20,TR,68,Aksaray\n';
        },
      };
    },
    mkdir() {},
    writeFile(filePath, contents) {
      writes.set(String(filePath), contents);
    },
  });

  assert.match(String(requestedUrl), /mask-api\.icloud\.com/);
  assert.equal(result.total, 1);
  assert.equal(result.v4, 1);
  assert.equal(result.v6, 0);
  assert.equal(writes.size, 2);
  assert.ok(
    [...writes.keys()].some((filePath) => filePath.endsWith('.compact.json')),
  );
  assert.ok(
    [...writes.keys()].some((filePath) => filePath.endsWith('.json.gz')),
  );
});

test('Apple range generator fails safely on non-ok responses', async () => {
  await assert.rejects(
    generateAppleRanges({
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        statusText: 'Unavailable',
        async text() {
          return 'nope';
        },
      }),
      mkdir() {},
      writeFile() {
        throw new Error('should not write');
      },
    }),
    /503/,
  );
});

test('vercel.json includes generated Apple ranges in function bundles', async () => {
  const config = JSON.parse(
    await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
  );
  const includeFiles = Object.values(config.functions || {})
    .map((entry) => entry.includeFiles)
    .join(' ');

  assert.match(includeFiles, /generated\/icloud-egress-ranges\.json\.gz/);
});
