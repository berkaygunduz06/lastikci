import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

import {
  createAppleRelayLookup,
  loadAppleRelayLookup,
} from '../lib/apple-relay.js';
import { ipv4ToUint32 } from '../lib/ip.js';

test('lookup returns Apple city metadata for matching IPv4', () => {
  const lookup = createAppleRelayLookup([
    {
      version: 4,
      start: ipv4ToUint32('104.28.28.0'),
      end: ipv4ToUint32('104.28.28.255'),
      city: 'Sydney',
      region: 'AU-NSW',
      country: 'AU',
    },
  ]);

  assert.deepEqual(lookup('104.28.28.10'), {
    matched: true,
    version: 4,
    city: 'Sydney',
    region: 'AU-NSW',
    country: 'AU',
    method: 'apple_egress_list',
  });
  assert.equal(lookup('1.1.1.1'), null);
});

test('loads compact gzip ranges without network access', () => {
  const compact = {
    v4: [[ipv4ToUint32('1.2.3.0'), ipv4ToUint32('1.2.3.255'), 'Aksaray', 'TR-68', 'TR']],
    v6: [],
  };
  const lookup = loadAppleRelayLookup({
    rangesPath: 'memory.json.gz',
    readFile: () => gzipSync(Buffer.from(JSON.stringify(compact))),
  });

  assert.equal(lookup('1.2.3.4').city, 'Aksaray');
});
