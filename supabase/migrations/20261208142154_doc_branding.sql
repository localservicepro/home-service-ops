alter table hso.settings add column if not exists docs jsonb not null default '{}'::jsonb;
alter table hso.quotes add column if not exists expires_at timestamptz;
