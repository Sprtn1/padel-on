begin;
-- New permissions are explicit opt-ins; legacy defaults are preserved.
create or replace function public.staff_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_profiles p where p.id=auth.uid() and not p.suspended
 and p_permission=any(array['court-timetable_view','court-timetable_manage','court-timetable_confirm','reminders_view','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','private-clients_expire','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','cluba-usage_view','cluba-usage_add','dashboard_view','activity_view','reports_view','reports_export','settings_view'])
 and (p.role='admin' or (p.role='staff' and case
   when p_permission='reminders_view' then coalesce((p.page_permissions->>'reminders_view')::boolean,false) and coalesce((p.page_permissions->>'court-timetable_view')::boolean,true)
   when p_permission='private-clients_expire' then coalesce((p.page_permissions->>'private-clients_expire')::boolean,false) and coalesce((p.page_permissions->>'private-clients_view')::boolean,true) and coalesce((p.page_permissions->>'private-clients_confirm')::boolean,true)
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
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('private-clients_expire')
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
 if v_today<=((v_start+interval '2 months')::date+10) then raise exception 'Bundle grace period has not ended'; end if;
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
 'Expired bundle credit cleared by staff (non-cash; no refund)',auth.uid(),'noncash');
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

notify pgrst,'reload schema';
commit;
