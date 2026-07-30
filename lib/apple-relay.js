import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  findRangeByBinarySearch,
  ipv4ToUint32,
  normalizeIp,
  sortIpRanges,
} from './ip.js';
import { isIP } from 'node:net';

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_RANGES_PATH = join(
  MODULE_DIR,
  '..',
  'generated',
  'icloud-egress-ranges.json.gz',
);

function hydrateCompactRanges(compact) {
  const v4 = sortIpRanges(
    (compact.v4 || []).map(([start, end, city, region, country]) => ({
      version: 4,
      start: start >>> 0,
      end: end >>> 0,
      city: city || '',
      region: region || '',
      country: country || '',
    })),
    4,
  );
  const v6 = sortIpRanges(
    (compact.v6 || []).map(([start, end, city, region, country]) => ({
      version: 6,
      start: String(start),
      end: String(end),
      city: city || '',
      region: region || '',
      country: country || '',
    })),
    6,
  );
  return { v4, v6 };
}

function hydrateLegacyRanges(ranges) {
  const v4 = sortIpRanges(
    ranges
      .filter((range) => range.version === 4)
      .map((range) => ({
        version: 4,
        start: range.start >>> 0,
        end: range.end >>> 0,
        city: range.city || '',
        region: range.region || '',
        country: range.country || '',
        network: range.network,
      })),
    4,
  );
  const v6 = sortIpRanges(
    ranges
      .filter((range) => range.version === 6)
      .map((range) => ({
        version: 6,
        start: String(range.start),
        end: String(range.end),
        city: range.city || '',
        region: range.region || '',
        country: range.country || '',
        network: range.network,
      })),
    6,
  );
  return { v4, v6 };
}

export function createAppleRelayLookup(rangesInput) {
  const buckets = Array.isArray(rangesInput)
    ? hydrateLegacyRanges(rangesInput)
    : hydrateCompactRanges(rangesInput || { v4: [], v6: [] });

  return function lookupAppleRelay(address) {
    const normalized = normalizeIp(address);
    const version = isIP(normalized);
    if (version === 4) {
      const match = findRangeByBinarySearch(buckets.v4, ipv4ToUint32(normalized), {
        version: 4,
      });
      return match
        ? {
            matched: true,
            version: 4,
            city: match.city,
            region: match.region,
            country: match.country,
            method: 'apple_egress_list',
          }
        : null;
    }

    const match = findRangeByBinarySearch(buckets.v6, normalized, { version: 6 });
    return match
      ? {
          matched: true,
          version: 6,
          city: match.city,
          region: match.region,
          country: match.country,
          method: 'apple_egress_list',
        }
      : null;
  };
}

export function loadAppleRelayLookup({
  rangesPath = DEFAULT_RANGES_PATH,
  readFile = readFileSync,
} = {}) {
  const raw = readFile(rangesPath);
  let parsed;
  if (String(rangesPath).endsWith('.gz')) {
    parsed = JSON.parse(gunzipSync(raw).toString('utf8'));
  } else {
    parsed = JSON.parse(Buffer.isBuffer(raw) ? raw.toString('utf8') : raw);
  }
  return createAppleRelayLookup(parsed);
}
