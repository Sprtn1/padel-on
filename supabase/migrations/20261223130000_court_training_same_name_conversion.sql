-- Let staff turn an imported MatchPoint booking into private training when the
-- private client has exactly the same name as the booking.
--
-- Since 20261220130000 club_court_reservation_save marks a local override only
-- when the court, time, duration, name, status or type changes. Converting a
-- booking whose name already equals the client's name changes none of those, so
-- the flag stayed false and guard_matchpoint_booking_ownership rejected the
-- private-training update ("Edit synced booking details through the staff
-- reservation editor").
--
-- Linking private training is always a local edit, so club_private_training_save
-- now sets the flag itself, as club_private_training_complete and
-- club_private_training_correct already do. Payment/notes-only saves of ordinary
-- bookings are unaffected. No rows are changed by this migration.
--
-- The live definition is patched in place to keep its later permission checks.

do $migration$
declare def text; revised text;
 old_update text:='private_session_fee_cents=p_session_fee_cents,customer_name=v_client.name,';
begin
 select pg_get_functiondef('public.club_private_training_save(uuid,date,text,text,text,integer,uuid,uuid,bigint,text,text,integer)'::regprocedure) into def;
 if position('external_local_override' in def)>0
    or (length(def)-length(replace(def,old_update,'')))<>length(old_update) then
  raise exception 'club_private_training_save no longer matches the expected update';
 end if;
 revised:=replace(def,old_update,old_update||'
  external_local_override=CASE WHEN external_source=''matchpoint'' THEN true ELSE external_local_override END,
  external_local_edited_at=CASE WHEN external_source=''matchpoint'' THEN now() ELSE external_local_edited_at END,');
 execute revised;
end
$migration$;
