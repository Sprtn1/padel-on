-- Run in an empty throwaway database: psql -v ON_ERROR_STOP=1 -f tests/matchpoint-swaps.sql
\set QUIET on
do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role'] loop
 if not exists(select 1 from pg_roles where rolname=r) then execute 'create role '||r; end if; end loop; end$$;
alter role service_role bypassrls;
create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
grant usage on schema auth to service_role;
create function public.is_staff() returns boolean language sql stable as $$ select auth.uid() is not null $$;
create function public.is_admin() returns boolean language sql stable as $$ select auth.uid()='00000000-0000-0000-0000-000000000001' $$;
create function public.staff_has_permission(text) returns boolean language sql stable as $$ select auth.uid() is not null $$;
create table public.padel_court_reservations(id uuid primary key default gen_random_uuid(),business_date date not null,court_number text not null,
 booking_start_time time not null,booking_end_time time not null,duration_minutes integer not null,customer_name text not null,notes text not null default '',
 status text not null default 'confirmed',created_by uuid,created_at timestamptz default now(),updated_at timestamptz default now(),revision integer not null default 1,
 sport text not null default 'padel',booking_type text not null default 'reservation',private_client_id uuid,private_coach_id uuid,private_session_fee_cents bigint not null default 0,
 private_session_entry_id uuid,checkmarks boolean[] not null default array[false,false,false,false,false,false],pickleball_player_count smallint not null default 4,
 external_source text,external_kind text,external_id text,external_status text,external_seen_at timestamptz,external_alert text,external_local_override boolean not null default false,
 external_local_edited_at timestamptz,external_remote_snapshot jsonb,matchmaker_id uuid,racket_rental_quantity integer not null default 0,ball_can_quantity integer not null default 0,
 external_phone text,external_private_session boolean not null default false,external_coach_name text,unique(external_source,external_kind,external_id));
create table public.court_payment_splits(id uuid primary key default gen_random_uuid(),source_kind text,source_id uuid,payment_date date,cash_cents bigint,whish_cents bigint,voided_at timestamptz,updated_at timestamptz,revision int default 1);
create table public.cafeteria_finance_entries(id uuid primary key default gen_random_uuid(),entry_date date,category text,court_number text,booking_start_time time,booking_end_time time,voided_at timestamptz);
create table public.cafeteria_day_closings(day_date date,status text);
create table public.audit_logs(actor uuid,action text,entity text,entity_id text,before_data jsonb,after_data jsonb);
create table public.matchpoint_sync_status(id int primary key,last_run_at timestamptz,last_conflict_count int default 0);
\ir ../supabase/migrations/20261114174500_cross_page_court_overlap_guard.sql
\ir ../supabase/migrations/20261117061500_matchpoint_sync_issues.sql
create trigger court_split_reservation_cancel_guard before update on public.padel_court_reservations for each row execute function public.court_split_guard_reservation();
\ir ../supabase/migrations/20261130173921_matchpoint_skipped_conflict_resolution.sql
\ir ../supabase/migrations/20261130175925_matchpoint_immediate_saved_import.sql
create trigger matchpoint_booking_ownership_guard before insert or update on public.padel_court_reservations for each row execute function public.guard_matchpoint_booking_ownership();
\ir ../supabase/migrations/20261229140000_matchpoint_swapped_bookings.sql
\ir ../supabase/migrations/20261231160000_matchpoint_follow_linked_bookings.sql
grant usage on schema public to service_role; grant all on all tables in schema public to service_role;
insert into public.matchpoint_sync_status(id,last_run_at) values(1,now());

create function pg_temp.want(ok boolean,what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %',what; end if; end$$;
create function pg_temp.snap(court text,start time,name text,day date default '2030-01-10') returns jsonb language sql as $$
 select jsonb_build_object('business_date',day,'sport','padel','court_number',court,'booking_start_time',to_char(start,'HH24:MI'),'booking_end_time',to_char(start+interval '1 hour','HH24:MI'),'duration_minutes',60,'customer_name',name,'status','confirmed') $$;
-- A synced booking at one slot whose MatchPoint version may be elsewhere.
create function pg_temp.mp(ext text,court text,start time,remote jsonb,alert text default 'moved',remote_status text default 'ACTIVE',missing int default 0) returns uuid language plpgsql as $$
declare v uuid; begin
 set local role service_role;
 insert into public.padel_court_reservations(business_date,court_number,booking_start_time,booking_end_time,duration_minutes,customer_name,external_source,external_kind,external_id,external_status,external_alert,external_remote_snapshot,external_missing_count)
 values('2030-01-10',court,start,start+interval '1 hour',60,'Client '||ext,'matchpoint','bookings',ext,remote_status,alert,remote,missing) returning id into v;
 reset role; return v; end$$;
create function pg_temp.local_booking(court text,start time) returns uuid language sql as $$
 insert into public.padel_court_reservations(business_date,court_number,booking_start_time,booking_end_time,duration_minutes,customer_name,created_by)
 values('2030-01-10',court,start,start+interval '1 hour',60,'Local booking',auth.uid()) returning id $$;
create function pg_temp.issues(variadic ids uuid[]) returns jsonb language sql as $$
 select jsonb_agg(jsonb_build_object('id',r.id,'revision',r.revision,'alert',r.external_alert,'remote_status',r.external_status,'snapshot',r.external_remote_snapshot) order by o)
 from unnest(ids) with ordinality u(i,o) join public.padel_court_reservations r on r.id=i $$;
create function pg_temp.at(i uuid) returns text language sql as $$ select court_number||' '||to_char(booking_start_time,'HH24:MI')||' '||status from public.padel_court_reservations where id=i $$;
create function pg_temp.skipped_import(ext text,remote jsonb,blocker uuid) returns jsonb language plpgsql as $$ declare i jsonb; begin
 select jsonb_build_object('external_id',ext,'external_kind','bookings','external_status','ACTIVE','remote_snapshot',remote,'business_date',remote->>'business_date','sport','padel',
  'court_number',remote->>'court_number','booking_start_time',remote->>'booking_start_time','booking_end_time',remote->>'booking_end_time','blocking_id',b.id,'blocking_date',b.business_date,
  'blocking_sport',b.sport,'blocking_court',b.court_number,'blocking_start',b.booking_start_time,'blocking_end',b.booking_end_time) into i from public.padel_court_reservations b where id=blocker;
 update public.matchpoint_sync_status set last_booking_conflicts=jsonb_build_array(i),last_conflict_count=1; return i; end$$;
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false); -- ordinary staff

begin; -- 1. Two sessions swapped: Resolve All moves both, even for ordinary staff, and keeps payments.
do $$ declare a uuid:=pg_temp.mp('1','C2','14:30',pg_temp.snap('C2','13:30','Client 1')); b uuid:=pg_temp.mp('2','C2','13:30',pg_temp.snap('C2','14:30','Client 2')); r jsonb; begin
 insert into public.court_payment_splits(source_kind,source_id,payment_date,cash_cents,whish_cents) values('reservation',a,'2030-01-10',3000,0);
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a,b));
 perform pg_temp.want(r->>'resolved'='2' and r->'skipped'='[]' and r->>'replaced'='0','swap resolves: '||r::text);
 perform pg_temp.want(pg_temp.at(a)='C2 13:30 confirmed' and pg_temp.at(b)='C2 14:30 confirmed','both moved');
 perform pg_temp.want(not exists(select 1 from public.padel_court_reservations where external_alert is not null or external_local_override),'alerts cleared');
 perform pg_temp.want((select voided_at is null and cash_cents=3000 from public.court_payment_splits),'payment untouched');
end$$; rollback;

begin; -- 2. The single "Use MatchPoint" button also settles the partner; three bookings can rotate.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C2','10:00','Client 1')); b uuid:=pg_temp.mp('2','C2','10:00',pg_temp.snap('C3','10:00','Client 2')); c uuid:=pg_temp.mp('3','C3','10:00',pg_temp.snap('C1','10:00','Client 3')); r jsonb; begin
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a));
 perform pg_temp.want(r->>'resolved'='1' and pg_temp.at(a)='C2 10:00 confirmed' and pg_temp.at(b)='C3 10:00 confirmed' and pg_temp.at(c)='C1 10:00 confirmed','rotation: '||r::text);
end$$; rollback;

begin; -- 3. A leftover local reservation: an administrator replaces it, staff cannot, and a paid one is protected.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C1','12:00','Client 1')); l uuid:=pg_temp.local_booking('C1','12:00'); r jsonb; begin
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a));
 perform pg_temp.want(r->>'resolved'='0' and r#>>'{skipped,0,reason}' like '%administrator%' and pg_temp.at(l) like '%confirmed','staff refused: '||r::text);
 perform set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
 insert into public.court_payment_splits(source_kind,source_id,payment_date,cash_cents,whish_cents) values('reservation',l,'2030-01-10',3000,0);
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a));
 perform pg_temp.want(r->>'resolved'='0' and r#>>'{skipped,0,reason}' like '%protected%' and pg_temp.at(a)='C1 10:00 confirmed' and pg_temp.at(l)='C1 12:00 confirmed','paid kept: '||r::text);
 delete from public.court_payment_splits;
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a));
 perform pg_temp.want(r->>'replaced'='1' and pg_temp.at(a)='C1 12:00 confirmed' and pg_temp.at(l)='C1 12:00 cancelled','admin replaced: '||r::text);
end$$; rollback;

begin; -- 4. Client replaced: the old client's booking is cancelled in MatchPoint, a new one takes its slot.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C1','10:00','Client 1'),'cancelled','CANCELED'); n uuid:=pg_temp.mp('2','C1','11:00',pg_temp.snap('C1','10:00','Client 2')); r jsonb; begin
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(n,a));
 perform pg_temp.want(r->>'resolved'='2' and pg_temp.at(a)='C1 10:00 cancelled' and pg_temp.at(n)='C1 10:00 confirmed','replaced client: '||r::text);
end$$; rollback;

begin; -- 5. A new import held up by a booking that MatchPoint moved: the old one moves, it is not cancelled.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C1','12:00','Client 1')); i jsonb; r jsonb; begin
 i:=pg_temp.skipped_import('9',pg_temp.snap('C1','10:00','New client'),a);
 r:=public.matchpoint_resolve_skipped(jsonb_build_array(i),'use_remote');
 perform pg_temp.want(r->>'resolved'='1' and pg_temp.at(a)='C1 12:00 confirmed','blocker moved: '||r::text);
 perform pg_temp.want((select customer_name from public.padel_court_reservations where external_id='9' and status='confirmed')='New client','imported');
 perform pg_temp.want((select last_booking_conflicts='[]' from public.matchpoint_sync_status),'issue cleared');
end$$; rollback;

begin; -- 6. Nothing half-moves: a double booking in MatchPoint, a block or a kept-local booking leaves everything in place.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C1','12:00','Client 1')); b uuid:=pg_temp.mp('2','C1','12:00',pg_temp.snap('C1','12:00','Client 2'),null); r jsonb; begin
 perform set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a));
 perform pg_temp.want(r->>'resolved'='0' and r#>>'{skipped,0,reason}' like '%double booked%' and pg_temp.at(a)='C1 10:00 confirmed' and pg_temp.at(b)='C1 12:00 confirmed','double booking refused: '||r::text);
 set local role service_role; update public.padel_court_reservations set external_remote_snapshot=pg_temp.snap('C1','10:00','Client 2') where id=b; reset role;
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set booking_type='block',external_local_override=true where id=b;
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a));
 perform pg_temp.want(r->>'resolved'='0' and r#>>'{skipped,0,reason}' like '%blocked or kept local%' and pg_temp.at(a)='C1 10:00 confirmed','block kept: '||r::text);
 begin insert into public.padel_court_reservations(business_date,court_number,booking_start_time,booking_end_time,duration_minutes,customer_name) values('2030-01-10','C1','10:30','11:30',60,'Overlap'); raise exception 'overlap allowed';
 exception when exclusion_violation then null; end;
end$$; rollback;

begin; -- 7. The automatic sync swaps in one request, never touches a stale row and never leaves an overlap.
do $$ declare a uuid:=pg_temp.mp('1','C2','14:30',pg_temp.snap('C2','14:30','Client 1'),null); b uuid:=pg_temp.mp('2','C2','13:30',pg_temp.snap('C2','13:30','Client 2'),null); m jsonb; begin
 perform set_config('test.uid','',true);
 m:=jsonb_build_array(
  jsonb_build_object('id',a,'revision',1,'changes',jsonb_build_object('booking_start_time','13:30','booking_end_time','14:30','external_phone','+961 1 234567','external_remote_snapshot',pg_temp.snap('C2','13:30','Client 1'))),
  jsonb_build_object('id',b,'revision',1,'changes',jsonb_build_object('booking_start_time','14:30','booking_end_time','15:30','external_remote_snapshot',pg_temp.snap('C2','14:30','Client 2'))));
 set local role service_role;
 begin perform public.matchpoint_apply_group_move(jsonb_set(m,'{1,changes,booking_start_time}','"14:00"')); raise exception 'overlap allowed';
 exception when exclusion_violation then null; end;
 perform public.matchpoint_apply_group_move(m);
 reset role;
 perform pg_temp.want(pg_temp.at(a)='C2 13:30 confirmed' and pg_temp.at(b)='C2 14:30 confirmed','sync swapped');
 perform pg_temp.want((select revision=2 and external_phone='+961 1 234567' from public.padel_court_reservations where id=a),'sync fields');
 perform set_config('test.uid','00000000-0000-0000-0000-000000000002',true);perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set external_local_override=true where id=a;
 set local role service_role;
 begin perform public.matchpoint_apply_group_move(jsonb_set(m,'{0,revision}','2')); raise exception 'stale row overwritten';
 exception when raise_exception then if sqlerrm not like 'Reservation changed%' then raise; end if; end;
 reset role;
end$$; rollback;
begin; -- 8. A session linked to a private client is extended in MatchPoint: the sync moves it and keeps everything staff set.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C1','10:00','Client 1'),null); c uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); m jsonb; begin
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set private_client_id=c,private_session_fee_cents=5000,private_session_entry_id=e,customer_name='Trainee',external_local_override=true,notes='Bring rackets' where id=a;
 perform set_config('test.uid','',true); perform set_config('app.matchpoint_local_edit','',true);
 m:=jsonb_build_array(jsonb_build_object('id',a,'revision',1,'changes',jsonb_build_object('customer_name','Client 1','booking_end_time','11:30','duration_minutes',90,'external_remote_snapshot',pg_temp.snap('C1','10:00','Client 1')||'{"booking_end_time":"11:30","duration_minutes":90}')));
 set local role service_role;
 begin update public.padel_court_reservations set duration_minutes=90 where id=a; raise exception 'direct write allowed';
 exception when raise_exception then if sqlerrm not like '%locally edited%' then raise; end if; end;
 begin perform public.matchpoint_apply_group_move(jsonb_set(m,'{0,changes,business_date}','"2030-01-11"')); raise exception 'training changed day';
 exception when raise_exception then if sqlerrm not like '%another day%' then raise; end if; end;
 perform public.matchpoint_apply_group_move(m);
 begin update public.padel_court_reservations set duration_minutes=60 where id=a; raise exception 'exception leaked';
 exception when raise_exception then if sqlerrm not like '%locally edited%' then raise; end if; end;
 reset role;
 perform pg_temp.want((select duration_minutes=90 and booking_end_time='11:30' and customer_name='Trainee' and private_client_id=c and private_session_entry_id=e
  and private_session_fee_cents=5000 and notes='Bring rackets' and external_local_override from public.padel_court_reservations where id=a),'extended, staff details kept');
end$$; rollback;

begin; -- 9. MatchPoint replaced a paid booking by a longer one with a new number: the reservation and payment stay, only the sync may do it.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C1','10:00','Client 1'),null); l uuid:=pg_temp.local_booking('C2','10:00'); m jsonb; begin
 insert into public.court_payment_splits(source_kind,source_id,payment_date,cash_cents,whish_cents) values('reservation',a,'2030-01-10',3000,0);
 m:=jsonb_build_array(jsonb_build_object('id',a,'revision',1,'changes',jsonb_build_object('external_id','2','external_status','ACTIVE','booking_start_time','09:30','duration_minutes',90,'external_remote_snapshot',pg_temp.snap('C1','09:30','Client 1'))),
  jsonb_build_object('id',l,'revision',1,'changes',jsonb_build_object('external_source','matchpoint','external_kind','bookings','external_id','3','external_status','ACTIVE')));
 perform set_config('test.uid','',true); set local role service_role;
 begin update public.padel_court_reservations set external_id='2' where id=a; raise exception 'direct relink allowed';
 exception when raise_exception then if sqlerrm not like '%immutable%' then raise; end if; end;
 perform public.matchpoint_apply_group_move(m); reset role;
 perform pg_temp.want((select external_id='2' and duration_minutes=90 and booking_start_time='09:30' from public.padel_court_reservations where id=a),'relinked');
 perform pg_temp.want((select external_id='3' and not external_local_override from public.padel_court_reservations where id=l),'local reservation linked');
 perform pg_temp.want((select source_id=a and voided_at is null and cash_cents=3000 from public.court_payment_splits),'payment stays');
 perform pg_temp.want((select count(*)=2 from public.audit_logs where action='MATCHPOINT_RELINK'),'logged');
end$$; rollback;

begin; -- 10. "Use MatchPoint" moves training, even completed, within the day and keeps the client; another day or a cancellation is refused.
do $$ declare a uuid:=pg_temp.mp('1','C1','10:00',pg_temp.snap('C2','12:00','Client 1')); d uuid:=pg_temp.mp('2','C3','10:00',pg_temp.snap('C3','10:00','Client 2','2030-01-11'),'moved'); x uuid:=pg_temp.mp('3','C3','15:00',pg_temp.snap('C3','15:00','Client 3'),'gone','CANCELED'); r jsonb; begin
 perform set_config('app.matchpoint_local_edit','yes',true);
 update public.padel_court_reservations set private_client_id=gen_random_uuid(),private_session_fee_cents=5000,private_session_entry_id=gen_random_uuid(),customer_name='Trainee',external_local_override=true;
 r:=public.matchpoint_resolve_all_remote(pg_temp.issues(a,d,x));
 perform pg_temp.want(r->>'resolved'='1' and jsonb_array_length(r->'skipped')=2,'only the same-day move: '||r::text);
 perform pg_temp.want((select court_number='C2' and booking_start_time='12:00' and private_client_id is not null and private_session_fee_cents=5000 and customer_name='Trainee' and external_local_override and external_alert is null from public.padel_court_reservations where id=a),'client kept');
 perform pg_temp.want(pg_temp.at(x)='C3 15:00 confirmed','completed training not cancelled');
end$$; rollback;
do $$ begin if has_function_privilege('authenticated','public.matchpoint_apply_group_move(jsonb)','execute') or has_function_privilege('anon','public.matchpoint_resolve_all_remote(jsonb)','execute') then raise exception 'grants too wide'; end if; end$$;
\echo matchpoint swaps ok
