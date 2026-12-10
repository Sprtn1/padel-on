-- A contact belongs to a recurring booking series, not a MatchPoint account.
-- Keep this internal table out of the public Data API.
create table club_internal.fixed_booking_contacts (
 series_key text primary key,
 phone text check(phone is null or (char_length(phone) <= 64 and phone ~ '^\+?[0-9 ().-]+$' and char_length(regexp_replace(phone,'[^0-9]','','g')) between 7 and 15)),
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now(),
 updated_by uuid not null
);
alter table club_internal.fixed_booking_contacts enable row level security;
revoke all on club_internal.fixed_booking_contacts from public,anon,authenticated;

-- Only the provider snapshot is authoritative. Do not group by a locally
-- edited name, or by customer name alone. Distinct weekdays/courts/terms stay separate.
create function club_internal.fixed_booking_series_key(r public.padel_court_reservations)
returns text language sql stable set search_path='' as $$
 select case when r.external_source='matchpoint' and r.external_kind='bookings'
  and r.status<>'cancelled' and r.external_alert is null and r.booking_type='reservation'
  and r.external_remote_snapshot->>'customer_name' ~* '^.+[[:space:]]+(season|fixed|fix) booking from [0-9]{1,2}/[0-9]{1,2}/[0-9]{4} to [0-9]{1,2}/[0-9]{1,2}/[0-9]{4},?[[:space:]]+(of[[:space:]]+)?[0-9]{1,2}:[0-9]{2}[[:space:]]*[-–][[:space:]]*[0-9]{1,2}:[0-9]{2}[.]?$'
  and r.external_remote_snapshot ?& array['sport','court_number','booking_start_time','booking_end_time','business_date']
 then jsonb_build_array(
  btrim(r.external_remote_snapshot->>'customer_name'),
  r.external_remote_snapshot->>'sport',r.external_remote_snapshot->>'court_number',
  r.external_remote_snapshot->>'booking_start_time',r.external_remote_snapshot->>'booking_end_time',
  extract(isodow from (r.external_remote_snapshot->>'business_date')::date)
 )::text end
$$;
revoke all on function club_internal.fixed_booking_series_key(public.padel_court_reservations) from public,anon,authenticated;

create function public.fixed_booking_contact_get(p_reservation_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k text; c club_internal.fixed_booking_contacts%rowtype;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('court-timetable_view') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 select club_internal.fixed_booking_series_key(r) into k
 from public.padel_court_reservations r where r.id=p_reservation_id;
 if k is null then return jsonb_build_object('eligible',false); end if;
 select * into c from club_internal.fixed_booking_contacts where series_key=k;
 return jsonb_build_object('eligible',true,'series',md5(k),'phone',c.phone,
  'revision',coalesce(c.revision,0),'can_edit',public.staff_has_permission('court-timetable_manage'));
end $$;

create function public.fixed_booking_contact_save(p_reservation_id uuid,p_series text,p_expected_revision integer,p_phone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k text; c club_internal.fixed_booking_contacts%rowtype; v_phone text:=nullif(btrim(p_phone),'');
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('court-timetable_manage') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if v_phone is not null and (char_length(v_phone)>64 or v_phone !~ '^\+?[0-9 ().-]+$'
   or char_length(regexp_replace(v_phone,'[^0-9]','','g')) not between 7 and 15) then
  raise exception 'Enter a valid phone number (7 to 15 digits)';
 end if;
 select club_internal.fixed_booking_series_key(r) into k
 from public.padel_court_reservations r where r.id=p_reservation_id for share;
 if k is null or md5(k) is distinct from p_series then raise exception 'Fixed booking changed. Reopen it before saving.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('fixed_booking_contact:'||k,0));
 select * into c from club_internal.fixed_booking_contacts where series_key=k;
 if coalesce(c.revision,0) is distinct from p_expected_revision then
  raise exception 'Phone number changed on another device. Reopen the booking.';
 end if;
 insert into club_internal.fixed_booking_contacts(series_key,phone,updated_by)
 values(k,v_phone,auth.uid())
 on conflict(series_key) do update set phone=excluded.phone,updated_by=excluded.updated_by,
  updated_at=now(),revision=club_internal.fixed_booking_contacts.revision+1
 returning * into c;
 return jsonb_build_object('eligible',true,'series',md5(k),'phone',c.phone,'revision',c.revision,'can_edit',true);
end $$;
revoke all on function public.fixed_booking_contact_get(uuid) from public,anon,authenticated;
revoke all on function public.fixed_booking_contact_save(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.fixed_booking_contact_get(uuid) to authenticated;
grant execute on function public.fixed_booking_contact_save(uuid,text,integer,text) to authenticated;
