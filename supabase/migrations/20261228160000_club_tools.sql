-- Club setup page, alerts, problem reports and the Owner's full data download.
begin;

-- 1. Club setup -----------------------------------------------------------
insert into public.club_settings(id,value) values
 ('setup','{"open":540,"close":1500,"padel_courts":3,"court_names":{},"bundle_sizes":[6,12],"hidden_categories":[],"income_names":[],"expense_names":[]}'),
 ('alerts','{}');

create function padelon_internal.clean_names(p_list jsonb,p_what text) returns jsonb
language plpgsql immutable set search_path='' as $$
declare v_item jsonb; v_name text; v_out jsonb:='[]'::jsonb; v_seen text[]:='{}';
begin
 if p_list is null or jsonb_typeof(p_list)<>'array' or jsonb_array_length(p_list)>12 then raise exception 'Use at most 12 %',p_what; end if;
 for v_item in select * from jsonb_array_elements(p_list) loop
  v_name:=regexp_replace(btrim(v_item#>>'{}'),'\s+',' ','g');
  if jsonb_typeof(v_item)<>'string' or char_length(v_name) not between 2 and 60 or v_name ~ '[[:cntrl:]]' then raise exception 'Names must have 2 to 60 characters'; end if;
  if lower(v_name)=any(v_seen) then raise exception '% is listed twice',v_name; end if;
  v_seen:=v_seen||lower(v_name); v_out:=v_out||to_jsonb(v_name);
 end loop;
 return v_out;
end$$;
revoke all on function padelon_internal.clean_names(jsonb,text) from public,anon,authenticated;

create function public.club_setup_save(p_setup jsonb,p_expected_revision integer) returns public.club_settings
language plpgsql security definer set search_path='' as $$
declare v_row public.club_settings%rowtype; v_clean jsonb; v_open integer; v_close integer; v_courts integer; v_names jsonb:='{}'::jsonb;
 v_key text; v_name text; v_item jsonb; v_sizes integer[]:='{}'; v_hidden jsonb:='[]'::jsonb;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can change the club setup' using errcode='42501'; end if;
 if p_setup is null or jsonb_typeof(p_setup)<>'object' then raise exception 'Missing club setup'; end if;
 if coalesce(p_setup->>'open','') !~ '^\d{1,4}$' or coalesce(p_setup->>'close','') !~ '^\d{1,4}$' then raise exception 'Choose the opening hours'; end if;
 v_open:=(p_setup->>'open')::integer; v_close:=(p_setup->>'close')::integer;
 if v_open not between 360 and 720 or v_close not between 1080 and 1500 or v_open%60<>0 or v_close%60<>0 then raise exception 'Open between 06:00 and 12:00 and close between 18:00 and 01:00'; end if;
 if coalesce(p_setup->>'padel_courts','') !~ '^[1-6]$' then raise exception 'Choose 1 to 6 padel courts'; end if;
 v_courts:=(p_setup->>'padel_courts')::integer;
 if exists(select 1 from public.padel_court_reservations where sport='padel' and status<>'cancelled'
   and business_date>=(now() at time zone 'Asia/Beirut')::date and court_number ~ '^C[1-6]$' and substr(court_number,2)::integer>v_courts)
  then raise exception 'A court you are removing still has bookings. Move or cancel them first.'; end if;
 if jsonb_typeof(coalesce(p_setup->'court_names','null'))<>'object' then raise exception 'Invalid court names'; end if;
 for v_key,v_item in select * from jsonb_each(p_setup->'court_names') loop
  v_name:=regexp_replace(btrim(coalesce(v_item#>>'{}','')),'\s+',' ','g');
  if v_key !~ '^(C[1-6]|P1|B1)$' or jsonb_typeof(v_item)<>'string' or char_length(v_name)>20 or v_name ~ '[[:cntrl:]]' then raise exception 'Court names can have up to 20 characters'; end if;
  if v_name<>'' then v_names:=v_names||jsonb_build_object(v_key,v_name); end if;
 end loop;
 if jsonb_typeof(coalesce(p_setup->'bundle_sizes','null'))<>'array' or jsonb_array_length(p_setup->'bundle_sizes') not between 1 and 5 then raise exception 'Enter 1 to 5 bundle sizes'; end if;
 for v_item in select * from jsonb_array_elements(p_setup->'bundle_sizes') loop
  if jsonb_typeof(v_item)<>'number' or v_item::text !~ '^\d{1,2}$' or v_item::text::integer not between 2 and 50 then raise exception 'A bundle has 2 to 50 sessions'; end if;
  if v_item::text::integer=any(v_sizes) then raise exception 'A bundle size is listed twice'; end if;
  v_sizes:=v_sizes||v_item::text::integer;
 end loop;
 select array_agg(x order by x) into v_sizes from unnest(v_sizes) x;
 if jsonb_typeof(coalesce(p_setup->'hidden_categories','null'))<>'array' then raise exception 'Invalid categories'; end if;
 for v_item in select distinct * from jsonb_array_elements(p_setup->'hidden_categories') order by 1 loop
  if coalesce(v_item#>>'{}','') not in ('grips','balls','racket_rental','clothes','racket_sold','gymnastics','classes','pt_gym','summer_camp','shoes','padel_academy','general_payment','coaches','cafeteria_stock','family_debt')
   then raise exception 'This category cannot be hidden'; end if;
  v_hidden:=v_hidden||v_item;
 end loop;
 v_clean:=jsonb_build_object('open',v_open,'close',v_close,'padel_courts',v_courts,'court_names',v_names,'bundle_sizes',to_jsonb(v_sizes),'hidden_categories',v_hidden,
  'income_names',padelon_internal.clean_names(p_setup->'income_names','income categories'),'expense_names',padelon_internal.clean_names(p_setup->'expense_names','expense categories'));
 select * into v_row from public.club_settings where id='setup' for update;
 if v_row.value=v_clean then return v_row; end if;
 if v_row.revision is distinct from p_expected_revision then raise exception 'Someone else changed the club setup. Refresh and try again.'; end if;
 update public.club_settings set value=v_clean,revision=revision+1,updated_at=clock_timestamp(),updated_by=auth.uid() where id='setup' returning * into v_row;
 return v_row;
end$$;
revoke all on function public.club_setup_save(jsonb,integer) from public,anon;
grant execute on function public.club_setup_save(jsonb,integer) to authenticated;

-- The booking functions accept courts C1 to C6 from 06:00 to 01:00. The setup page
-- decides which of those the screens offer. Tournaments stay on C1 to C3.
do $patch$ declare r record; v_new text; v_name text;
begin
 for v_name in select unnest(array['club_court_reservation_save','report_court_heatmap','cafeteria_finance_set_booking_details','cafeteria_finance_record_court_booking',
   'club_ledger_reposition','padel_ledger_reposition','reject_overlapping_court_bookings','padel_reservation_save','club_private_training_save']) loop
  select p.oid,pg_get_functiondef(p.oid) as def into strict r from pg_proc p where p.proname=v_name and p.pronamespace in ('public'::regnamespace,'club_internal'::regnamespace);
  v_new:=replace(r.def,'''C1'',''C2'',''C3''','''C1'',''C2'',''C3'',''C4'',''C5'',''C6''');
  if v_name='club_private_training_save' then v_new:=replace(v_new,'< time ''09:00''','< time ''06:00''');
  elsif v_new=r.def then raise exception 'Court list not found in %',v_name; end if;
  if v_name in ('club_court_reservation_save','club_ledger_reposition','padel_ledger_reposition','padel_reservation_save') then
   v_new:=regexp_replace(v_new,'v_start ?< ?540','v_start<360');
   if v_new !~ 'v_start<360' then raise exception 'Opening hour not found in %',v_name; end if;
  elsif v_name='report_court_heatmap' then
   -- 19 hourly slots from 06:00 instead of 16 from 09:00.
   v_new:=regexp_replace(replace(replace(v_new,'generate_series(0,15)','generate_series(0,18)'),'600+60','420+60'),'\m540\M','360','g');
   if v_new !~ 'generate_series\(0,18\)' or v_new ~ '\m540\M|\m600\M' then raise exception 'Unexpected heatmap function'; end if;
  end if;
  v_new:=replace(v_new,'from 09:00 through 01:00','from 06:00 through 01:00');
  v_new:=replace(v_new,'09:00–01:00','06:00–01:00');
  if v_new=r.def then raise exception 'Nothing changed in %',v_name; end if;
  execute v_new;
 end loop;
 for r in select conrelid::regclass as tab,conname,pg_get_constraintdef(oid) as def from pg_constraint
   where contype='c' and conname in ('club_reservation_sport_court_check','cafeteria_court_booking_fields_valid','private_entry_type_fields','private_ledger_bundle_valid') loop
  v_new:=replace(r.def,'''C3''::text','''C3''::text, ''C4''::text, ''C5''::text, ''C6''::text');
  v_new:=replace(v_new,'(bundle_size = ANY (ARRAY[6, 12]))','(bundle_size >= 2 AND bundle_size <= 50)');
  if v_new=r.def then raise exception 'Unexpected rule %',r.conname; end if;
  execute format('alter table %s drop constraint %I',r.tab,r.conname);
  execute format('alter table %s add constraint %I %s',r.tab,r.conname,v_new);
 end loop;
 for v_name in select unnest(array['private_bundle_prepare','private_set_bundle_freeze']) loop
  select p.oid,pg_get_functiondef(p.oid) as def into strict r from pg_proc p where p.proname=v_name and p.pronamespace='public'::regnamespace;
  v_new:=replace(r.def,'bundle_size not in (6,12)','bundle_size not between 2 and 50');
  v_new:=replace(v_new,'Choose 6 sessions, 12 sessions or Other','Choose a bundle or Other');
  if v_new=r.def then raise exception 'Bundle sizes not found in %',v_name; end if;
  execute v_new;
 end loop;
end $patch$;

-- 2. MatchPoint court names (kept in Vault beside the connection details) --------
create function public.club_matchpoint_courts() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrators only' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('name',m.key,'court',m.value->>'court') order by m.value->>'court',m.key)
  from vault.decrypted_secrets s, jsonb_each(s.decrypted_secret::jsonb->'map') m where s.name='padelon_matchpoint_config'),'[]'::jsonb);
end$$;
create function public.club_matchpoint_courts_save(p_courts jsonb,p_expected jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_config jsonb; v_map jsonb:='{}'::jsonb; v_item jsonb; v_name text; v_court text; v_seen text[]:='{}'; v_before jsonb;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrators only' using errcode='42501'; end if;
 if p_courts is null or jsonb_typeof(p_courts)<>'array' or jsonb_array_length(p_courts) not between 1 and 30 then raise exception 'Enter 1 to 30 MatchPoint court names'; end if;
 for v_item in select * from jsonb_array_elements(p_courts) loop
  v_name:=btrim(coalesce(v_item->>'name','')); v_court:=coalesce(v_item->>'court','');
  if char_length(v_name) not between 1 and 120 or v_name ~ '[[:cntrl:]]' then raise exception 'Enter every MatchPoint court name'; end if;
  if v_court !~ '^(C[1-6]|P1|B1)$' then raise exception 'Choose a court for %',v_name; end if;
  if lower(v_name)=any(v_seen) then raise exception '% is listed twice',v_name; end if;
  v_seen:=v_seen||lower(v_name);
  v_map:=v_map||jsonb_build_object(v_name,jsonb_build_object('court',v_court,'sport',case v_court when 'P1' then 'pickleball' when 'B1' then 'basketball' else 'padel' end));
 end loop;
 perform pg_advisory_xact_lock(774817);
 select id,decrypted_secret::jsonb into v_id,v_config from vault.decrypted_secrets where name='padelon_matchpoint_config';
 if v_id is null then raise exception 'MatchPoint is not connected'; end if;
 v_before:=public.club_matchpoint_courts();
 if v_config->'map'=v_map then return v_before; end if;
 if v_before is distinct from p_expected then raise exception 'Someone else changed these names. Refresh and try again.'; end if;
 perform vault.update_secret(v_id,jsonb_set(v_config,'{map}',v_map)::text);
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
  values(auth.uid(),'UPDATE','club_settings','matchpoint',jsonb_build_object('courts',v_before),jsonb_build_object('courts',public.club_matchpoint_courts()));
 return public.club_matchpoint_courts();
end$$;
revoke all on function public.club_matchpoint_courts(),public.club_matchpoint_courts_save(jsonb,jsonb) from public,anon;
grant execute on function public.club_matchpoint_courts(),public.club_matchpoint_courts_save(jsonb,jsonb) to authenticated;
-- Re-entering the connection details must not undo names saved on the setup page.
do $patch$ declare v_old text; v_new text;
begin
 select pg_get_functiondef(oid) into strict v_old from pg_proc where proname='matchpoint_set_cron_config' and pronamespace='public'::regnamespace;
 v_new:=replace(v_old,' v_config:=jsonb_build_object(',' v_map:=coalesce((select decrypted_secret::jsonb->''map'' from vault.decrypted_secrets where name=''padelon_matchpoint_config''),v_map);
 v_config:=jsonb_build_object(');
 if v_new=v_old then raise exception 'Unexpected MatchPoint configuration function'; end if;
 execute v_new;
end $patch$;

-- 3. Alerts -----------------------------------------------------------------
create table padelon_internal.backup_status(id boolean primary key default true check(id),finished_at timestamptz not null);
revoke all on padelon_internal.backup_status from public,anon,authenticated;
-- The daily backup calls this after both files are uploaded and checked.
create function padelon_internal.record_backup() returns void language sql security definer set search_path='' as $$
 insert into padelon_internal.backup_status(finished_at) values(now()) on conflict(id) do update set finished_at=excluded.finished_at;
$$;
create function padelon_internal.set_alert(p_key text,p_value jsonb) returns void language sql security definer set search_path='' as $$
 -- Writes, and so refreshes open screens, only when the alert really changed.
 update public.club_settings set value=case when p_value is null then value-p_key else value||jsonb_build_object(p_key,p_value) end,revision=revision+1,updated_at=clock_timestamp()
  where id='alerts' and (value->p_key) is distinct from p_value;
$$;
create function padelon_internal.refresh_alerts(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path='' as $$
declare v_clock time:=(p_now at time zone 'Asia/Beirut')::time; v_sync public.matchpoint_sync_status%rowtype; v_paused boolean; v_old jsonb; v_backup timestamptz;
begin
 select value into v_old from public.club_settings where id='alerts';
 select (decrypted_secret::jsonb->>'paused')::boolean into v_paused from vault.decrypted_secrets where name='padelon_matchpoint_config';
 select * into v_sync from public.matchpoint_sync_status where id=1;
 if v_paused is distinct from false then
  perform padelon_internal.set_alert('matchpoint',null); perform padelon_internal.set_alert('skipped',null);
 else
  -- Syncs run every 30 minutes from 09:00 to 00:00. Keep the last answer overnight.
  if v_sync.last_bookings_at>p_now-interval '100 minutes' then perform padelon_internal.set_alert('matchpoint',null);
  elsif v_clock>=time '10:45' then perform padelon_internal.set_alert('matchpoint',jsonb_build_object('since',v_sync.last_bookings_at)); end if;
  if v_sync.last_error is null then perform padelon_internal.set_alert('skipped',null);
  elsif v_sync.last_error !~ '^MatchPoint (provider|synchronization)' and not coalesce(v_old ? 'skipped',false) then
   perform padelon_internal.set_alert('skipped',jsonb_build_object('since',v_sync.last_bookings_at)); end if;
 end if;
 select finished_at into v_backup from padelon_internal.backup_status;
 perform padelon_internal.set_alert('backup',case when v_backup>p_now-interval '36 hours' then null else jsonb_build_object('since',v_backup) end);
end$$;
revoke all on function padelon_internal.record_backup(),padelon_internal.set_alert(text,jsonb),padelon_internal.refresh_alerts(timestamptz) from public,anon,authenticated;
select cron.schedule('padelon-alerts','20,50 * * * *','select padelon_internal.refresh_alerts()');

-- 4. Report a problem ---------------------------------------------------------
create table public.problem_reports(
 id uuid primary key default gen_random_uuid(),created_at timestamptz not null default clock_timestamp(),
 created_by uuid not null,created_name text not null,message text not null check(char_length(message) between 5 and 1000),
 page text not null default '' check(char_length(page)<=60),device text not null default '' check(char_length(device)<=300),
 solved_at timestamptz,solved_by uuid
);
create index problem_reports_open on public.problem_reports(created_at desc) where solved_at is null;
alter table public.problem_reports enable row level security;
revoke all on public.problem_reports from public,anon,authenticated;
grant select on public.problem_reports to authenticated;
create policy problem_reports_read on public.problem_reports for select to authenticated using ((select public.is_admin()));
create function padelon_internal.refresh_report_alert() returns void language sql security definer set search_path='' as $$
 select padelon_internal.set_alert('reports',(select case when count(*)=0 then null else jsonb_build_object('count',count(*)) end from public.problem_reports where solved_at is null));
$$;
revoke all on function padelon_internal.refresh_report_alert() from public,anon,authenticated;
create function public.problem_report_send(p_id uuid,p_message text,p_page text,p_device text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_message text:=btrim(coalesce(p_message,'')); v_name text;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff access required' using errcode='42501'; end if;
 if p_id is null or char_length(v_message) not between 5 and 1000 then raise exception 'Describe the problem in 5 to 1000 characters'; end if;
 perform pg_advisory_xact_lock(hashtextextended('problem-report:'||auth.uid()::text,0));
 if exists(select 1 from public.problem_reports where id=p_id and created_by=auth.uid()) then return p_id; end if;
 if (select count(*) from public.problem_reports where created_by=auth.uid() and created_at>now()-interval '1 day')>=10 then raise exception 'You already sent 10 reports today'; end if;
 select coalesce(nullif(btrim(display_name),''),split_part(email,'@',1)) into v_name from public.staff_profiles where id=auth.uid();
 insert into public.problem_reports(id,created_by,created_name,message,page,device) values(p_id,auth.uid(),v_name,v_message,left(coalesce(p_page,''),60),left(coalesce(p_device,''),300));
 perform padelon_internal.refresh_report_alert();
 return p_id;
end$$;
create function public.problem_report_solve(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Administrators only' using errcode='42501'; end if;
 update public.problem_reports set solved_at=clock_timestamp(),solved_by=auth.uid() where id=p_id and solved_at is null;
 perform padelon_internal.refresh_report_alert();
end$$;
revoke all on function public.problem_report_send(uuid,text,text,text),public.problem_report_solve(uuid) from public,anon;
grant execute on function public.problem_report_send(uuid,text,text,text),public.problem_report_solve(uuid) to authenticated;

-- 5. Download all club data (Owner only) ------------------------------------------
create function padelon_internal.require_owner() returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_admin() or not exists(select 1 from public.staff_profiles where id=auth.uid() and is_owner)
  then raise exception 'Only the Owner can download all club data' using errcode='42501'; end if;
end$$;
revoke all on function padelon_internal.require_owner() from public,anon,authenticated;
-- Every public table except sign-in secrets and short-lived technical records.
create function padelon_internal.export_tables() returns setof text language sql stable security definer set search_path='' as $$
 select c.relname::text from pg_catalog.pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
  and c.relname not in ('staff_recovery_codes','staff_sync_events','matchpoint_query_request_claims','matchpoint_manual_sync_requests','reset_attempts') order by 1;
$$;
revoke all on function padelon_internal.export_tables() from public,anon,authenticated;
create function public.club_export_start() returns jsonb language plpgsql security definer set search_path='' as $$
declare v_table text; v_count bigint; v_out jsonb:='[]'::jsonb;
begin
 perform padelon_internal.require_owner();
 for v_table in select * from padelon_internal.export_tables() loop
  execute format('select count(*) from public.%I',v_table) into v_count;
  v_out:=v_out||jsonb_build_object('table',v_table,'rows',v_count,
   'columns',(select jsonb_agg(attname order by attnum) from pg_catalog.pg_attribute where attrelid=format('public.%I',v_table)::regclass and attnum>0 and not attisdropped));
 end loop;
 insert into public.audit_logs(actor,action,entity,entity_id,after_data) values(auth.uid(),'EXPORT','club_settings','export',jsonb_build_object('tables',jsonb_array_length(v_out)));
 return v_out;
end$$;
create function public.club_export_rows(p_table text,p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_order text; v_rows jsonb;
begin
 perform padelon_internal.require_owner();
 if p_table is null or not exists(select 1 from padelon_internal.export_tables() t where t=p_table) then raise exception 'Unknown table'; end if;
 select string_agg(quote_ident(a.attname),',' order by k.n) into v_order from pg_catalog.pg_index i
  cross join lateral unnest(i.indkey::smallint[]) with ordinality k(att,n) join pg_catalog.pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.att
  where i.indrelid=format('public.%I',p_table)::regclass and i.indisprimary;
 execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from (select * from public.%I order by %s limit 1000 offset $1) t',p_table,coalesce(v_order,'1')) into v_rows using greatest(coalesce(p_offset,0),0);
 return v_rows;
end$$;
revoke all on function public.club_export_start(),public.club_export_rows(text,integer) from public,anon;
grant execute on function public.club_export_start(),public.club_export_rows(text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
