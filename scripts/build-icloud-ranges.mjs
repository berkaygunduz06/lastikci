import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { parseCidr, sortIpRanges } from '../lib/ip.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_URL = 'https://mask-api.icloud.com/egress-ip-ranges.csv';
const OUTPUT_JSON = join(ROOT, 'generated', 'icloud-egress-ranges.compact.json');
const OUTPUT_GZ = join(ROOT, 'generated', 'icloud-egress-ranges.json.gz');

export function parseAppleCsv(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    throw new TypeError('Apple CSV content is empty');
  }

  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const ranges = [];
  for (const line of lines) {
    if (line.toLowerCase().startsWith('network,')) {
      continue;
    }
    const [network, country = '', region = '', city = ''] = line
      .split(',')
      .map((part) => part.trim());
    if (!network) continue;
    const parsed = parseCidr(network);
    ranges.push({
      version: parsed.version,
      start: parsed.start,
      end: parsed.end,
      city,
      region,
      country,
      network: parsed.network,
    });
  }

  if (ranges.length === 0) {
    throw new Error('Apple CSV contained no IP ranges');
  }

  return ranges;
}

export function toCompact(ranges) {
  const v4 = sortIpRanges(
    ranges.filter((range) => range.version === 4),
    4,
  ).map((range) => [
    range.start >>> 0,
    range.end >>> 0,
    range.city || '',
    range.region || '',
    range.country || '',
  ]);
  const v6 = sortIpRanges(
    ranges.filter((range) => range.version === 6),
    6,
  ).map((range) => [
    String(range.start),
    String(range.end),
    range.city || '',
    range.region || '',
    range.country || '',
  ]);
  return { v4, v6 };
}

export async function generateAppleRanges({
  url = DEFAULT_URL,
  fetchImpl = fetch,
  writeFile = writeFileSync,
  mkdir = mkdirSync,
} = {}) {
  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(`Failed to download Apple egress list (${response.status})`);
  }
  const csvText = await response.text();
  const ranges = parseAppleCsv(csvText);
  const compact = toCompact(ranges);
  const json = JSON.stringify(compact);
  mkdir(dirname(OUTPUT_JSON), { recursive: true });
  writeFile(OUTPUT_JSON, json);
  writeFile(OUTPUT_GZ, gzipSync(Buffer.from(json), { level: 9 }));
  return {
    total: ranges.length,
    v4: compact.v4.length,
    v6: compact.v6.length,
    outputGz: OUTPUT_GZ,
  };
}

const isDirectRun = process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  generateAppleRanges()
    .then((result) => {
      console.log(
        `Generated Apple ranges: total=${result.total} v4=${result.v4} v6=${result.v6}`,
      );
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : 'Generation failed');
      process.exitCode = 1;
    });
}
