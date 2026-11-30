CREATE OR REPLACE FUNCTION public.guard_matchpoint_booking_ownership()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.external_source='matchpoint'
     AND current_user <> 'service_role'
     AND NOT (current_user='postgres' AND auth.uid() IS NOT NULL AND public.is_staff()
       AND current_setting('app.matchpoint_saved_import',true) IS NOT DISTINCT FROM 'yes')
  THEN RAISE EXCEPTION 'Only the MatchPoint integration can import external reservations'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.external_source='matchpoint' THEN
  IF current_user <> 'service_role'
     AND NEW.external_remote_snapshot IS DISTINCT FROM OLD.external_remote_snapshot
  THEN RAISE EXCEPTION 'MatchPoint provider snapshots are server-managed';END IF;
  IF (NEW.external_source,NEW.external_kind,NEW.external_id)
      IS DISTINCT FROM (OLD.external_source,OLD.external_kind,OLD.external_id)
  THEN RAISE EXCEPTION 'MatchPoint external identifiers are immutable'; END IF;
  -- Even if the importer read an outdated row, remote writes must not mutate
  -- locally edited booking data. Provider metadata remains refreshable.
  IF current_user = 'service_role' THEN
   IF (NEW.external_local_override,NEW.external_local_edited_at,NEW.notes,NEW.checkmarks,
       NEW.private_client_id,NEW.private_coach_id,NEW.private_session_fee_cents,
       NEW.private_session_entry_id,NEW.pickleball_player_count)
      IS DISTINCT FROM
      (OLD.external_local_override,OLD.external_local_edited_at,OLD.notes,OLD.checkmarks,
       OLD.private_client_id,OLD.private_coach_id,OLD.private_session_fee_cents,
       OLD.private_session_entry_id,OLD.pickleball_player_count)
   THEN RAISE EXCEPTION 'MatchPoint cannot overwrite local reservation fields'; END IF;
   IF OLD.external_local_override IS TRUE AND
      (NEW.business_date,NEW.sport,NEW.court_number,NEW.booking_start_time,
       NEW.booking_end_time,NEW.duration_minutes,NEW.customer_name,NEW.status,NEW.booking_type)
      IS DISTINCT FROM
      (OLD.business_date,OLD.sport,OLD.court_number,OLD.booking_start_time,
       OLD.booking_end_time,OLD.duration_minutes,OLD.customer_name,OLD.status,OLD.booking_type)
   THEN RAISE EXCEPTION 'MatchPoint cannot overwrite a locally edited reservation'; END IF;
  END IF;
  IF current_user <> 'service_role' THEN
   IF NEW.external_local_override IS DISTINCT FROM OLD.external_local_override
      AND (auth.uid() IS NULL OR NOT public.is_staff() OR
       current_setting('app.matchpoint_local_edit',true) IS DISTINCT FROM 'yes')
   THEN RAISE EXCEPTION 'Use the staff editor to manage imported booking overrides';END IF;
   IF (NEW.business_date,NEW.sport,NEW.court_number,NEW.booking_start_time,
       NEW.booking_end_time,NEW.duration_minutes,NEW.customer_name,NEW.status,
       NEW.booking_type,NEW.private_client_id,NEW.private_coach_id,
       NEW.private_session_fee_cents,NEW.private_session_entry_id)
       IS DISTINCT FROM
      (OLD.business_date,OLD.sport,OLD.court_number,OLD.booking_start_time,
       OLD.booking_end_time,OLD.duration_minutes,OLD.customer_name,OLD.status,
       OLD.booking_type,OLD.private_client_id,OLD.private_coach_id,
       OLD.private_session_fee_cents,OLD.private_session_entry_id)
   THEN
    IF auth.uid() IS NULL OR NOT public.is_staff()
       OR current_setting('app.matchpoint_local_edit',true) IS DISTINCT FROM 'yes'
       OR NEW.external_local_override IS DISTINCT FROM true
    THEN RAISE EXCEPTION 'Edit synced booking details through the staff reservation editor';END IF;
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION public.matchpoint_filter_acknowledged_conflicts()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare original_count integer;
begin
 original_count:=jsonb_array_length(coalesce(new.last_booking_conflicts,'[]'::jsonb));
 -- Keep acknowledgements only for recent booking dates. Exact snapshot comparison
 -- means a different time, court or blocking reservation becomes a new issue.
 select coalesce(jsonb_agg(a.value),'[]'::jsonb) into new.acknowledged_booking_conflicts
 from jsonb_array_elements(coalesce(new.acknowledged_booking_conflicts,'[]'::jsonb)) a
 where (a.value->>'business_date')::date >= (now() at time zone 'Asia/Beirut')::date-7;
 select coalesce(jsonb_agg(i.value),'[]'::jsonb) into new.last_booking_conflicts
 from jsonb_array_elements(coalesce(new.last_booking_conflicts,'[]'::jsonb)) i
 where not exists(select 1 from jsonb_array_elements(new.acknowledged_booking_conflicts) a where a.value=i.value)
 and not exists(select 1 from public.padel_court_reservations r
  where r.external_source='matchpoint' and r.external_kind=i.value->>'external_kind'
    and r.external_id=i.value->>'external_id' and r.status<>'cancelled'
    and r.external_remote_snapshot=i.value->'remote_snapshot');
 new.last_conflict_count:=greatest(0,coalesce(new.last_conflict_count,0)-original_count+jsonb_array_length(new.last_booking_conflicts));
 return new;
end $function$
;

create or replace function public.matchpoint_resolve_skipped(p_issues jsonb,p_choice text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare i jsonb; s public.matchpoint_sync_status%rowtype; b public.padel_court_reservations%rowtype;
 snap jsonb; rid uuid; v_resolved integer:=0; v_skipped jsonb:='[]'::jsonb;
 v_context text; v_import_context text; v_start timestamp; v_end timestamp; b_start timestamp;
begin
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
   rid:=null;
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
    select * into b from public.padel_court_reservations where id=(i->>'blocking_id')::uuid for update;
    v_start:=(snap->>'business_date')::date+(snap->>'booking_start_time')::time+case when (snap->>'booking_start_time')::time<=time '01:00' then interval '1 day' else interval '0' end;
    v_end:=v_start+make_interval(mins=>(snap->>'duration_minutes')::integer);
    if found and b.status<>'cancelled' and b.sport=snap->>'sport' and b.court_number=snap->>'court_number' then
     b_start:=b.business_date+b.booking_start_time+case when b.booking_start_time<=time '01:00' then interval '1 day' else interval '0' end;
     if b_start<v_end and v_start<b_start+make_interval(mins=>b.duration_minutes) then
      if p_choice='retry_free' then raise exception 'Court still occupied';end if;
      if (b.business_date,b.sport,b.court_number,b.booking_start_time,b.booking_end_time) is distinct from
       ((i->>'blocking_date')::date,i->>'blocking_sport',i->>'blocking_court',(i->>'blocking_start')::time,(i->>'blocking_end')::time) then raise exception 'Blocking reservation changed; refresh first';end if;
      if b.private_client_id is not null or b.private_session_entry_id is not null or b.private_coach_id is not null
       or b.matchmaker_id is not null or coalesce(b.racket_rental_quantity,0)>0 or true=any(b.checkmarks)
       or exists(select 1 from public.court_payment_splits x where x.source_kind='reservation' and x.source_id=b.id and x.voided_at is null)
       or exists(select 1 from public.cafeteria_day_closings d where d.day_date=b.business_date and d.status in ('closed','approved')) then
       raise exception 'Blocking reservation has protected financial or training records; correct it manually first';
      end if;
      if not public.is_admin() then raise exception 'An administrator must approve cancellation of a blocking reservation';end if;
      perform set_config('app.matchpoint_local_edit','yes',true);
      update public.padel_court_reservations set status='cancelled',
       external_local_override=case when external_source='matchpoint' then true else external_local_override end,
       external_local_edited_at=case when external_source='matchpoint' then now() else external_local_edited_at end,
       revision=revision+1,updated_at=now() where id=b.id;
     end if;
    end if;
    -- The snapshot is from the server-managed import status, not user-supplied booking fields.
    -- Cancellation and insertion share the same exception subtransaction.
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
   v_resolved:=v_resolved+1;
  exception when others then
   v_skipped:=v_skipped||jsonb_build_array(jsonb_build_object('id',i->>'external_id','reason',SQLERRM));
  end;
 end loop;
 perform set_config('app.matchpoint_local_edit',coalesce(v_context,''),true);
 perform set_config('app.matchpoint_saved_import',coalesce(v_import_context,''),true);
 return jsonb_build_object('resolved',v_resolved,'skipped',v_skipped);
end $$;
revoke all on function public.matchpoint_resolve_skipped(jsonb,text) from public,anon;
grant execute on function public.matchpoint_resolve_skipped(jsonb,text) to authenticated;