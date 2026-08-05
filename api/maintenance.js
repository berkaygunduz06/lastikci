import { loadConfig } from '../lib/config.js';
import { createSupabaseAdmin } from '../lib/supabase-server.js';
import { json } from '../lib/http.js';
import { safeEqual } from '../lib/auth.js';
import { asNodeHandler } from '../lib/node-handler.js';

async function handler(request) {
  if (!['GET', 'POST'].includes(request.method)) {
    return json(405, { error: 'Method not allowed' });
  }

  let config;
  try {
    config = loadConfig(process.env);
  } catch {
    return json(500, { error: 'Server configuration error' });
  }

  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!config.cronSecret || !safeEqual(token, config.cronSecret)) {
    return json(401, { error: 'Unauthorized' });
  }

  const supabase = createSupabaseAdmin(config);
  const { data, error } = await supabase.rpc('run_retention_and_summaries', {
    p_site_id: config.siteId,
    p_retention_days: config.retentionDays,
  });

  if (error) {
    return json(500, { error: 'Maintenance failed' });
  }

  return json(200, { ok: true, result: data || {} });
}

export default asNodeHandler(handler);
