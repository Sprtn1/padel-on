-- Extend existing ClubA entries without changing recorded water quantities or prices.
alter table public.cluba_usage_entries
 add column item_name text,
 add column item_quantity integer,
 add column item_unit_cents integer;
alter table public.cluba_usage_entries drop constraint cluba_usage_entries_check;
alter table public.cluba_usage_entries add constraint cluba_usage_entry_kind check (
 (item_name is null and item_quantity is null and item_unit_cents is null and large_cases+small_cases>0)
 or
 (item_name is not null and char_length(btrim(item_name)) between 1 and 120
  and item_name=btrim(item_name) and item_quantity is not null and item_quantity between 1 and 10000
  and item_unit_cents is not null and item_unit_cents between 0 and 100000000
  and large_cases=0 and small_cases=0)
);
-- Existing staff-add RLS applies; no access to edit water prices is granted.
grant insert (item_name,item_quantity,item_unit_cents) on public.cluba_usage_entries to authenticated;
