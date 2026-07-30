const MAX_BODY_CHARS = 16_384;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  return value;
}

function optionalString(value, { max = 512 } = {}) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value !== 'string') throw new TypeError('Expected string');
  return value.slice(0, max);
}

export function parseJsonBody(raw, { maxChars = MAX_BODY_CHARS } = {}) {
  if (typeof raw !== 'string') {
    throw new TypeError('Body must be a string');
  }
  if (raw.length > maxChars) {
    throw new RangeError('Payload too large');
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SyntaxError('Invalid JSON');
  }
  return asObject(parsed, 'payload');
}

export function validateCollectPayload(rawPayload) {
  const payload = asObject(rawPayload, 'payload');
  const type = optionalString(payload.type, { max: 64 });
  const allowed = new Set([
    'page_view',
    'scroll_depth',
    'engagement',
    'conversion',
  ]);
  if (!allowed.has(type)) {
    throw new TypeError('Unsupported event type');
  }

  const sessionId = optionalString(payload.sessionId, { max: 64 });
  const visitorId = optionalString(payload.visitorId, { max: 64 });
  if (!UUID_RE.test(sessionId) || !UUID_RE.test(visitorId)) {
    throw new TypeError('sessionId and visitorId must be UUIDs');
  }

  return {
    type,
    sessionId,
    visitorId,
    path: optionalString(payload.path, { max: 512 }) || '/',
    referrer: optionalString(payload.referrer, { max: 1024 }),
    userAgent: optionalString(payload.userAgent, { max: 512 }),
    language: optionalString(payload.language, { max: 32 }),
    gclid: optionalString(payload.gclid, { max: 256 }),
    wbraid: optionalString(payload.wbraid, { max: 256 }),
    gbraid: optionalString(payload.gbraid, { max: 256 }),
    utmSource: optionalString(payload.utmSource, { max: 128 }),
    utmMedium: optionalString(payload.utmMedium, { max: 128 }),
    utmCampaign: optionalString(payload.utmCampaign, { max: 128 }),
    scrollDepth: Number.isFinite(payload.scrollDepth)
      ? Math.min(100, Math.max(0, Math.round(payload.scrollDepth)))
      : 0,
    engagedSeconds: Number.isFinite(payload.engagedSeconds)
      ? Math.min(86_400, Math.max(0, Math.round(payload.engagedSeconds)))
      : 0,
    conversionType: optionalString(payload.conversionType, { max: 32 }),
    placement: optionalString(payload.placement, { max: 64 }),
    consentAnalytics: Boolean(payload.consentAnalytics),
    consentAds: Boolean(payload.consentAds),
  };
}
