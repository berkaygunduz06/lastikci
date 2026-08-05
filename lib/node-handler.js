/**
 * Adapt Fetch-style handlers for Vercel Node.js serverless (req, res).
 */
export function asNodeHandler(handler) {
  return async function nodeHandler(req, res) {
    try {
      const request = await toWebRequest(req);
      const response = await handler(request);
      await sendWebResponse(res, response);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Internal server error' }));
      }
    }
  };
}

async function toWebRequest(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  const proto = String(req.headers['x-forwarded-proto'] || 'https');
  const url = `${proto}://${host}${req.url || '/'}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers || {})) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }

  const method = req.method || 'GET';
  const init = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = await readNodeBody(req);
    // Node Request with body needs duplex for undici in some versions; Vercel polyfill accepts string.
  }

  return new Request(url, init);
}

function readNodeBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function sendWebResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    // set-cookie can appear multiple times
    if (key.toLowerCase() === 'set-cookie') {
      const existing = res.getHeader('set-cookie');
      if (!existing) res.setHeader('set-cookie', value);
      else if (Array.isArray(existing)) res.setHeader('set-cookie', [...existing, value]);
      else res.setHeader('set-cookie', [existing, value]);
      return;
    }
    res.setHeader(key, value);
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
}
