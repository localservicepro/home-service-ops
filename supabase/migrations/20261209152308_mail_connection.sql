-- Customer emails sent from the business's own Gmail / Microsoft 365 mailbox (OAuth).
create table if not exists hso.mail_connection (
  business_id int primary key references hso.businesses (id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null,
  display_name text not null default '',
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  connected_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_error text,
  failing_since timestamptz
);
create table if not exists hso.mail_oauth_states (
  state text primary key,
  business_id int not null references hso.businesses (id) on delete cascade,
  provider text not null,
  code_verifier text not null,
  created_at timestamptz not null default now()
);
alter table hso.mail_connection enable row level security;
alter table hso.mail_oauth_states enable row level security;
