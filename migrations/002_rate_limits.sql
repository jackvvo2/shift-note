-- One counter per visitor and time window. Keys hold a hash, never a raw IP address.
create table if not exists rate_limits (
  key text primary key,
  used integer not null,
  expires_at timestamptz not null
);
create index if not exists rate_limits_expires_at on rate_limits (expires_at);
