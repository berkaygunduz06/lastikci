import { isIP } from 'node:net';

const IPV4_MAX = 0xffffffff;

export function normalizeIp(address) {
  if (typeof address !== 'string' || !address.trim()) {
    throw new TypeError('IP address must be a non-empty string');
  }

  const trimmed = address.trim();
  const version = isIP(trimmed);
  if (!version) {
    throw new TypeError(`Invalid IP address: ${address}`);
  }

  if (version === 4) {
    return trimmed;
  }

  return expandIpv6(trimmed);
}

export function ipv4ToUint32(address) {
  const normalized = normalizeIp(address);
  if (isIP(normalized) !== 4) {
    throw new TypeError('Expected IPv4 address');
  }

  const parts = normalized.split('.').map((part) => Number(part));
  return (
    ((((parts[0] << 24) >>> 0) +
      ((parts[1] << 16) >>> 0) +
      ((parts[2] << 8) >>> 0) +
      (parts[3] >>> 0)) >>>
      0)
  );
}

export function uint32ToIpv4(value) {
  if (!Number.isInteger(value) || value < 0 || value > IPV4_MAX) {
    throw new RangeError('IPv4 uint32 out of range');
  }
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ].join('.');
}

export function parseCidr(cidr) {
  if (typeof cidr !== 'string' || !cidr.includes('/')) {
    throw new TypeError('CIDR must be network/prefix');
  }

  const [network, prefixRaw] = cidr.trim().split('/');
  const version = isIP(network);
  const prefix = Number(prefixRaw);
  if (!version || !Number.isInteger(prefix)) {
    throw new TypeError(`Invalid CIDR: ${cidr}`);
  }

  if (version === 4) {
    if (prefix < 0 || prefix > 32) {
      throw new RangeError('IPv4 prefix must be 0-32');
    }
    const start = ipv4ToUint32(network);
    const hostBits = 32 - prefix;
    const mask = hostBits === 32 ? 0 : ((IPV4_MAX << hostBits) >>> 0);
    const networkStart = (start & mask) >>> 0;
    const networkEnd = (networkStart + ((2 ** hostBits) - 1)) >>> 0;
    return {
      version: 4,
      network: `${uint32ToIpv4(networkStart)}/${prefix}`,
      start: networkStart,
      end: networkEnd,
    };
  }

  if (prefix < 0 || prefix > 128) {
    throw new RangeError('IPv6 prefix must be 0-128');
  }

  const startHex = expandIpv6(network);
  const endHex = ipv6PrefixEnd(startHex, prefix);
  return {
    version: 6,
    network: `${startHex}/${prefix}`,
    start: startHex,
    end: endHex,
  };
}

export function compareIpKeys(a, b, version) {
  if (version === 4) {
    return Math.sign(Number(a) - Number(b));
  }
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function findRangeByBinarySearch(sortedRanges, address, { version } = {}) {
  if (!Array.isArray(sortedRanges)) {
    throw new TypeError('sortedRanges must be an array');
  }

  const detectedVersion = version || isIP(String(address)) || (
    typeof address === 'number' ? 4 : 6
  );
  const key =
    detectedVersion === 4
      ? typeof address === 'number'
        ? address >>> 0
        : ipv4ToUint32(String(address))
      : typeof address === 'string' && isIP(address) === 6
        ? expandIpv6(address)
        : String(address);

  let low = 0;
  let high = sortedRanges.length - 1;
  let candidateIndex = -1;

  while (low <= high) {
    const middle = (low + high) >> 1;
    const range = sortedRanges[middle];
    const startCmp = compareIpKeys(key, range.start, detectedVersion);
    if (startCmp < 0) {
      high = middle - 1;
      continue;
    }
    candidateIndex = middle;
    low = middle + 1;
  }

  if (candidateIndex === -1) {
    return null;
  }

  for (let index = candidateIndex; index >= 0; index -= 1) {
    const range = sortedRanges[index];
    if (compareIpKeys(key, range.start, detectedVersion) < 0) {
      continue;
    }
    if (compareIpKeys(key, range.end, detectedVersion) <= 0) {
      return range;
    }
    if (compareIpKeys(range.end, sortedRanges[candidateIndex].start, detectedVersion) < 0) {
      break;
    }
  }

  return null;
}

export function sortIpRanges(ranges, version = 4) {
  return [...ranges].sort((left, right) => {
    const startCmp = compareIpKeys(left.start, right.start, version);
    if (startCmp !== 0) return startCmp;
    return compareIpKeys(left.end, right.end, version);
  });
}

function expandIpv6(address) {
  if (isIP(address) !== 6) {
    throw new TypeError('Expected IPv6 address');
  }

  const [head, tail = ''] = address.toLowerCase().split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  const missing = 8 - (headParts.length + tailParts.length);
  const parts = [
    ...headParts,
    ...Array.from({ length: Math.max(missing, 0) }, () => '0'),
    ...tailParts,
  ].map((part) => part.padStart(4, '0'));

  if (parts.length !== 8) {
    throw new TypeError(`Invalid IPv6 address: ${address}`);
  }

  return parts.join('');
}

function ipv6PrefixEnd(startHex, prefix) {
  const startBits = hexToBitString(startHex);
  const networkBits = startBits.slice(0, prefix).padEnd(128, '0');
  const endBits = `${startBits.slice(0, prefix)}${'1'.repeat(128 - prefix)}`;
  if (networkBits.length !== 128 || endBits.length !== 128) {
    throw new RangeError('Invalid IPv6 prefix expansion');
  }
  return bitStringToHex(endBits);
}

function hexToBitString(hex) {
  return hex
    .split('')
    .map((char) => Number.parseInt(char, 16).toString(2).padStart(4, '0'))
    .join('');
}

function bitStringToHex(bits) {
  let hex = '';
  for (let index = 0; index < 128; index += 4) {
    hex += Number.parseInt(bits.slice(index, index + 4), 2)
      .toString(16)
      .padStart(1, '0');
  }
  return hex;
}
