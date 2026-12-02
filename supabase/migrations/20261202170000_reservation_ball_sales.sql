-- Linked reservation ball sales
alter table public.padel_court_reservations
 add column ball_can_quantity integer not null default 0,
 add column ball_can_unit_price_cents bigint not null default 0,
 add constraint reservation_ball_can_values check (
  ball_can_quantity between 0 and 9999 and ball_can_unit_price_cents between 0 and 100000000000
  and (ball_can_quantity=0 and ball_can_unit_price_cents=0 or ball_can_quantity>0 and ball_can_unit_price_cents>0 and ball_can_quantity*ball_can_unit_price_cents<=100000000000));
alter table public.cafeteria_finance_entries
 add column ball_reservation_id uuid,
 add constraint linked_ball_category check (ball_reservation_id is null or (category='balls' and rental_reservation_id is null));
create unique index cafeteria_linked_ball_sale_unique on public.cafeteria_finance_entries(ball_reservation_id,entry_date) where ball_reservation_id is not null;
create function club_internal.normalize_reservation_balls() returns trigger
language plpgsql set search_path to public,pg_temp as $$
begin
 if tg_op='UPDATE' and current_user='service_role' then
  new.ball_can_quantity=old.ball_can_quantity; new.ball_can_unit_price_cents=old.ball_can_unit_price_cents;
 end if;
 if new.status='cancelled' or new.sport<>'padel' or new.booking_type<>'reservation' or new.private_client_id is not null then
  new.ball_can_quantity=0; new.ball_can_unit_price_cents=0;
 end if;
 if current_user in ('authenticated','anon') then
  if tg_op='INSERT' then
   if new.ball_can_quantity<>0 or new.ball_can_unit_price_cents<>0 then raise exception 'Use the reservation editor for linked ball sales'; end if;
  elsif (new.ball_can_quantity,new.ball_can_unit_price_cents) is distinct from (old.ball_can_quantity,old.ball_can_unit_price_cents) and new.status<>'cancelled' and new.sport='padel' and new.booking_type='reservation' and new.private_client_id is null then
   raise exception 'Use the reservation editor for linked ball sales';
  end if;
 end if;
 if new.ball_can_quantity>0 and new.business_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Ball sales can only be recorded on the booking day or later'; end if;
 return new;
end $$;
create trigger z_normalize_reservation_balls before insert or update on public.padel_court_reservations for each row execute function club_internal.normalize_reservation_balls();
create function club_internal.guard_reservation_ball_entry() returns trigger
language plpgsql set search_path to public,pg_temp as $$
begin
 if pg_trigger_depth()<=1 then
  if tg_op='INSERT' then
   if new.ball_reservation_id is not null then raise exception 'Use the reservation editor for linked ball sales'; end if;
  elsif tg_op='DELETE' then
   if old.ball_reservation_id is not null then raise exception 'Use the reservation editor for linked ball sales'; end if;
  elsif old.ball_reservation_id is not null or new.ball_reservation_id is not null then raise exception 'Use the reservation editor for linked ball sales';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger guard_linked_ball_entry before insert or update or delete on public.cafeteria_finance_entries for each row execute function club_internal.guard_reservation_ball_entry();
create function club_internal.sync_reservation_balls() returns trigger
language plpgsql security definer set search_path to public,pg_temp as $$
declare v_id uuid; v_day date; v_quantity integer:=0; v_price bigint:=0; v_name text; v_actor uuid; v_before jsonb; r public.cafeteria_finance_entries%rowtype;
begin
 if tg_op='DELETE' then v_id=old.id; v_actor=coalesce(auth.uid(),old.created_by);
 else
  v_id=new.id; v_day=new.business_date; v_quantity=new.ball_can_quantity; v_price=new.ball_can_unit_price_cents;
  v_name=left('Reservation · '||coalesce(new.customer_name,'Padel'),120); v_actor=coalesce(auth.uid(),new.created_by);
  if tg_op='UPDATE' then
   if (new.ball_can_quantity,new.ball_can_unit_price_cents,new.business_date,new.customer_name) is not distinct from (old.ball_can_quantity,old.ball_can_unit_price_cents,old.business_date,old.customer_name) then return new; end if;
  end if;
 end if;
 if v_actor is null then select created_by into v_actor from public.cafeteria_finance_entries where ball_reservation_id=v_id order by created_at limit 1; end if;
 for r in select * from public.cafeteria_finance_entries where ball_reservation_id=v_id and voided_at is null and (v_quantity=0 or entry_date is distinct from v_day) for update loop
  update public.cafeteria_finance_entries set voided_at=now(),voided_by=v_actor,void_reason='Reservation ball sale removed or moved' where id=r.id;
  insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data) values(v_actor,'VOID','cafeteria_finance_entries',r.id::text,to_jsonb(r),jsonb_build_object('reason','Reservation ball sale removed or moved'));
 end loop;
 if v_quantity>0 then
  select to_jsonb(e) into v_before from public.cafeteria_finance_entries e where ball_reservation_id=v_id and entry_date=v_day;
  insert into public.cafeteria_finance_entries(id,entry_date,category,name,amount_cents,quantity,unit_price_cents,created_by,ball_reservation_id)
  values(gen_random_uuid(),v_day,'balls',v_name,v_quantity*v_price,v_quantity,v_price,v_actor,v_id)
  on conflict(ball_reservation_id,entry_date) where ball_reservation_id is not null
  do update set name=excluded.name,quantity=excluded.quantity,unit_price_cents=excluded.unit_price_cents,amount_cents=excluded.amount_cents,voided_at=null,voided_by=null,void_reason=null
  where (cafeteria_finance_entries.name,cafeteria_finance_entries.quantity,cafeteria_finance_entries.unit_price_cents,cafeteria_finance_entries.voided_at) is distinct from (excluded.name,excluded.quantity,excluded.unit_price_cents,null::timestamptz)
  returning * into r;
  if found then insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data) values(v_actor,case when v_before is null then 'CREATE' else 'UPDATE' end,'cafeteria_finance_entries',r.id::text,v_before,to_jsonb(r)); end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger sync_reservation_balls after insert or update or delete on public.padel_court_reservations for each row execute function club_internal.sync_reservation_balls();
revoke all on function club_internal.sync_reservation_balls() from public,anon,authenticated;
create function public.club_court_reservation_extras_save(p_id uuid, p_business_date date, p_sport text, p_court text, p_start text, p_duration integer, p_customer text, p_notes text, p_status text, p_booking_type text, p_expected_revision integer, p_payment_total_cents bigint, p_cash_cents bigint, p_whish_cents bigint, p_unpaid_cents bigint, p_split_revision integer, p_update_payments boolean, p_checkmarks boolean[], p_expected_checkmarks boolean[], p_pickleball_player_count integer, p_racket_rental_quantity integer, p_expected_racket_rental_quantity integer, p_ball_can_quantity integer, p_ball_can_unit_price_cents bigint, p_expected_ball_can_quantity integer, p_expected_ball_can_unit_price_cents bigint) returns uuid
language plpgsql security definer set search_path to public,pg_temp as $$
declare v_id uuid; v_old_quantity integer; v_old_price bigint; v_quantity integer; v_price bigint;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 if p_ball_can_quantity is null or p_ball_can_quantity not between 0 and 9999 or p_ball_can_unit_price_cents is null or p_ball_can_unit_price_cents not between 0 and 100000000000 then raise exception 'Enter valid ball can quantity and price'; end if;
 v_quantity=case when p_sport='padel' and p_booking_type='reservation' and p_status<>'cancelled' then p_ball_can_quantity else 0 end;
 v_price=case when v_quantity>0 then p_ball_can_unit_price_cents else 0 end;
 if v_quantity>0 and (v_price<=0 or v_quantity*v_price>100000000000) then raise exception 'Enter a valid positive price per ball can'; end if;
 if v_quantity>0 and p_business_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Record ball sales on the booking day or later'; end if;
 if p_id is not null then
  select ball_can_quantity,ball_can_unit_price_cents into v_old_quantity,v_old_price from public.padel_court_reservations where id=p_id for update;
  if not found or (v_old_quantity,v_old_price) is distinct from (p_expected_ball_can_quantity,p_expected_ball_can_unit_price_cents) then raise exception 'Ball sales changed elsewhere; refresh the reservation'; end if;
 end if;
 v_id=public.club_court_reservation_rental_save(p_id,p_business_date,p_sport,p_court,p_start,p_duration,p_customer,p_notes,p_status,p_booking_type,p_expected_revision,p_payment_total_cents,p_cash_cents,p_whish_cents,p_unpaid_cents,p_split_revision,p_update_payments,p_checkmarks,p_expected_checkmarks,p_pickleball_player_count,p_racket_rental_quantity,p_expected_racket_rental_quantity);
 update public.padel_court_reservations set ball_can_quantity=v_quantity,ball_can_unit_price_cents=v_price where id=v_id and (ball_can_quantity,ball_can_unit_price_cents) is distinct from (v_quantity,v_price);
 return v_id;
end $$;
revoke all on function public.club_court_reservation_extras_save(uuid,date,text,text,text,integer,text,text,text,text,integer,bigint,bigint,bigint,bigint,integer,boolean,boolean[],boolean[],integer,integer,integer,integer,bigint,integer,bigint) from public,anon;
grant execute on function public.club_court_reservation_extras_save(uuid,date,text,text,text,integer,text,text,text,text,integer,bigint,bigint,bigint,bigint,integer,boolean,boolean[],boolean[],integer,integer,integer,integer,bigint,integer,bigint) to authenticated;
