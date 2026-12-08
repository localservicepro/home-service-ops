-- Proof of payment photos (a bank transfer screenshot, a cash receipt): [{url, at, by}]
alter table hso.jobs add column if not exists pay_proof jsonb not null default '[]'::jsonb;
