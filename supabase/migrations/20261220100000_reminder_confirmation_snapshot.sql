-- PADEL ON: a sent reminder stays "marked as sent" while the facts it states are unchanged.
-- Previously the confirmation stored only the reservation revision, which every local save bumps
-- (payments, notes, price, matchmaker, paid ticks), so those edits wrongly showed "Booking changed".
-- The confirmation now snapshots date, start time, sport and customer name; the client compares
-- those. Applying this migration must happen BEFORE the matching frontend release is deployed.
-- Backward compatible: rows without a snapshot keep the old revision comparison in the client.

alter table public.manual_whatsapp_reminder_confirmations
  add column if not exists confirmed_business_date date,
  add column if not exists confirmed_start_time time,
  add column if not exists confirmed_sport text,
  add column if not exists confirmed_customer_name text;

-- Only where the reservation is provably unchanged since confirmation (same revision),
-- its current values are the confirmed values.
update public.manual_whatsapp_reminder_confirmations c
   set confirmed_business_date=r.business_date,
       confirmed_start_time=r.booking_start_time,
       confirmed_sport=coalesce(r.sport,'padel'),
       confirmed_customer_name=btrim(coalesce(r.customer_name,''))
  from public.padel_court_reservations r
 where r.id=c.reservation_id and r.revision=c.booking_revision
   and c.confirmed_business_date is null;

create or replace function public.confirm_manual_whatsapp_reminder(p_reservation_id uuid, p_booking_revision integer)
returns jsonb language plpgsql set search_path to 'pg_catalog','public' as $function$
declare saved public.manual_whatsapp_reminder_confirmations%rowtype; res public.padel_court_reservations%rowtype;
begin
 if not coalesce(public.staff_has_permission('reminders_view'),false) then
  raise exception 'Reminders access required' using errcode='42501';
 end if;
 select * into res from public.padel_court_reservations r where r.id=p_reservation_id
   and r.revision=p_booking_revision and r.booking_type<>'block' and r.status<>'cancelled'
   and r.private_session_entry_id is null;
 if not found then
  raise exception 'Reservation changed or is unavailable. Refresh before confirming.';
 end if;
 insert into public.manual_whatsapp_reminder_confirmations(reservation_id,booking_revision,confirmed_by,confirmed_at,
   confirmed_business_date,confirmed_start_time,confirmed_sport,confirmed_customer_name)
 values(p_reservation_id,p_booking_revision,auth.uid(),now(),
   res.business_date,res.booking_start_time,coalesce(res.sport,'padel'),btrim(coalesce(res.customer_name,'')))
 on conflict(reservation_id) do update set booking_revision=excluded.booking_revision,
  confirmed_by=excluded.confirmed_by,confirmed_at=excluded.confirmed_at,
  confirmed_business_date=excluded.confirmed_business_date,confirmed_start_time=excluded.confirmed_start_time,
  confirmed_sport=excluded.confirmed_sport,confirmed_customer_name=excluded.confirmed_customer_name
 returning * into saved;
 return jsonb_build_object('booking_revision',saved.booking_revision,'confirmed_at',saved.confirmed_at,
   'confirmed_business_date',saved.confirmed_business_date,'confirmed_start_time',saved.confirmed_start_time,
   'confirmed_sport',saved.confirmed_sport,'confirmed_customer_name',saved.confirmed_customer_name);
end $function$;
