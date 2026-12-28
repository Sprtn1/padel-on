-- Run from the repository root in an empty throwaway database: psql -v ON_ERROR_STOP=1 -f tests/clear-balance.sql
\set QUIET on
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; end$$;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin',true)='yes',false) $$;
create function public.is_staff() returns boolean language sql stable as $$ select auth.uid() is not null $$;
create function public.staff_has_permission(text) returns boolean language sql stable as $$ select auth.uid() is not null $$;
create function public.audit_change() returns trigger language plpgsql as $$ begin return new; end$$;
\ir ../supabase/migrations/20261016_private_coaching.sql
create table public.padel_court_reservations(id uuid,revision integer,status text,private_session_entry_id uuid);
create table public.cafeteria_day_closings(day_date date primary key,status text);
-- The live state before this migration: later columns, constraints, triggers and functions.
alter table public.private_clients add deleted_at timestamptz,add bundle_freeze_history jsonb not null default '[]';
alter table public.private_ledger_entries add payment_channel text not null default 'cash',add bundle_id uuid,add bundle_size smallint;
alter table public.private_ledger_entries drop constraint private_entry_type_fields;
alter table public.private_ledger_entries add constraint private_entry_type_fields check(true),add constraint private_payment_channel_valid check(true);
create function public.cafeteria_guard_closed_day() returns trigger language plpgsql as $$ begin
 if exists(select 1 from public.cafeteria_day_closings where day_date=new.entry_date and status in ('closed','approved')) then raise exception 'This day has been closed'; end if;
 return new; end$$;
create trigger cafeteria_closed_private_insert_guard before insert on public.private_ledger_entries for each row when (new.entry_type<>'bundle_expire') execute function public.cafeteria_guard_closed_day();
create trigger cafeteria_closed_private_guard before delete or update on public.private_ledger_entries for each row execute function public.cafeteria_guard_closed_day();
\set fn `sed -n '/^create or replace function public.private_bundle_prepare(/,/^end \$\$;/p;/^create or replace function public.private_bundle_insert_context(/,/^end \$\$;/p' supabase/migrations/20261217181500_private_bundle_lifecycle_expiry.sql`
:fn
\set fn `sed -n '/^create or replace function public.private_set_bundle_freeze(/,/^end \$\$;/p;/^create or replace function public.private_guard_frozen_bundle(/,/^end \$\$;/p;/^create or replace function public.private_expire_bundle(/,/^end \$\$;/p' supabase/migrations/20261218193000_delegated_reminders_and_bundle_expiry.sql`
:fn
\set fn `sed -n '/^create or replace function public.private_void_entry(/,/^end *\$\$;/p' supabase/migrations/20261130154934_correct_completed_private_training.sql`
:fn
create trigger private_bundle_insert_context before insert on public.private_ledger_entries for each row execute function public.private_bundle_insert_context();
create trigger private_guard_frozen_bundle before insert on public.private_ledger_entries for each row execute function public.private_guard_frozen_bundle();
create function public.list_staff_activity_feed(typ text) returns text language plpgsql as $$ begin return case when typ='balance_close' then 'private balance closure' else 'private transaction' end; end$$;
\ir ../supabase/migrations/20261228180000_clear_client_balance.sql

create function pg_temp.want(ok boolean,what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %',what; end if; end$$;
create function pg_temp.refused(q text,says text) returns void language plpgsql as $$ begin
 begin execute q; exception when others then if sqlerrm like '%'||says||'%' then return; end if; raise; end;
 raise exception 'Not refused: %',q; end$$;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.bal(n int) returns bigint language sql as $$ select c.opening_balance_cents+coalesce((select sum(deposit_cents+paid_cents-session_fee_cents) from public.private_ledger_entries where client_id=c.id and voided_at is null),0)::bigint from public.private_clients c where id=pg_temp.u(n) $$;
insert into auth.users values(pg_temp.u(9));
insert into public.private_coaches(id,name,category) values(pg_temp.u(5),'Example Coach','A');
insert into public.private_clients(id,name,opening_balance_cents,created_by) values(pg_temp.u(1),'Owes',-1200,pg_temp.u(9)),(pg_temp.u(2),'Credit',5000,pg_temp.u(9)),(pg_temp.u(3),'Bundle',0,pg_temp.u(9)),(pg_temp.u(4),'Bundle credit',0,pg_temp.u(9));
insert into public.cafeteria_day_closings values((now() at time zone 'Asia/Beirut')::date,'approved');

select pg_temp.refused($$select public.private_clear_balance(pg_temp.u(101),pg_temp.u(1),-1200)$$,'Only an administrator');
select set_config('test.uid',pg_temp.u(9)::text,false) \g /dev/null
select pg_temp.refused($$select public.private_clear_balance(pg_temp.u(101),pg_temp.u(1),-1200)$$,'Only an administrator');
select set_config('test.admin','yes',false) \g /dev/null
select pg_temp.want(not has_function_privilege('anon','public.private_clear_balance(uuid,uuid,bigint,text)','execute'),'anonymous users cannot call it');
select pg_temp.refused($$select public.private_clear_balance(pg_temp.u(101),pg_temp.u(1),-1100)$$,'Balance changed');
select pg_temp.want(public.private_clear_balance(pg_temp.u(101),pg_temp.u(1),-1200)=-1200 and pg_temp.bal(1)=0,'debt cleared, on a closed day too');
select pg_temp.want(public.private_clear_balance(pg_temp.u(101),pg_temp.u(1),-1200)=-1200 and (select count(*)=1 from public.private_ledger_entries where client_id=pg_temp.u(1)),'a retry records once');
select pg_temp.want((select entry_type='balance_clear' and payment_channel='noncash' and deposit_cents=1200 and paid_cents=0 from public.private_ledger_entries where id=pg_temp.u(101)),'recorded as noncash');
select pg_temp.refused($$select public.private_clear_balance(pg_temp.u(102),pg_temp.u(1),0)$$,'already zero');
select public.private_void_entry(pg_temp.u(101),'wrong client') \g /dev/null
select pg_temp.want(pg_temp.bal(1)=-1200,'voiding restores the debt');
select pg_temp.want(public.private_clear_balance(pg_temp.u(103),pg_temp.u(2),5000)=5000 and pg_temp.bal(2)=0,'credit cleared');
select pg_temp.refused($$insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,deposit_cents,created_by,payment_channel) values(pg_temp.u(104),pg_temp.u(2),'balance_clear','2026-01-01',100,pg_temp.u(9),'cash')$$,'private_payment_channel_valid');
select pg_temp.refused($$insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,deposit_cents,created_by) values(pg_temp.u(104),pg_temp.u(2),'deposit',(now() at time zone 'Asia/Beirut')::date,100,pg_temp.u(9))$$,'day has been closed');

-- A cleared debt keeps the running bundle open; a cleared credit ends it.
select set_config('app.private_bundle_id',pg_temp.u(60)::text,false),set_config('app.private_bundle_size','6',false) \g /dev/null
insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,coach_id,session_fee_cents,created_by) values(pg_temp.u(201),pg_temp.u(3),'session','2026-01-02',pg_temp.u(5),4000,pg_temp.u(9));
select set_config('app.private_bundle_id',pg_temp.u(61)::text,false) \g /dev/null
insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,deposit_cents,created_by) values(pg_temp.u(202),pg_temp.u(4),'deposit','2026-01-02',4000,pg_temp.u(9));
select set_config('app.private_bundle_id','',false),set_config('app.private_bundle_size','',false) \g /dev/null
select public.private_clear_balance(pg_temp.u(203),pg_temp.u(3),-4000),public.private_clear_balance(pg_temp.u(204),pg_temp.u(4),4000) \g /dev/null
select pg_temp.want((select bundle_id=pg_temp.u(60) and bundle_size=6 from public.private_ledger_entries where id=pg_temp.u(203)),'clearing stays inside the bundle');
select public.private_bundle_prepare(pg_temp.u(3),pg_temp.u(60),6,false,true,null) \g /dev/null
select pg_temp.refused($$select public.private_bundle_prepare(pg_temp.u(3),null,null,false,true,null)$$,'active bundle changed');
select public.private_bundle_prepare(pg_temp.u(4),pg_temp.u(62),6,true,true,null) \g /dev/null
select public.private_expire_bundle(pg_temp.u(205),pg_temp.u(3),pg_temp.u(60),0) \g /dev/null
update public.private_clients set opening_balance_cents=4900,bundle_freeze_history='[{"bundle_id":"x","resumed_on":null}]' where id=pg_temp.u(2);
select pg_temp.refused($$select public.private_clear_balance(pg_temp.u(206),pg_temp.u(2),-100)$$,'Resume the frozen bundle');
select pg_temp.want(public.list_staff_activity_feed('balance_clear') like '%not a payment%','readable log entry');
\echo clear-balance.sql passed
