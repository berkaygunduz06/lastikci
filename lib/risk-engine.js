import { DEFAULT_RISK_CONFIG } from './config.js';

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

export function evaluateRisk(input, riskConfig = DEFAULT_RISK_CONFIG) {
  const config = { ...DEFAULT_RISK_CONFIG, ...riskConfig };
  const reasons = [];
  let score = 0;

  if (input.allowlisted) {
    return {
      score: 0,
      reasons: ['allowlisted'],
      decision: 'allow',
      signals: [],
    };
  }

  if (input.verifiedGoogleBot) {
    return {
      score: 0,
      reasons: ['verified_google_bot'],
      decision: 'allow',
      signals: ['verified_google_bot'],
    };
  }

  const signals = [];
  const isAds = Boolean(input.gclid || input.wbraid || input.gbraid || input.utmMedium === 'cpc');

  if (isAds && Number(input.recentAdsHitsSameIp || 0) >= config.repeatIpAdsThreshold) {
    score += 35;
    signals.push('repeat_ip_ads');
    reasons.push('Ayni IP kisa surede tekrarlayan Ads ziyaretleri');
  }

  if (Number(input.fingerprintIpCount || 0) >= config.fingerprintIpThreshold) {
    score += 30;
    signals.push('fingerprint_multi_ip');
    reasons.push('Ayni fingerprint birden fazla IP ile goruldu');
  }

  if (isAds && Number(input.gclidIpCount || 0) >= config.gclidIpThreshold) {
    score += 40;
    signals.push('gclid_multi_ip');
    reasons.push('Ayni gclid farkli IP adreslerinde goruldu');
  }

  if (isAds && input.vpnOrProxyOrDatacenter) {
    score += 25;
    signals.push('ads_vpn_proxy_datacenter');
    reasons.push('Ads trafiği VPN/proxy/datacenter agindan geldi');
  }

  if (isAds && input.outsideTargetRegion) {
    score += 20;
    signals.push('ads_outside_target');
    reasons.push('Ads ziyareti hedef bolge disindan geldi');
  }

  if (isAds && input.privateRelay && input.outsideTargetRegion) {
    score += 15;
    signals.push('relay_ads_outside_target');
    reasons.push('Private Relay + Ads + hedef bolge disi birlesimi');
  }

  if (
    Number(input.engagedSeconds || 0) <= config.shortVisitSeconds &&
    Number(input.scrollDepth || 0) === 0 &&
    Number(input.recentSimilarPatternCount || 0) >= 2
  ) {
    score += 20;
    signals.push('short_zero_scroll_pattern');
    reasons.push('Cok kisa kalma, sifir scroll ve tekrarlayan kalip');
  }

  if (input.hasConversion) {
    score = Math.max(0, score - config.conversionScoreRelief);
    signals.push('conversion_relief');
    reasons.push('Donusum sinyali riski azaltti');
  }

  const uniqueSignals = unique(signals.filter((s) => s !== 'conversion_relief'));
  const decision =
    score >= config.quarantineMinScore &&
    uniqueSignals.length >= config.quarantineMinSignals
      ? 'quarantine'
      : 'monitor';

  return {
    score,
    reasons: unique(reasons),
    signals: unique(signals),
    decision,
  };
}
