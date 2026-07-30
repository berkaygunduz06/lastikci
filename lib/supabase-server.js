import { createClient } from '@supabase/supabase-js';

export function createSupabaseAdmin(config) {
  if (!config?.supabaseUrl || !config?.supabaseServiceRoleKey) {
    throw new TypeError('Supabase admin credentials are required');
  }
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
