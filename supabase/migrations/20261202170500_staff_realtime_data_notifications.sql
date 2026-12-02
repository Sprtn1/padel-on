create schema if not exists padelon_internal;
revoke all on schema padelon_internal from public, anon, authenticated;
create or replace function padelon_internal.notify_staff_data_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'data_changed', 'padelon-staff-sync', true);
  return null;
exception when others then
  raise warning 'Padel On realtime notification failed: %', SQLSTATE;
  return null;
end;
$$;
revoke all on function padelon_internal.notify_staff_data_change() from public, anon, authenticated;
drop policy if exists padelon_staff_sync_read on realtime.messages;
create policy padelon_staff_sync_read on realtime.messages for select to authenticated
using (realtime.topic() = 'padelon-staff-sync' and extension = 'broadcast'
  and exists (select 1 from public.staff_profiles where id = (select auth.uid())));
do $$
declare t text;
begin
  foreach t in array array['audit_logs','cafeteria_day_closings','cafeteria_debt_entries','cafeteria_debt_people','cafeteria_finance_days','cafeteria_finance_entries','cafeteria_payable_payments','cafeteria_payables','cafeteria_shift_handovers','cafeteria_todo_items','consignment_items','consignment_movements','court_payment_cash_movements','court_payment_splits','initial_balances','matchmakers','matchpoint_sync_status','nazih_games','nazih_settlements','order_catalog_items','other_games','other_players','padel_court_reservations','private_clients','private_coaches','private_ledger_entries','reset_events','staff_profiles','team_games','team_matches','team_members','tournament_activity_events','tournament_registration_status','tournament_shuffle_locks','tournaments','whish_ledger_entries','whish_wallet_settings']
  loop
    execute format('drop trigger if exists padelon_staff_sync on public.%I', t);
    execute format('create trigger padelon_staff_sync after insert or update or delete or truncate on public.%I for each statement execute function padelon_internal.notify_staff_data_change()', t);
  end loop;
end $$;
