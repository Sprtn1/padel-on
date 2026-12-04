-- Add only source-table metadata, not business records. Existing clients ignore it.
alter table public.staff_sync_events add column if not exists source_table text;
create or replace function padelon_internal.notify_staff_data_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.staff_sync_events(source_table) values (TG_TABLE_NAME);
  return null;
exception when others then
  raise warning 'Padel On realtime notification failed: %', SQLSTATE;
  return null;
end;
$$;
revoke all on function padelon_internal.notify_staff_data_change() from public, anon, authenticated;
