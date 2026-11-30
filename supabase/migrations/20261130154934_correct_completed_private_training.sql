create or replace function public.club_private_training_correct(
 p_booking_id uuid,p_expected_revision integer,p_expected_entry_id uuid,p_action text,
 p_reason text,p_coach_id uuid default null,p_session_fee_cents bigint default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare b public.padel_court_reservations%rowtype; e public.private_ledger_entries%rowtype;
 v_context text; v_reason text:=btrim(coalesce(p_reason,''));
begin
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
  if p_coach_id is null or not exists(select 1 from public.private_coaches where id=p_coach_id and active) then raise exception 'Choose an active coach'; end if;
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
revoke all on function public.club_private_training_correct(uuid,integer,uuid,text,text,uuid,bigint) from public,anon;
grant execute on function public.club_private_training_correct(uuid,integer,uuid,text,text,uuid,bigint) to authenticated;

create or replace function public.private_void_entry(p_entry_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_client_id uuid; b public.padel_court_reservations%rowtype;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can void financial entries'; end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 4 and 500 then raise exception 'A correction reason is required'; end if;
 select * into b from public.padel_court_reservations where private_session_entry_id=p_entry_id and status<>'cancelled';
 if found then
  perform public.club_private_training_correct(b.id,b.revision,p_entry_id,'undo',p_reason);
  return;
 end if;
 select client_id into v_client_id from public.private_ledger_entries where id=p_entry_id and voided_at is null;
 if not found then raise exception 'Entry not found or already voided'; end if;
 perform 1 from public.private_clients where id=v_client_id and deleted_at is null for update;
 if not found then raise exception 'Restore removed client before correcting their transactions'; end if;
 update public.private_ledger_entries set voided_at=now(),voided_by=auth.uid(),void_reason=btrim(p_reason)
 where id=p_entry_id and voided_at is null;
 if not found then raise exception 'Entry not found or already voided'; end if;
end $$;
create or replace function public.club_private_training_posted_guard() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if old.private_client_id is not null and old.private_session_entry_id is not null and new.status<>'confirmed' and new.status is distinct from old.status
 and exists(select 1 from public.private_ledger_entries where id=old.private_session_entry_id and voided_at is null)
 then raise exception 'Undo the recorded session in Private Sessions before changing reservation status'; end if;
 return new;
end $$;