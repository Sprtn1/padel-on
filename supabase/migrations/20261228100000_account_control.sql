-- Account control for a club that runs without a developer:
--  * the Owner can add and remove administrators and hand over ownership
--  * every account can change its own password and hold one recovery code
--  * optional two-step login, enforced by the database and not only by the page

-- Two-step login. An account with a verified authenticator must present a session
-- that passed the second step (aal2). Accounts without one are unaffected.
create or replace function padelon_internal.two_step_ok() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'aal','')='aal2'
  or not exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status::text='verified');
$$;
revoke all on function padelon_internal.two_step_ok() from public,anon,authenticated;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.staff_profiles where id=auth.uid() and not suspended) and padelon_internal.two_step_ok();
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.staff_profiles where id=auth.uid() and role='admin' and not suspended) and padelon_internal.two_step_ok();
$$;
-- A device still signed in with only a password is told why it must sign in again.
create or replace function public.staff_login_status() returns text
language sql stable security definer set search_path='' as $$
 select coalesce((select case when suspended then 'suspended' when not padelon_internal.two_step_ok() then 'two-step' else 'active' end from public.staff_profiles where id=auth.uid()),'missing');
$$;
do $$ declare v_old text; v_new text; begin
 select pg_get_functiondef('public.staff_has_permission(text)'::regprocedure) into v_old;
 if position('two_step_ok' in v_old)=0 then
  v_new:=replace(v_old,'and not p.suspended','and not p.suspended and padelon_internal.two_step_ok()');
  if v_new=v_old then raise exception 'Could not locate the permission check'; end if;
  execute v_new;
 end if;
 -- Administrators can now be suspended, so the weekly reset must check it too.
 select pg_get_functiondef('public.admin_reset_week(uuid,uuid)'::regprocedure) into v_old;
 if position('not suspended' in v_old)=0 then
  v_new:=replace(v_old,'where id=p_actor and role=''admin''','where id=p_actor and role=''admin'' and not suspended');
  if v_new=v_old then raise exception 'Could not locate the weekly reset check'; end if;
  execute v_new;
 end if;
 -- Name the new account actions in Logs.
 select pg_get_functiondef(p.oid) into v_old from pg_catalog.pg_proc p
  where p.pronamespace='public'::regnamespace and p.proname='list_staff_activity_feed';
 if v_old is null then raise exception 'Could not find the activity feed'; end if;
 if position('RECOVERY_CODE_USED' in v_old)=0 then
  v_new:=replace(v_old,'when entity=''staff_profiles'' then concat(case when','when entity=''staff_profiles'' then concat(case when action=''RECOVERY_CODE_CREATED'' then ''Created a recovery code for'' when action=''RECOVERY_CODE_USED'' then ''Used a recovery code to reset the password for'' when action=''TWO_STEP_REMOVED'' then ''Removed two-step login for'' when a->>''is_owner'' is distinct from b->>''is_owner'' and b ? ''is_owner'' then case when a->>''is_owner''=''true'' then ''Made Owner:'' else ''Ended ownership of'' end when a->>''role'' is distinct from b->>''role'' and b ? ''role'' then case when a->>''role''=''admin'' then ''Made administrator:'' else ''Made staff:'' end when');
  if v_new=v_old then raise exception 'Could not locate the account descriptions'; end if;
  execute v_new;
 end if;
end $$;

-- One recovery code per account. Only a hash is stored, and only the server reads it.
create table if not exists public.staff_recovery_codes(
 staff_id uuid primary key references public.staff_profiles(id) on delete cascade,
 code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now()
);
alter table public.staff_recovery_codes enable row level security;
revoke all on public.staff_recovery_codes from public,anon,authenticated;
grant select,insert,update,delete on public.staff_recovery_codes to service_role;

-- Owner only: make someone an administrator, or return an administrator to staff.
create or replace function public.staff_owner_set_role(p_actor uuid,p_target uuid,p_role text)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_role is null or p_role not in ('admin','staff') then return false; end if;
 perform 1 from public.staff_profiles where id=p_actor and is_owner and role='admin' and not suspended for update;
 if not found then return false; end if;
 update public.staff_profiles set role=p_role,page_permissions='{}'::jsonb
 where id=p_target and not is_owner and not suspended and role<>p_role;
 get diagnostics n=row_count; return n=1;
end $$;

-- Owner only: hand ownership to an active administrator. The previous Owner stays
-- an administrator, whom the new Owner can then change or suspend.
create or replace function public.staff_owner_transfer(p_actor uuid,p_target uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_actor is null or p_target is null or p_actor=p_target then return false; end if;
 perform 1 from public.staff_profiles where id in (p_actor,p_target) order by id for update;
 if not exists(select 1 from public.staff_profiles where id=p_actor and is_owner and not suspended)
 or not exists(select 1 from public.staff_profiles where id=p_target and role='admin' and not is_owner and not suspended)
 then return false; end if;
 update public.staff_profiles set is_owner=false where id=p_actor;
 update public.staff_profiles set is_owner=true where id=p_target;
 return true;
end $$;

-- Account security events. A person may record their own; an administrator, anyone's.
create or replace function public.record_staff_account_event(p_actor uuid,p_target uuid,p_event text)
returns void language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
begin
 if auth.jwt()->>'role' is distinct from 'service_role'
 or p_event is null or p_event not in ('PASSWORD_CHANGED','RECOVERY_CODE_CREATED','RECOVERY_CODE_USED','TWO_STEP_REMOVED')
 or not exists(select 1 from public.staff_profiles where id=p_actor and not suspended and (role='admin' or p_actor=p_target))
 then raise exception 'Unauthorized'; end if;
 insert into public.audit_logs(actor,actor_name,action,entity,entity_id,after_data)
 select p_actor,coalesce(nullif(a.display_name,''),split_part(a.email,'@',1)),p_event,'staff_profiles',t.id::text,jsonb_build_object('display_name',t.display_name)
 from public.staff_profiles a cross join public.staff_profiles t where a.id=p_actor and t.id=p_target;
end $$;

revoke all on function public.staff_owner_set_role(uuid,uuid,text),public.staff_owner_transfer(uuid,uuid),public.record_staff_account_event(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.staff_owner_set_role(uuid,uuid,text),public.staff_owner_transfer(uuid,uuid),public.record_staff_account_event(uuid,uuid,text) to service_role;
