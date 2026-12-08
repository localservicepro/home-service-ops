-- Repeating jobs: when a visit is finished, the next one is booked automatically.
-- next_job_id: the visit booked after this one. repeat_of_id: the visit this one follows.
-- repeat_note: why the next visit wasn't booked (e.g. the plan's monthly job limit).
alter table hso.jobs
  add column if not exists next_job_id integer references hso.jobs(id) on delete set null,
  add column if not exists repeat_of_id integer references hso.jobs(id) on delete set null,
  add column if not exists repeat_note text;
create index if not exists jobs_repeat_pending_idx on hso.jobs (business_id)
  where next_job_id is null and repeat_note is null and status in ('Done', 'Paid') and freq in ('Weekly', 'Bi-weekly', 'Monthly', 'Seasonal');
