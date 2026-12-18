-- One lightweight record per reservation; never store phone numbers or message content.
-- Manual staff confirmation only, not WhatsApp delivery verification.
create table public.manual_whatsapp_reminder_confirmations (
 reservation_id uuid primary key references public.padel_court_reservations(id) on delete cascade,
 booking_revision integer not null,
 confirmed_at timestamptz not null default now(),
 confirmed_by uuid not null default auth.uid()
);
alter table public.manual_whatsapp_reminder_confirmations enable row level security;
revoke all on public.manual_whatsapp_reminder_confirmations from public, anon, authenticated;
grant select, insert, update on public.manual_whatsapp_reminder_confirmations to authenticated;
create policy manual_reminder_read on public.manual_whatsapp_reminder_confirmations
 for select to authenticated
 using ((select public.is_staff()) and (select public.staff_has_permission('court-timetable_view')));
create policy manual_reminder_insert on public.manual_whatsapp_reminder_confirmations
 for insert to authenticated
 with check ((select public.is_staff()) and (select public.staff_has_permission('court-timetable_view'))
  and confirmed_by=(select auth.uid())
  and exists(select 1 from public.padel_court_reservations r
    where r.id=reservation_id and r.revision=booking_revision and r.status<>'cancelled'
    and r.booking_type<>'block' and r.private_session_entry_id is null));
create policy manual_reminder_update on public.manual_whatsapp_reminder_confirmations
 for update to authenticated
 using ((select public.is_staff()) and (select public.staff_has_permission('court-timetable_view')))
 with check ((select public.is_staff()) and (select public.staff_has_permission('court-timetable_view'))
  and confirmed_by=(select auth.uid())
  and exists(select 1 from public.padel_court_reservations r
    where r.id=reservation_id and r.revision=booking_revision and r.status<>'cancelled'
    and r.booking_type<>'block' and r.private_session_entry_id is null));

create function public.confirm_manual_whatsapp_reminder(p_reservation_id uuid,p_booking_revision integer)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare saved public.manual_whatsapp_reminder_confirmations%rowtype;
begin
 if not coalesce(public.is_staff(),false) or not coalesce(public.staff_has_permission('court-timetable_view'),false) then
  raise exception 'Court Timetable access required' using errcode='42501';
 end if;
 if not exists(select 1 from public.padel_court_reservations r where r.id=p_reservation_id
   and r.revision=p_booking_revision and r.booking_type<>'block' and r.status<>'cancelled'
   and r.private_session_entry_id is null) then
  raise exception 'Reservation changed or is unavailable. Refresh before confirming.';
 end if;
 insert into public.manual_whatsapp_reminder_confirmations(reservation_id,booking_revision,confirmed_by,confirmed_at)
 values(p_reservation_id,p_booking_revision,auth.uid(),now())
 on conflict(reservation_id) do update set booking_revision=excluded.booking_revision,
 confirmed_by=excluded.confirmed_by,confirmed_at=excluded.confirmed_at
 returning * into saved;
 return jsonb_build_object('booking_revision',saved.booking_revision,'confirmed_at',saved.confirmed_at);
end $$;
revoke all on function public.confirm_manual_whatsapp_reminder(uuid,integer) from public,anon,authenticated;
grant execute on function public.confirm_manual_whatsapp_reminder(uuid,integer) to authenticated;
