import { loadConfig } from '../lib/config.js';
import { createSupabaseAdmin } from '../lib/supabase-server.js';
import {
  createCsrfToken,
  createSessionToken,
  safeEqual,
  verifyCsrfToken,
  verifySessionToken,
} from '../lib/auth.js';
import {
  prioritizeIpsForAdsExport,
  toCsv,
  toTxt,
} from '../lib/ads-export.js';
import { decryptAes256Gcm, hmacSha256 } from '../lib/crypto.js';
import { json, text, readLimitedBody } from '../lib/http.js';
import { asNodeHandler } from '../lib/node-handler.js';
import { parseJsonBody } from '../lib/validation.js';

function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  const match = header
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
}

function sessionCookie(token) {
  return `djl_admin_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`;
}

function clearSessionCookie() {
  return 'djl_admin_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
}

async function requireAdmin(request, config) {
  const token = getCookie(request, 'djl_admin_session');
  const session = verifySessionToken(token, config.sessionSecret);
  if (!session) {
    return null;
  }
  return session;
}

async function handler(request) {
  let config;
  try {
    config = loadConfig(process.env);
  } catch {
    return json(500, { error: 'Server configuration error' });
  }

  const url = new URL(request.url);
  const action = url.searchParams.get('action') || '';
  const supabase = createSupabaseAdmin(config);

  if (request.method === 'POST' && action === 'login') {
    try {
      const body = parseJsonBody(await readLimitedBody(request));
      if (!safeEqual(String(body.secret || ''), config.adminSecret)) {
        return json(401, { error: 'Unauthorized' });
      }
      const token = createSessionToken({ secret: config.sessionSecret });
      const csrf = createCsrfToken(config.sessionSecret);
      return json(
        200,
        { ok: true, csrf },
        { 'set-cookie': sessionCookie(token) },
      );
    } catch {
      return json(400, { error: 'Invalid login payload' });
    }
  }

  if (request.method === 'POST' && action === 'logout') {
    return json(200, { ok: true }, { 'set-cookie': clearSessionCookie() });
  }

  const session = await requireAdmin(request, config);
  if (!session) {
    return json(401, { error: 'Unauthorized' });
  }

  if (request.method === 'GET' && action === 'summary') {
    const { data, error } = await supabase.rpc('admin_summary', {
      p_site_id: config.siteId,
    });
    if (error) return json(500, { error: 'Unable to load summary' });
    return json(200, { summary: data || {} });
  }

  if (request.method === 'GET' && action === 'visits') {
    const page = Number(url.searchParams.get('page') || 1);
    const { data, error } = await supabase.rpc('admin_list_visits', {
      p_site_id: config.siteId,
      p_page: page,
      p_page_size: 50,
    });
    if (error) return json(500, { error: 'Unable to load visits' });
    return json(200, { visits: data || [] });
  }

  if (request.method === 'GET' && action === 'export-ads') {
    const format = url.searchParams.get('format') || 'csv';
    const reveal = url.searchParams.get('reveal') === '1';
    const { data, error } = await supabase.rpc('admin_ads_export_candidates', {
      p_site_id: config.siteId,
    });
    if (error) return json(500, { error: 'Unable to export candidates' });

    const rows = prioritizeIpsForAdsExport(
      (data || []).map((row) => ({
        ip: reveal ? decryptAes256Gcm(row.ip_encrypted, config.ipEncryptionKey) : row.ip_masked,
        riskScore: row.risk_score,
        signals: row.signals || [],
        reasons: row.reasons || [],
      })),
    );

    if (format === 'txt') {
      return text(200, toTxt(rows), {
        'content-disposition': 'attachment; filename="ads-ip-exclusions.txt"',
      });
    }
    return text(200, toCsv(rows), {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="ads-ip-exclusions.csv"',
    });
  }

  const listActions = {
    actors: 'admin_list_actors',
    gclid: 'admin_list_gclid_duplicates',
    relay: 'admin_list_relay',
    conversions: 'admin_list_conversions',
    blocked: 'admin_list_blocked',
    bots: 'admin_list_bots',
    audit: 'admin_list_audit',
  };

  if (request.method === 'GET' && listActions[action]) {
    const page = Number(url.searchParams.get('page') || 1);
    const { data, error } = await supabase.rpc(listActions[action], {
      p_site_id: config.siteId,
      p_page: page,
      p_page_size: 50,
    });
    if (error) return json(500, { error: `Unable to load ${action}` });
    return json(200, { rows: data || [] });
  }

  if (request.method === 'GET' && action === 'rules') {
    const ruleType = url.searchParams.get('type') || null;
    const { data, error } = await supabase.rpc('admin_list_rules', {
      p_site_id: config.siteId,
      p_rule_type: ruleType,
    });
    if (error) return json(500, { error: 'Unable to load rules' });
    return json(200, { rows: data || [] });
  }

  if (request.method === 'POST') {
    let body;
    try {
      body = parseJsonBody(await readLimitedBody(request));
    } catch {
      return json(400, { error: 'Invalid payload' });
    }

    if (!verifyCsrfToken(body.csrf, config.sessionSecret)) {
      return json(403, { error: 'Invalid CSRF token' });
    }

    if (action === 'rule') {
      const ip = String(body.ip || '').trim();
      const ruleType = body.ruleType === 'allow' ? 'allow' : 'quarantine';
      if (!ip) return json(400, { error: 'IP required' });
      const ipHash = hmacSha256(ip, config.ipHmacSecret);
      const { error } = await supabase.rpc('admin_upsert_ip_rule', {
        p_site_id: config.siteId,
        p_ip_hash: ipHash,
        p_rule_type: ruleType,
        p_note: String(body.note || '').slice(0, 500),
      });
      if (error) return json(500, { error: 'Unable to update rule' });
      await supabase.rpc('admin_audit', {
        p_site_id: config.siteId,
        p_action: `rule_${ruleType}`,
        p_meta: { ipHash },
      });
      return json(200, { ok: true });
    }

    if (action === 'delete-rule') {
      const ipHash = String(body.ipHash || '').trim();
      const ruleType = body.ruleType === 'allow' ? 'allow' : 'quarantine';
      if (!ipHash) return json(400, { error: 'ipHash required' });
      const { error } = await supabase.rpc('admin_delete_ip_rule', {
        p_site_id: config.siteId,
        p_ip_hash: ipHash,
        p_rule_type: ruleType,
      });
      if (error) return json(500, { error: 'Unable to delete rule' });
      await supabase.rpc('admin_audit', {
        p_site_id: config.siteId,
        p_action: `rule_delete_${ruleType}`,
        p_meta: { ipHash },
      });
      return json(200, { ok: true });
    }
  }

  return json(404, { error: 'Unknown action' });
}

export default asNodeHandler(handler);
