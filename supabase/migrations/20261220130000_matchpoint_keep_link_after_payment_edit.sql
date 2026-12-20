-- Keep imported MatchPoint reservations following their MatchPoint booking
-- when staff only record money (price, Cash/Whish split) or notes.
--
-- Before: every save through club_court_reservation_save marked an imported
-- booking as a local override, even a payment-only save. From then on the
-- importer stopped applying MatchPoint time/court/name/status changes, so the
-- Padel On copy drifted from MatchPoint.
--
-- After: the override flag is set only when the save actually changes the
-- booking itself (court, start time, duration, name, status or booking type).
-- Payments, payment splits, notes and checkmarks never mark an override, and
-- the importer never touches those fields anyway (see the ownership guard).
--
-- The external identifiers (external_source/kind/id) were already immutable;
-- this migration does not change them.

do $migration$
declare def text; revised text;
 old_flag text:='external_local_override=CASE WHEN external_source=''matchpoint'' THEN true ELSE external_local_override END,';
 old_stamp text:='external_local_edited_at=CASE WHEN external_source=''matchpoint'' THEN now() ELSE external_local_edited_at END,';
 changed text:='(court_number,to_char(booking_start_time,''HH24:MI''),duration_minutes,customer_name,status,booking_type) IS DISTINCT FROM (p_court,p_start,p_duration,v_name,p_status,p_booking_type)';
begin
 select pg_get_functiondef('public.club_court_reservation_save(uuid,date,text,text,text,integer,text,text,text,text,integer,bigint,bigint,bigint,bigint,integer,boolean)'::regprocedure) into def;
 revised:=replace(def,old_flag,
  'external_local_override=CASE WHEN external_source=''matchpoint'' THEN (external_local_override OR '||changed||') ELSE external_local_override END,');
 revised:=replace(revised,old_stamp,
  'external_local_edited_at=CASE WHEN external_source=''matchpoint'' AND '||changed||' THEN now() ELSE external_local_edited_at END,');
 if revised=def or position(old_flag in revised)>0 or position(old_stamp in revised)>0 then
  raise exception 'club_court_reservation_save no longer matches the expected override assignment';
 end if;
 execute revised;
end
$migration$;

-- Re-link upcoming bookings that were flagged only because money was recorded:
-- the booking still matches the last MatchPoint snapshot exactly and was not
-- turned into a block or private training. Past days are left untouched.
-- The ownership guard rejects override changes outside the staff editor, so it
-- is paused for this one statement only, inside this migration's transaction.
alter table public.padel_court_reservations disable trigger matchpoint_booking_ownership_guard;
with relinked as (
 update public.padel_court_reservations r set external_local_override=false
 where r.external_source='matchpoint' and r.external_local_override
  and r.business_date >= (now() at time zone 'Asia/Beirut')::date
  and r.booking_type='reservation' and r.private_client_id is null
  and r.private_session_entry_id is null and r.external_alert is null
  and r.external_remote_snapshot is not null
  and (r.business_date::text,r.sport,r.court_number,to_char(r.booking_start_time,'HH24:MI'),
       to_char(r.booking_end_time,'HH24:MI'),r.duration_minutes::text,r.customer_name,r.status)
   = (r.external_remote_snapshot->>'business_date',r.external_remote_snapshot->>'sport',
      r.external_remote_snapshot->>'court_number',r.external_remote_snapshot->>'booking_start_time',
      r.external_remote_snapshot->>'booking_end_time',r.external_remote_snapshot->>'duration_minutes',
      r.external_remote_snapshot->>'customer_name',r.external_remote_snapshot->>'status')
 returning r.id
)
insert into public.audit_logs(actor,action,entity,entity_id,after_data)
select null,'MATCHPOINT_RELINK','padel_court_reservations',id::text,
 jsonb_build_object('external_local_override',false,'reason','payment-only edit; booking matches MatchPoint')
from relinked;
alter table public.padel_court_reservations enable trigger matchpoint_booking_ownership_guard;
