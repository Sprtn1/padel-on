-- Resolve MatchPoint changes that depend on each other.
--
-- Before: every booking was moved on its own, so two bookings that swapped
-- slots each found the court still taken by the other one and neither moved.
-- An existing booking could also never replace a leftover local reservation,
-- and resolving a skipped import could cancel a booking MatchPoint had moved.
--
-- After: a booking, and the bookings standing in its new slot, are settled
-- together in one transaction. Bookings still active in MatchPoint are moved to
-- their own MatchPoint slot, never cancelled. The overlap rule is checked for
-- the whole group once it has moved, so a double booking is still impossible.

-- Everything occupying a slot, apart from the reservation being placed there.
create or replace function club_internal.court_slot_blockers(p_id uuid,p_date date,p_sport text,p_court text,p_start time,p_minutes integer)
returns table(reservation_id uuid,finance_id uuid) language sql stable set search_path=pg_catalog,public as $$
 with wanted as (
  select tsrange(s,s+make_interval(mins=>p_minutes),'[)') slot
  from (select p_date+p_start+case when p_start<=time '01:00' then interval '1 day' else interval '0' end s) x
 )
 select r.id,null::uuid from public.padel_court_reservations r,wanted w,
  lateral (select r.business_date+r.booking_start_time+case when r.booking_start_time<=time '01:00' then interval '1 day' else interval '0' end s) b
 where r.business_date between p_date-1 and p_date+1 and r.sport=p_sport and r.court_number=p_court
  and r.status<>'cancelled' and r.id is distinct from p_id
  and tsrange(b.s,b.s+make_interval(mins=>r.duration_minutes),'[)') && w.slot
 union all
 select null::uuid,f.id from public.cafeteria_finance_entries f,wanted w,
  lateral (select f.entry_date+f.booking_start_time+case when f.booking_start_time<=time '01:00' then interval '1 day' else interval '0' end s,
   f.booking_end_time-f.booking_start_time+case when f.booking_end_time>f.booking_start_time then interval '0' else interval '1 day' end len) b
 where f.entry_date between p_date-1 and p_date+1 and f.voided_at is null
  and f.category=case p_sport when 'padel' then 'padel_courts' when 'pickleball' then 'pickleball_courts' else 'basketball_courts' end
  and (p_sport<>'padel' or f.court_number=p_court)
  and f.booking_start_time is not null and f.booking_end_time is not null
  and tsrange(b.s,b.s+b.len,'[)') && w.slot
$$;
revoke all on function club_internal.court_slot_blockers(uuid,date,text,text,time,integer) from public,anon,authenticated;
grant usage on schema club_internal to service_role;
grant execute on function club_internal.court_slot_blockers(uuid,date,text,text,time,integer) to service_role;

-- A group move sets app.court_group_move and re-checks every moved booking
-- itself before finishing. The court lock above this point is still taken.
do $migration$
declare def text; anchor text:=E'\n WITH occupied AS (';
begin
 select pg_get_functiondef('club_internal.reject_overlapping_court_bookings()'::regprocedure) into def;
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then
  raise exception 'reject_overlapping_court_bookings no longer matches the expected overlap check';
 end if;
 execute replace(def,anchor,E'\n IF TG_TABLE_NAME = ''padel_court_reservations'' AND TG_OP = ''UPDATE''\n'
  ||E'    AND current_setting(''app.court_group_move'',true) = ''yes'' THEN\n  RETURN NEW; -- The group move verifies all its bookings together.\n END IF;\n'||anchor);
end $migration$;

create or replace function club_internal.matchpoint_assert_no_overlap(p_ids uuid[]) returns void
language plpgsql set search_path=public,pg_temp as $$
declare r public.padel_court_reservations%rowtype;
begin
 for r in select * from public.padel_court_reservations where id=any(p_ids) and status<>'cancelled' loop
  if exists(select 1 from club_internal.court_slot_blockers(r.id,r.business_date,r.sport,r.court_number,r.booking_start_time,r.duration_minutes)) then
   raise exception 'Court % at % on % would still be double booked; review these bookings manually',r.court_number,to_char(r.booking_start_time,'HH24:MI'),r.business_date using errcode='23P01';
  end if;
 end loop;
end $$;
revoke all on function club_internal.matchpoint_assert_no_overlap(uuid[]) from public,anon,authenticated;
grant execute on function club_internal.matchpoint_assert_no_overlap(uuid[]) to service_role;

-- Apply the saved MatchPoint version to one imported booking (staff-approved).
create or replace function club_internal.matchpoint_use_snapshot(p_id uuid) returns void
language plpgsql set search_path=public,pg_temp as $$
declare v_row public.padel_court_reservations%rowtype; v_next public.padel_court_reservations%rowtype;
 v_snapshot jsonb; v_status text; v_paid boolean;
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
 if v_row.private_session_entry_id is not null then raise exception 'Completed training requires manual review';end if;
 if (v_paid or true=any(v_row.checkmarks)) and (v_status='cancelled' or v_row.sport is distinct from v_snapshot->>'sport'
   or v_row.business_date is distinct from (v_snapshot->>'business_date')::date)
 then raise exception 'Recorded payments or player marks require manual review';end if;
 -- This is a staff-authorized explicit overwrite, not an automatic sync.
 -- Use the existing local-edit guard for the logistics update; clear the override
 -- in a separate update in the same subtransaction.
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set
  business_date=(v_snapshot->>'business_date')::date,sport=v_snapshot->>'sport',court_number=v_snapshot->>'court_number',
  booking_start_time=(v_snapshot->>'booking_start_time')::time,booking_end_time=(v_snapshot->>'booking_end_time')::time,
  duration_minutes=(v_snapshot->>'duration_minutes')::integer,
  customer_name=v_snapshot->>'customer_name',status=v_status,booking_type='reservation',
  private_client_id=null,private_coach_id=null,private_session_fee_cents=0,
  pickleball_player_count=case when sport is distinct from v_snapshot->>'sport' then 4 else pickleball_player_count end,
  external_local_override=true,external_local_edited_at=now(),
  external_review_ack=null,external_alert=null,revision=revision+1,updated_at=now()
 where id=v_row.id;
 update public.padel_court_reservations set external_local_override=false,external_local_edited_at=null
  where id=v_row.id returning * into v_next;
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
  values(auth.uid(),'MATCHPOINT_ACCEPT_REMOTE','padel_court_reservations',v_row.id::text,to_jsonb(v_row),to_jsonb(v_next));
end $$;
revoke all on function club_internal.matchpoint_use_snapshot(uuid) from public,anon,authenticated;

-- Free p_slot and, when p_id is given, move that booking into it. Returns every
-- booking handled. Any error undoes the whole group (callers use a subtransaction).
create or replace function club_internal.matchpoint_settle_slot(p_id uuid,p_slot jsonb,p_listed text[],p_issue jsonb default null)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare v_ids uuid[]:=array[p_id]; v_slots jsonb[]:=array[p_slot]; v_cancel uuid[]:='{}'; n integer:=1;
 v_hit record; b public.padel_court_reservations%rowtype;
begin
 while n<=cardinality(v_slots) loop
  if n>40 then raise exception 'Too many linked bookings; review them manually';end if;
  for v_hit in select * from club_internal.court_slot_blockers(v_ids[n],(v_slots[n]->>'business_date')::date,v_slots[n]->>'sport',
    v_slots[n]->>'court_number',(v_slots[n]->>'booking_start_time')::time,(v_slots[n]->>'duration_minutes')::integer) loop
   if v_hit.finance_id is not null then raise exception 'A recorded court payment entry already uses that time; correct it manually first';end if;
   continue when v_hit.reservation_id=any(v_cancel) or coalesce(v_hit.reservation_id=any(v_ids),false);
   select * into strict b from public.padel_court_reservations where id=v_hit.reservation_id for update;
   if b.external_source='matchpoint' and coalesce(b.external_status,'') not in ('MISSING','CANCELLED','CANCELED')
     and b.external_remote_snapshot->>'status'<>'cancelled' then
    -- Still a real booking in MatchPoint: it follows its own MatchPoint slot.
    if not b.id::text=any(p_listed) and (b.private_client_id is not null or b.booking_type='block' or b.external_review_ack is not null) then
     raise exception 'The booking in that slot (% %) was set by staff as training, blocked or kept local; move it manually first',b.court_number,to_char(b.booking_start_time,'HH24:MI');
    end if;
    v_ids:=v_ids||b.id;v_slots:=v_slots||b.external_remote_snapshot;
   else
    if b.id::text=p_issue->>'blocking_id' and (b.business_date,b.sport,b.court_number,b.booking_start_time,b.booking_end_time) is distinct from
     ((p_issue->>'blocking_date')::date,p_issue->>'blocking_sport',p_issue->>'blocking_court',(p_issue->>'blocking_start')::time,(p_issue->>'blocking_end')::time)
    then raise exception 'Blocking reservation changed; refresh first';end if;
    if b.private_client_id is not null or b.private_session_entry_id is not null or b.private_coach_id is not null
     or b.matchmaker_id is not null or coalesce(b.racket_rental_quantity,0)>0 or coalesce(b.ball_can_quantity,0)>0 or true=any(b.checkmarks)
     or exists(select 1 from public.court_payment_splits x where x.source_kind='reservation' and x.source_id=b.id and x.voided_at is null)
     or exists(select 1 from public.cafeteria_day_closings d where d.day_date=b.business_date and d.status in ('closed','approved')) then
     raise exception 'Blocking reservation has protected financial or training records; correct it manually first';
    end if;
    if not public.is_admin() then raise exception 'An administrator must approve cancellation of a blocking reservation';end if;
    v_cancel:=v_cancel||b.id;
   end if;
  end loop;
  n:=n+1;
 end loop;
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set status='cancelled',
  external_local_override=case when external_source='matchpoint' then true else external_local_override end,
  external_local_edited_at=case when external_source='matchpoint' then now() else external_local_edited_at end,
  external_alert=null,revision=revision+1,updated_at=now() where id=any(v_cancel);
 v_ids:=array_remove(v_ids,null);
 perform set_config('app.court_group_move','yes',true);
 for n in 1..cardinality(v_ids) loop perform club_internal.matchpoint_use_snapshot(v_ids[n]);end loop;
 perform set_config('app.court_group_move','',true);
 perform club_internal.matchpoint_assert_no_overlap(v_ids);
 return jsonb_build_object('handled',to_jsonb(v_ids||v_cancel),'replaced',cardinality(v_cancel));
end $$;
revoke all on function club_internal.matchpoint_settle_slot(uuid,jsonb,text[],jsonb) from public,anon,authenticated;

create or replace function public.matchpoint_resolve_all_remote(p_issues jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_issue jsonb; v_row public.padel_court_reservations%rowtype; s jsonb; v_done jsonb; v_listed text[];
 v_handled jsonb:='[]'::jsonb; v_resolved integer:=0; v_replaced integer:=0; v_skipped jsonb:='[]'::jsonb; v_context text;
begin
 if auth.uid() is not null and (not public.staff_has_permission('court-timetable_manage')) then raise exception 'Staff permission denied' using errcode='42501'; end if;
 if auth.uid() is null or not public.is_staff() then raise exception 'Only staff may resolve booking sync issues';end if;
 if jsonb_typeof(p_issues) is distinct from 'array' then raise exception 'Select sync issues first';end if;
 v_context:=current_setting('app.matchpoint_local_edit',true);
 v_listed:=array(select value->>'id' from jsonb_array_elements(p_issues));
 -- Bookings gone from MatchPoint are released first, so their slots are free.
 for v_issue in select value from jsonb_array_elements(p_issues) with ordinality
  order by coalesce(value->>'remote_status','') in ('MISSING','CANCELLED','CANCELED') desc,ordinality
 loop
  begin
   if v_handled ? (v_issue->>'id') then v_resolved:=v_resolved+1;continue;end if;
   select * into v_row from public.padel_court_reservations where id=(v_issue->>'id')::uuid for update;
   if not found or v_row.external_source is distinct from 'matchpoint'
     or v_row.external_alert is null or v_row.revision is distinct from (v_issue->>'revision')::integer
     or v_row.external_alert is distinct from v_issue->>'alert'
     or v_row.external_status is distinct from v_issue->>'remote_status'
     or coalesce(v_row.external_remote_snapshot,'null'::jsonb) is distinct from coalesce(v_issue->'snapshot','null'::jsonb)
   then raise exception 'Issue changed; refresh and try again';end if;
   s:=v_row.external_remote_snapshot;
   if coalesce(v_row.external_status,'') in ('MISSING','CANCELLED','CANCELED') or s is null or s->>'status'='cancelled'
     or (v_row.status<>'cancelled' and (v_row.business_date::text,v_row.sport,v_row.court_number,to_char(v_row.booking_start_time,'HH24:MI'),v_row.duration_minutes::text)
      is not distinct from (s->>'business_date',s->>'sport',s->>'court_number',s->>'booking_start_time',s->>'duration_minutes')) then
    perform club_internal.matchpoint_use_snapshot(v_row.id); -- the slot itself does not change
   else
    v_done:=club_internal.matchpoint_settle_slot(v_row.id,s,v_listed);
    v_handled:=v_handled||(v_done->'handled');v_replaced:=v_replaced+(v_done->>'replaced')::integer;
   end if;
   v_resolved:=v_resolved+1;
  exception when others then
   v_skipped:=v_skipped||jsonb_build_array(jsonb_build_object('id',v_issue->>'id','reason',sqlerrm));
  end;
 end loop;
 perform set_config('app.matchpoint_local_edit',coalesce(v_context,''),true);
 return jsonb_build_object('resolved',v_resolved,'skipped',v_skipped,'replaced',v_replaced);
end $$;
revoke all on function public.matchpoint_resolve_all_remote(jsonb) from public,anon;
grant execute on function public.matchpoint_resolve_all_remote(jsonb) to authenticated;

create or replace function public.matchpoint_resolve_skipped(p_issues jsonb,p_choice text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare i jsonb; s public.matchpoint_sync_status%rowtype; snap jsonb; rid uuid; v_done jsonb;
 v_resolved integer:=0; v_replaced integer:=0; v_skipped jsonb:='[]'::jsonb; v_context text; v_import_context text;
begin
 if auth.uid() is not null and (not public.staff_has_permission('court-timetable_manage')) then raise exception 'Staff permission denied' using errcode='42501'; end if;
 if auth.uid() is null or not public.is_staff() then raise exception 'Only staff may resolve booking sync issues';end if;
 if p_choice is null or p_choice not in ('keep_local','use_remote','retry_free') or jsonb_typeof(p_issues) is distinct from 'array' then raise exception 'Invalid resolution';end if;
 if jsonb_array_length(p_issues)>200 then raise exception 'Resolve at most 200 issues at once';end if;
 v_context:=current_setting('app.matchpoint_local_edit',true);
 v_import_context:=current_setting('app.matchpoint_saved_import',true);
 select * into strict s from public.matchpoint_sync_status where id=1 for update;
 for i in select value from jsonb_array_elements(p_issues) loop
  begin
   select * into strict s from public.matchpoint_sync_status where id=1;
   if not exists(select 1 from jsonb_array_elements(s.last_booking_conflicts) x where x.value=i) then raise exception 'Issue changed; refresh first';end if;
   rid:=null;v_done:=null;
   if p_choice='keep_local' then
    update public.matchpoint_sync_status set acknowledged_booking_conflicts=acknowledged_booking_conflicts||jsonb_build_array(i) where id=1;
   else
    snap:=i->'remote_snapshot';
    if jsonb_typeof(snap) is distinct from 'object' or i->>'external_kind' is null or i->>'external_kind' not in ('bookings','matches','activities')
      or nullif(i->>'external_id','') is null or nullif(snap->>'customer_name','') is null or snap->>'status' is distinct from 'confirmed'
      or nullif(snap->>'duration_minutes','') is null or i->>'external_status' is null
      or (snap->>'business_date',snap->>'sport',snap->>'court_number',snap->>'booking_start_time',snap->>'booking_end_time')
       is distinct from (i->>'business_date',i->>'sport',i->>'court_number',i->>'booking_start_time',i->>'booking_end_time')
    then raise exception 'This older conflict has no complete saved MatchPoint booking. Nothing was cancelled. Refresh after a new provider fetch';end if;
    if (snap->>'duration_minutes')::integer not between 1 and 960 then raise exception 'Invalid saved booking duration';end if;
    if exists(select 1 from public.cafeteria_day_closings d where d.day_date=(snap->>'business_date')::date and d.status in ('closed','approved')) then raise exception 'Reopen the closed financial day before importing';end if;
    perform pg_advisory_xact_lock(hashtext('padelon_reservation_day'),(i->>'blocking_date')::date-date '2000-01-01');
    perform pg_advisory_xact_lock(hashtext('padelon_reservation_day'),(snap->>'business_date')::date-date '2000-01-01');
    if p_choice='retry_free' then
     if exists(select 1 from club_internal.court_slot_blockers(null,(snap->>'business_date')::date,snap->>'sport',snap->>'court_number',
       (snap->>'booking_start_time')::time,(snap->>'duration_minutes')::integer)) then raise exception 'Court still occupied';end if;
    else
     v_done:=club_internal.matchpoint_settle_slot(null,snap,'{}',i);
    end if;
    -- The snapshot is from the server-managed import status, not user-supplied booking fields.
    -- Making room and inserting share the same exception subtransaction.
    perform set_config('app.matchpoint_saved_import','yes',true);
    insert into public.padel_court_reservations(business_date,sport,court_number,booking_start_time,booking_end_time,duration_minutes,customer_name,status,booking_type,
      external_source,external_kind,external_id,external_status,external_seen_at,external_remote_snapshot)
    values((snap->>'business_date')::date,snap->>'sport',snap->>'court_number',(snap->>'booking_start_time')::time,(snap->>'booking_end_time')::time,
     (snap->>'duration_minutes')::integer,snap->>'customer_name','confirmed',case when i->>'external_kind'='activities' then 'block' else 'reservation' end,
     'matchpoint',i->>'external_kind',i->>'external_id',i->>'external_status',s.last_run_at,snap) returning id into rid;
    perform set_config('app.matchpoint_saved_import',coalesce(v_import_context,''),true);
    update public.matchpoint_sync_status set last_booking_conflicts=(select coalesce(jsonb_agg(value),'[]'::jsonb) from jsonb_array_elements(last_booking_conflicts) where value<>i),
     last_conflict_count=greatest(0,last_conflict_count-1) where id=1;
   end if;
   insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
    values(auth.uid(),case when p_choice='keep_local' then 'MATCHPOINT_KEEP_SKIPPED_LOCAL' else 'MATCHPOINT_IMPORT_SAVED' end,
    'matchpoint_sync_status',i->>'external_id',i,jsonb_build_object('resolution',p_choice,'reservation_id',rid));
   v_resolved:=v_resolved+1;v_replaced:=v_replaced+coalesce((v_done->>'replaced')::integer,0);
  exception when others then
   v_skipped:=v_skipped||jsonb_build_array(jsonb_build_object('id',i->>'external_id','reason',sqlerrm));
  end;
 end loop;
 perform set_config('app.matchpoint_local_edit',coalesce(v_context,''),true);
 perform set_config('app.matchpoint_saved_import',coalesce(v_import_context,''),true);
 return jsonb_build_object('resolved',v_resolved,'skipped',v_skipped,'replaced',v_replaced);
end $$;
revoke all on function public.matchpoint_resolve_skipped(jsonb,text) from public,anon;
grant execute on function public.matchpoint_resolve_skipped(jsonb,text) to authenticated;

-- The automatic sync moves bookings that swapped slots in one request. It runs
-- as service_role, so the ownership guard still protects locally edited bookings.
create or replace function public.matchpoint_apply_group_move(p_moves jsonb) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare m jsonb; o public.padel_court_reservations%rowtype; r public.padel_court_reservations%rowtype; v_ids uuid[]:='{}';
begin
 if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) not between 2 and 200 then raise exception 'Invalid group move';end if;
 perform set_config('app.court_group_move','yes',true);
 for m in select value from jsonb_array_elements(p_moves) order by value->>'id' loop
  select * into o from public.padel_court_reservations where id=(m->>'id')::uuid for update;
  if not found or o.external_source is distinct from 'matchpoint' or o.external_local_override or o.status='cancelled'
    or o.revision is distinct from (m->>'revision')::integer then raise exception 'Reservation changed during synchronization; retry on next sync';end if;
  r:=jsonb_populate_record(o,m->'changes');
  if (r.business_date,r.sport) is distinct from (o.business_date,o.sport) and (true=any(o.checkmarks) or exists(
    select 1 from public.court_payment_splits where source_kind='reservation' and source_id=o.id and voided_at is null))
  then raise exception 'A paid booking cannot follow to another day or sport automatically';end if;
  update public.padel_court_reservations set business_date=r.business_date,sport=r.sport,court_number=r.court_number,
   booking_start_time=r.booking_start_time,booking_end_time=r.booking_end_time,duration_minutes=r.duration_minutes,
   customer_name=r.customer_name,external_status=r.external_status,external_seen_at=r.external_seen_at,
   external_remote_snapshot=r.external_remote_snapshot,external_missing_count=0,external_alert=null,external_review_ack=null,
   external_phone=r.external_phone,external_private_session=r.external_private_session,external_coach_name=r.external_coach_name,
   revision=o.revision+1,updated_at=now() where id=o.id;
  v_ids:=v_ids||o.id;
 end loop;
 perform set_config('app.court_group_move','',true);
 perform club_internal.matchpoint_assert_no_overlap(v_ids);
 return cardinality(v_ids);
end $$;
revoke all on function public.matchpoint_apply_group_move(jsonb) from public,anon,authenticated;
grant execute on function public.matchpoint_apply_group_move(jsonb) to service_role;
