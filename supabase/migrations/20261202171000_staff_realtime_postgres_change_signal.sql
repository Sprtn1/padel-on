create table if not exists public.staff_sync_events (
 id bigint generated always as identity primary key,
 created_at timestamptz not null default now()
);
alter table public.staff_sync_events enable row level security;
revoke all on public.staff_sync_events from public, anon, authenticated;
grant select on public.staff_sync_events to authenticated;
drop policy if exists staff_sync_read on public.staff_sync_events;
create policy staff_sync_read on public.staff_sync_events for select to authenticated
using (exists (select 1 from public.staff_profiles where id = (select auth.uid())));
alter publication supabase_realtime add table public.staff_sync_events;
create or replace function padelon_internal.notify_staff_data_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.staff_sync_events default values;
  return null;
exception when others then
  raise warning 'Padel On realtime notification failed: %', SQLSTATE;
  return null;
end;
$$;
revoke all on function padelon_internal.notify_staff_data_change() from public, anon, authenticated;
drop policy if exists padelon_staff_sync_read on realtime.messages;
select cron.schedule('padelon-staff-sync-prune','17 3 * * *',$job$delete from public.staff_sync_events where created_at < now() - interval '2 days'$job$);
