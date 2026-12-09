alter table hso.settings add column if not exists auto_bill jsonb not null default '{}'::jsonb;
alter table hso.clients add column if not exists auto_bill text not null default 'default' check (auto_bill in ('default','on','off'));
alter table hso.jobs add column if not exists auto_billed_at timestamptz;
alter table hso.jobs add column if not exists auto_bill_note text;
create index if not exists jobs_auto_bill_pending_idx on hso.jobs (business_id, status_changed_at) where status = 'Done' and auto_billed_at is null;
