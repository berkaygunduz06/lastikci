import { promises as dns } from 'node:dns';

import { normalizeIp } from './ip.js';

const TRUSTED_SUFFIXES = ['googlebot.com', 'google.com'];

function normalizeHostname(hostname) {
  return hostname.toLowerCase().replace(/\.$/, '');
}

function isTrustedHostname(hostname) {
  const normalized = normalizeHostname(hostname);
  return TRUSTED_SUFFIXES.some(
    (suffix) => normalized === suffix || normalized.endsWith(`.${suffix}`),
  );
}

async function resolveForward(hostname, resolver) {
  const lookups = ['resolve4', 'resolve6']
    .filter((method) => typeof resolver[method] === 'function')
    .map((method) => resolver[method](hostname));
  const results = await Promise.allSettled(lookups);
  return results.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : [],
  );
}

async function verifyWithDns(address, resolver) {
  try {
    const hostnames = await resolver.reverse(address);
    const trustedHostnames = hostnames.filter(isTrustedHostname);

    for (const hostname of trustedHostnames) {
      const forwardAddresses = await resolveForward(hostname, resolver);
      if (
        forwardAddresses.some((candidate) => {
          try {
            return normalizeIp(candidate) === address;
          } catch {
            return false;
          }
        })
      ) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

export function createGoogleBotVerifier({
  resolver = dns,
  cache = new Map(),
  ttlMs = 5 * 60 * 1000,
  now = Date.now,
} = {}) {
  if (!resolver || typeof resolver.reverse !== 'function') {
    throw new TypeError('A DNS resolver with reverse() is required');
  }
  if (
    !cache ||
    typeof cache.get !== 'function' ||
    typeof cache.set !== 'function'
  ) {
    throw new TypeError('Cache must provide get() and set()');
  }
  if (!Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a non-negative number');
  }

  const inFlight = new Map();

  // Accepts only an IP address. User-Agent is never consulted.
  return async function verifyGoogleBot(candidateAddress) {
    let address;
    try {
      address = normalizeIp(candidateAddress);
    } catch {
      return false;
    }

    const cached = cache.get(address);
    const currentTime = now();
    if (cached && cached.expiresAt > currentTime) {
      return cached.verified;
    }

    const pending = inFlight.get(address);
    if (pending) {
      return pending;
    }

    const verification = (async () => {
      const verified = await verifyWithDns(address, resolver);
      cache.set(address, {
        verified,
        expiresAt: now() + ttlMs,
      });
      return verified;
    })();

    inFlight.set(address, verification);
    try {
      return await verification;
    } finally {
      inFlight.delete(address);
    }
  };
}
