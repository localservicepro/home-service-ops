-- Per-quote terms (null = the business's default quote terms).
alter table hso.quotes add column if not exists terms text;
-- Traced property area attached to a quote (a copy, so later edits don't change a sent quote).
alter table hso.quotes add column if not exists area jsonb;
-- Areas traced on a satellite map for a client's properties (lawn, garden beds, driveway...).
alter table hso.clients add column if not exists areas jsonb not null default '[]'::jsonb;
