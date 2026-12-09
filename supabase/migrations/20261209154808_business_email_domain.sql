-- A business's own email address on its own domain: sending verified with Resend (DNS),
-- and client replies received on reply.<domain> into the app's Inbox.
create table if not exists hso.mail_domain (
  business_id int primary key references hso.businesses (id) on delete cascade,
  from_email text not null,
  domain text not null,
  send_domain_id text,
  send_status text not null default 'not_started',
  reply_domain_id text,
  reply_status text not null default 'not_started',
  records jsonb not null default '[]'::jsonb,
  verified_at timestamptz,
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create unique index if not exists mail_domain_domain on hso.mail_domain (lower(domain));

-- Emails to and from clients (sent by the app, and replies received), for the Inbox.
create table if not exists hso.email_messages (
  id serial primary key,
  business_id int not null references hso.businesses (id) on delete cascade,
  client_id int references hso.clients (id) on delete set null,
  job_id int references hso.jobs (id) on delete set null,
  quote_id int references hso.quotes (id) on delete set null,
  direction text not null check (direction in ('in', 'out')),
  kind text not null default 'email',
  counterpart text not null,
  counterpart_name text not null default '',
  subject text not null default '',
  body_text text not null default '',
  reply_token text unique,
  resend_id text unique,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_messages_thread on hso.email_messages (business_id, lower(counterpart), created_at desc);
create index if not exists email_messages_unread on hso.email_messages (business_id) where direction = 'in' and read_at is null;
alter table hso.mail_domain enable row level security;
alter table hso.email_messages enable row level security;
