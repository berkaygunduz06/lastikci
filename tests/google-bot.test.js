import assert from 'node:assert/strict';
import test from 'node:test';

import { createGoogleBotVerifier } from '../lib/google-bot.js';

test('verifies Google bot with reverse and forward DNS', async () => {
  const resolver = {
    async reverse(ip) {
      assert.equal(ip, '66.249.66.1');
      return ['crawl-66-249-66-1.googlebot.com'];
    },
    async resolve4(hostname) {
      assert.equal(hostname, 'crawl-66-249-66-1.googlebot.com');
      return ['66.249.66.1'];
    },
  };

  // User-Agent is intentionally not an API input; only the IP is verified.
  const verify = createGoogleBotVerifier({ resolver, ttlMs: 1000 });
  assert.equal(verify.length, 1);
  assert.equal(await verify('66.249.66.1'), true);
});

test('rejects spoofed hostnames that fail forward confirmation', async () => {
  const resolver = {
    async reverse() {
      return ['crawl.googlebot.com'];
    },
    async resolve4() {
      return ['203.0.113.10'];
    },
  };
  const verify = createGoogleBotVerifier({ resolver });
  assert.equal(await verify('66.249.66.1'), false);
});

test('in-flight verification shares one DNS lookup for concurrent requests', async () => {
  let release;
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  const resolver = {
    reverseCalls: 0,
    async reverse() {
      this.reverseCalls += 1;
      await blocked;
      return ['crawl.googlebot.com'];
    },
    async resolve4() {
      return ['66.249.66.1'];
    },
  };
  const verify = createGoogleBotVerifier({ resolver });
  const pending = Promise.all([verify('66.249.66.1'), verify('66.249.66.1')]);
  release();
  assert.deepEqual(await pending, [true, true]);
  assert.equal(resolver.reverseCalls, 1);
});
