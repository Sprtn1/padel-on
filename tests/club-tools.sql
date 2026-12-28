-- Run in the throwaway database right after tests/club-prices.sql: psql -v ON_ERROR_STOP=1 -f tests/club-tools.sql
\set QUIET on
-- Stand-ins for the live objects the migration touches.
create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
create schema vault; create table vault.secrets(id uuid primary key default gen_random_uuid(),name text unique,secret text);
create view vault.decrypted_secrets as select id,name,secret as decrypted_secret from vault.secrets;
create function vault.update_secret(uuid,text) returns void language sql as 'update vault.secrets set secret=$2 where id=$1';
insert into vault.secrets(name,secret) values('padelon_matchpoint_config','{"token":"keep-me","center":"","paused":false,"map":{"Court One":{"court":"C1","sport":"padel"}}}');
create table public.staff_profiles(id uuid primary key,email text,display_name text,is_owner boolean);
insert into public.staff_profiles values('00000000-0000-0000-0000-000000000009','owner@example.invalid','Example Owner',true),('00000000-0000-0000-0000-000000000008','admin@example.invalid','Example Admin',false);
create table public.staff_recovery_codes(staff_id uuid);
create table public.matchpoint_sync_status(id int primary key,last_bookings_at timestamptz,last_error text);
insert into public.matchpoint_sync_status values(1,'2026-01-05 10:00+02',null);
alter table public.padel_court_reservations add court_number text default 'C1',add booking_start_time time,add booking_end_time time;
alter table public.padel_court_reservations add constraint club_reservation_sport_court_check check (((sport='padel'::text) and (court_number=any(array['C1'::text,'C2'::text,'C3'::text]))) or sport<>'padel');
alter table public.cafeteria_finance_entries add court_number text,add booking_start_time time,add booking_end_time time;
alter table public.cafeteria_finance_entries add constraint cafeteria_court_booking_fields_valid check (court_number is null or court_number=any(array['C1'::text,'C2'::text,'C3'::text]));
create table public.private_ledger_entries(id int,bundle_size int,constraint private_entry_type_fields check (bundle_size is null or bundle_size=any(array[6,12])),constraint private_ledger_bundle_valid check (bundle_size is null or bundle_size=any(array[6,12])));
do $$ declare n text; body text; begin
 foreach n in array array['club_court_reservation_save','cafeteria_finance_set_booking_details','cafeteria_finance_record_court_booking','club_ledger_reposition','padel_ledger_reposition','padel_reservation_save','club_private_training_save','private_bundle_prepare','private_set_bundle_freeze'] loop
  body:=case when n like 'private%' then 'v_start'||' in (1)' else '' end;
  execute format('create function public.%I(p_court text,v_start integer,p_start text,bundle_size integer) returns boolean language plpgsql as $f$ begin %s return true; end $f$',n,
   case when n like 'private%' then 'if bundle_size not in (6,12) then return false; end if;'
    when n='club_private_training_save' then 'if p_start::time > time ''01:00'' and p_start::time < time ''09:00'' then return false; end if;'
    else 'if p_court not in (''C1'',''C2'',''C3'') then return false; end if; '||case when n like 'cafeteria%' then '' else 'if v_start<540 then return false; end if;' end end);
 end loop;
 create function club_internal.reject_overlapping_court_bookings() returns trigger language plpgsql as $f$ begin if new.court_number not in ('C1','C2','C3') then raise exception 'x'; end if; return new; end$f$;
 create function public.matchpoint_set_cron_config(p_map text) returns jsonb language plpgsql as $f$ declare v_map jsonb; v_config jsonb; begin
 v_map:=p_map::jsonb;
 v_config:=jsonb_build_object('map',v_map); return v_config; end$f$;
end$$;
\ir ../supabase/migrations/20261220230000_report_court_heatmap.sql
\ir ../supabase/migrations/20261221130000_report_court_heatmap_reservation_counts.sql
\ir ../supabase/migrations/20261228160000_club_tools.sql

create or replace function pg_temp.want(ok boolean,what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %',what; end if; end$$;
create or replace function pg_temp.refused(q text,says text) returns void language plpgsql as $$ begin
 begin execute q; exception when others then if sqlerrm like '%'||says||'%' then return; end if; raise; end;
 raise exception 'Not refused: %',q; end$$;
select pg_temp.want(public.club_court_reservation_save('C4',360,null,null) and not public.club_court_reservation_save('C7',360,null,null) and not public.club_court_reservation_save('C1',359,null,null),'booking limits widened');
select pg_temp.want(public.club_private_training_save(null,null,'06:00',null) and not public.club_private_training_save(null,null,'05:59',null),'training hours widened');
select pg_temp.want(public.private_bundle_prepare(null,null,null,10) and not public.private_bundle_prepare(null,null,null,51),'bundle sizes widened');
select pg_temp.want(public.matchpoint_set_cron_config('{"Other":{}}')->'map' ? 'Court One','saved MatchPoint names survive re-entering the connection');
insert into public.private_ledger_entries values(1,10);
select pg_temp.refused('insert into public.private_ledger_entries values(1,1)','private_');

-- Heatmap: 19 slots from 06:00.
insert into public.padel_court_reservations(id,business_date,court_number,booking_start_time,booking_end_time) values('00000000-0000-0000-0000-0000000000c1','2026-02-02','C4','07:00','08:30');
select pg_temp.want((select court='C4' and cardinality(booked_minutes)=19 and booked_minutes[2]=60 and booked_minutes[3]=30 and reservation_counts[2]=1 from public.report_court_heatmap('2026-02-01','2026-02-28')),'heatmap covers early hours and new courts');

select set_config('test.uid','00000000-0000-0000-0000-000000000009',false),set_config('test.admin','yes',false) \g /dev/null
set role authenticated;
create function pg_temp.setup(p jsonb) returns text language sql as $$ select format('select public.club_setup_save((select value from public.club_settings where id=''setup'')||%L::jsonb,(select revision from public.club_settings where id=''setup''))',p) $$;
do $$ begin execute pg_temp.setup('{"open":420,"padel_courts":4,"court_names":{"C1":" Center  court ","C2":""},"bundle_sizes":[12,8],"income_names":["Birthday  parties"],"hidden_categories":["clothes"]}'); end$$;
select pg_temp.want((select value->>'open'='420' and value->'court_names'='{"C1":"Center court"}' and value->'bundle_sizes'='[8,12]' and value->'income_names'='["Birthday parties"]' and revision=2 from public.club_settings where id='setup'),'saves a clean setup');
select pg_temp.refused(pg_temp.setup('{"open":300}'),'Open between');
select pg_temp.refused(pg_temp.setup('{"padel_courts":7}'),'padel courts');
select pg_temp.refused(pg_temp.setup('{"bundle_sizes":[8,8]}'),'listed twice');
select pg_temp.refused(pg_temp.setup('{"hidden_categories":["other_income"]}'),'cannot be hidden');
select pg_temp.refused(pg_temp.setup('{"expense_names":["Rent","rent"]}'),'listed twice');
select pg_temp.refused($$select public.club_setup_save((select value||'{"open":480}' from public.club_settings where id='setup'),1)$$,'Someone else');
reset role;
insert into public.padel_court_reservations(id,business_date,court_number) values('00000000-0000-0000-0000-0000000000c4',current_date+3,'C4');
set role authenticated;
select pg_temp.refused(pg_temp.setup('{"padel_courts":3}'),'still has bookings');

-- MatchPoint names: only names travel, the token stays.
select pg_temp.want(public.club_matchpoint_courts()='[{"name":"Court One","court":"C1"}]','lists names only');
select public.club_matchpoint_courts_save('[{"name":"Court One","court":"C1"},{"name":"Pickle","court":"P1"}]','[{"name":"Court One","court":"C1"}]') \g /dev/null
select pg_temp.refused($$select public.club_matchpoint_courts_save('[{"name":"X","court":"C1"}]','[]')$$,'Someone else');
select pg_temp.refused($$select public.club_matchpoint_courts_save('[{"name":"X","court":"C1"},{"name":"x","court":"C2"}]','[]')$$,'listed twice');

-- Problem reports.
select public.problem_report_send('00000000-0000-0000-0000-0000000000d1','The list is empty','debts','Example phone') \g /dev/null
select public.problem_report_send('00000000-0000-0000-0000-0000000000d1','The list is empty','debts','Example phone') \g /dev/null
select pg_temp.want((select value->'reports'->>'count'='1' from public.club_settings where id='alerts'),'administrators are alerted once');
select public.problem_report_solve('00000000-0000-0000-0000-0000000000d1') \g /dev/null
select pg_temp.want((select not value ? 'reports' from public.club_settings where id='alerts'),'solving clears the alert');

-- Export: Owner only, no secrets, stable pages.
select pg_temp.want((select bool_and(t->>'table'<>'staff_recovery_codes') and count(*)>3 from jsonb_array_elements(public.club_export_start()) t),'lists tables without secrets');
select pg_temp.want(jsonb_array_length(public.club_export_rows('staff_profiles',0))=2 and jsonb_array_length(public.club_export_rows('staff_profiles',1))=1,'reads pages');
select pg_temp.refused($$select public.club_export_rows('staff_recovery_codes',0)$$,'Unknown table');
select set_config('test.uid','00000000-0000-0000-0000-000000000008',false) \g /dev/null
select pg_temp.refused('select public.club_export_start()','Only the Owner');
select pg_temp.refused($$select public.club_export_rows('staff_profiles',0)$$,'Only the Owner');
select set_config('test.admin','no',false) \g /dev/null
select pg_temp.refused('select public.club_matchpoint_courts()','Administrators only');
select pg_temp.refused($$select public.club_setup_save('{}',1)$$,'Only administrators');
select pg_temp.want((select count(*)=0 from public.problem_reports),'staff cannot read reports');
reset role;
select pg_temp.want((select secret::jsonb->>'token'='keep-me' and secret::jsonb->'map'->'Pickle'='{"court":"P1","sport":"pickleball"}' from vault.secrets),'the MatchPoint token is untouched');

-- Alerts over one day. The last sync was at 10:00.
create function pg_temp.alerts(t timestamptz) returns text language plpgsql as $$ begin perform padelon_internal.refresh_alerts(t); return (select string_agg(k,',' order by k) from public.club_settings,jsonb_object_keys(value) k where id='alerts'); end$$;
select pg_temp.want(pg_temp.alerts('2026-01-05 10:50+02')='backup','no backup yet, sync is fine');
insert into padelon_internal.backup_status(finished_at) values('2026-01-05 04:00+02');
select pg_temp.want(pg_temp.alerts('2026-01-05 10:50+02') is null,'nothing wrong');
select pg_temp.want(pg_temp.alerts('2026-01-05 12:20+02')='matchpoint','MatchPoint stopped');
select pg_temp.want(pg_temp.alerts('2026-01-06 04:20+02')='matchpoint','still reported overnight');
update public.matchpoint_sync_status set last_bookings_at='2026-01-06 09:00+02',last_error='Unmapped bookings:1 court X';
select pg_temp.want(pg_temp.alerts('2026-01-06 09:20+02')='skipped','skipped bookings');
select revision as before from public.club_settings where id='alerts' \gset
update public.matchpoint_sync_status set last_bookings_at='2026-01-06 09:30+02';
select pg_temp.want(pg_temp.alerts('2026-01-06 09:50+02')='skipped' and (select revision=:before from public.club_settings where id='alerts'),'an unchanged alert writes nothing');
update public.matchpoint_sync_status set last_error=null,last_bookings_at='2026-01-07 00:00+02';
select pg_temp.want(pg_temp.alerts('2026-01-07 09:20+02')='backup','early morning is quiet; the old backup is reported');
select pg_temp.want(not has_function_privilege('authenticated','padelon_internal.record_backup()','execute'),'staff cannot fake a backup');
\echo club tools: all checks passed
