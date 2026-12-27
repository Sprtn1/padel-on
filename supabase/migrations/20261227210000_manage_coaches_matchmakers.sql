-- Administrators add and edit coaches and matchmakers from Settings.
-- Nobody is ever deleted: inactive people keep their past sessions, games and payments.
begin;

create or replace function public.club_coach_save(
 p_id uuid,p_create boolean,p_name text,p_category text,p_active boolean
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_name text:=regexp_replace(btrim(coalesce(p_name,'')),'\s+',' ','g'); v_row public.private_coaches%rowtype;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can manage coaches' using errcode='42501'; end if;
 if p_id is null or p_create is null or p_active is null then raise exception 'Coach details are incomplete'; end if;
 if char_length(v_name) not between 2 and 100 then raise exception 'Enter a name between 2 and 100 characters'; end if;
 if p_category is null or p_category not in ('A','B','C') then raise exception 'Choose a category'; end if;
 perform pg_advisory_xact_lock(hashtext('padelon_private_coaches'));
 if exists(select 1 from public.private_coaches where id<>p_id and lower(name)=lower(v_name)) then raise exception 'A coach with this name already exists'; end if;
 if p_create then
  -- A retried save reuses the same id and must not add the coach twice.
  insert into public.private_coaches(id,name,category,active) values(p_id,v_name,p_category,p_active) on conflict (id) do nothing;
  select * into v_row from public.private_coaches where id=p_id;
 else
  update public.private_coaches set name=v_name,category=p_category,active=p_active where id=p_id returning * into v_row;
  if not found then raise exception 'Coach not found. Refresh and try again'; end if;
 end if;
 return to_jsonb(v_row);
end $$;

create or replace function public.club_matchmaker_save(
 p_id uuid,p_create boolean,p_name text,p_active boolean,p_commission_mode text,p_commission_bps integer
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_name text:=regexp_replace(btrim(coalesce(p_name,'')),'\s+',' ','g');
 v_old public.matchmakers%rowtype; v_row public.matchmakers%rowtype;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can manage matchmakers' using errcode='42501'; end if;
 if p_id is null or p_create is null or p_active is null then raise exception 'Matchmaker details are incomplete'; end if;
 if char_length(v_name) not between 2 and 100 then raise exception 'Enter a name between 2 and 100 characters'; end if;
 if p_commission_mode is null or p_commission_mode not in ('streak','fixed') or p_commission_bps is null or p_commission_bps not between 0 and 10000 then
  raise exception 'Enter a valid commission type and percentage (0–100)'; end if;
 perform pg_advisory_xact_lock(hashtext('padelon_matchmakers'));
 if exists(select 1 from public.matchmakers where id<>p_id and lower(name)=lower(v_name)) then raise exception 'A matchmaker with this name already exists'; end if;
 select * into v_old from public.matchmakers where id=p_id for update;
 if p_create then
  if v_old.id is not null then return to_jsonb(v_old); end if;
  insert into public.matchmakers(id,name,active,commission_mode,commission_bps)
  values(p_id,v_name,p_active,p_commission_mode,p_commission_bps) returning * into v_row;
  insert into public.audit_logs(actor,action,entity,entity_id,after_data)
  values(auth.uid(),'INSERT','matchmakers',p_id::text,to_jsonb(v_row));
 else
  if v_old.id is null then raise exception 'Matchmaker not found. Refresh and try again'; end if;
  -- The set_matchmaker_commission_epoch trigger starts a new policy only when the commission changes.
  update public.matchmakers set name=v_name,active=p_active,commission_mode=p_commission_mode,commission_bps=p_commission_bps
  where id=p_id returning * into v_row;
  -- A changed percentage is already logged by the matchmaker_commission_audit trigger.
  if v_row.commission_bps=v_old.commission_bps and to_jsonb(v_row) is distinct from to_jsonb(v_old) then
   insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
   values(auth.uid(),'UPDATE','matchmakers',p_id::text,to_jsonb(v_old),to_jsonb(v_row));
  end if;
 end if;
 return to_jsonb(v_row);
end $$;

revoke all on function public.club_coach_save(uuid,boolean,text,text,boolean) from public,anon;
revoke all on function public.club_matchmaker_save(uuid,boolean,text,boolean,text,integer) from public,anon;
grant execute on function public.club_coach_save(uuid,boolean,text,text,boolean) to authenticated;
grant execute on function public.club_matchmaker_save(uuid,boolean,text,boolean,text,integer) to authenticated;

-- Correcting a completed session may keep its own coach after that coach becomes inactive.
-- Same as the live function apart from the coach check.
create or replace function public.club_private_training_correct(
 p_booking_id uuid,p_expected_revision integer,p_expected_entry_id uuid,p_action text,
 p_reason text,p_coach_id uuid default null,p_session_fee_cents bigint default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare b public.padel_court_reservations%rowtype; e public.private_ledger_entries%rowtype;
 v_context text; v_reason text:=btrim(coalesce(p_reason,''));
begin
 if auth.uid() is not null and (not public.staff_has_permission('court-timetable_manage') or not public.staff_has_permission('private-clients_edit') or not public.staff_has_permission('private-clients_delete')) then raise exception 'Staff permission denied' using errcode='42501'; end if;
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can correct recorded private sessions'; end if;
 if p_action is null or p_action not in ('edit','undo','cancel') then raise exception 'Invalid correction action'; end if;
 if length(v_reason) not between 4 and 500 then raise exception 'Provide a correction reason (4–500 characters)'; end if;
 select * into b from public.padel_court_reservations where id=p_booking_id;
 if not found then raise exception 'Training reservation not found'; end if;
 perform pg_advisory_xact_lock(hashtext('padelon_reservation_day'),b.business_date-date '2000-01-01');
 select * into b from public.padel_court_reservations where id=p_booking_id for update;
 if not found or b.private_client_id is null or b.status='cancelled' or b.private_session_entry_id is null or b.revision is distinct from p_expected_revision or b.private_session_entry_id is distinct from p_expected_entry_id then
  raise exception 'Training changed on another device. Refresh and try again';
 end if;
 select * into e from public.private_ledger_entries where id=b.private_session_entry_id for update;
 if not found or e.client_id is distinct from b.private_client_id or e.entry_type<>'session' then raise exception 'Linked session is invalid. Contact an administrator'; end if;
 if exists(select 1 from public.padel_court_reservations x where x.id<>b.id and x.private_session_entry_id=e.id and x.status<>'cancelled') then raise exception 'Session is linked to another booking. Review before correcting'; end if;
 perform pg_advisory_xact_lock(hashtext('padelon_day_close'),e.entry_date-date '2000-01-01');
 if exists(select 1 from public.cafeteria_day_closings where day_date=e.entry_date and status in ('closed','approved')) then raise exception 'This session was posted on a closed financial day. Reopen that day before correcting it'; end if;
 if p_action='edit' then
  if e.voided_at is not null then raise exception 'Undo the voided confirmation first'; end if;
  if p_coach_id is null or not exists(select 1 from public.private_coaches where id=p_coach_id and (active or id=e.coach_id)) then raise exception 'Choose an active coach'; end if;
  if p_session_fee_cents is null or p_session_fee_cents not between 0 and 100000000000 then raise exception 'Enter a valid session fee'; end if;
  update public.private_ledger_entries set coach_id=p_coach_id,session_fee_cents=p_session_fee_cents where id=e.id;
 else
  if e.voided_at is null then
   if e.paid_cents<>0 then raise exception 'This session includes a payment. Correct the payment with management before undoing or cancelling the session'; end if;
   update public.private_ledger_entries set voided_at=now(),voided_by=auth.uid(),void_reason=v_reason where id=e.id;
  end if;
 end if;
 v_context:=current_setting('app.matchpoint_local_edit',true);
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set
  private_session_entry_id=case when p_action='edit' then e.id else null end,
  private_coach_id=case when p_action='edit' then p_coach_id else private_coach_id end,
  private_session_fee_cents=case when p_action='edit' then p_session_fee_cents else private_session_fee_cents end,
  status=case when p_action='cancel' then 'cancelled' when p_action='undo' then 'confirmed' else status end,
  external_local_override=case when external_source='matchpoint' then true else external_local_override end,
  external_local_edited_at=case when external_source='matchpoint' then now() else external_local_edited_at end,
  revision=revision+1,updated_at=now() where id=b.id;
 perform set_config('app.matchpoint_local_edit',coalesce(v_context,''),true);
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
 values(auth.uid(),upper(p_action),'court_private_training',b.id::text,to_jsonb(b),
 jsonb_build_object('entry_id',e.id,'reason',v_reason,'coach_id',p_coach_id,'fee_cents',p_session_fee_cents));
 return b.id;
end $$;

notify pgrst,'reload schema';
commit;
