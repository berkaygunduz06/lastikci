import { loadConfig } from '../lib/config.js';
import { loadAppleRelayLookup } from '../lib/apple-relay.js';
import { createGoogleBotVerifier } from '../lib/google-bot.js';
import { createSupabaseAdmin } from '../lib/supabase-server.js';
import { handleCollectEvent } from '../lib/collector.js';
import { consumeRateLimit } from '../lib/rate-limit.js';
import {
  getClientIp,
  json,
  originAllowed,
  readLimitedBody,
} from '../lib/http.js';
import { parseJsonBody } from '../lib/validation.js';
import { hmacSha256 } from '../lib/crypto.js';
import { asNodeHandler } from '../lib/node-handler.js';

let relayLookup;
let botVerifier;

function getRelayLookup() {
  if (!relayLookup) {
    relayLookup = loadAppleRelayLookup();
  }
  return relayLookup;
}

function getBotVerifier() {
  if (!botVerifier) {
    botVerifier = createGoogleBotVerifier();
  }
  return botVerifier;
}

async function handler(request) {
  if (request.method === 'OPTIONS') {
    return json(204, {});
  }
  if (request.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  let config;
  try {
    config = loadConfig(process.env);
  } catch {
    return json(500, { error: 'Server configuration error' });
  }

  if (!originAllowed(request, config.siteDomain)) {
    return json(403, { error: 'Forbidden' });
  }

  const ip = getClientIp(request);
  if (!ip) {
    return json(400, { error: 'Unable to determine client IP' });
  }

  const supabase = createSupabaseAdmin(config);
  const rate = await consumeRateLimit(supabase, {
    key: `collect:${ip}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (!rate.allowed) {
    return json(429, { error: 'Too many requests' });
  }

  try {
    const raw = await readLimitedBody(request);
    const payload = parseJsonBody(raw);
    const result = await handleCollectEvent({
      payload,
      request,
      config,
      ip,
      deps: {
        verifyGoogleBot: getBotVerifier(),
        lookupRelay: getRelayLookup(),
        async isAllowlisted(candidateIp) {
          const ipHash = hmacSha256(candidateIp, config.ipHmacSecret);
          const { data } = await supabase
            .from('ip_rules')
            .select('id')
            .eq('site_id', config.siteId)
            .eq('ip_hash', ipHash)
            .eq('rule_type', 'allow')
            .maybeSingle();
          return Boolean(data?.id);
        },
        async loadRiskContext({ ipHash, visitorId, gclidHash }) {
          const { data } = await supabase.rpc('load_risk_context', {
            p_site_id: config.siteId,
            p_ip_hash: ipHash,
            p_visitor_id: visitorId,
            p_gclid_hash: gclidHash,
          });
          return data || {};
        },
        async persist(record) {
          const { error } = await supabase.rpc('ingest_tracking_event', {
            p_site_id: config.siteId,
            p_payload: record,
          });
          if (error) {
            throw new Error('Persist failed');
          }
        },
      },
    });

    return json(200, result);
  } catch (error) {
    if (
      error instanceof TypeError ||
      error instanceof RangeError ||
      error instanceof SyntaxError
    ) {
      return json(400, { error: 'Invalid payload' });
    }
    return json(500, { error: 'Unable to process event' });
  }
}

export default asNodeHandler(handler);
