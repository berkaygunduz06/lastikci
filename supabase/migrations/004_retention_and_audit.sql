create or replace function run_retention_and_summaries(
  p_site_id text,
  p_retention_days integer
) returns jsonb
language plpgsql
security definer
as $$
declare
  cutoff timestamptz := now() - make_interval(days => p_retention_days);
  deleted_visits integer;
  deleted_events integer;
begin
  insert into daily_summaries(site_id, day, visits, ads_visits, conversions, quarantines)
  select
    p_site_id,
    (occurred_at at time zone 'utc')::date as day,
    count(*) as visits,
    count(*) filter (where is_ads) as ads_visits,
    0,
    0
  from visits
  where site_id = p_site_id
    and occurred_at >= date_trunc('day', now() - interval '2 days')
  group by 1, 2
  on conflict (site_id, day) do update
    set visits = excluded.visits,
        ads_visits = excluded.ads_visits;

  delete from events where site_id = p_site_id and occurred_at < cutoff;
  get diagnostics deleted_events = row_count;
  delete from visits where site_id = p_site_id and occurred_at < cutoff;
  get diagnostics deleted_visits = row_count;
  delete from ad_clicks where site_id = p_site_id and occurred_at < cutoff;
  delete from conversions where site_id = p_site_id and occurred_at < cutoff;
  delete from risk_assessments where site_id = p_site_id and occurred_at < cutoff;
  delete from relay_detections where site_id = p_site_id and occurred_at < cutoff;

  return jsonb_build_object(
    'deletedVisits', deleted_visits,
    'deletedEvents', deleted_events,
    'cutoff', cutoff
  );
end;
$$;
