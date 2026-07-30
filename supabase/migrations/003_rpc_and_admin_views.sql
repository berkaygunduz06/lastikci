create or replace function consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
) returns jsonb
language plpgsql
security definer
as $$
declare
  bucket rate_limit_buckets%rowtype;
  now_ts timestamptz := now();
begin
  insert into rate_limit_buckets(bucket_key, count, reset_at)
  values (p_key, 1, now_ts + make_interval(secs => p_window_seconds))
  on conflict (bucket_key) do update
    set count = case
      when rate_limit_buckets.reset_at <= now_ts then 1
      else rate_limit_buckets.count + 1
    end,
    reset_at = case
      when rate_limit_buckets.reset_at <= now_ts then now_ts + make_interval(secs => p_window_seconds)
      else rate_limit_buckets.reset_at
    end
  returning * into bucket;

  return jsonb_build_object(
    'allowed', bucket.count <= p_limit,
    'remaining', greatest(p_limit - bucket.count, 0)
  );
end;
$$;

create or replace function load_risk_context(
  p_site_id text,
  p_ip_hash text,
  p_visitor_id uuid,
  p_gclid_hash text
) returns jsonb
language plpgsql
security definer
as $$
declare
  recent_ads integer;
  fingerprint_ips integer;
  gclid_ips integer;
  has_conversion boolean;
begin
  select count(*) into recent_ads
  from visits
  where site_id = p_site_id
    and ip_hash = p_ip_hash
    and is_ads = true
    and occurred_at > now() - interval '30 minutes';

  select count(distinct ip_hash) into fingerprint_ips
  from visits
  where site_id = p_site_id
    and visitor_id = p_visitor_id
    and occurred_at > now() - interval '7 days';

  if p_gclid_hash is null then
    gclid_ips := 0;
  else
    select count(distinct ip_hash) into gclid_ips
    from ad_clicks
    where site_id = p_site_id
      and gclid_hash = p_gclid_hash
      and occurred_at > now() - interval '7 days';
  end if;

  select exists(
    select 1 from conversions
    where site_id = p_site_id
      and visitor_id = p_visitor_id
      and occurred_at > now() - interval '1 day'
  ) into has_conversion;

  return jsonb_build_object(
    'recentAdsHitsSameIp', recent_ads,
    'fingerprintIpCount', fingerprint_ips,
    'gclidIpCount', gclid_ips,
    'vpnOrProxyOrDatacenter', false,
    'recentSimilarPatternCount', 0,
    'hasConversion', has_conversion
  );
end;
$$;

create or replace function ingest_tracking_event(
  p_site_id text,
  p_payload jsonb
) returns void
language plpgsql
security definer
as $$
declare
  event jsonb := p_payload -> 'event';
  visitor_uuid uuid := (event ->> 'visitorId')::uuid;
  session_uuid uuid := (event ->> 'sessionId')::uuid;
  is_ads boolean := coalesce(event ->> 'gclid', '') <> ''
    or coalesce(event ->> 'wbraid', '') <> ''
    or coalesce(event ->> 'gbraid', '') <> ''
    or coalesce(event ->> 'utmMedium', '') = 'cpc';
begin
  insert into visitors(id, site_id)
  values (visitor_uuid, p_site_id)
  on conflict (id) do update
    set last_seen_at = now(),
        visit_count = visitors.visit_count + 1;

  insert into sessions(id, site_id, visitor_id, landing_path, is_ads)
  values (session_uuid, p_site_id, visitor_uuid, event ->> 'path', is_ads)
  on conflict (id) do update
    set last_seen_at = now(),
        is_ads = sessions.is_ads or excluded.is_ads;

  insert into visits(
    site_id, session_id, visitor_id, path, referrer, user_agent, language,
    ip_hash, ip_encrypted, city, region, country, is_ads, is_private_relay,
    is_google_bot, is_allowlisted
  ) values (
    p_site_id,
    session_uuid,
    visitor_uuid,
    event ->> 'path',
    event ->> 'referrer',
    event ->> 'userAgent',
    event ->> 'language',
    p_payload ->> 'ipHash',
    p_payload -> 'encryptedIp',
    p_payload -> 'geo' ->> 'city',
    p_payload -> 'geo' ->> 'region',
    p_payload -> 'geo' ->> 'country',
    is_ads,
    coalesce((p_payload -> 'relay' ->> 'matched')::boolean, false),
    coalesce((p_payload ->> 'verifiedGoogleBot')::boolean, false),
    coalesce((p_payload ->> 'allowlisted')::boolean, false)
  );

  insert into events(site_id, session_id, visitor_id, event_type, scroll_depth, engaged_seconds, payload)
  values (
    p_site_id,
    session_uuid,
    visitor_uuid,
    event ->> 'type',
    coalesce((event ->> 'scrollDepth')::int, 0),
    coalesce((event ->> 'engagedSeconds')::int, 0),
    event
  );

  if is_ads then
    insert into ad_clicks(
      site_id, session_id, visitor_id, gclid_hash, gclid_encrypted, wbraid, gbraid,
      utm_source, utm_medium, utm_campaign, ip_hash
    ) values (
      p_site_id,
      session_uuid,
      visitor_uuid,
      p_payload ->> 'gclidHash',
      null,
      event ->> 'wbraid',
      event ->> 'gbraid',
      event ->> 'utmSource',
      event ->> 'utmMedium',
      event ->> 'utmCampaign',
      p_payload ->> 'ipHash'
    );
  end if;

  if event ->> 'type' = 'conversion' then
    insert into conversions(site_id, session_id, visitor_id, conversion_type, placement, is_ads)
    values (
      p_site_id,
      session_uuid,
      visitor_uuid,
      event ->> 'conversionType',
      event ->> 'placement',
      is_ads
    );
  end if;

  insert into risk_assessments(site_id, session_id, visitor_id, ip_hash, score, decision, signals, reasons)
  values (
    p_site_id,
    session_uuid,
    visitor_uuid,
    p_payload ->> 'ipHash',
    coalesce((p_payload -> 'assessment' ->> 'score')::int, 0),
    p_payload -> 'assessment' ->> 'decision',
    coalesce(array(select jsonb_array_elements_text(p_payload -> 'assessment' -> 'signals')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p_payload -> 'assessment' -> 'reasons')), '{}')
  );

  if coalesce((p_payload -> 'relay' ->> 'matched')::boolean, false) then
    insert into relay_detections(site_id, ip_hash, method, apple_city, apple_region, apple_country)
    values (
      p_site_id,
      p_payload ->> 'ipHash',
      p_payload -> 'relay' ->> 'method',
      p_payload -> 'relay' ->> 'city',
      p_payload -> 'relay' ->> 'region',
      p_payload -> 'relay' ->> 'country'
    );
  end if;
end;
$$;

create or replace function admin_summary(p_site_id text)
returns jsonb
language sql
security definer
as $$
  select jsonb_build_object(
    'visits24h', (select count(*) from visits where site_id = p_site_id and occurred_at > now() - interval '24 hours'),
    'ads24h', (select count(*) from visits where site_id = p_site_id and is_ads and occurred_at > now() - interval '24 hours'),
    'conversions24h', (select count(*) from conversions where site_id = p_site_id and occurred_at > now() - interval '24 hours'),
    'quarantines24h', (select count(*) from risk_assessments where site_id = p_site_id and decision = 'quarantine' and occurred_at > now() - interval '24 hours')
  );
$$;

create or replace function admin_list_visits(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(v)), '[]'::jsonb)
  from (
    select id, occurred_at, path, city, region, country, is_ads, is_private_relay, left(ip_hash, 8) as ip_hash_prefix
    from visits
    where site_id = p_site_id
    order by occurred_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) v;
$$;

create or replace function admin_ads_export_candidates(p_site_id text)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select distinct on (ra.ip_hash)
      ra.ip_hash,
      ra.score as risk_score,
      ra.signals,
      ra.reasons,
      v.ip_encrypted,
      concat(left(ra.ip_hash, 4), '****') as ip_masked
    from risk_assessments ra
    join visits v on v.ip_hash = ra.ip_hash and v.site_id = ra.site_id
    where ra.site_id = p_site_id
      and ra.decision = 'quarantine'
      and ra.occurred_at > now() - interval '7 days'
    order by ra.ip_hash, ra.occurred_at desc
    limit 1000
  ) r;
$$;

create or replace function admin_upsert_ip_rule(
  p_site_id text,
  p_ip_hash text,
  p_rule_type text,
  p_note text
) returns void
language plpgsql
security definer
as $$
begin
  insert into ip_rules(site_id, ip_hash, rule_type, note)
  values (p_site_id, p_ip_hash, p_rule_type, p_note)
  on conflict (site_id, ip_hash, rule_type) do update
    set note = excluded.note;
end;
$$;

create or replace function admin_audit(
  p_site_id text,
  p_action text,
  p_meta jsonb
) returns void
language sql
security definer
as $$
  insert into admin_audit_log(site_id, action, meta)
  values (p_site_id, p_action, coalesce(p_meta, '{}'::jsonb));
$$;
