-- Direct debit on invoices was meant to be on once GoCardless is connected; the column defaulted to off.
alter table hso.settings alter column direct_debit set default true;
update hso.settings set direct_debit = true where business_id in (select business_id from hso.gocardless_connection);
