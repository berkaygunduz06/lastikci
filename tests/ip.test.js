import test from 'node:test';
import assert from 'node:assert/strict';

import {
  findRangeByBinarySearch,
  ipv4ToUint32,
  normalizeIp,
  parseCidr,
  sortIpRanges,
  uint32ToIpv4,
} from '../lib/ip.js';

test('normalizes and rejects invalid IP addresses', () => {
  assert.equal(normalizeIp(' 8.8.8.8 '), '8.8.8.8');
  assert.equal(normalizeIp('2001:db8::1'), '20010db8000000000000000000000001');
  assert.throws(() => normalizeIp('not-an-ip'), /Invalid IP/);
});

test('converts IPv4 to unsigned uint32 without sign issues', () => {
  assert.equal(ipv4ToUint32('255.255.255.255'), 4294967295);
  assert.equal(uint32ToIpv4(4294967295), '255.255.255.255');
  assert.equal(ipv4ToUint32('128.0.0.1') >>> 0, ipv4ToUint32('128.0.0.1'));
});

test('parses IPv4 and IPv6 CIDR ranges', () => {
  const v4 = parseCidr('192.168.1.0/24');
  assert.equal(v4.start, ipv4ToUint32('192.168.1.0'));
  assert.equal(v4.end, ipv4ToUint32('192.168.1.255'));

  const v6 = parseCidr('2001:db8::/48');
  assert.equal(v6.version, 6);
  assert.equal(v6.start.length, 32);
  assert.equal(v6.end.length, 32);
  assert.ok(v6.end > v6.start);
});

test('binary search finds overlapping ranges', () => {
  const ranges = sortIpRanges(
    [
      { start: 0, end: 100 },
      { start: 50, end: 60 },
      { start: 80, end: 90 },
    ],
    4,
  );

  assert.deepEqual(findRangeByBinarySearch(ranges, 70, { version: 4 }), {
    start: 0,
    end: 100,
  });
  assert.deepEqual(findRangeByBinarySearch(ranges, 55, { version: 4 }), {
    start: 50,
    end: 60,
  });
});
