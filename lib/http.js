export function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

export function text(status, body, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

export function getClientIp(request, { trustProxy = true } = {}) {
  if (!trustProxy) {
    return null;
  }
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0]?.trim();
  if (first) return first;
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    null
  );
}

export async function readLimitedBody(request, maxChars = 16_384) {
  const raw = await request.text();
  if (raw.length > maxChars) {
    throw new RangeError('Payload too large');
  }
  return raw;
}

export function originAllowed(request, siteDomain) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    const domain = siteDomain.toLowerCase();
    return (
      host === domain ||
      host.endsWith(`.${domain}`) ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.vercel.app')
    );
  } catch {
    return false;
  }
}
