-- Owner-only profile update through the authenticated server endpoint.
create or replace function public.staff_owner_self_profile(p_actor uuid,p_expected_email text,p_email text,p_display_name text)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_actor is null or p_email is null or p_display_name is null or length(btrim(p_display_name)) not between 1 and 80 then return false; end if;
 update public.staff_profiles set email=p_email,display_name=p_display_name
 where id=p_actor and is_owner and role='admin' and not suspended and email=p_expected_email;
 get diagnostics n=row_count; return n=1;
end $$;
revoke all on function public.staff_owner_self_profile(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.staff_owner_self_profile(uuid,text,text,text) to service_role;
-- Pilot scope: Other Benefits and Consignment Inventory. Missing keys preserve legacy access.
alter table public.staff_profiles add column page_permissions jsonb not null default '{}'::jsonb;
alter table public.staff_profiles add constraint staff_page_permissions_valid check (
 jsonb_typeof(page_permissions)='object'
 and (page_permissions - 'other_view' - 'other_add' - 'consignment_view')='{}'::jsonb
 and (not page_permissions ? 'other_view' or jsonb_typeof(page_permissions->'other_view')='boolean')
 and (not page_permissions ? 'other_add' or jsonb_typeof(page_permissions->'other_add')='boolean')
 and (not page_permissions ? 'consignment_view' or jsonb_typeof(page_permissions->'consignment_view')='boolean')
 and (coalesce((page_permissions->>'other_view')::boolean,true) or not coalesce((page_permissions->>'other_add')::boolean,true))
 and (role='staff' or page_permissions='{}'::jsonb)
);
create or replace function public.staff_has_permission(p_permission text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_profiles p where p.id=auth.uid() and not p.suspended
 and p_permission in ('other_view','other_add','consignment_view')
 and (p.role='admin' or (coalesce((p.page_permissions->>p_permission)::boolean,true)
 and (p_permission<>'other_add' or coalesce((p.page_permissions->>'other_view')::boolean,true)))));
$$;
revoke all on function public.staff_has_permission(text) from public,anon,authenticated;
grant execute on function public.staff_has_permission(text) to authenticated;
-- Restrictive policies cannot be bypassed by the existing permissive policies.
create policy staff_other_players_permission on public.other_players as restrictive for select to authenticated using ((select public.staff_has_permission('other_view')));
create policy staff_other_games_permission on public.other_games as restrictive for select to authenticated using ((select public.staff_has_permission('other_view')));
create policy staff_consignment_permission on public.consignment_items as restrictive for select to authenticated using ((select public.staff_has_permission('consignment_view')));
-- Existing admin-only consignment mutation permissions remain unchanged.
do $$ declare def text; revised text; begin
 select pg_get_functiondef('public.record_other_game(uuid,uuid,date,text,text)'::regprocedure) into def;
 revised:=replace(def,'if not public.is_staff() then','if not public.is_staff() or not public.staff_has_permission(''other_add'') then');
 if revised=def then raise exception 'Could not locate Other Benefits authorization'; end if;
 execute revised;
end $$;
;
