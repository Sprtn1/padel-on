-- Staff-managed contacts follow the original fixed-booking name, not the
-- weekday, court, time or season. Preserve old rows as migration evidence.
alter table club_internal.fixed_booking_contacts
 add column review_required boolean not null default false;

create function club_internal.fixed_booking_contact_name(p_title text)
returns text language sql immutable set search_path='' as $$
 select case when p_title ~* '^.+[[:space:]]+(season|fixed|fix) booking from [0-9]{1,2}/[0-9]{1,2}/[0-9]{4} to [0-9]{1,2}/[0-9]{1,2}/[0-9]{4},?[[:space:]]+(of[[:space:]]+)?[0-9]{1,2}:[0-9]{2}[[:space:]]*[-–][[:space:]]*[0-9]{1,2}:[0-9]{2}[.]?$'
 then nullif(lower(btrim(regexp_replace(regexp_replace(p_title,',?[[:space:]]+(season|fixed|fix) booking from [0-9]{1,2}/[0-9]{1,2}/[0-9]{4} to [0-9]{1,2}/[0-9]{1,2}/[0-9]{4},?[[:space:]]+(of[[:space:]]+)?[0-9]{1,2}:[0-9]{2}[[:space:]]*[-–][[:space:]]*[0-9]{1,2}:[0-9]{2}[.]?$','','i'),'[[:space:]]+',' ','g'))),'') end
$$;
revoke all on function club_internal.fixed_booking_contact_name(text) from public,anon,authenticated;

create function club_internal.fixed_booking_name_key(r public.padel_court_reservations)
returns text language sql stable set search_path='' as $$
 select case when club_internal.fixed_booking_series_key(r) is not null then
  case when n is not null and n not in ('padel on','padelon','guest','unknown','reservation','booking') then 'name:'||n
  else club_internal.fixed_booking_series_key(r) end end
 from (select club_internal.fixed_booking_contact_name(r.external_remote_snapshot->>'customer_name') as n) s
$$;
revoke all on function club_internal.fixed_booking_name_key(public.padel_court_reservations) from public,anon,authenticated;

-- The lock makes migration atomic with existing staff writes. Conflicting old
-- numbers or a prior removal require an explicit staff choice, never a guess.
lock table club_internal.fixed_booking_contacts in share row exclusive mode;
with old as (
 select c.*,club_internal.fixed_booking_contact_name(c.series_key::jsonb->>0) as n
 from club_internal.fixed_booking_contacts c where left(c.series_key,1)='['
), grouped as (
 select n, count(distinct regexp_replace(phone,'[^0-9]','','g')) as numbers,
 count(*) filter(where phone is null) as removed
 from old where n is not null and n not in ('padel on','padelon','guest','unknown','reservation','booking') group by n
), latest as (
 select distinct on(n) n,phone,updated_at,updated_by from old order by n,updated_at desc,series_key
)
insert into club_internal.fixed_booking_contacts(series_key,phone,updated_at,updated_by,review_required)
select 'name:'||g.n,case when g.numbers>1 or (g.numbers>0 and g.removed>0) then null else l.phone end,
 l.updated_at,l.updated_by,g.numbers>1 or (g.numbers>0 and g.removed>0)
from grouped g join latest l using(n)
on conflict(series_key) do nothing;

create or replace function public.fixed_booking_contact_get(p_reservation_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k text; c club_internal.fixed_booking_contacts%rowtype;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('court-timetable_view') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 select club_internal.fixed_booking_name_key(r) into k
 from public.padel_court_reservations r where r.id=p_reservation_id;
 if k is null then return jsonb_build_object('eligible',false); end if;
 select * into c from club_internal.fixed_booking_contacts where series_key=k;
 return jsonb_build_object('eligible',true,'series',md5(k),'scope',case when left(k,5)='name:' then 'name' else 'series' end,'phone',c.phone,'review_required',coalesce(c.review_required,false),
  'revision',coalesce(c.revision,0),'can_edit',public.staff_has_permission('court-timetable_manage'));
end $$;

create or replace function public.fixed_booking_contact_save(p_reservation_id uuid,p_series text,p_expected_revision integer,p_phone text)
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
 select club_internal.fixed_booking_name_key(r) into k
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
  updated_at=now(),review_required=false,revision=club_internal.fixed_booking_contacts.revision+1
 returning * into c;
 return jsonb_build_object('eligible',true,'series',md5(k),'scope',case when left(k,5)='name:' then 'name' else 'series' end,'phone',c.phone,'review_required',coalesce(c.review_required,false),'revision',c.revision,'can_edit',true);
end $$;
revoke all on function public.fixed_booking_contact_get(uuid) from public,anon,authenticated;
revoke all on function public.fixed_booking_contact_save(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.fixed_booking_contact_get(uuid) to authenticated;
grant execute on function public.fixed_booking_contact_save(uuid,text,integer,text) to authenticated;
