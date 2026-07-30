create or replace function admin_list_actors(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      visitor_id,
      left(ip_hash, 8) as ip_hash_prefix,
      max(score) as max_score,
      count(*) as assessments,
      max(occurred_at) as last_seen_at,
      (array_agg(decision order by occurred_at desc))[1] as last_decision
    from risk_assessments
    where site_id = p_site_id
      and score >= 40
      and occurred_at > now() - interval '7 days'
    group by visitor_id, ip_hash
    order by max_score desc, last_seen_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_list_gclid_duplicates(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      left(gclid_hash, 10) as gclid_hash_prefix,
      count(distinct ip_hash) as ip_count,
      count(*) as click_count,
      min(occurred_at) as first_seen_at,
      max(occurred_at) as last_seen_at
    from ad_clicks
    where site_id = p_site_id
      and gclid_hash is not null
      and occurred_at > now() - interval '14 days'
    group by gclid_hash
    having count(distinct ip_hash) > 1
    order by ip_count desc, last_seen_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_list_relay(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      occurred_at,
      method,
      apple_city,
      apple_region,
      apple_country,
      left(ip_hash, 8) as ip_hash_prefix
    from relay_detections
    where site_id = p_site_id
    order by occurred_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_list_conversions(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      occurred_at,
      conversion_type,
      placement,
      is_ads,
      visitor_id,
      session_id
    from conversions
    where site_id = p_site_id
    order by occurred_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_list_blocked(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      ra.occurred_at,
      ra.score,
      ra.decision,
      ra.signals,
      ra.reasons,
      left(ra.ip_hash, 8) as ip_hash_prefix,
      exists(
        select 1 from ip_rules ir
        where ir.site_id = ra.site_id
          and ir.ip_hash = ra.ip_hash
          and ir.rule_type = 'quarantine'
      ) as panel_quarantine
    from risk_assessments ra
    where ra.site_id = p_site_id
      and ra.decision = 'quarantine'
    order by ra.occurred_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_list_bots(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      occurred_at,
      path,
      city,
      region,
      country,
      left(ip_hash, 8) as ip_hash_prefix,
      is_ads
    from visits
    where site_id = p_site_id
      and is_google_bot = true
    order by occurred_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_list_rules(p_site_id text, p_rule_type text default null)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select
      id,
      created_at,
      rule_type,
      note,
      left(ip_hash, 8) as ip_hash_prefix,
      ip_hash
    from ip_rules
    where site_id = p_site_id
      and (p_rule_type is null or rule_type = p_rule_type)
    order by created_at desc
    limit 500
  ) r;
$$;

create or replace function admin_list_audit(p_site_id text, p_page integer, p_page_size integer)
returns jsonb
language sql
security definer
as $$
  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  from (
    select occurred_at, action, meta
    from admin_audit_log
    where site_id = p_site_id
    order by occurred_at desc
    offset greatest(p_page - 1, 0) * p_page_size
    limit p_page_size
  ) r;
$$;

create or replace function admin_delete_ip_rule(
  p_site_id text,
  p_ip_hash text,
  p_rule_type text
) returns void
language plpgsql
security definer
as $$
begin
  delete from ip_rules
  where site_id = p_site_id
    and ip_hash = p_ip_hash
    and rule_type = p_rule_type;
end;
$$;
