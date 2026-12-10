-- Apply before deploying the updated MatchPoint edge function.
-- Nullable so old rows and local reservations remain compatible.
alter table public.padel_court_reservations
 add column if not exists external_phone text,
 add column if not exists external_notes text;
alter table public.padel_court_reservations
 add constraint matchpoint_phone_length check (external_phone is null or char_length(external_phone)<=64),
 add constraint matchpoint_notes_length check (external_notes is null or char_length(external_notes)<=4000),
 add constraint matchpoint_contact_source check ((external_phone is null and external_notes is null) or external_source is not distinct from 'matchpoint');

create or replace function public.guard_matchpoint_contact_fields()
returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
 if current_user <> 'service_role' then
  if tg_op='INSERT' then
   if new.external_phone is not null or new.external_notes is not null then
    raise exception 'MatchPoint contact fields are server-managed';
   end if;
  elsif (new.external_phone,new.external_notes) is distinct from (old.external_phone,old.external_notes) then
   raise exception 'MatchPoint contact fields are server-managed';
  end if;
 end if;
 return new;
end;
$$;
revoke all on function public.guard_matchpoint_contact_fields() from public, anon, authenticated;
drop trigger if exists matchpoint_contact_fields_guard on public.padel_court_reservations;
create trigger matchpoint_contact_fields_guard before insert or update on public.padel_court_reservations
 for each row execute function public.guard_matchpoint_contact_fields();

-- Keep personal information out of staff audit snapshots. Preserve all existing
-- capture behavior, and fail the migration if the live function differs.
do $$
declare def text; before_fragment text := 'array[''external_remote_snapshot'',''external_seen_at'',''external_missing_count'',''updated_at'']';
begin
 select pg_get_functiondef('padelon_internal.capture_staff_action()'::regprocedure) into def;
 if position(before_fragment in def)=0 then
  raise exception 'Audit function changed; review the contact-field redaction before deploying';
 end if;
 execute replace(def,before_fragment,
  'array[''external_remote_snapshot'',''external_seen_at'',''external_missing_count'',''updated_at'',''external_phone'',''external_notes'']');
end $$;
comment on column public.padel_court_reservations.external_phone is 'MatchPoint first participant phone; not a verified reminder recipient.';
comment on column public.padel_court_reservations.external_notes is 'Provider notes or booking description, separate from staff notes.';
