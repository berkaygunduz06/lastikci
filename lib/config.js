const REQUIRED = [
  'SITE_ID',
  'SITE_DOMAIN',
  'TARGET_COUNTRY',
  'TARGET_REGION',
  'TARGET_CITY',
  'ADMIN_PANEL_PATH',
  'ADMIN_SECRET',
  'SESSION_SECRET',
  'IP_ENCRYPTION_KEY',
  'IP_HMAC_SECRET',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
];

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !String(env[key] || '').trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  return {
    siteId: env.SITE_ID.trim(),
    siteDomain: env.SITE_DOMAIN.trim().toLowerCase(),
    targetCountry: env.TARGET_COUNTRY.trim().toUpperCase(),
    targetRegion: env.TARGET_REGION.trim(),
    targetCity: env.TARGET_CITY.trim(),
    adminPanelPath: env.ADMIN_PANEL_PATH.trim().replace(/^\/+|\/+$/g, ''),
    adminSecret: env.ADMIN_SECRET,
    sessionSecret: env.SESSION_SECRET,
    ipEncryptionKey: env.IP_ENCRYPTION_KEY,
    ipHmacSecret: env.IP_HMAC_SECRET,
    supabaseUrl: env.SUPABASE_URL.trim(),
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    googleAds: {
      customerId: env.GOOGLE_ADS_CUSTOMER_ID || '',
      campaignId: env.GOOGLE_ADS_CAMPAIGN_ID || '',
      phoneLabel: env.GOOGLE_ADS_PHONE_CONVERSION_LABEL || '',
      whatsappLabel: env.GOOGLE_ADS_WHATSAPP_CONVERSION_LABEL || '',
    },
    retentionDays: Number(env.RETENTION_DAYS || 90),
    cronSecret: env.CRON_SECRET || '',
  };
}

export const DEFAULT_RISK_CONFIG = {
  repeatIpAdsWindowMinutes: 30,
  repeatIpAdsThreshold: 4,
  fingerprintIpThreshold: 3,
  gclidIpThreshold: 2,
  shortVisitSeconds: 3,
  quarantineMinScore: 70,
  quarantineMinSignals: 2,
  conversionScoreRelief: 25,
};
