-- Racket rentals exist in the live database but were never captured in
-- supabase/migrations. Structure only (no records), needed by the staging copy.
alter table public.padel_court_reservations add column racket_rental_quantity integer not null default 0
 check (racket_rental_quantity between 0 and 9999);
alter table public.cafeteria_finance_entries add column rental_reservation_id uuid;
alter table public.cafeteria_finance_entries add constraint linked_racket_rental_category
 check (rental_reservation_id is null or (category='racket_rental' and unit_price_cents=200 and amount_cents=quantity*200));
create unique index cafeteria_linked_rental_day_unique on public.cafeteria_finance_entries(rental_reservation_id,entry_date)
 where rental_reservation_id is not null;

create function club_internal.normalize_reservation_rental() returns trigger language plpgsql
set search_path to 'public','pg_temp' as $function$
begin
 if tg_op='UPDATE' and current_user='service_role' then new.racket_rental_quantity=old.racket_rental_quantity; end if;
 if new.status='cancelled' or new.sport<>'padel' or new.booking_type<>'reservation' or new.private_client_id is not null then new.racket_rental_quantity=0; end if;
 if new.racket_rental_quantity>0 and new.business_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Racket rentals can only be recorded on today or earlier; clear rentals before moving to a future day'; end if;
 return new;
end $function$;

create function club_internal.guard_reservation_rental_entry() returns trigger language plpgsql
set search_path to 'public','pg_temp' as $function$
begin
 if pg_trigger_depth()<=1 then
  if tg_op='INSERT' then
   if new.rental_reservation_id is not null then raise exception 'Use the reservation editor for linked racket rentals'; end if;
  elsif tg_op='DELETE' then
   if old.rental_reservation_id is not null then raise exception 'Use the reservation editor for linked racket rentals'; end if;
  elsif old.rental_reservation_id is not null or new.rental_reservation_id is not null then
   raise exception 'Use the reservation editor for linked racket rentals';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $function$;

create function club_internal.sync_reservation_rental() returns trigger language plpgsql security definer
set search_path to 'public','pg_temp' as $function$
declare v_id uuid; v_day date; v_quantity integer:=0; v_name text; v_actor uuid; v_before jsonb; r public.cafeteria_finance_entries%rowtype;
begin
 if tg_op='DELETE' then v_id=old.id; v_actor=coalesce(auth.uid(),old.created_by);
 else
  v_id=new.id; v_day=new.business_date; v_quantity=new.racket_rental_quantity; v_name=left('Reservation · '||coalesce(new.customer_name,'Padel'),120); v_actor=coalesce(auth.uid(),new.created_by);
  if tg_op='UPDATE' then
   if (new.racket_rental_quantity,new.business_date,new.customer_name) is not distinct from (old.racket_rental_quantity,old.business_date,old.customer_name) then return new; end if;
  end if;
 end if;
 for r in select * from public.cafeteria_finance_entries where rental_reservation_id=v_id and voided_at is null and (v_quantity=0 or entry_date is distinct from v_day) for update loop
  update public.cafeteria_finance_entries set voided_at=now(),voided_by=v_actor,void_reason='Reservation rental removed or moved' where id=r.id;
  insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data) values(v_actor,'VOID','cafeteria_finance_entries',r.id::text,to_jsonb(r),jsonb_build_object('reason','Reservation rental removed or moved'));
 end loop;
 if v_quantity>0 then
  select to_jsonb(e) into v_before from public.cafeteria_finance_entries e where rental_reservation_id=v_id and entry_date=v_day;
  insert into public.cafeteria_finance_entries(id,entry_date,category,name,amount_cents,quantity,unit_price_cents,created_by,rental_reservation_id)
  values(gen_random_uuid(),v_day,'racket_rental',v_name,v_quantity*200,v_quantity,200,v_actor,v_id)
  on conflict(rental_reservation_id,entry_date) where rental_reservation_id is not null
  do update set name=excluded.name,quantity=excluded.quantity,amount_cents=excluded.amount_cents,voided_at=null,voided_by=null,void_reason=null
  where (cafeteria_finance_entries.name,cafeteria_finance_entries.quantity,cafeteria_finance_entries.voided_at) is distinct from (excluded.name,excluded.quantity,null::timestamptz)
  returning * into r;
  if found then insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data) values(v_actor,case when v_before is null then 'CREATE' else 'UPDATE' end,'cafeteria_finance_entries',r.id::text,v_before,to_jsonb(r)); end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $function$;
revoke all on function club_internal.normalize_reservation_rental(),club_internal.guard_reservation_rental_entry(),club_internal.sync_reservation_rental() from public;

create trigger guard_linked_rental_entry before insert or delete or update on public.cafeteria_finance_entries
 for each row execute function club_internal.guard_reservation_rental_entry();
create trigger z_normalize_reservation_rental before insert or update on public.padel_court_reservations
 for each row execute function club_internal.normalize_reservation_rental();
create trigger sync_reservation_rental after insert or delete or update on public.padel_court_reservations
 for each row execute function club_internal.sync_reservation_rental();

create function public.club_court_reservation_rental_save(p_id uuid, p_business_date date, p_sport text, p_court text, p_start text, p_duration integer, p_customer text, p_notes text, p_status text, p_booking_type text, p_expected_revision integer, p_payment_total_cents bigint, p_cash_cents bigint, p_whish_cents bigint, p_unpaid_cents bigint, p_split_revision integer, p_update_payments boolean, p_checkmarks boolean[], p_expected_checkmarks boolean[], p_pickleball_player_count integer, p_racket_rental_quantity integer, p_expected_racket_rental_quantity integer)
returns uuid language plpgsql security definer set search_path to 'public','pg_temp' as $function$
declare v_id uuid; v_old integer; v_quantity integer;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 if p_racket_rental_quantity is null or p_racket_rental_quantity not between 0 and 9999 then raise exception 'Enter a valid number of rackets (0–9999)'; end if;
 v_quantity:=case when p_sport='padel' and p_booking_type='reservation' and p_status<>'cancelled' then p_racket_rental_quantity else 0 end;
 if v_quantity>0 and p_business_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Record racket rentals on the booking day or later'; end if;
 if p_id is not null then
  select racket_rental_quantity into v_old from public.padel_court_reservations where id=p_id for update;
  if not found or v_old is distinct from p_expected_racket_rental_quantity then raise exception 'Racket rentals changed elsewhere; refresh the reservation'; end if;
 end if;
 v_id:=public.club_court_reservation_priced_save(p_id,p_business_date,p_sport,p_court,p_start,p_duration,p_customer,p_notes,p_status,p_booking_type,p_expected_revision,p_payment_total_cents,p_cash_cents,p_whish_cents,p_unpaid_cents,p_split_revision,p_update_payments,p_checkmarks,p_expected_checkmarks,p_pickleball_player_count);
 update public.padel_court_reservations set racket_rental_quantity=v_quantity where id=v_id and racket_rental_quantity is distinct from v_quantity;
 return v_id;
end $function$;
revoke all on function public.club_court_reservation_rental_save(uuid,date,text,text,text,integer,text,text,text,text,integer,bigint,bigint,bigint,bigint,integer,boolean,boolean[],boolean[],integer,integer,integer) from public,anon;
grant execute on function public.club_court_reservation_rental_save(uuid,date,text,text,text,integer,text,text,text,text,integer,bigint,bigint,bigint,bigint,integer,boolean,boolean[],boolean[],integer,integer,integer) to authenticated,service_role;
