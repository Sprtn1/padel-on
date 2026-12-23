-- Runs the real sale and refund migrations on an empty local database (made-up data only):
--   createdb padelon_test && psql -d padelon_test -f tests/cafeteria-pos-refunds.sql
\set ON_ERROR_STOP on
\set QUIET on
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end$$;
create schema auth;
create schema padelon_internal;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function public.is_staff() returns boolean language sql stable as $$ select true $$;
create function public.is_admin() returns boolean language sql stable as $$ select true $$;
create function public.staff_has_permission(p text) returns boolean language sql stable as $$ select coalesce(current_setting('test.denied',true),'')<>p $$;
create function public.audit_change() returns trigger language plpgsql as $$begin return new; end$$;
create function padelon_internal.notify_staff_data_change() returns trigger language plpgsql as $$begin return null; end$$;
create table public.audit_logs(actor uuid,action text,entity text,entity_id text,before_data jsonb,after_data jsonb);
create table public.cafeteria_finance_entries(id uuid primary key,entry_date date,category text,name text,amount_cents bigint,voided_at timestamptz,voided_by uuid,void_reason text);
create table public.cafeteria_finance_days(day_date date primary key,closing_cash_cents bigint);
create function public.cafeteria_finance_record_entry(i uuid,d date,c text,n text,a bigint,q integer,x integer,f boolean[]) returns uuid language sql as $$
 insert into public.cafeteria_finance_entries(id,entry_date,category,name,amount_cents) values(i,d,c,n,a) returning id $$;
create table public.private_ledger_entries(id uuid,entry_date date,entry_type text,paid_cents bigint,deposit_cents bigint,session_fee_cents bigint,payment_channel text,voided_at timestamptz);
create table public.padel_court_reservations(id uuid,sport text);
create table public.court_payment_splits(id uuid,source_kind text,source_id uuid);
create table public.court_payment_cash_movements(split_id uuid,entry_date date,cash_delta_cents bigint);
insert into auth.users values('00000000-0000-0000-0000-000000000001');
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
\ir ../supabase/migrations/20261016_cafeteria_debts.sql
alter table public.cafeteria_debt_people add column deleted_at timestamptz;
\ir ../supabase/migrations/20261021_whish_wallet.sql
\ir ../supabase/migrations/20261022_cafeteria_day_closing.sql
\ir ../supabase/migrations/20261022_fix_closed_day_insert_guard.sql
alter table public.whish_ledger_entries add column source_court_split_id uuid,add column source_private_entry_id uuid;
\ir ../supabase/migrations/20261207162810_cafeteria_account_payment_channels.sql
\ir ../supabase/migrations/20261221140000_report_period_breakdown.sql
\ir ../supabase/migrations/20261221160000_cafeteria_pos_products.sql
\ir ../supabase/migrations/20261221170000_cafeteria_pos_sales.sql
\ir ../supabase/migrations/20261221200000_cafeteria_pos_price_options.sql
\ir ../supabase/migrations/20261221220000_cafeteria_pos_sales_report.sql
\ir ../supabase/migrations/20261222110000_debt_whish_payment_goods_sold.sql
\ir ../supabase/migrations/20261223100000_cafeteria_pos_member_lira_price.sql
\ir ../supabase/migrations/20261223120000_cafeteria_pos_refunds.sql

create function pg_temp.id(n integer) returns uuid language sql as $$ select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid $$;
create function pg_temp.fails(q text,expected text) returns void language plpgsql as $$
begin
 begin execute q; exception when others then
  if sqlerrm not like '%'||expected||'%' then raise exception 'Expected "%", got "%"',expected,sqlerrm; end if;
  return;
 end;
 raise exception 'Expected "%" but it succeeded: %',expected,q;
end$$;
create function pg_temp.is(label text,actual anyelement,expected anyelement) returns void language plpgsql as $$
begin if actual is distinct from expected then raise exception '%: got %, expected %',label,actual,expected; end if; end$$;
create function pg_temp.sale(n integer,d date,lines text,total bigint,pay text,whish bigint default 0,list text default 'regular') returns void language sql as $$
 select public.cafeteria_pos_record_sale(pg_temp.id(n),d,lines::jsonb,total,pay,whish,case when pay='debt' then pg_temp.id(50) end,list) $$;
create function pg_temp.refund(n integer,s integer,d date,lines text,method text,total bigint) returns jsonb language sql as $$
 select public.cafeteria_pos_record_refund(pg_temp.id(n),pg_temp.id(s),d,lines::jsonb,method,total,'came back') $$;

update public.cafeteria_pos_settings set lbp_round_to=50000;
insert into public.cafeteria_products(id,name,category,price_cents,cost_cents,created_by,updated_by) values
 (pg_temp.id(10),'Water','Drinks',88,40,auth.uid(),auth.uid()),(pg_temp.id(11),'Chips','Snacks',30,20,auth.uid(),auth.uid());
insert into public.cafeteria_debt_people(id,name,created_by) values(pg_temp.id(50),'Example person',auth.uid());
select (now() at time zone 'Asia/Beirut')::date as today \gset
select :'today'::date-1 as yesterday \gset
\set w '\'[{"product_id":"00000000-0000-0000-0000-000000000010","quantity":3},{"product_id":"00000000-0000-0000-0000-000000000011","quantity":1}]\''
\o /dev/null

-- Yesterday's cash sale, on a day that is already closed, is refunded today.
select pg_temp.sale(100,:'yesterday',:w,294,'cash');
insert into public.cafeteria_finance_days values(:'yesterday',294);
select public.cafeteria_change_day_status(:'yesterday','close');
select pg_temp.fails(format('select public.cafeteria_pos_void_sale(%L,%L)',pg_temp.id(100),'wrong'),'has been closed');
select pg_temp.is('partial refund',pg_temp.refund(200,100,:'today','[{"line_no":1,"quantity":2}]','cash',176)-'refund_id'-'invoice_no','{"total_cents":176,"total_lbp":200000}'::jsonb);
select pg_temp.is('retry is the same refund',(pg_temp.refund(200,100,:'today','[{"line_no":1,"quantity":2}]','cash',176)->>'retried')::boolean,true);
select pg_temp.is('stored once',(select count(*) from public.cafeteria_pos_refunds),1::bigint);
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,176)',:'today','[{"line_no":1,"quantity":2}]','cash'),'Already refunded');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,176)',:'today','[{"line_no":1,"quantity":1},{"line_no":1,"quantity":1}]','cash'),'Already refunded');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,88)',:'yesterday','[{"line_no":1,"quantity":1}]','cash'),'has been closed');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,88)',:'today'::date+1,'[{"line_no":1,"quantity":1}]','cash'),'between the sale and today');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,80)',:'today','[{"line_no":1,"quantity":1}]','cash'),'amount changed');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,88)',:'today','[{"line_no":9,"quantity":1}]','cash'),'Choose the items');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,88)',:'today','[{"line_no":1,"quantity":-1}]','cash'),'Choose the items');
select pg_temp.fails(format('select pg_temp.refund(201,100,%L,%L,%L,88)',:'today','[{"line_no":1,"quantity":1}]','account'),'how the money');
select pg_temp.is('rest of the sale',(pg_temp.refund(202,100,:'today','[{"line_no":1,"quantity":1},{"line_no":2,"quantity":1}]','whish',118)->>'total_lbp')::int,150000);
select pg_temp.is('sale untouched',(select total_cents||':'||coalesce(voided_at::text,'open') from public.cafeteria_pos_sales where id=pg_temp.id(100)),'294:open');

-- The Whish withdrawal is linked, protected, and undone with the refund.
select pg_temp.is('Whish withdrawal',(select entry_type||':'||name||':'||amount_cents from public.whish_ledger_entries),'withdrawal:Goods Sold refund:118');
select pg_temp.fails('update public.whish_ledger_entries set voided_at=now()','Undo the refund');
select public.cafeteria_pos_void_refund(pg_temp.id(202),'wrong item');
select pg_temp.is('undo voids Whish',(select count(*) from public.whish_ledger_entries where voided_at is null),0::bigint);
select pg_temp.refund(203,100,:'today','[{"line_no":2,"quantity":1}]','whish',30);

-- Debt sale: the account goes down, no cash or Whish moves. A refunded sale cannot be voided.
select pg_temp.sale(101,:'today',:w,294,'debt');
select pg_temp.fails(format('select pg_temp.refund(210,101,%L,%L,%L,88)',:'today','[{"line_no":1,"quantity":1}]','cash'),'how the money');
select pg_temp.refund(210,101,:'today','[{"line_no":1,"quantity":1}]','account',88);
select pg_temp.is('account balance',(select sum(case entry_type when 'charge' then amount_cents else -amount_cents end)::bigint from public.cafeteria_debt_entries where voided_at is null),206::bigint);
select pg_temp.is('no Whish for account refunds',(select count(*) from public.whish_ledger_entries where voided_at is null),1::bigint);
select pg_temp.fails(format('select public.cafeteria_pos_void_sale(%L,%L)',pg_temp.id(101),'wrong'),'Undo the refund first');
select public.cafeteria_pos_void_refund(pg_temp.id(210),'mistake');
select public.cafeteria_pos_void_sale(pg_temp.id(101),'wrong');
select pg_temp.is('account back to zero',(select count(*) from public.cafeteria_debt_entries where voided_at is null),0::bigint);
select pg_temp.fails(format('select pg_temp.refund(211,101,%L,%L,%L,88)',:'today','[{"line_no":1,"quantity":1}]','account'),'voided');

-- Family debt sales took no money. Club A keeps 80% of the rounded lira price; staff round the total.
select pg_temp.sale(102,:'today',:w,294,'family');
select pg_temp.fails(format('select pg_temp.refund(220,102,%L,%L,%L,88)',:'today','[{"line_no":1,"quantity":1}]','cash'),'Family debt');
select pg_temp.sale(103,:'today',:w,234,'split',100,'club_a');
select pg_temp.is('Club A lira',(pg_temp.refund(230,103,:'today','[{"line_no":1,"quantity":1}]','cash',70)->>'total_lbp')::int,80000);
select pg_temp.sale(104,:'today',:w,140,'cash',0,'staff');
select pg_temp.is('staff lira',(pg_temp.refund(240,104,:'today','[{"line_no":1,"quantity":1}]','cash',40)->>'total_lbp')::int,50000);

-- Permission, then the audit and the report: refunds count on the day the money went back.
select set_config('test.denied','cafeteria-finances_delete',false);
select pg_temp.fails(format('select pg_temp.refund(250,104,%L,%L,%L,40)',:'today','[{"line_no":1,"quantity":1}]','cash'),'permission denied');
select pg_temp.fails(format('select public.cafeteria_pos_void_refund(%L,%L)',pg_temp.id(240),'mistake'),'permission denied');
select set_config('test.denied','',false);
create temporary table r as select public.cafeteria_pos_sales_report(:'today',:'today') as j;
select pg_temp.is('audit total',(select (j->>'total_cents')::int from r),294+234+140-176-30-70-40);
select pg_temp.is('audit cash',(select (j->'by_payment'->>'cash')::int from r),134+140-176-70-40);
select pg_temp.is('audit whish',(select (j->'by_payment'->>'whish')::int from r),100-30);
select pg_temp.is('audit refunds',(select j->>'refunds' from r),'4');
select pg_temp.is('audit parts add up',(select sum((p->>'amount_cents')::int)::int from r,jsonb_array_elements(j->'products') p),(select (j->>'total_cents')::int from r));
select pg_temp.is('yesterday unchanged',(public.cafeteria_pos_sales_report(:'yesterday',:'yesterday')->>'total_cents')::int,294);
select pg_temp.is('report Whish goods',(select amount_cents from public.report_period_breakdown(:'today',:'today') where line='cafeteria' and item='goods_sold' and channel='whish'),70::bigint);
select pg_temp.is('refund is not an expense',(select count(*) from public.report_period_breakdown(:'today',:'today') where line='expense' and channel='whish'),0::bigint);
\o
select pg_temp.is('no anonymous access',has_function_privilege('anon','public.cafeteria_pos_record_refund(uuid,uuid,date,jsonb,text,bigint,text)','execute') or has_table_privilege('authenticated','public.cafeteria_pos_refunds','insert'),false);
\echo refund SQL checks passed
