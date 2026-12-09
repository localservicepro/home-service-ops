-- QuickBooks Online: each business connects its own company (OAuth 2). Same model as Xero.
create table if not exists hso.qbo_connection (
  business_id int primary key references hso.businesses (id) on delete cascade,
  realm_id text not null,
  environment text not null default 'production',
  company_name text not null default '',
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  auto_sync boolean not null default true,
  invoice_mode text not null default 'invoice',
  email_invoices boolean not null default true,
  income_account_id text,
  income_account_name text,
  deposit_account_id text,
  deposit_account_name text,
  item_id text,
  item_account_id text,
  gst_tax_code_id text,
  free_tax_code_id text,
  tax_codes_checked_at timestamptz,
  mode_changed_at timestamptz,
  last_sync_at timestamptz,
  last_error text,
  connected_at timestamptz not null default now()
);
create unique index if not exists qbo_connection_realm on hso.qbo_connection (realm_id, environment);
create table if not exists hso.qbo_oauth_states (
  state text primary key,
  business_id int not null references hso.businesses (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table hso.qbo_connection enable row level security;
alter table hso.qbo_oauth_states enable row level security;

alter table hso.clients add column if not exists qbo_customer_id text;
alter table hso.jobs add column if not exists qbo_invoice_id text;
alter table hso.jobs add column if not exists qbo_payment_id text;
alter table hso.jobs add column if not exists qbo_status text;
alter table hso.jobs add column if not exists qbo_error text;
alter table hso.jobs add column if not exists qbo_attempts int not null default 0;
alter table hso.jobs add column if not exists qbo_synced_at timestamptz;
alter table hso.jobs add column if not exists qbo_invoice_url text;
create index if not exists jobs_qbo_awaiting on hso.jobs (business_id) where qbo_invoice_id is not null and status = 'Done';
