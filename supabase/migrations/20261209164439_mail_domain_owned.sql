-- Whether the app created each Resend domain (and may delete it on Remove), or found it already there.
alter table hso.mail_domain add column if not exists send_owned boolean not null default true;
alter table hso.mail_domain add column if not exists reply_owned boolean not null default true;
