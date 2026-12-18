begin;
-- New permissions are explicit opt-ins; legacy defaults are preserved.
create or replace function public.staff_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_profiles p where p.id=auth.uid() and not p.suspended
 and p_permission=any(array['court-timetable_view','court-timetable_manage','court-timetable_confirm','reminders_view','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','private-clients_freeze','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','cluba-usage_view','cluba-usage_add','dashboard_view','activity_view','reports_view','reports_export','settings_view'])
 and (p.role='admin' or (p.role='staff' and case
   when p_permission='private-clients_freeze' then coalesce((p.page_permissions->>'private-clients_freeze')::boolean,false) and coalesce((p.page_permissions->>'private-clients_view')::boolean,true)
   when p_permission='reminders_view' then coalesce((p.page_permissions->>'reminders_view')::boolean,false) and coalesce((p.page_permissions->>'court-timetable_view')::boolean,true)
   else coalesce((p.page_permissions->>p_permission)::boolean,true)
    and coalesce((p.page_permissions->>(regexp_replace(p_permission,'_[^_]+$','')||'_view'))::boolean,true)
 end)));
$$;

-- Apply the same delegated permission to RLS and the confirmation RPC.
alter policy manual_reminder_read on public.manual_whatsapp_reminder_confirmations
 to authenticated
 using ((select public.staff_has_permission('reminders_view')));
alter policy manual_reminder_insert on public.manual_whatsapp_reminder_confirmations
 to authenticated
 with check ((select public.staff_has_permission('reminders_view'))
  and confirmed_by=(select auth.uid())
  and exists(select 1 from public.padel_court_reservations r
    where r.id=reservation_id and r.revision=booking_revision and r.status<>'cancelled'
    and r.booking_type<>'block' and r.private_session_entry_id is null));
alter policy manual_reminder_update on public.manual_whatsapp_reminder_confirmations
 to authenticated
 using ((select public.staff_has_permission('reminders_view')))
 with check ((select public.staff_has_permission('reminders_view'))
  and confirmed_by=(select auth.uid())
  and exists(select 1 from public.padel_court_reservations r
    where r.id=reservation_id and r.revision=booking_revision and r.status<>'cancelled'
    and r.booking_type<>'block' and r.private_session_entry_id is null));

create or replace function public.confirm_manual_whatsapp_reminder(p_reservation_id uuid,p_booking_revision integer)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare saved public.manual_whatsapp_reminder_confirmations%rowtype;
begin
 if not coalesce(public.staff_has_permission('reminders_view'),false) then
  raise exception 'Reminders access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.padel_court_reservations r where r.id=p_reservation_id
   and r.revision=p_booking_revision and r.booking_type<>'block' and r.status<>'cancelled'
   and r.private_session_entry_id is null) then
  raise exception 'Reservation changed or is unavailable. Refresh before confirming.';
 end if;
 insert into public.manual_whatsapp_reminder_confirmations(reservation_id,booking_revision,confirmed_by,confirmed_at)
 values(p_reservation_id,p_booking_revision,auth.uid(),now())
 on conflict(reservation_id) do update set booking_revision=excluded.booking_revision,
 confirmed_by=excluded.confirmed_by,confirmed_at=excluded.confirmed_at
 returning * into saved;
 return jsonb_build_object('booking_revision',saved.booking_revision,'confirmed_at',saved.confirmed_at);
end $$;
revoke all on function public.confirm_manual_whatsapp_reminder(uuid,integer) from public,anon,authenticated;
grant execute on function public.confirm_manual_whatsapp_reminder(uuid,integer) to authenticated;


-- Freeze history is metadata on the existing client record; the ledger is never
-- modified by a freeze/resume operation. Existing client reads include it.
alter table public.private_clients add column if not exists bundle_freeze_history jsonb not null default '[]'::jsonb
 check (jsonb_typeof(bundle_freeze_history)='array');

create or replace function public.private_set_bundle_freeze(
 p_client_id uuid,p_bundle_id uuid,p_freeze_id uuid,p_resume boolean,
 p_reason text,p_expected_return date
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_client public.private_clients%rowtype;
 v_latest public.private_ledger_entries%rowtype;
 v_today date:=(now() at time zone 'Asia/Beirut')::date;
 v_history jsonb; v_active jsonb; v_count integer;
begin
 if auth.uid() is null or not public.staff_has_permission('private-clients_freeze')
 then raise exception 'Bundle freezing permission required' using errcode='42501'; end if;
 if p_client_id is null or p_bundle_id is null or p_freeze_id is null or p_resume is null
 then raise exception 'Missing bundle or freeze reference'; end if;
 select * into v_client from public.private_clients where id=p_client_id and deleted_at is null for update;
 if not found then raise exception 'Client not found'; end if;
 v_history:=v_client.bundle_freeze_history;
 select f into v_active from jsonb_array_elements(v_history) f where f->>'resumed_on' is null limit 1;
 if p_resume then
  if v_active is null and exists(select 1 from jsonb_array_elements(v_history) f where f->>'id'=p_freeze_id::text and f->>'bundle_id'=p_bundle_id::text and f->>'resumed_on' is not null) then return v_history; end if;
  if v_active is null or v_active->>'id'<>p_freeze_id::text or v_active->>'bundle_id'<>p_bundle_id::text
  then raise exception 'Freeze changed; refresh and try again'; end if;
  select coalesce(jsonb_agg(case when f->>'id'=p_freeze_id::text then f||jsonb_build_object('resumed_on',v_today,'resumed_by',auth.uid()) else f end order by ord),'[]'::jsonb)
  into v_history from jsonb_array_elements(v_history) with ordinality as x(f,ord);
 else
  if v_active is not null then
   if v_active->>'id'=p_freeze_id::text and v_active->>'bundle_id'=p_bundle_id::text then return v_history; end if;
   raise exception 'A bundle is already frozen'; end if;
  if char_length(btrim(coalesce(p_reason,''))) not between 1 and 500 then raise exception 'Enter a reason (1–500 characters)'; end if;
  if p_expected_return is not null and p_expected_return<v_today then raise exception 'Expected return cannot be in the past'; end if;
  if exists(select 1 from jsonb_array_elements(v_history) f where f->>'id'=p_freeze_id::text) then raise exception 'Freeze reference already used'; end if;
  select * into v_latest from public.private_ledger_entries where client_id=p_client_id and voided_at is null order by entry_date desc,created_at desc,id desc limit 1;
  if not found or v_latest.bundle_id is distinct from p_bundle_id or v_latest.entry_type not in ('session','deposit') or v_latest.bundle_size is null or v_latest.bundle_size not in (6,12) then raise exception 'Bundle is no longer current'; end if;
  select count(*) into v_count from public.private_ledger_entries where client_id=p_client_id and bundle_id=p_bundle_id and voided_at is null and entry_type='session';
  if v_count>=v_latest.bundle_size then raise exception 'Bundle already completed'; end if;
  v_history:=v_history||jsonb_build_array(jsonb_build_object('id',p_freeze_id,'bundle_id',p_bundle_id,'frozen_on',v_today,'frozen_by',auth.uid(),'reason',btrim(p_reason),'expected_return',p_expected_return,'resumed_on',null,'resumed_by',null));
 end if;
 -- The existing private-client audit and realtime triggers capture this update.
 update public.private_clients set bundle_freeze_history=v_history where id=p_client_id;
 return v_history;
end $$;
revoke all on function public.private_set_bundle_freeze(uuid,uuid,uuid,boolean,text,date) from public,anon;
grant execute on function public.private_set_bundle_freeze(uuid,uuid,uuid,boolean,text,date) to authenticated;

-- Enforce the freeze on every ledger insertion path (both direct and timetable
-- sessions, administrator expiry and manual balance closure).
create or replace function public.private_guard_frozen_bundle()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_history jsonb; v_active jsonb; v_client_id uuid;
begin
 v_client_id:=case when tg_op='INSERT' then new.client_id else old.client_id end;
 select bundle_freeze_history into v_history from public.private_clients where id=v_client_id for update;
 select f into v_active from jsonb_array_elements(coalesce(v_history,'[]'::jsonb)) f where f->>'resumed_on' is null limit 1;
 if v_active is not null then
  -- Allow top-ups only if explicitly attached to the frozen plan.
  if tg_op<>'INSERT' then raise exception 'Resume the frozen bundle before correcting entries'; end if;
  if new.entry_type in ('session','bundle_expire','balance_close')
   or new.entry_type<>'deposit' or new.bundle_id is distinct from (v_active->>'bundle_id')::uuid
  then raise exception 'Resume the frozen bundle before recording sessions, unclassified top-ups or clearing credit'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function public.private_guard_frozen_bundle() from public,anon,authenticated;
create trigger private_guard_frozen_bundle before insert on public.private_ledger_entries
 for each row execute function public.private_guard_frozen_bundle();
create trigger private_guard_frozen_bundle_correction before update of voided_at,entry_type,bundle_id,bundle_size,entry_date,session_fee_cents,paid_cents,deposit_cents,client_id or delete on public.private_ledger_entries
 for each row execute function public.private_guard_frozen_bundle();

create or replace function public.private_expire_bundle(
 p_entry_id uuid,p_client_id uuid,p_bundle_id uuid,p_expected_balance bigint
) returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_client public.private_clients%rowtype;
 v_latest public.private_ledger_entries%rowtype;
 v_existing public.private_ledger_entries%rowtype;
 v_today date:=(now() at time zone 'Asia/Beirut')::date;
 v_start date;
 v_count integer;
 v_balance bigint;
 v_frozen_days integer;
begin
 if auth.uid() is null or not public.is_staff() or not public.is_admin()
  then raise exception 'Expired bundle credit permission required' using errcode='42501'; end if;
 if p_entry_id is null or p_client_id is null or p_bundle_id is null or p_expected_balance is null then
  raise exception 'Missing bundle reference or expected balance'; end if;
 select * into v_client from public.private_clients where id=p_client_id and deleted_at is null for update;
 if not found then raise exception 'Client not found'; end if;
 select * into v_existing from public.private_ledger_entries where id=p_entry_id;
 if found then
  if v_existing.client_id=p_client_id and v_existing.bundle_id=p_bundle_id and v_existing.entry_type='bundle_expire'
   and v_existing.created_by=auth.uid() and v_existing.voided_at is null
   and v_existing.session_fee_cents=p_expected_balance then return v_existing.session_fee_cents; end if;
  raise exception 'Request reference already used';
 end if;
 select * into v_latest from public.private_ledger_entries
 where client_id=p_client_id and voided_at is null order by entry_date desc,created_at desc,id desc limit 1;
 if v_latest.bundle_id is distinct from p_bundle_id or v_latest.entry_type not in ('session','deposit')
  or v_latest.bundle_size is null then raise exception 'Bundle is no longer current'; end if;
 select min(entry_date),count(*) filter(where entry_type='session') into v_start,v_count
 from public.private_ledger_entries where client_id=p_client_id and bundle_id=p_bundle_id
 and voided_at is null and entry_type in ('session','deposit');
 if v_start is null or v_count>=v_latest.bundle_size then raise exception 'Bundle has already been completed'; end if;
 if exists(select 1 from jsonb_array_elements(v_client.bundle_freeze_history) f where f->>'resumed_on' is null) then raise exception 'Frozen bundle cannot be cleared'; end if;
 select coalesce(sum(greatest(0,(f->>'resumed_on')::date-(f->>'frozen_on')::date)),0)::integer into v_frozen_days from jsonb_array_elements(v_client.bundle_freeze_history) f where f->>'bundle_id'=p_bundle_id::text and f->>'resumed_on' is not null;
 if v_today<=((v_start+interval '2 months')::date+v_frozen_days+10) then raise exception 'Bundle grace period has not ended'; end if;
 select v_client.opening_balance_cents+coalesce(sum(deposit_cents+paid_cents-session_fee_cents),0)
 into v_balance from public.private_ledger_entries where client_id=p_client_id and voided_at is null;
 if v_balance<0 then raise exception 'Outstanding debt cannot be cleared as expired credit'; end if;
 if v_balance<>p_expected_balance then raise exception 'Balance changed; refresh and confirm again'; end if;
 -- Never forfeit unrelated pre-existing credit, including legacy manually
 -- classified records whose linked monetary amounts do not reconcile.
 if v_balance>0 and v_balance>(select coalesce(sum(deposit_cents+paid_cents-session_fee_cents),0)
   from public.private_ledger_entries where client_id=p_client_id and bundle_id=p_bundle_id and voided_at is null)
 then raise exception 'Unrelated or unclassified credit exists; review the account before clearing'; end if;
 perform set_config('app.private_bundle_id',p_bundle_id::text,true);
 perform set_config('app.private_bundle_size',v_latest.bundle_size::text,true);
 insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,coach_id,session_fee_cents,paid_cents,deposit_cents,notes,created_by,payment_channel)
 values(p_entry_id,p_client_id,'bundle_expire',v_today,null,v_balance,0,0,
 'Expired bundle credit cleared by administrator (non-cash; no refund)',auth.uid(),'noncash');
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_balance;
end $$;
revoke all on function public.private_expire_bundle(uuid,uuid,uuid,bigint) from public,anon;
grant execute on function public.private_expire_bundle(uuid,uuid,uuid,bigint) to authenticated;

-- Check permissions before privileged bundle wrappers inspect or lock customer records.
CREATE OR REPLACE FUNCTION public.private_log_bundle_entry(p_entry_id uuid, p_client_id uuid, p_entry_type text, p_entry_date date, p_coach_id uuid, p_session_fee_cents bigint, p_paid_cents bigint, p_deposit_cents bigint, p_notes text, p_bundle_id uuid, p_bundle_size integer, p_bundle_new boolean, p_prior_session_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_entry uuid; v_existing public.private_ledger_entries%rowtype;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 if not public.staff_has_permission('private-clients_add') then raise exception 'Staff permission denied' using errcode='42501'; end if;
 -- Preserve the legacy RPC's request-ID idempotency.
 select * into v_existing from public.private_ledger_entries where id=p_entry_id;
 if found then
  if v_existing.client_id<>p_client_id or v_existing.bundle_id is distinct from p_bundle_id
    or v_existing.bundle_size is distinct from p_bundle_size
  then raise exception 'Request reference already used for a different bundle'; end if;
  return public.private_log_entry(p_entry_id,p_client_id,p_entry_type,p_entry_date,p_coach_id,
   p_session_fee_cents,p_paid_cents,p_deposit_cents,p_notes);
 end if;
 perform public.private_bundle_prepare(p_client_id,p_bundle_id,p_bundle_size,p_bundle_new,
  p_entry_type='session',p_prior_session_ids);
 perform set_config('app.private_bundle_id',coalesce(p_bundle_id::text,''),true);
 perform set_config('app.private_bundle_size',coalesce(p_bundle_size::text,''),true);
 v_entry:=public.private_log_entry(p_entry_id,p_client_id,p_entry_type,p_entry_date,p_coach_id,
  p_session_fee_cents,p_paid_cents,p_deposit_cents,p_notes);
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_entry;
end $function$;

CREATE OR REPLACE FUNCTION public.club_private_training_complete_bundle(p_booking_id uuid, p_coach_id uuid, p_bundle_id uuid, p_bundle_size integer, p_bundle_new boolean, p_prior_session_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_client_id uuid; v_entry uuid;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 if not public.staff_has_permission('court-timetable_manage') or not public.staff_has_permission('private-clients_confirm') or not public.staff_has_permission('private-clients_add') then raise exception 'Staff permission denied' using errcode='42501'; end if;
 select private_client_id into v_client_id from public.padel_court_reservations
  where id=p_booking_id for update;
 if not found or v_client_id is null then raise exception 'Training booking unavailable'; end if;
 perform public.private_bundle_prepare(v_client_id,p_bundle_id,p_bundle_size,p_bundle_new,true,p_prior_session_ids);
 perform set_config('app.private_bundle_id',coalesce(p_bundle_id::text,''),true);
 perform set_config('app.private_bundle_size',coalesce(p_bundle_size::text,''),true);
 v_entry:=public.club_private_training_complete(p_booking_id,p_coach_id);
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_entry;
end $function$;

-- Optimize the two existing RLS expressions flagged by the performance advisor.
-- The predicates and role scope remain unchanged.
alter policy nazih_insert on public.nazih_games
 with check ((select public.is_staff()) and created_by=(select auth.uid()));
alter policy staff_read_profile on public.staff_profiles
 using ((id=(select auth.uid()) and not suspended) or (select public.is_admin()));

-- Give existing automatic audit events a readable freeze/resume summary.
CREATE OR REPLACE FUNCTION public.list_staff_activity_feed(p_offset integer DEFAULT 0, p_action text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_period text DEFAULT '24h'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(id uuid, happened_at timestamp with time zone, actor_name text, kind text, area text, summary text, detail text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
with bounds as (
 select case p_period when '24h' then now()-interval '24 hours' when '7d' then now()-interval '168 hours'
 when 'month' then date_trunc('month',now() at time zone 'Asia/Beirut') at time zone 'Asia/Beirut'
 when '3m' then ((now() at time zone 'Asia/Beirut')-interval '3 months') at time zone 'Asia/Beirut'
 when 'custom' then p_from::timestamp at time zone 'Asia/Beirut' end as lo,
 case when p_period='custom' then least((p_to+1)::timestamp at time zone 'Asia/Beirut',now()) else now() end as hi
 where p_period in ('24h','7d','month','3m') or (p_period='custom' and p_from is not null and p_to is not null and isfinite(p_from) and isfinite(p_to) and p_from<=p_to and p_to<=(now() at time zone 'Asia/Beirut')::date)
), base as (
 select l.id,l.happened_at,l.entity,l.entity_id,l.action,
 coalesce(l.actor_name,nullif(s.display_name,''),split_part(s.email,'@',1),case when l.actor is null then 'System / unattributed' else 'Unknown account' end) as actor_name,
 coalesce(l.before_data,'{}'::jsonb) b,coalesce(l.after_data,'{}'::jsonb) a,
 (coalesce(l.before_data,'{}'::jsonb)||coalesce(l.after_data,'{}'::jsonb)) d,
 case when l.action in ('INSERT','CREATE') then 'create' when l.action in ('DELETE','VOID','REMOVE','CANCEL_REVERSE') or (l.after_data->>'voided_at' is not null and l.before_data->>'voided_at' is null) or (l.after_data->>'deleted_at' is not null and l.before_data->>'deleted_at' is null) or (l.after_data->>'status'='cancelled' and l.before_data->>'status' is distinct from 'cancelled') then 'remove'
 when l.action in ('CLOSE','APPROVE','COMPLETE','RESTORE','REOPEN','PASSWORD_CHANGED','RESET') then lower(l.action) else 'update' end as kind,
 case l.entity when 'cafeteria_debt_entries' then 'Cafeteria Debts'
when 'cafeteria_debt_people' then 'Cafeteria Debts'
when 'cafeteria_finance_entries' then 'Cafeteria Finances'
when 'cafeteria_finance_days' then 'Cafeteria Finances'
when 'cafeteria_day_closings' then 'Cafeteria Finances'
when 'court_payment_splits' then 'Court Payments'
when 'court_payment_cash_movements' then 'Court Payments'
when 'padel_court_reservations' then 'Court Timetable'
when 'court_private_training' then 'Private Sessions'
when 'private_clients' then 'Private Sessions'
when 'private_ledger_entries' then 'Private Sessions'
when 'private_coaches' then 'Private Sessions'
when 'whish_ledger_entries' then 'Whish'
when 'whish_wallet_settings' then 'Whish'
when 'team_matches' then 'Team Members'
when 'team_games' then 'Team Members'
when 'team_members' then 'Team Members'
when 'initial_balances' then 'Team Members'
when 'reset_events' then 'Team Members'
when 'other_games' then 'Other Benefits'
when 'other_players' then 'Other Benefits'
when 'nazih_games' then 'Matchmaking'
when 'nazih_settlements' then 'Matchmaking'
when 'matchmakers' then 'Matchmaking'
when 'staff_profiles' then 'Users'
when 'cafeteria_payables' then 'Cafeteria Payments'
when 'cafeteria_payable_payments' then 'Cafeteria Payments'
when 'cafeteria_todo_items' then 'To Do List'
when 'cafeteria_shift_handovers' then 'Shift Handover'
when 'consignment_items' then 'Inventory'
when 'consignment_movements' then 'Inventory'
when 'tournaments' then 'Tournaments'
when 'tournament_activity_events' then 'Tournaments'
when 'tournament_registration_status' then 'Tournaments'
when 'order_catalog_items' then 'Ordering'
when 'matchpoint_sync_status' then 'Court Timetable' else 'Club activity' end as area
 from public.audit_logs l cross join bounds z left join public.staff_profiles s on s.id=l.actor
 where public.is_admin() and l.duplicate_of is null and l.happened_at>=z.lo and l.happened_at<z.hi
), picked as (
 select * from base where p_action is null or kind=p_action
 order by happened_at desc,id desc
 limit case when nullif(btrim(p_search),'') is null then greatest(coalesce(p_offset,0),0)::bigint+51 else null end
), named as (
 select x.*,coalesce(nullif(d->>'name',''),nullif(d->>'customer_name',''),nullif(d->>'booking_name',''),case when jsonb_typeof(d->'player')='string' and (d->>'player') !~ '^[0-9]+
commit;
 then nullif(d->>'player','') end,nullif(d->>'product_name',''),nullif(d->>'title',''),nullif(d->>'display_name',''),dp.name,pc.name,pm.name,tm.name,op.name,ci.product_name,r.customer_name,cp.booking_name,fe.name,t.name,case when entity='cafeteria_debt_entries' then 'a cafeteria account' when entity in ('private_ledger_entries','court_private_training') then 'a private client' when entity in ('padel_court_reservations','court_payment_splits') then 'a court booking' else 'a record' end) as who,
 coalesce(d->>'entry_type',d->>'type','') as typ,
 coalesce(d->>'category',fe.category,'') as cat,
 coalesce(d->>'court_number',d->>'court',r.court_number) as court,
 coalesce(d->>'business_date',d->>'entry_date',d->>'date',d->>'payment_date',d->>'day_date',case when entity='cafeteria_day_closings' or entity='cafeteria_finance_days' then entity_id end) as event_day,
 coalesce(d->>'booking_start_time',d->>'start') as starts,coalesce(d->>'booking_end_time',d->>'end') as ends,
 coach.name as coach_name,case when (coalesce(d->>'amount_cents',d->>'total_cents',d->>'fee_cents',d->>'session_fee_cents')) ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((coalesce(d->>'amount_cents',d->>'total_cents',d->>'fee_cents',d->>'session_fee_cents'))::numeric/100,'FM999999999999990.00') end as amt,
 case when kind='create' then 'Added' when kind='remove' then 'Removed' else 'Updated' end as verb
 from picked x
 left join public.cafeteria_debt_people dp on dp.id=case when (case when entity='cafeteria_debt_people' then entity_id else d->>'person_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='cafeteria_debt_people' then entity_id else d->>'person_id' end)::uuid end
 left join public.private_clients pc on pc.id=case when (case when entity='private_clients' then entity_id else coalesce(d->>'client_id',d->>'private_client_id') end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='private_clients' then entity_id else coalesce(d->>'client_id',d->>'private_client_id') end)::uuid end
 left join public.private_coaches coach on coach.id=case when (case when entity='private_coaches' then entity_id else coalesce(d->>'coach_id',d->>'private_coach_id') end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='private_coaches' then entity_id else coalesce(d->>'coach_id',d->>'private_coach_id') end)::uuid end
 left join public.matchmakers pm on pm.id=case when (case when entity='matchmakers' then entity_id else d->>'matchmaker_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='matchmakers' then entity_id else d->>'matchmaker_id' end)::uuid end
 left join public.team_members tm on tm.id=case when (case when entity='team_members' then entity_id else d->>'member_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='team_members' then entity_id else d->>'member_id' end)::uuid end
 left join public.other_players op on op.id=case when (case when entity='other_players' then entity_id else d->>'player_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='other_players' then entity_id else d->>'player_id' end)::uuid end
 left join public.consignment_items ci on ci.id=case when (case when entity='consignment_items' then entity_id else d->>'item_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='consignment_items' then entity_id else d->>'item_id' end)::uuid end
 left join public.padel_court_reservations r on r.id=case when (case when entity in ('padel_court_reservations','court_private_training') then entity_id when entity='court_payment_splits' and d->>'source_kind'='reservation' then d->>'source_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity in ('padel_court_reservations','court_private_training') then entity_id when entity='court_payment_splits' and d->>'source_kind'='reservation' then d->>'source_id' end)::uuid end
 left join public.court_payment_splits cp on cp.id=case when (case when entity='court_payment_splits' then entity_id else d->>'split_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='court_payment_splits' then entity_id else d->>'split_id' end)::uuid end
 left join public.cafeteria_finance_entries fe on fe.id=case when (case when entity='cafeteria_finance_entries' then entity_id end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='cafeteria_finance_entries' then entity_id end)::uuid end
 left join public.tournaments t on t.id=case when (case when entity='tournaments' then entity_id else d->>'tournament_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
commit;
 then (case when entity='tournaments' then entity_id else d->>'tournament_id' end)::uuid end
), descriptions as (
 select n.*,
 case
 when entity in ('cafeteria_finance_entries','padel_court_reservations') and a->>'paid' in ('true','false') and a->>'player' ~ '^[0-9]+
commit;
 then concat('Marked player ',a->>'player',case when a->>'paid'='true' then ' as paid' else ' as unpaid' end,case when who not in ('a record','a court booking') then ' for '||who end,case when court is not null then ' on '||court end)
 when entity='cafeteria_debt_entries' then concat(case when kind='remove' then 'Voided ' when kind='update' then 'Updated ' else 'Recorded ' end,case when typ='charge' then 'a debt' when typ='payment' then 'a payment' else 'an account transaction' end,case when amt is not null then ' of '||amt end,case when typ='payment' then ' from ' else ' for ' end,who,case when (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) end)
 when entity='cafeteria_finance_entries' and cat in ('padel_courts','pickleball_courts','basketball_courts') and kind='update' and a ? 'amount_cents' and (not (b ? 'amount_cents') or (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents')) then concat('Set court amount',case when (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) end,case when not (b ? 'amount_cents') and amt is not null then ' to '||amt end,' for ',who)
 when entity='cafeteria_finance_entries' then concat(case when kind='remove' then 'Voided ' when kind='create' then 'Recorded ' else 'Updated ' end,category_label,case when direction_label is not null then ' '||direction_label end,case when kind='update' and (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') and (case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end) is not null and (case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) is not null then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) when amt is not null then ' of '||amt end,case when who<>'a record' then ' - '||who end)
 when entity='court_payment_splits' then concat(case when kind='remove' then 'Reversed court payment' when kind='create' then 'Recorded court payment' else 'Updated court payment' end,case when amt is not null then ' to '||amt end,' for ',who)
 when entity='whish_ledger_entries' then concat(case when kind='remove' then 'Voided ' when kind='update' then 'Updated ' else 'Recorded ' end,case when typ='deposit' then 'Whish deposit' when typ='withdrawal' then 'Whish withdrawal' else 'Whish transaction' end,case when amt is not null then ' of '||amt end,case when who<>'a record' then ' - '||who end)
 when entity='private_ledger_entries' then concat(case when kind='remove' then 'Voided ' when kind='update' then 'Updated ' else 'Recorded ' end,case when typ='session' then 'private session' when typ='deposit' then 'private-session payment' when typ='balance_close' then 'private balance closure' else 'private transaction' end,case when typ='deposit' and case when (d->>'deposit_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'deposit_cents')::numeric/100,'FM999999999999990.00') end is not null then ' of '||case when (d->>'deposit_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'deposit_cents')::numeric/100,'FM999999999999990.00') end when amt is not null then ' of '||amt end,' for ',who,case when coach_name is not null then ' with '||coach_name end)
 when entity='court_private_training' then concat(case when kind='complete' then 'Completed' when kind='remove' then 'Cancelled' when kind='create' then 'Booked' else 'Updated' end,' private training for ',who,case when amt is not null then ' - '||amt end,case when coach_name is not null then ' with '||coach_name end)
 when entity='padel_court_reservations' and a ? 'racket_rental_quantity' and b ? 'racket_rental_quantity' and a->'racket_rental_quantity' is distinct from b->'racket_rental_quantity' then concat('Changed racket rentals from ',b->>'racket_rental_quantity',' to ',a->>'racket_rental_quantity',' for ',who)
 when entity='padel_court_reservations' and a ? 'ball_can_quantity' and b ? 'ball_can_quantity' and a->'ball_can_quantity' is distinct from b->'ball_can_quantity' then concat('Changed ball cans from ',b->>'ball_can_quantity',' to ',a->>'ball_can_quantity',' for ',who)
 when entity='padel_court_reservations' then concat(case when kind='remove' then 'Cancelled' when kind='create' then 'Booked' when action='MATCHPOINT_ACCEPT_REMOTE' then 'Accepted external change to' when action='MATCHPOINT_KEEP_LOCAL' then 'Kept local version of' else 'Updated' end,' ',coalesce(nullif(initcap(d->>'sport'),''),'court'),' reservation',case when who<>'a court booking' then ' for '||who end,case when court is not null then ' on '||court end)
 when entity='cafeteria_day_closings' then concat(case when kind='close' or d->>'status'='closed' then 'Closed' when kind='approve' or d->>'status'='approved' then 'Approved' when kind='reopen' or d->>'status'='reopened' then 'Reopened' else 'Updated' end,' cafeteria day ',coalesce(event_day,''))
 when entity='cafeteria_finance_days' then concat('Set closing cash',case when case when (d->>'closing_cash_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'closing_cash_cents')::numeric/100,'FM999999999999990.00') end is not null then ' to '||case when (d->>'closing_cash_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'closing_cash_cents')::numeric/100,'FM999999999999990.00') end end,case when event_day is not null then ' for '||event_day end)
 when entity='staff_profiles' then concat(case when kind='password_changed' then 'Changed password for' when kind='create' then 'Created staff account' when (a ? 'suspended' and b ? 'suspended' and a->'suspended' is distinct from b->'suspended') then case when a->>'suspended'='true' then 'Suspended' else 'Restored access for' end when (a ? 'page_permissions' and b ? 'page_permissions' and a->'page_permissions' is distinct from b->'page_permissions') then 'Changed permissions for' when (a ? 'email' and b ? 'email' and a->'email' is distinct from b->'email') then 'Changed username for' else 'Updated account' end,' ',who)
 when entity='private_clients' and a ? 'bundle_freeze_history' and coalesce(b->'bundle_freeze_history','[]'::jsonb) is distinct from a->'bundle_freeze_history' then concat(case when exists(select 1 from jsonb_array_elements(a->'bundle_freeze_history') f where f->>'resumed_on' is null) then 'Froze bundle for ' else 'Resumed bundle for ' end,who)
 when entity='private_clients' then concat(case when kind='restore' then 'Restored' else verb end,' private client ',who)
 when entity='cafeteria_debt_people' then concat(verb,' cafeteria account ',who)
 when entity='private_coaches' then concat(verb,' coach ',coalesce(coach_name,who))
 when entity='team_members' then concat(case when kind='reset' then 'Reset weekly benefits for' else verb||' team member' end,' ',who)
 when entity='team_matches' then concat(verb,' team match',case when event_day is not null then ' on '||event_day end)
 when entity='team_games' then concat(verb,' team game for ',who)
 when entity='other_games' then concat(verb,' benefit game for ',who)
 when entity='other_players' then concat(verb,' benefit settings for ',who)
 when entity='nazih_games' then concat(verb,' matchmaking game',case when amt is not null then ' of '||amt end,' for ',who)
 when entity='nazih_settlements' then concat(verb,' matchmaking settlement for ',who,case when case when (d->>'amount_paid_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'amount_paid_cents')::numeric/100,'FM999999999999990.00') end is not null then ' - '||case when (d->>'amount_paid_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'amount_paid_cents')::numeric/100,'FM999999999999990.00') end end)
 when entity='matchmakers' then concat(verb,' commission settings for ',who)
 when entity='cafeteria_payables' then concat(verb,' payable ',who,case when case when (d->>'total_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'total_cents')::numeric/100,'FM999999999999990.00') end is not null then ' - '||case when (d->>'total_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'total_cents')::numeric/100,'FM999999999999990.00') end end)
 when entity='cafeteria_payable_payments' then concat(verb,' payable payment',case when amt is not null then ' of '||amt end)
 when entity='cafeteria_todo_items' then concat(case when a->>'completed_at' is not null and b->>'completed_at' is null then 'Completed' else verb end,' task ',who)
 when entity='consignment_items' then concat(verb,' inventory item ',who)
 when entity='consignment_movements' then concat('Recorded stock movement for ',who,case when d->>'delta' is not null then ' ('||(d->>'delta')||' units)' end)
 when entity='tournaments' then concat(verb,' tournament ',who)
 when entity='tournament_registration_status' then concat('Updated tournament registration for ',who)
 when entity='tournament_activity_events' then concat('Recorded tournament activity for ',who)
 when entity='order_catalog_items' then concat(verb,' order-list item ',who)
 when entity='cafeteria_shift_handovers' then concat(verb,' shift handover',case when event_day is not null then ' for '||event_day end)
 else concat(verb,' ',lower(area),' activity',case when who<>'a record' then ' for '||who end)
 end as summary,
 nullif(concat_ws(' · ',
 case when entity='cafeteria_finance_entries' then concat('Transaction: ',category_label,case when direction_label is not null then ' ('||direction_label||')' end) end,
 case when entity='cafeteria_finance_entries' and event_day is not null then 'Transaction date: '||event_day end,
 case when entity='cafeteria_finance_entries' and a ? 'category' and b ? 'category' and a->'category' is distinct from b->'category' then 'Transaction type changed' end,
 case when entity='court_payment_splits' then concat_ws(', ',case when d ? 'cash_cents' then 'Cash '||case when (d->>'cash_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'cash_cents')::numeric/100,'FM999999999999990.00') end end,case when d ? 'whish_cents' then 'Whish '||case when (d->>'whish_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'whish_cents')::numeric/100,'FM999999999999990.00') end end,case when d ? 'unpaid_cents' then 'Unpaid '||case when (d->>'unpaid_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'unpaid_cents')::numeric/100,'FM999999999999990.00') end end) end,
 case when entity in ('cafeteria_finance_entries','consignment_items') and d ? 'quantity' then 'Quantity: '||(d->>'quantity') end,
 case when entity='private_ledger_entries' and d ? 'paid_cents' and typ='session' then 'Paid: '||case when (d->>'paid_cents') ~ '^-?[0-9]{1,15}
commit;
 then '
commit;
||to_char((d->>'paid_cents')::numeric/100,'FM999999999999990.00') end end,
 case when entity='padel_court_reservations' and starts is not null then 'Time: '||left(starts,5)||coalesce(' to '||left(ends,5),'') end,
 case when entity='padel_court_reservations' and (a ? 'racket_rental_quantity' and b ? 'racket_rental_quantity' and a->'racket_rental_quantity' is distinct from b->'racket_rental_quantity') then 'Racket rentals: '||(a->>'racket_rental_quantity') end,
 case when entity='padel_court_reservations' and (a ? 'ball_can_quantity' and b ? 'ball_can_quantity' and a->'ball_can_quantity' is distinct from b->'ball_can_quantity') then 'Ball cans: '||(a->>'ball_can_quantity') end,
 case when entity='private_ledger_entries' and a ? 'coach_id' and b ? 'coach_id' and a->'coach_id' is distinct from b->'coach_id' and coach_name is not null then 'Coach changed to '||coach_name end,
 case when entity='private_clients' and a ? 'bundle_freeze_history' and coalesce(b->'bundle_freeze_history','[]'::jsonb) is distinct from a->'bundle_freeze_history' then concat('Reason: ',a->'bundle_freeze_history'->(-1)->>'reason') end,
 case when entity='private_clients' and a ? 'name' and b ? 'name' and a->'name' is distinct from b->'name' then concat('Renamed from ',b->>'name',' to ',a->>'name') end,
 case when d->>'payment_channel' in ('cash','whish') then 'Via '||initcap(d->>'payment_channel') end,
 case when kind='remove' then coalesce(nullif(d->>'void_reason',''),nullif(d->>'reason','')) end
 ),'') as detail
 from (select named.*, case cat when 'padel_courts' then 'Padel Courts' when 'pickleball_courts' then 'Pickleball Courts' when 'basketball_courts' then 'Basketball Courts' when 'grips' then 'Grips' when 'balls' then 'Balls' when 'racket_rental' then 'Racket Rental' when 'clothes' then 'Clothes' when 'racket_sold' then 'Racket Sold' when 'gymnastics' then 'Gymnastics' when 'classes' then 'Classes' when 'pt_gym' then 'PT Gym' when 'summer_camp' then 'Summer Camp' when 'shoes' then 'Shoes' when 'padel_academy' then 'Padel Academy' when 'other_income' then 'Other Income' when 'general_payment' then 'General Payment' when 'coaches' then 'Coaches' when 'cafeteria_stock' then 'Cafeteria Stock' when 'family_debt' then 'Family Debt' when 'other_expense' then 'Other Payments' when 'gym_membership' then 'Gym Membership' when 'basketball_academy' then 'Basketball Academy' else 'Unspecified transaction type' end as category_label, case when cat in ('padel_courts','pickleball_courts','basketball_courts','grips','balls','racket_rental','clothes','racket_sold','gymnastics','classes','pt_gym','summer_camp','shoes','padel_academy','other_income','gym_membership','basketball_academy') then 'income' when cat in ('general_payment','coaches','cafeteria_stock','family_debt','other_expense') then 'expense' end as direction_label from named) n
)
select id,happened_at,actor_name,kind,area,summary,detail from descriptions
where nullif(btrim(p_search),'') is null or concat_ws(' ',actor_name,area,summary,detail) ilike '%'||left(btrim(p_search),100)||'%'
order by happened_at desc,id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;

notify pgrst,'reload schema';
commit;
