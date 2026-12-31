-- Let linked bookings keep following MatchPoint.
--
-- 1. Linking a booking to a private client (or renaming it) marked the whole
--    booking as locally edited, so an extension or move in MatchPoint was refused.
--    The sync may now move such a booking; the staff's client, coach, fee, notes
--    and name are kept.
-- 2. MatchPoint often changes a booking by cancelling it and creating a new one
--    with a new number. When the old one held a payment, notes or training it
--    stayed and blocked its own replacement. The sync may now give the existing
--    reservation the new MatchPoint number, so everything recorded stays with it.
-- 3. "Use MatchPoint" on private training moves the session and keeps the client.
-- Only service_role inside matchpoint_apply_group_move can use the two exceptions.
begin;

create function pg_temp.patch(p_fn regprocedure,p_from text,p_to text) returns void language plpgsql as $$
declare d text:=pg_get_functiondef(p_fn);
begin
 if (length(d)-length(replace(d,p_from,'')))/length(p_from)<>1 then raise exception 'Unexpected definition of %: %',p_fn,p_from; end if;
 execute replace(d,p_from,p_to);
end $$;

select pg_temp.patch('public.guard_matchpoint_booking_ownership()',
 'IF (NEW.external_source,NEW.external_kind,NEW.external_id)',
 'IF NOT (current_user=''service_role'' AND current_setting(''app.matchpoint_follow'',true) IS NOT DISTINCT FROM ''yes'')
      AND (NEW.external_source,NEW.external_kind,NEW.external_id)');
select pg_temp.patch('public.guard_matchpoint_booking_ownership()',
 'IF OLD.external_local_override IS TRUE AND',
 'IF OLD.external_local_override IS TRUE AND current_setting(''app.matchpoint_follow'',true) IS DISTINCT FROM ''yes'' AND');
-- Private training now keeps its client when it moves, so it may move out of the way.
select pg_temp.patch('club_internal.matchpoint_settle_slot(uuid,jsonb,text[],jsonb)',
 '(b.private_client_id is not null or b.booking_type=''block'' or b.external_review_ack is not null)',
 '(b.booking_type=''block'' or b.external_review_ack is not null)');
select pg_temp.patch('club_internal.matchpoint_settle_slot(uuid,jsonb,text[],jsonb)',
 'was set by staff as training, blocked or kept local','was blocked or kept local by staff');

-- Apply the saved MatchPoint version to one imported booking (staff-approved).
create or replace function club_internal.matchpoint_use_snapshot(p_id uuid) returns void
language plpgsql set search_path=public,pg_temp as $$
declare v_row public.padel_court_reservations%rowtype; v_next public.padel_court_reservations%rowtype;
 v_snapshot jsonb; v_status text; v_paid boolean; v_training boolean; v_moves_day boolean;
begin
 select * into strict v_row from public.padel_court_reservations where id=p_id for update;
 v_snapshot:=v_row.external_remote_snapshot;
 if v_row.external_status='MISSING' and v_row.external_missing_count<2 then raise exception 'Awaiting a second complete MatchPoint sync';end if;
 v_status:=case when v_row.external_status in ('MISSING','CANCELLED','CANCELED') then 'cancelled' else v_snapshot->>'status' end;
 if v_snapshot is null or v_status is null or v_status not in ('confirmed','tentative','cancelled')
  or nullif(v_snapshot->>'business_date','') is null or nullif(v_snapshot->>'sport','') is null
  or nullif(v_snapshot->>'court_number','') is null or nullif(v_snapshot->>'booking_start_time','') is null
  or nullif(v_snapshot->>'booking_end_time','') is null or nullif(v_snapshot->>'duration_minutes','') is null
  or nullif(v_snapshot->>'customer_name','') is null
 then raise exception 'Complete MatchPoint booking details are unavailable';end if;
 v_paid:=exists(select 1 from public.court_payment_splits where source_kind='reservation' and source_id=v_row.id and voided_at is null);
 v_moves_day:=v_row.sport is distinct from v_snapshot->>'sport' or v_row.business_date is distinct from (v_snapshot->>'business_date')::date;
 v_training:=v_row.private_client_id is not null and v_status<>'cancelled';
 if v_row.private_session_entry_id is not null and (v_status<>'confirmed' or v_moves_day) then raise exception 'Completed training requires manual review';end if;
 if v_training and v_snapshot->>'sport'<>'padel' then raise exception 'Private training can only move to a padel court';end if;
 if (v_paid or true=any(v_row.checkmarks)) and (v_status='cancelled' or v_moves_day)
 then raise exception 'Recorded payments or player marks require manual review';end if;
 -- This is a staff-authorized explicit overwrite, not an automatic sync.
 -- Use the existing local-edit guard for the logistics update; clear the override
 -- in a separate update in the same subtransaction. Training stays a local edit.
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set
  business_date=(v_snapshot->>'business_date')::date,sport=v_snapshot->>'sport',court_number=v_snapshot->>'court_number',
  booking_start_time=(v_snapshot->>'booking_start_time')::time,booking_end_time=(v_snapshot->>'booking_end_time')::time,
  duration_minutes=(v_snapshot->>'duration_minutes')::integer,
  customer_name=case when v_training then customer_name else v_snapshot->>'customer_name' end,status=v_status,booking_type='reservation',
  private_client_id=case when v_training then private_client_id end,private_coach_id=case when v_training then private_coach_id end,
  private_session_fee_cents=case when v_training then private_session_fee_cents else 0 end,
  pickleball_player_count=case when sport is distinct from v_snapshot->>'sport' then 4 else pickleball_player_count end,
  external_local_override=true,external_local_edited_at=now(),
  external_review_ack=null,external_alert=null,revision=revision+1,updated_at=now()
 where id=v_row.id;
 if not v_training then
  update public.padel_court_reservations set external_local_override=false,external_local_edited_at=null where id=v_row.id;
 end if;
 select * into v_next from public.padel_court_reservations where id=v_row.id;
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
  values(auth.uid(),'MATCHPOINT_ACCEPT_REMOTE','padel_court_reservations',v_row.id::text,to_jsonb(v_row),to_jsonb(v_next));
end $$;

-- Move one or more bookings to their MatchPoint slots together (automatic sync).
create or replace function public.matchpoint_apply_group_move(p_moves jsonb) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare m jsonb; o public.padel_court_reservations%rowtype; r public.padel_court_reservations%rowtype; v_ids uuid[]:='{}'; v_relink boolean;
begin
 if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) not between 1 and 200 then raise exception 'Invalid group move';end if;
 perform set_config('app.court_group_move','yes',true);
 perform set_config('app.matchpoint_follow','yes',true);
 for m in select value from jsonb_array_elements(p_moves) order by value->>'id' loop
  select * into o from public.padel_court_reservations where id=(m->>'id')::uuid for update;
  if not found or o.status='cancelled' or (o.external_local_override and o.booking_type='block')
    or o.revision is distinct from (m->>'revision')::integer then raise exception 'Reservation changed during synchronization; retry on next sync';end if;
  r:=jsonb_populate_record(o,m->'changes');
  v_relink:=(r.external_source,r.external_kind,r.external_id) is distinct from (o.external_source,o.external_kind,o.external_id);
  if r.external_source is distinct from 'matchpoint' or (v_relink and o.booking_type<>'reservation') then raise exception 'Invalid group move';end if;
  if (r.business_date,r.sport) is distinct from (o.business_date,o.sport) and (v_relink or o.private_client_id is not null
    or o.racket_rental_quantity>0 or o.ball_can_quantity>0 or true=any(o.checkmarks) or exists(
    select 1 from public.court_payment_splits where source_kind='reservation' and source_id=o.id and voided_at is null))
  then raise exception 'A paid or training booking cannot follow to another day or sport automatically';end if;
  update public.padel_court_reservations set business_date=r.business_date,sport=r.sport,court_number=r.court_number,
   booking_start_time=r.booking_start_time,booking_end_time=r.booking_end_time,duration_minutes=r.duration_minutes,
   customer_name=case when o.private_client_id is null then r.customer_name else o.customer_name end,
   external_source=r.external_source,external_kind=r.external_kind,external_id=r.external_id,
   external_status=r.external_status,external_seen_at=r.external_seen_at,
   external_remote_snapshot=r.external_remote_snapshot,external_missing_count=0,external_alert=r.external_alert,external_review_ack=null,
   external_local_override=o.external_local_override or (o.external_source is null and o.private_client_id is not null),
   external_phone=r.external_phone,external_private_session=r.external_private_session,external_coach_name=r.external_coach_name,
   revision=o.revision+1,updated_at=now() where id=o.id;
  if v_relink then
   insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
    values(null,'MATCHPOINT_RELINK','padel_court_reservations',o.id::text,
     jsonb_build_object('external_id',o.external_id,'court_number',o.court_number,'booking_start_time',o.booking_start_time,'duration_minutes',o.duration_minutes),
     jsonb_build_object('external_id',r.external_id,'court_number',r.court_number,'booking_start_time',r.booking_start_time,'duration_minutes',r.duration_minutes));
  end if;
  v_ids:=v_ids||o.id;
 end loop;
 perform set_config('app.court_group_move','',true);
 perform set_config('app.matchpoint_follow','',true);
 perform club_internal.matchpoint_assert_no_overlap(v_ids);
 return cardinality(v_ids);
end $$;

commit;
