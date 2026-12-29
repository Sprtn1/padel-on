-- MatchPoint says which bookings are private sessions. Keep that label, and the
-- coach when MatchPoint names one, apart from the staff-owned training fields.
alter table public.padel_court_reservations
 add column external_private_session boolean not null default false,
 add column external_coach_name text,
 add constraint matchpoint_coach_length check (external_coach_name is null or char_length(external_coach_name)<=120),
 add constraint matchpoint_session_source check ((not external_private_session and external_coach_name is null) or external_source is not distinct from 'matchpoint');

create or replace function public.guard_matchpoint_contact_fields()
returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
 if current_user <> 'service_role' then
  if tg_op='INSERT' then
   if new.external_phone is not null or new.external_notes is not null
     or new.external_private_session or new.external_coach_name is not null then
    raise exception 'MatchPoint contact fields are server-managed';
   end if;
  elsif (new.external_phone,new.external_notes,new.external_private_session,new.external_coach_name)
    is distinct from (old.external_phone,old.external_notes,old.external_private_session,old.external_coach_name) then
   raise exception 'MatchPoint contact fields are server-managed';
  end if;
 end if;
 return new;
end;
$$;
revoke all on function public.guard_matchpoint_contact_fields() from public, anon, authenticated;

comment on column public.padel_court_reservations.external_private_session is 'MatchPoint booked this as a private session; staff link the client separately.';
comment on column public.padel_court_reservations.external_coach_name is 'Coach named by MatchPoint; private_coach_id remains the staff-confirmed coach.';
