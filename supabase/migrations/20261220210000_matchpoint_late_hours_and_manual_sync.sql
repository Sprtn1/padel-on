-- MatchPoint sync: automatic half-hourly runs from 09:00 through 00:00
-- (midnight) Beirut time, plus a staff "Sync now" limited to 10 per Beirut day.
-- No reservation, payment or historical claim rows are modified; existing
-- rows already satisfy the wider constraints below.
begin;

-- 1. Scheduled slots: 09:00..23:30 and 00:00 (31 per Beirut calendar date).
alter table public.matchpoint_query_request_claims
 drop constraint matchpoint_query_request_claims_slot_hour_check;
alter table public.matchpoint_query_request_claims
 add constraint matchpoint_query_request_claims_slot_hour_check
 check (slot_hour in (-3,-2,-1,0) or slot_hour between 9 and 23);
alter table public.matchpoint_query_request_claims
 drop constraint matchpoint_query_request_claims_slot_minute_check;
alter table public.matchpoint_query_request_claims
 add constraint matchpoint_query_request_claims_slot_minute_check
 check (slot_minute in (0,30) and (slot_hour between 9 and 23 or slot_minute=0));

create or replace function public.matchpoint_claim_query_request(p_feed text)
 returns boolean
 language plpgsql
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_now timestamp;
  v_date date;
  v_hour integer;
  v_minute integer;
  v_used integer;
  v_inserted integer;
begin
  if current_user <> 'service_role' then
    raise exception 'MatchPoint API claims require server-side service authorization';
  end if;
  if p_feed not in ('bookings','matches','activities') or p_feed is null then
    raise exception 'Unknown MatchPoint feed';
  end if;
  v_now:=timezone('Asia/Beirut',clock_timestamp());
  v_date:=v_now::date;
  v_hour:=extract(hour from v_now)::integer;
  v_minute:=extract(minute from v_now)::integer;
  -- 31 half-hour slots: 09:00 through 23:30, plus 00:00 (midnight) Beirut time.
  if not (v_hour between 9 and 23 or (v_hour=0 and v_minute<30)) then
    return false;
  end if;
  perform pg_advisory_xact_lock(774816, (v_date-date '2000-01-01')::integer);
  select count(*) into v_used
  from public.matchpoint_query_request_claims
  where request_date=v_date;
  if v_used>=31 then return false; end if;
  insert into public.matchpoint_query_request_claims(request_date,slot_hour,slot_minute,feed)
  values(v_date,v_hour,case when v_minute<30 then 0 else 30 end,p_feed)
  on conflict do nothing;
  get diagnostics v_inserted=row_count;
  return v_inserted=1;
end $function$;
revoke all on function public.matchpoint_claim_query_request(text) from public,anon,authenticated;
grant execute on function public.matchpoint_claim_query_request(text) to service_role;

create or replace function club_internal.dispatch_matchpoint_sync()
returns bigint language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare v_now timestamp:=timezone('Asia/Beirut',clock_timestamp());
 v_hour int; v_minute int; v_key text; v_paused boolean; v_timestamp text;
begin
 v_hour:=extract(hour from v_now)::int; v_minute:=extract(minute from v_now)::int;
 if not (v_hour between 9 and 23 or (v_hour=0 and v_minute<30)) then return null; end if;
 if exists(select 1 from public.matchpoint_query_request_claims where request_date=v_now::date
  and slot_hour=v_hour and slot_minute=case when v_minute<30 then 0 else 30 end and feed='bookings')
 or (select count(*) from public.matchpoint_query_request_claims where request_date=v_now::date)>=31 then return null; end if;
 select (decrypted_secret::jsonb->>'paused')::boolean into v_paused from vault.decrypted_secrets where name='padelon_matchpoint_config';
 if v_paused is distinct from false then return null; end if;
 select decrypted_secret into v_key from vault.decrypted_secrets where name='padelon_matchpoint_cron_key';
 if v_key is null then return null; end if;
 v_timestamp:=floor(extract(epoch from clock_timestamp()))::bigint::text;
 return net.http_post(url:='https://qonscbdbawmvhcdfcvlo.supabase.co/functions/v1/matchpoint-sync',
  headers:=jsonb_build_object('Content-Type','application/json','X-Padelon-Cron-Time',v_timestamp,
   'X-Padelon-Cron-Signature',encode(extensions.hmac(v_timestamp,v_key,'sha256'),'hex')),
  body:='{}'::jsonb,timeout_milliseconds:=120000);
end $$;
revoke all on function club_internal.dispatch_matchpoint_sync() from public,anon,authenticated,service_role;

-- Cron runs in UTC. Beirut is UTC+2 in winter and UTC+3 in summer, so UTC
-- hours 06-22 cover 09:00..00:29 local in both seasons; the dispatch routine
-- above drops the extra off-hours ticks before any HTTP call.
select cron.schedule(
 'padelon-matchpoint-bookings',
 '0,11,30,41 6-22 * * *',
 'SELECT club_internal.dispatch_matchpoint_sync();'
);

-- 2. Manual "Sync now": 10 per Beirut calendar day for the whole club.
create table if not exists public.matchpoint_manual_sync_requests (
  id uuid primary key default gen_random_uuid(),
  request_date date not null,
  requested_by uuid not null references auth.users(id),
  requested_at timestamptz not null default clock_timestamp(),
  consumed_at timestamptz
);
create index if not exists matchpoint_manual_sync_requests_date_idx
  on public.matchpoint_manual_sync_requests(request_date);
alter table public.matchpoint_manual_sync_requests enable row level security;
revoke all on public.matchpoint_manual_sync_requests from public,anon,authenticated;
grant select on public.matchpoint_manual_sync_requests to service_role;

-- Counter shown in the app without an extra request (status row is already loaded).
alter table public.matchpoint_sync_status
  add column if not exists manual_sync_date date,
  add column if not exists manual_sync_count integer not null default 0;

-- Called by the signed-in staff member (through the Edge Function, with their
-- own JWT). Reserves one of today's 10 manual syncs or refuses.
create or replace function public.matchpoint_request_manual_sync()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_date date:=timezone('Asia/Beirut',clock_timestamp())::date;
 v_used integer; v_id uuid; v_limit constant integer:=10;
begin
 if auth.uid() is null or not public.staff_has_permission('court-timetable_manage') then
  raise exception 'You do not have permission to sync MatchPoint.' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(774818,(v_date-date '2000-01-01')::integer);
 select count(*) into v_used from public.matchpoint_manual_sync_requests where request_date=v_date;
 if v_used>=v_limit then
  return jsonb_build_object('ok',false,'used',v_used,'limit',v_limit);
 end if;
 insert into public.matchpoint_manual_sync_requests(request_date,requested_by)
 values(v_date,auth.uid()) returning id into v_id;
 update public.matchpoint_sync_status set manual_sync_date=v_date,manual_sync_count=v_used+1 where id=1;
 return jsonb_build_object('ok',true,'request_id',v_id,'used',v_used+1,'limit',v_limit);
end $$;
revoke all on function public.matchpoint_request_manual_sync() from public,anon;
grant execute on function public.matchpoint_request_manual_sync() to authenticated;

-- Server-only: provider configuration for a fresh, unused manual request.
create or replace function public.matchpoint_get_manual_sync_config(p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare v_config jsonb;
begin
 if current_user<>'service_role' then raise exception 'Server role required'; end if;
 if not exists(select 1 from public.matchpoint_manual_sync_requests where id=p_request_id
  and consumed_at is null and requested_at>clock_timestamp()-interval '3 minutes') then return null; end if;
 select decrypted_secret::jsonb into v_config from vault.decrypted_secrets where name='padelon_matchpoint_config';
 return v_config;
end $$;
revoke all on function public.matchpoint_get_manual_sync_config(uuid) from public,anon,authenticated;
grant execute on function public.matchpoint_get_manual_sync_config(uuid) to service_role;

-- Server-only: each manual request allows exactly one MatchPoint HTTP request.
create or replace function public.matchpoint_claim_manual_query_request(p_request_id uuid,p_feed text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_updated integer;
begin
 if current_user<>'service_role' then
  raise exception 'MatchPoint API claims require server-side service authorization';
 end if;
 if p_feed is distinct from 'bookings' then raise exception 'Manual sync supports bookings only'; end if;
 update public.matchpoint_manual_sync_requests set consumed_at=clock_timestamp()
 where id=p_request_id and consumed_at is null
  and request_date=timezone('Asia/Beirut',clock_timestamp())::date;
 get diagnostics v_updated=row_count;
 return v_updated=1;
end $$;
revoke all on function public.matchpoint_claim_manual_query_request(uuid,text) from public,anon,authenticated;
grant execute on function public.matchpoint_claim_manual_query_request(uuid,text) to service_role;
grant update(consumed_at) on public.matchpoint_manual_sync_requests to service_role;

commit;
