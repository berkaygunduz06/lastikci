-- Visitor risk monitoring schema
create extension if not exists pgcrypto;

create table if not exists sites (
  id text primary key,
  domain text not null unique,
  target_country text not null,
  target_region text not null,
  target_city text not null,
  risk_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists visitors (
  id uuid primary key,
  site_id text not null references sites(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  visit_count integer not null default 1
);

create table if not exists sessions (
  id uuid primary key,
  site_id text not null references sites(id) on delete cascade,
  visitor_id uuid not null references visitors(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  landing_path text,
  is_ads boolean not null default false
);

create table if not exists visits (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  session_id uuid not null references sessions(id) on delete cascade,
  visitor_id uuid not null references visitors(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  path text not null,
  referrer text,
  user_agent text,
  language text,
  ip_hash text not null,
  ip_encrypted jsonb not null,
  city text,
  region text,
  country text,
  is_ads boolean not null default false,
  is_private_relay boolean not null default false,
  is_google_bot boolean not null default false,
  is_allowlisted boolean not null default false
);

create table if not exists events (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  session_id uuid not null references sessions(id) on delete cascade,
  visitor_id uuid not null references visitors(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  event_type text not null,
  scroll_depth integer not null default 0,
  engaged_seconds integer not null default 0,
  payload jsonb not null default '{}'::jsonb
);

create table if not exists ad_clicks (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  session_id uuid not null references sessions(id) on delete cascade,
  visitor_id uuid not null references visitors(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  gclid_hash text,
  gclid_encrypted jsonb,
  wbraid text,
  gbraid text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  ip_hash text not null
);

create table if not exists conversions (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  session_id uuid not null references sessions(id) on delete cascade,
  visitor_id uuid not null references visitors(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  conversion_type text not null,
  placement text,
  is_ads boolean not null default false
);

create table if not exists risk_assessments (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  session_id uuid references sessions(id) on delete set null,
  visitor_id uuid references visitors(id) on delete set null,
  ip_hash text not null,
  occurred_at timestamptz not null default now(),
  score integer not null,
  decision text not null,
  signals text[] not null default '{}',
  reasons text[] not null default '{}'
);

create table if not exists ip_rules (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  ip_hash text not null,
  rule_type text not null check (rule_type in ('allow', 'quarantine')),
  note text,
  created_at timestamptz not null default now(),
  unique (site_id, ip_hash, rule_type)
);

create table if not exists relay_detections (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  ip_hash text not null,
  occurred_at timestamptz not null default now(),
  method text not null,
  apple_city text,
  apple_region text,
  apple_country text
);

create table if not exists rate_limit_buckets (
  bucket_key text primary key,
  count integer not null,
  reset_at timestamptz not null
);

create table if not exists admin_audit_log (
  id bigserial primary key,
  site_id text not null references sites(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  action text not null,
  meta jsonb not null default '{}'::jsonb
);

create table if not exists daily_summaries (
  site_id text not null references sites(id) on delete cascade,
  day date not null,
  visits integer not null default 0,
  ads_visits integer not null default 0,
  conversions integer not null default 0,
  quarantines integer not null default 0,
  primary key (site_id, day)
);
