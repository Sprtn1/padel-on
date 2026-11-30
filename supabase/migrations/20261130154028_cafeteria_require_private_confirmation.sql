create or replace function public.cafeteria_pending_private_sessions(p_day_date date)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare v_pending jsonb;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 if p_day_date is null or p_day_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Invalid closing date'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'client',coalesce(c.name,r.customer_name),'date',r.business_date,'start',r.booking_start_time,'end',r.booking_end_time,'court',r.court_number) order by r.business_date,r.booking_start_time,r.id),'[]'::jsonb)
 into v_pending from public.padel_court_reservations r left join public.private_clients c on c.id=r.private_client_id
 left join public.private_ledger_entries l on l.id=r.private_session_entry_id and l.voided_at is null and l.entry_type='session' and l.client_id=r.private_client_id
 where r.status='confirmed' and r.private_client_id is not null and r.business_date<=p_day_date and l.id is null;
 return v_pending;
end $$;
revoke all on function public.cafeteria_pending_private_sessions(date) from public,anon;
grant execute on function public.cafeteria_pending_private_sessions(date) to authenticated;
create or replace function public.cafeteria_require_private_confirmations() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare pending jsonb;
begin
 if new.status in ('closed','approved') then
  pending:=public.cafeteria_pending_private_sessions(new.day_date);
  if jsonb_array_length(pending)>0 then raise exception 'Cannot close or approve: % unconfirmed private training reservation(s) through %. Complete or resolve them in Private Sessions.',jsonb_array_length(pending),new.day_date; end if;
 end if;
 return new;
end $$;
revoke all on function public.cafeteria_require_private_confirmations() from public,anon;
create trigger cafeteria_day_private_confirmation_guard before insert or update of status on public.cafeteria_day_closings for each row execute function public.cafeteria_require_private_confirmations();