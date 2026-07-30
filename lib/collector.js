import { encryptAes256Gcm, hmacSha256 } from './crypto.js';
import { evaluateRisk } from './risk-engine.js';
import { extractGeo, isOutsideTarget } from './geo.js';
import { validateCollectPayload } from './validation.js';
import { DEFAULT_RISK_CONFIG } from './config.js';

export async function handleCollectEvent({
  payload,
  request,
  config,
  ip,
  deps,
}) {
  const event = validateCollectPayload(payload);
  if (!event.consentAnalytics) {
    return { accepted: false, reason: 'consent_required' };
  }

  const allowlisted = await deps.isAllowlisted(ip);
  const verifiedGoogleBot = await deps.verifyGoogleBot(ip);
  const relay = deps.lookupRelay(ip);
  const geo = extractGeo(request, relay);
  const outsideTargetRegion = isOutsideTarget(geo, config);
  const ipHash = hmacSha256(ip, config.ipHmacSecret);
  const encryptedIp = encryptAes256Gcm(ip, config.ipEncryptionKey);
  const gclidHash = event.gclid
    ? hmacSha256(event.gclid, config.ipHmacSecret)
    : null;

  const context = await deps.loadRiskContext({
    ipHash,
    visitorId: event.visitorId,
    gclidHash,
  });

  const assessment = evaluateRisk(
    {
      allowlisted,
      verifiedGoogleBot,
      gclid: event.gclid,
      wbraid: event.wbraid,
      gbraid: event.gbraid,
      utmMedium: event.utmMedium,
      recentAdsHitsSameIp: context.recentAdsHitsSameIp,
      fingerprintIpCount: context.fingerprintIpCount,
      gclidIpCount: context.gclidIpCount,
      vpnOrProxyOrDatacenter: context.vpnOrProxyOrDatacenter,
      outsideTargetRegion,
      privateRelay: Boolean(relay?.matched),
      engagedSeconds: event.engagedSeconds,
      scrollDepth: event.scrollDepth,
      recentSimilarPatternCount: context.recentSimilarPatternCount,
      hasConversion: event.type === 'conversion' || context.hasConversion,
    },
    context.riskConfig || DEFAULT_RISK_CONFIG,
  );

  await deps.persist({
    event,
    ipHash,
    encryptedIp,
    gclidHash,
    geo,
    relay,
    assessment,
    allowlisted,
    verifiedGoogleBot,
  });

  return {
    accepted: true,
    decision: assessment.decision,
    score: assessment.score,
  };
}
