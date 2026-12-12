-- Built-in SMS: texts sent through the platform's ClickSend account for businesses that
-- haven't connected their own SMS Gateway (myCRMSIM).
create table if not exists hso.sms_builtin (
  business_id int primary key references hso.businesses (id) on delete cascade,
  enabled boolean not null default true,
  -- Business-name sender (alpha tag). Must be registered with the ACMA through ClickSend first;
  -- set by platform admins. Null = ClickSend's shared number.
  sender_id text,
  prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table hso.sms_builtin enable row level security;

alter table hso.sms_log add column if not exists provider text not null default 'mycrmsim';
alter table hso.sms_log add column if not exists parts int not null default 1;
alter table hso.sms_log add column if not exists cost numeric(10,4);
alter table hso.sms_log add column if not exists body text not null default '';
create index if not exists sms_log_builtin_month on hso.sms_log (business_id, created_at) where provider = 'clicksend';
