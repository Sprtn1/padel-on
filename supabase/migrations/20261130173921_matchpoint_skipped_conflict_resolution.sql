alter table public.matchpoint_sync_status add column if not exists acknowledged_booking_conflicts jsonb not null default '[]'::jsonb;

create or replace function public.matchpoint_filter_acknowledged_conflicts() returns trigger
language plpgsql set search_path=public,pg_temp as $$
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
 where not new.acknowledged_booking_conflicts @> jsonb_build_array(i.value);
 new.last_conflict_count:=greatest(0,coalesce(new.last_conflict_count,0)-original_count+jsonb_array_length(new.last_booking_conflicts));
 return new;
end $$;
drop trigger if exists matchpoint_filter_acknowledged_conflicts on public.matchpoint_sync_status;
create trigger matchpoint_filter_acknowledged_conflicts before update of last_booking_conflicts,acknowledged_booking_conflicts
on public.matchpoint_sync_status for each row execute function public.matchpoint_filter_acknowledged_conflicts();

create or replace function public.matchpoint_resolve_skipped(p_issues jsonb,p_choice text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare i jsonb; s public.matchpoint_sync_status%rowtype; b public.padel_court_reservations%rowtype;
 v_resolved integer:=0; v_skipped jsonb:='[]'::jsonb; v_context text;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Only staff may resolve booking sync issues';end if;
 if p_choice is null or p_choice not in ('keep_local','use_remote') or jsonb_typeof(p_issues) is distinct from 'array' then raise exception 'Invalid resolution';end if;
 if jsonb_array_length(p_issues)>200 then raise exception 'Resolve at most 200 issues at once';end if;
 v_context:=current_setting('app.matchpoint_local_edit',true);
 select * into strict s from public.matchpoint_sync_status where id=1 for update;
 for i in select value from jsonb_array_elements(p_issues) loop
  begin
   select * into strict s from public.matchpoint_sync_status where id=1;
   if not s.last_booking_conflicts @> jsonb_build_array(i) then raise exception 'Issue changed; refresh first';end if;
   if p_choice='keep_local' then
    update public.matchpoint_sync_status set acknowledged_booking_conflicts=acknowledged_booking_conflicts||jsonb_build_array(i) where id=1;
   else
    perform pg_advisory_xact_lock(hashtext('padelon_reservation_day'),(i->>'blocking_date')::date-date '2000-01-01');
    select * into b from public.padel_court_reservations where id=(i->>'blocking_id')::uuid for update;
    if found and b.status<>'cancelled' then
     if (b.business_date,b.sport,b.court_number,b.booking_start_time,b.booking_end_time) is distinct from
      ((i->>'blocking_date')::date,i->>'blocking_sport',i->>'blocking_court',(i->>'blocking_start')::time,(i->>'blocking_end')::time) then
      raise exception 'Blocking reservation changed; refresh or wait for next sync';
     end if;
     if b.private_client_id is not null or b.private_session_entry_id is not null or b.private_coach_id is not null
       or b.matchmaker_id is not null or coalesce(b.racket_rental_quantity,0)>0 or true=any(b.checkmarks)
       or exists(select 1 from public.court_payment_splits x where x.source_kind='reservation' and x.source_id=b.id and x.voided_at is null)
       or exists(select 1 from public.cafeteria_day_closings d where d.day_date=b.business_date and d.status in ('closed','approved')) then
      raise exception 'Blocking reservation has payment, training, rental, matchmaking, player marks or a closed day; correct it manually first';
     end if;
     if not public.is_admin() then raise exception 'An administrator must approve cancellation of a blocking reservation';end if;
     perform set_config('app.matchpoint_local_edit','yes',true);
     update public.padel_court_reservations set status='cancelled',
      external_local_override=case when external_source='matchpoint' then true else external_local_override end,
      external_local_edited_at=case when external_source='matchpoint' then now() else external_local_edited_at end,
      revision=revision+1,updated_at=now()
     where id=b.id;
    end if;
    -- Do not invent a provider record from the incomplete conflict summary.
    -- The normal quota-controlled sync imports the original provider booking.
    update public.matchpoint_sync_status set last_booking_conflicts=(select coalesce(jsonb_agg(value),'[]'::jsonb) from jsonb_array_elements(last_booking_conflicts) where value<>i),
     last_conflict_count=greatest(0,last_conflict_count-1) where id=1;
   end if;
   insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
    values(auth.uid(),case when p_choice='keep_local' then 'MATCHPOINT_KEEP_SKIPPED_LOCAL' else 'MATCHPOINT_RELEASE_FOR_RETRY' end,
    'matchpoint_sync_status',i->>'external_id',i,jsonb_build_object('resolution',p_choice,'import_pending',p_choice='use_remote'));
   v_resolved:=v_resolved+1;
  exception when others then
   v_skipped:=v_skipped||jsonb_build_array(jsonb_build_object('id',i->>'external_id','reason',SQLERRM));
  end;
 end loop;
 perform set_config('app.matchpoint_local_edit',coalesce(v_context,''),true);
 return jsonb_build_object('resolved',v_resolved,'skipped',v_skipped,'retry_pending',case when p_choice='use_remote' then v_resolved else 0 end);
end $$;
revoke all on function public.matchpoint_resolve_skipped(jsonb,text) from public,anon;
grant execute on function public.matchpoint_resolve_skipped(jsonb,text) to authenticated;