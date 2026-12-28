-- Run in a throwaway database: psql -v ON_ERROR_STOP=1 -f tests/club-prices.sql
\set QUIET on
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema auth; create schema padelon_internal; create schema club_internal;
grant usage on schema auth,public to authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function public.is_admin() returns boolean language sql stable as $$ select current_setting('test.admin',true)='yes' $$;
create function public.is_staff() returns boolean language sql stable as $$ select current_setting('test.uid',true)<>'' $$;
create function public.staff_has_permission(text) returns boolean language sql stable as $$ select true $$;
create table public.audit_logs(id bigserial,actor uuid,action text,entity text,entity_id text,before_data jsonb,after_data jsonb);
create function padelon_internal.capture_staff_action() returns trigger language plpgsql security definer as $$
begin insert into public.audit_logs(actor,action,entity,entity_id) values(auth.uid(),tg_op,tg_table_name,new.id); return new; end$$;
create function padelon_internal.notify_staff_data_change() returns trigger language plpgsql as $$ begin return null; end$$;
create table public.padel_court_reservations(id uuid primary key,business_date date,sport text default 'padel',status text default 'confirmed',booking_type text default 'reservation',
 private_client_id uuid,customer_name text,created_by uuid,racket_rental_quantity integer not null default 0);
create table public.cafeteria_finance_entries(id uuid primary key,entry_date date,category text,name text,amount_cents bigint,quantity integer,unit_price_cents bigint,checkmarks boolean[],created_by uuid,
 rental_reservation_id uuid,voided_at timestamptz,voided_by uuid,void_reason text,
 constraint cafeteria_finance_rental_price check (category<>'racket_rental' or unit_price_cents=200),
 constraint linked_racket_rental_category check (rental_reservation_id is null or (category='racket_rental' and unit_price_cents=200 and amount_cents=quantity*200)));
create unique index on public.cafeteria_finance_entries(rental_reservation_id,entry_date) where rental_reservation_id is not null;
create function club_internal.normalize_reservation_rental() returns trigger language plpgsql as $$ begin return new; end$$;
-- The function as installed before this change.
create function club_internal.sync_reservation_rental() returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $function$
declare v_id uuid; v_day date; v_quantity integer:=0; v_name text; v_actor uuid; v_before jsonb; v_after jsonb; r public.cafeteria_finance_entries%rowtype;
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
 end loop;
 if v_quantity>0 then
  insert into public.cafeteria_finance_entries(id,entry_date,category,name,amount_cents,quantity,unit_price_cents,created_by,rental_reservation_id)
  values(gen_random_uuid(),v_day,'racket_rental',v_name,v_quantity*200,v_quantity,200,v_actor,v_id)
  on conflict(rental_reservation_id,entry_date) where rental_reservation_id is not null
  do update set name=excluded.name,quantity=excluded.quantity,amount_cents=excluded.amount_cents,voided_at=null,voided_by=null,void_reason=null
  where (cafeteria_finance_entries.name,cafeteria_finance_entries.quantity,cafeteria_finance_entries.voided_at) is distinct from (excluded.name,excluded.quantity,null::timestamptz)
  returning * into r;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $function$;
create trigger z_normalize before insert or update on public.padel_court_reservations for each row execute function club_internal.normalize_reservation_rental();
create trigger sync_rental after insert or delete or update on public.padel_court_reservations for each row execute function club_internal.sync_reservation_rental();
-- Short stand-ins holding the lines the migration changes.
create function public.cafeteria_finance_record_entry(p_entry_id uuid,p_entry_date date,p_category text,p_name text,p_amount_cents bigint,p_quantity integer,p_unit_price_cents bigint,p_checkmarks boolean[]) returns uuid
language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
   IF p_category='racket_rental' AND p_unit_price_cents<>200
   THEN RAISE EXCEPTION 'Racket rental is fixed at $2.00 each'; END IF;
 insert into public.cafeteria_finance_entries(id,entry_date,category,name,amount_cents,quantity,unit_price_cents) values(p_entry_id,p_entry_date,p_category,p_name,p_amount_cents,p_quantity,p_unit_price_cents);
 return p_entry_id;
end$$;
create function public.list_staff_activity_feed(integer,text,text,text,date,date) returns text language sql as $$
 select case when entity='matchpoint' then 'x'
 when entity='matchmakers' then concat('y') end from public.audit_logs limit 1 $$;

select set_config('test.uid','00000000-0000-0000-0000-000000000009',false),set_config('test.admin','yes',false) \g /dev/null
insert into public.padel_court_reservations(id,business_date,racket_rental_quantity) values('00000000-0000-0000-0000-000000000001','2026-01-01',2);
\ir ../supabase/migrations/20261228140000_club_prices.sql

create function pg_temp.want(ok boolean,what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %',what; end if; end$$;
create function pg_temp.refused(q text,says text) returns void language plpgsql as $$ begin
 begin execute q; exception when others then if sqlerrm like '%'||says||'%' then return; end if; raise; end;
 raise exception 'Not refused: %',q; end$$;
set role authenticated;
select public.club_prices_save((select jsonb_set(value,'{racket_rental}','300') from public.club_settings),1) \g /dev/null
select pg_temp.want((select revision=2 and (value->>'racket_rental')='300' from public.club_settings),'saves a new price');
select public.club_prices_save((select value from public.club_settings),1) \g /dev/null
select pg_temp.want((select revision=2 from public.club_settings),'saving the same prices again changes nothing');
select pg_temp.refused($$select public.club_prices_save((select jsonb_set(value,'{padel,60}','2600') from public.club_settings),1)$$,'Someone else changed');
select pg_temp.refused($$select public.club_prices_save((select jsonb_set(value,'{padel,60}','0') from public.club_settings),2)$$,'Enter a price');
select pg_temp.refused($$select public.club_prices_save((select jsonb_set(value,'{padel,60}','25.5') from public.club_settings),2)$$,'Enter a price');
select pg_temp.refused($$select public.club_prices_save((select value-'pickleball2' from public.club_settings),2)$$,'Enter a price');
select pg_temp.refused($$update public.club_settings set value='{}'$$,'permission denied');
select set_config('test.admin','no',false) \g /dev/null
select pg_temp.refused($$select public.club_prices_save((select value from public.club_settings),2)$$,'Only administrators');
select public.cafeteria_finance_record_entry('00000000-0000-0000-0000-0000000000a1','2026-01-02','racket_rental','x',300,1,300,null) \g /dev/null
select pg_temp.refused($$select public.cafeteria_finance_record_entry('00000000-0000-0000-0000-0000000000a2','2026-01-02','racket_rental','x',200,1,200,null)$$,'price changed');
reset role;
select set_config('test.uid','',false) \g /dev/null
set role authenticated; select pg_temp.want((select count(*)=0 from public.club_settings),'signed-out people cannot read prices'); reset role;

create function pg_temp.sale(n text) returns text language sql as $$ select quantity||'x'||unit_price_cents||'='||amount_cents from public.cafeteria_finance_entries where rental_reservation_id=n::uuid and voided_at is null $$;
update public.padel_court_reservations set customer_name='Same rackets' where id='00000000-0000-0000-0000-000000000001';
select pg_temp.want(pg_temp.sale('00000000-0000-0000-0000-000000000001')='2x200=400','old rentals keep $2');
update public.padel_court_reservations set racket_rental_quantity=3 where id='00000000-0000-0000-0000-000000000001';
select pg_temp.want(pg_temp.sale('00000000-0000-0000-0000-000000000001')='3x200=600','adding a racket keeps the reservation price');
insert into public.padel_court_reservations(id,business_date,racket_rental_quantity) values('00000000-0000-0000-0000-000000000002','2026-01-03',2);
select pg_temp.want(pg_temp.sale('00000000-0000-0000-0000-000000000002')='2x300=600','new rentals use the new price');
update public.padel_court_reservations set racket_rental_quantity=0 where id='00000000-0000-0000-0000-000000000001';
select pg_temp.want(pg_temp.sale('00000000-0000-0000-0000-000000000001') is null,'removing rackets voids the sale');
update public.padel_court_reservations set racket_rental_quantity=1 where id='00000000-0000-0000-0000-000000000001';
select pg_temp.want(pg_temp.sale('00000000-0000-0000-0000-000000000001')='1x300=300','a rental recorded again uses the current price');
select pg_temp.want((select count(*)=1 from public.audit_logs where entity='club_settings' and action='UPDATE'),'price changes are logged once');
\echo club prices: all checks passed
