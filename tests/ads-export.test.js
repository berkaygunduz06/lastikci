import test from 'node:test';
import assert from 'node:assert/strict';

import {
  prioritizeIpsForAdsExport,
  toCsv,
  toTxt,
} from '../lib/ads-export.js';

test('prioritizes high-risk and gclid signals within 500 limit', () => {
  const rows = prioritizeIpsForAdsExport(
    [
      { ip: '1.1.1.1', riskScore: 40, signals: ['ads_outside_target'] },
      { ip: '2.2.2.2', riskScore: 50, signals: ['gclid_multi_ip'] },
      { ip: '2.2.2.2', riskScore: 50, signals: ['gclid_multi_ip'] },
      { ip: '3.3.3.3', riskScore: 90, signals: ['relay_ads_outside_target'] },
    ],
    { limit: 2 },
  );
  assert.deepEqual(
    rows.map((row) => row.ip),
    ['3.3.3.3', '2.2.2.2'],
  );
});

test('csv escaping and txt export', () => {
  const rows = [
    {
      ip: '1.2.3.4',
      riskScore: 80,
      signals: ['gclid_multi_ip'],
      reasons: ['Ayni gclid "farkli" IP'],
    },
  ];
  assert.match(toCsv(rows), /"Ayni gclid ""farkli"" IP"/);
  assert.equal(toTxt(rows), '1.2.3.4');
});
