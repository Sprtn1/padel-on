-- Run in a throwaway database: psql -v ON_ERROR_STOP=1 -f tests/account-control.sql
\set QUIET on
create schema auth; create schema padelon_internal;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
grant usage on schema auth,public to authenticated,service_role;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create function auth.role() returns text language sql stable as $$select auth.jwt()->>'role'$$;
create table auth.mfa_factors(id uuid default gen_random_uuid(),user_id uuid,status text);
create table public.audit_logs(id uuid primary key default gen_random_uuid(),actor uuid,actor_name text,action text,entity text,entity_id text,before_data jsonb,after_data jsonb);
grant select,insert on public.audit_logs to service_role;
create table public.staff_profiles(id uuid primary key,email text not null,role text not null check(role in('admin','staff')),display_name text,is_owner boolean not null default false,
 suspended boolean not null default false,page_permissions jsonb not null default '{}',
 check(not is_owner or role='admin'),check(not is_owner or not suspended),check(role='staff' or page_permissions='{}'::jsonb));
create unique index staff_single_owner on public.staff_profiles(is_owner) where is_owner;
grant select,insert,update,delete on public.staff_profiles to service_role;
create or replace function public.protect_staff_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
 if (tg_op = 'DELETE' and old.is_owner)
 or (tg_op = 'UPDATE' and (old.is_owner or new.is_owner))
 or (tg_op = 'INSERT' and new.is_owner) then
  if current_user not in ('postgres','supabase_admin') then
   raise exception 'Owner account is protected' using errcode='42501';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;
revoke all on function public.protect_staff_owner() from public, anon, authenticated;
create trigger protect_staff_owner before insert or update or delete on public.staff_profiles
for each row execute function public.protect_staff_owner();
create function public.staff_has_permission(p_permission text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_profiles p where p.id=auth.uid() and not p.suspended);$$;
create function public.admin_reset_week(p_actor uuid,p_member_id uuid default null) returns integer language plpgsql security definer set search_path=public,pg_temp as $$
begin if not exists (select 1 from public.staff_profiles where id=p_actor and role='admin') then raise exception 'Administrator required';end if;return 1;end$$;
create function public.list_staff_activity_feed() returns table(summary text) language sql stable as $f$
 select case when entity='staff_profiles' then concat(case when kind='password_changed' then 'Changed password for' else 'Updated account' end,' ',a->>'display_name') end
 from (select action,entity,coalesce(before_data,'{}') b,coalesce(after_data,'{}') a,case when action='PASSWORD_CHANGED' then 'password_changed' else 'update' end kind from public.audit_logs) x $f$;
\ir ../supabase/migrations/20261228100000_account_control.sql

insert into public.staff_profiles(id,email,role,display_name,is_owner) values
 ('00000000-0000-0000-0000-000000000001','o@x','admin','Olive',true),('00000000-0000-0000-0000-000000000002','a@x','admin','Adam',false),
 ('00000000-0000-0000-0000-000000000003','s@x','staff','Sam',false);
create function pg_temp.want(ok boolean,what text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'FAILED: %',what;end if;end$$;
create function pg_temp.who(n int,aal text default 'aal1') returns void language sql as $$select set_config('request.jwt.claims',case when n=0 then '{"role":"service_role"}' else json_build_object('sub','00000000-0000-0000-0000-00000000000'||n,'role','authenticated','aal',aal)::text end,false)$$;
\set o '\'00000000-0000-0000-0000-000000000001\''
\set a '\'00000000-0000-0000-0000-000000000002\''
\set s '\'00000000-0000-0000-0000-000000000003\''
-- two-step login
select pg_temp.who(2);
select pg_temp.want(public.is_admin() and public.is_staff() and public.staff_has_permission('x'),'no two-step: password is enough');
insert into auth.mfa_factors(user_id,status) values(:a,'unverified');
select pg_temp.want(public.is_admin(),'unfinished set-up does not lock out');
update auth.mfa_factors set status='verified';
select pg_temp.want(not public.is_admin() and not public.is_staff() and not public.staff_has_permission('x'),'two-step on: password only is refused');
select pg_temp.want(public.staff_login_status()='two-step','explains the refusal');
select pg_temp.who(2,'aal2');
select pg_temp.want(public.is_admin() and public.is_staff() and public.staff_has_permission('x'),'two-step passed');
select pg_temp.who(3); select pg_temp.want(public.is_staff(),'other accounts unaffected');
-- callers
set role authenticated;
do $$ begin perform public.staff_owner_transfer(null,null); raise exception 'FAILED: browser reached transfer'; exception when insufficient_privilege then null; end $$;
do $$ begin perform 1 from public.staff_recovery_codes; raise exception 'FAILED: browser read codes'; exception when insufficient_privilege then null; end $$;
reset role;
set role service_role; select pg_temp.who(0);
select pg_temp.want(not public.staff_owner_set_role(:a,:s,'admin'),'administrator cannot promote');
select pg_temp.want(not public.staff_owner_set_role(:o,:o,'staff'),'owner cannot demote self');
select pg_temp.want(not public.staff_owner_transfer(:o,:s),'staff cannot become owner directly');
select pg_temp.want(not public.staff_owner_transfer(:a,:a) and not public.staff_owner_transfer(:a,:s),'only the owner transfers');
update public.staff_profiles set page_permissions='{"team_view":false}' where id=:s;
select pg_temp.want(public.staff_owner_set_role(:o,:s,'admin'),'promote restricted staff');
select pg_temp.want(public.staff_owner_set_role(:o,:s,'staff'),'demote');
update public.staff_profiles set suspended=true where id=:a;
select pg_temp.want(not public.staff_owner_transfer(:o,:a),'suspended cannot become owner');
do $$ begin perform public.admin_reset_week('00000000-0000-0000-0000-000000000002'); raise exception 'FAILED: suspended reset'; exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; end $$;
update public.staff_profiles set suspended=false where id=:a;
select pg_temp.want(public.staff_owner_transfer(:o,:a),'transfer');
select pg_temp.want((select array_agg(id) from public.staff_profiles where is_owner)=array[:a::uuid],'exactly one new owner');
select pg_temp.want(public.staff_owner_set_role(:a,:o,'staff'),'new owner can demote the previous one');
-- events
select public.record_staff_account_event(:s,:s,'RECOVERY_CODE_USED');
do $$ begin perform public.record_staff_account_event('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002','PASSWORD_CHANGED'); raise exception 'FAILED: staff recorded another'; exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; end $$;
insert into public.audit_logs(entity,action,before_data,after_data) values('staff_profiles','UPDATE','{"is_owner":false,"role":"admin"}','{"is_owner":true,"role":"admin","display_name":"Adam"}'),('staff_profiles','UPDATE','{"role":"staff"}','{"role":"admin","display_name":"Sam"}'),('staff_profiles','PASSWORD_CHANGED',null,'{"display_name":"Z"}');
reset role;
select pg_temp.want((select array_agg(summary order by summary) from public.list_staff_activity_feed())=array['Changed password for Z','Made Owner: Adam','Made administrator: Sam','Used a recovery code to reset the password for Sam'],'log wording');
\echo account control: all checks passed
