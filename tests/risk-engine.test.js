import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateRisk } from '../lib/risk-engine.js';

test('allowlist and verified bots always allow', () => {
  assert.equal(evaluateRisk({ allowlisted: true, scoreHints: true }).decision, 'allow');
  assert.equal(evaluateRisk({ verifiedGoogleBot: true }).decision, 'allow');
});

test('requires multiple signals for quarantine', () => {
  const weak = evaluateRisk({
    gclid: 'abc',
    outsideTargetRegion: true,
  });
  assert.equal(weak.decision, 'monitor');

  const strong = evaluateRisk({
    gclid: 'abc',
    outsideTargetRegion: true,
    privateRelay: true,
    gclidIpCount: 3,
    recentAdsHitsSameIp: 5,
  });
  assert.equal(strong.decision, 'quarantine');
  assert.ok(strong.score >= 70);
});

test('conversion reduces risk', () => {
  const base = evaluateRisk({
    gclid: 'abc',
    outsideTargetRegion: true,
    privateRelay: true,
    gclidIpCount: 3,
    recentAdsHitsSameIp: 5,
  });
  const relieved = evaluateRisk({
    gclid: 'abc',
    outsideTargetRegion: true,
    privateRelay: true,
    gclidIpCount: 3,
    recentAdsHitsSameIp: 5,
    hasConversion: true,
  });
  assert.ok(relieved.score < base.score);
});
