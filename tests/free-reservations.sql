-- Run in an empty throwaway database: psql -v ON_ERROR_STOP=1 -f tests/free-reservations.sql
\set QUIET on
do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role'] loop
 if not exists(select 1 from pg_roles where rolname=r) then execute 'create role '||r; end if; end loop; end$$;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create schema club_internal;
\ir ../supabase/schema.sql
\ir ../supabase/migrations/20261015_quick_match.sql
\ir ../supabase/migrations/20261123180000_other_benefits_management.sql
create function public.staff_has_permission(text) returns boolean language sql stable as $$ select public.is_staff() and position($1 in coalesce(current_setting('test.denied',true),''))=0 $$;
create table public.padel_court_reservations(id uuid primary key default gen_random_uuid(),business_date date not null,court_number text not null,
 booking_start_time time not null,booking_end_time time not null,duration_minutes integer not null,customer_name text not null,notes text not null default '',
 status text not null default 'confirmed',created_by uuid,updated_at timestamptz default now(),revision integer not null default 1,sport text not null default 'padel',
 booking_type text not null default 'reservation',private_client_id uuid,private_coach_id uuid,private_session_fee_cents bigint default 0,private_session_entry_id uuid,
 checkmarks boolean[] not null default array[false,false,false,false,false,false],external_source text,external_status text,external_missing_count int default 0,
 external_local_override boolean not null default false,external_local_edited_at timestamptz);
create table public.court_payment_splits(id uuid primary key default gen_random_uuid(),source_kind text,source_id uuid,booking_name text,payment_date date,
 amount_cents bigint not null constraint court_payment_splits_amount_cents_check check(amount_cents>0 and amount_cents<=100000000000),cash_cents bigint,whish_cents bigint,unpaid_cents bigint,
 created_by uuid,voided_at timestamptz,updated_at timestamptz,revision int not null default 1,unique(source_kind,source_id));
create table public.court_payment_cash_movements(id uuid primary key default gen_random_uuid(),split_id uuid,entry_date date,cash_delta_cents bigint,created_by uuid);
create table public.whish_ledger_entries(id uuid primary key,entry_date date,entry_type text,name text,amount_cents bigint,created_by uuid,source_court_split_id uuid,voided_at timestamptz,voided_by uuid,void_reason text);
create table public.cafeteria_finance_entries(id uuid primary key default gen_random_uuid(),entry_date date,name text,category text,amount_cents bigint,court_number text,booking_start_time time,booking_end_time time,voided_at timestamptz);
create table public.cafeteria_day_closings(day_date date,status text);
\set fn `sed -n '/^CREATE OR REPLACE FUNCTION public.court_split_guard_reservation(/,/^END \$/p' supabase/migrations/20261117061500_matchpoint_sync_issues.sql`
:fn;
create trigger court_split_reservation_cancel_guard before update on public.padel_court_reservations for each row execute function public.court_split_guard_reservation();
\ir ../supabase/migrations/20261201004100_court_payment_overnight_business_day.sql
\set fn `sed -n '/^CREATE OR REPLACE FUNCTION public.club_court_reservation_save(/,/^END \$/p' supabase/migrations/20261119150000_local_reservations_matchpoint_bulk.sql`
:fn;
\ir ../supabase/migrations/20261230190000_free_reservations_and_benefit_links.sql

create function pg_temp.want(ok boolean,what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %',what; end if; end$$;
create function pg_temp.refused(q text,says text) returns void language plpgsql as $$ begin
 begin execute q; exception when others then if sqlerrm like '%'||says||'%' then return; end if; raise; end;
 raise exception 'Not refused: %',q; end$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Beirut')::date $$;
create function pg_temp.book(day date,at time default '18:00') returns uuid language sql as $$
 insert into public.padel_court_reservations(business_date,court_number,booking_start_time,booking_end_time,duration_minutes,customer_name) values(day,'C1',at,at+interval '1 hour',60,'Sample booking') returning id $$;
-- Saves through the same function the reservation form ends in.
create function pg_temp.price(r uuid,total bigint,cash bigint,whish bigint,st text default 'confirmed') returns void language sql as $$
 select public.club_court_reservation_save(b.id,b.business_date,b.sport,b.court_number,to_char(b.booking_start_time,'HH24:MI'),b.duration_minutes,b.customer_name,b.notes,st,b.booking_type,b.revision,
  total,cash,whish,0,(select revision from public.court_payment_splits where source_id=b.id),true) from public.padel_court_reservations b where b.id=r $$;
create function pg_temp.login(who int) returns void language sql as $$ select set_config('test.uid','00000000-0000-0000-0000-00000000000'||who,false) $$;
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.staff_profiles(id,email,role) values('00000000-0000-0000-0000-000000000001','admin@example.test','admin'),('00000000-0000-0000-0000-000000000002','staff@example.test','staff');
delete from public.team_members; delete from public.other_players;

begin; -- 1. Free price: administrators only, no money moves, and it can be priced again.
do $$ declare r uuid:=pg_temp.book(pg_temp.today()); s public.court_payment_splits%rowtype; begin
 perform pg_temp.login(2);
 perform pg_temp.refused(format('select pg_temp.price(%L,0,0,0)',r),'Only an administrator');
 perform pg_temp.price(r,4000,3000,1000);
 perform pg_temp.refused(format('select pg_temp.price(%L,0,0,0)',r),'Only an administrator');
 perform pg_temp.login(1);
 perform pg_temp.price(r,0,0,0);
 select * into s from public.court_payment_splits where source_id=r;
 perform pg_temp.want(s.amount_cents=0 and s.voided_at is null,'free record kept');
 perform pg_temp.want((select sum(cash_delta_cents) from public.court_payment_cash_movements)=0,'cash reversed');
 perform pg_temp.want((select voided_at is not null from public.whish_ledger_entries),'Whish reversed');
 perform pg_temp.refused(format('select pg_temp.price(%L,0,100,0)',r),'Cash + Whish must equal');
 perform pg_temp.login(2);
 perform pg_temp.price(r,2000,500,1500);
 perform pg_temp.want((select sum(cash_delta_cents) from public.court_payment_cash_movements)=500,'staff can charge a free booking again');
 perform pg_temp.want((select amount_cents=1500 and voided_at is null from public.whish_ledger_entries),'one Whish row reused');
end$$; rollback;

begin; -- 2. Set free in advance: it can be charged or cancelled on a later day; paid rows keep their day.
do $$ declare r uuid:=pg_temp.book(pg_temp.today()); p uuid:=pg_temp.book(pg_temp.today(),'20:00'); begin
 perform pg_temp.login(1); perform pg_temp.price(r,0,0,0); perform pg_temp.price(p,4000,4000,0);
 update public.court_payment_splits set payment_date=pg_temp.today()-3;
 perform pg_temp.refused(format('select pg_temp.price(%L,3000,3000,0)',p),'recorded on another day');
 perform pg_temp.refused(format('select pg_temp.price(%L,0,0,0,''cancelled'')',p),'previous date');
 perform pg_temp.price(r,3000,3000,0);
 perform pg_temp.want((select payment_date=pg_temp.today() from public.court_payment_splits where source_id=r),'dated the day the money came');
 perform pg_temp.price(r,0,0,0);
 update public.court_payment_splits set payment_date=pg_temp.today()-3 where source_id=r;
 perform pg_temp.price(r,0,0,0,'cancelled');
 perform pg_temp.want((select voided_at is not null from public.court_payment_splits where source_id=r),'free booking cancelled');
end$$; rollback;

begin; -- 3. Cashbook court entries can never be free.
do $$ declare e uuid; begin perform pg_temp.login(1);
 insert into public.cafeteria_finance_entries(entry_date,name,category,amount_cents) values(pg_temp.today(),'Old entry','padel_courts',4000) returning id into e;
 perform pg_temp.refused(format('select public.court_payment_split_save(''ledger'',%L,0,0,0,0,null,4000)',e),'Only an administrator');
end$$; rollback;

begin; -- 4. Team match and benefit game from a reservation: linked, dated by it, once each.
do $$ declare r uuid:=pg_temp.book(pg_temp.today()-1); m uuid[]; b uuid; g uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); begin
 insert into public.team_members(slug,name,weekly_allowance) select 'm'||n,'Member '||n,2 from generate_series(1,4) n;
 select array_agg(id order by name) into m from public.team_members;
 insert into public.other_players(slug,name,status) values('b','Benefit one','alternating_free_paid') returning id into b;
 perform pg_temp.login(2);
 perform public.club_reservation_team_match(r,g,m[1:3]);
 perform public.club_reservation_team_match(r,g,m[1:3]); -- a retry is harmless
 perform pg_temp.want((select count(*)=1 and bool_and(reservation_id=r and benefit_type='half' and non_team_count=1 and played_on=pg_temp.today()-1) from public.team_matches),'one half-price match');
 perform pg_temp.want((select count(*)=3 from public.team_games),'three weekly games used');
 perform pg_temp.refused(format('select public.club_reservation_team_match(%L,gen_random_uuid(),%L)',r,m[1:2]),'already recorded');
 perform public.club_reservation_benefit_game(r,x,b,'free');
 perform public.club_reservation_benefit_game(r,x,b,'free');
 perform pg_temp.want((select count(*)=1 and bool_and(reservation_id=r) from public.other_games),'one benefit game');
 perform pg_temp.want((select current_counter=1 from public.other_players),'counter moved once');
 perform pg_temp.refused(format('select public.club_reservation_benefit_game(%L,gen_random_uuid(),%L,''paid'')',r,b),'already recorded');
 perform public.void_team_match(g);
 perform public.club_reservation_team_match(r,gen_random_uuid(),m[1:2]);
 perform pg_temp.want((select benefit_type='free' from public.team_matches where voided_at is null),'recorded again after a void');
 perform public.record_quick_team_match(gen_random_uuid(),m[4:4],3,pg_temp.today()-1,'','');
 perform pg_temp.want((select count(*)=1 from public.team_matches where reservation_id is null),'games from the team page stay unlinked');
end$$; rollback;

begin; -- 5. Permissions, future dates and other booking types are refused.
do $$ declare r uuid:=pg_temp.book(pg_temp.today()); f uuid:=pg_temp.book(pg_temp.today()+1); m uuid; begin
 insert into public.team_members(slug,name) values('m1','Member 1') returning id into m;
 perform set_config('test.uid','',true);
 perform pg_temp.refused(format('select public.club_reservation_team_match(%L,gen_random_uuid(),array[%L]::uuid[])',r,m),'permission denied');
 perform pg_temp.login(2);
 perform pg_temp.refused(format('select public.club_reservation_team_match(%L,gen_random_uuid(),array[%L]::uuid[])',f,m),'past 30 days');
 update public.padel_court_reservations set booking_type='block' where id=r;
 perform pg_temp.refused(format('select public.club_reservation_team_match(%L,gen_random_uuid(),array[%L]::uuid[])',r,m),'active padel reservation');
 perform pg_temp.want(not has_function_privilege('anon','public.club_reservation_team_match(uuid,uuid,uuid[])','execute'),'anonymous has no access');
end$$; rollback;
\echo free-reservations: all checks passed
