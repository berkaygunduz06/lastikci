create index if not exists visits_site_occurred_idx on visits (site_id, occurred_at desc);
create index if not exists visits_ip_hash_idx on visits (site_id, ip_hash, occurred_at desc);
create index if not exists ad_clicks_gclid_hash_idx on ad_clicks (site_id, gclid_hash, occurred_at desc);
create index if not exists risk_assessments_decision_idx on risk_assessments (site_id, decision, occurred_at desc);
create index if not exists ip_rules_site_hash_idx on ip_rules (site_id, ip_hash);

alter table sites enable row level security;
alter table visitors enable row level security;
alter table sessions enable row level security;
alter table visits enable row level security;
alter table events enable row level security;
alter table ad_clicks enable row level security;
alter table conversions enable row level security;
alter table risk_assessments enable row level security;
alter table ip_rules enable row level security;
alter table relay_detections enable row level security;
alter table rate_limit_buckets enable row level security;
alter table admin_audit_log enable row level security;
alter table daily_summaries enable row level security;

-- No public policies: all access via service role in Vercel Functions.
