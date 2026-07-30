import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function runRetention({
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  const maintenanceUrl = env.MAINTENANCE_URL;
  const cronSecret = env.CRON_SECRET;

  if (!maintenanceUrl || !cronSecret) {
    throw new Error('MAINTENANCE_URL and CRON_SECRET are required');
  }

  let parsed;
  try {
    parsed = new URL(maintenanceUrl);
  } catch {
    throw new Error('MAINTENANCE_URL is invalid');
  }

  const isLocal =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]' ||
    parsed.hostname === '::1';

  if (parsed.protocol === 'http:' && !isLocal) {
    throw new Error('MAINTENANCE_URL must use https except for localhost');
  }
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error('MAINTENANCE_URL must use https');
  }

  if (typeof fetchImpl !== 'function') {
    throw new TypeError('A fetch implementation is required');
  }

  let response;
  try {
    response = await fetchImpl(maintenanceUrl, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cronSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action: 'retention' }),
    });
  } catch {
    throw new Error('Retention request failed');
  }

  if (!response?.ok) {
    throw new Error(`Retention endpoint returned ${response?.status ?? 'unknown'}`);
  }

  return { ok: true, status: response.status };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  runRetention()
    .then((result) => {
      console.log(`Retention trigger succeeded (${result.status})`);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : 'Retention failed');
      process.exitCode = 1;
    });
}
