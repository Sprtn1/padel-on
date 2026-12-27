\set ON_ERROR_STOP on
-- Run on an empty scratch database: psql -d scratch -f tests/manage-people.sql
create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function public.is_admin() returns boolean language sql stable as $$ select current_setting('test.admin',true)='yes' $$;
create table public.private_coaches(id uuid primary key default gen_random_uuid(),name text not null unique,category text not null,active boolean not null default true,created_at timestamptz not null default now());
create table public.matchmakers(id uuid primary key,name text not null unique,commission_bps integer not null default 2000,active boolean not null default true,created_at timestamptz not null default now(),commission_mode text not null default 'streak',commission_policy_started_at timestamptz not null default now());
create table public.audit_logs(actor uuid,action text,entity text,entity_id text,before_data jsonb,after_data jsonb);
create table public.padel_court_reservations(id uuid);create table public.private_ledger_entries(id uuid);
\ir ../supabase/migrations/20261227210000_manage_coaches_matchmakers.sql
select set_config('test.uid','00000000-0000-0000-0000-000000000009',false),set_config('test.admin','yes',false);
set role authenticated;
select public.club_coach_save('00000000-0000-0000-0000-000000000001',true,'  Sample   Coach ','A',true);
select public.club_coach_save('00000000-0000-0000-0000-000000000001',true,'Sample Coach','A',true);
select public.club_coach_save('00000000-0000-0000-0000-000000000001',false,'Sample Coach','B',false);
select public.club_matchmaker_save('00000000-0000-0000-0000-000000000002',true,'Sample Matchmaker',true,'fixed',1750);
select public.club_matchmaker_save('00000000-0000-0000-0000-000000000002',true,'Sample Matchmaker',true,'fixed',1750);
select public.club_matchmaker_save('00000000-0000-0000-0000-000000000002',false,'Renamed Matchmaker',false,'fixed',1750);
select public.club_matchmaker_save('00000000-0000-0000-0000-000000000002',false,'Renamed Matchmaker',false,'fixed',1750);
do $$begin
 begin perform public.club_coach_save('00000000-0000-0000-0000-000000000003',true,'sample coach','A',true);raise exception 'Unexpected success';exception when others then if sqlerrm not like '%already exists%' then raise;end if;end;
 begin perform public.club_coach_save('00000000-0000-0000-0000-000000000003',false,'Nobody Here','A',true);raise exception 'Unexpected success';exception when others then if sqlerrm not like '%not found%' then raise;end if;end;
 begin perform public.club_coach_save('00000000-0000-0000-0000-000000000003',true,'Other Coach','D',true);raise exception 'Unexpected success';exception when others then if sqlerrm not like '%Choose a category%' then raise;end if;end;
 begin perform public.club_matchmaker_save('00000000-0000-0000-0000-000000000003',true,'Other',true,'fixed',10001);raise exception 'Unexpected success';exception when others then if sqlerrm not like '%valid commission%' then raise;end if;end;
end$$;
select set_config('test.admin','no',false);
do $$begin
 begin perform public.club_coach_save('00000000-0000-0000-0000-000000000004',true,'Not Allowed','A',true);raise exception 'Unexpected success';exception when insufficient_privilege then null;end;
 begin perform public.club_matchmaker_save('00000000-0000-0000-0000-000000000004',true,'Not Allowed',true,'fixed',2000);raise exception 'Unexpected success';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from public.private_coaches)<>1 or not exists(select 1 from public.private_coaches where name='Sample Coach' and category='B' and not active) then raise exception 'Coach rows wrong';end if;
 if (select count(*) from public.matchmakers)<>1 or not exists(select 1 from public.matchmakers where name='Renamed Matchmaker' and not active and commission_bps=1750) then raise exception 'Matchmaker rows wrong';end if;
 if (select count(*) from public.audit_logs)<>2 then raise exception 'Expected one add and one edit in the audit log';end if;
 if has_function_privilege('anon','public.club_coach_save(uuid,boolean,text,text,boolean)','execute') or has_function_privilege('anon','public.club_matchmaker_save(uuid,boolean,text,boolean,text,integer)','execute') then raise exception 'Anonymous grant';end if;
end$$;
select 'Manage people SQL tests passed' as result;
