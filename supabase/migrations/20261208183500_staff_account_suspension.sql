alter table public.staff_profiles add column if not exists suspended boolean not null default false;
alter table public.staff_profiles add constraint staff_owner_cannot_be_suspended check (not is_owner or not suspended);
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select exists(select 1 from public.staff_profiles where id=auth.uid() and not suspended); $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select exists(select 1 from public.staff_profiles where id=auth.uid() and role='admin' and not suspended); $$;
alter policy staff_read_profile on public.staff_profiles using ((id=auth.uid() and not suspended) or public.is_admin());
alter policy staff_sync_read on public.staff_sync_events using ((select public.is_staff()));
create or replace function public.cafeteria_handover_staff_directory() returns table(id uuid,email text) language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required';end if;
 return query select sp.id,sp.email from public.staff_profiles sp where sp.id<>auth.uid() and not sp.suspended order by sp.email;
end $$;
do $$ declare old_def text; new_def text; begin
 select pg_get_functiondef('public.cafeteria_handover_record(uuid,date,uuid,bigint,bigint,bigint,integer,integer,uuid,text)'::regprocedure) into old_def;
 new_def:=replace(old_def,'from public.staff_profiles where id=p_incoming_staff_id)','from public.staff_profiles where id=p_incoming_staff_id and not suspended)');
 if new_def=old_def then raise exception 'Could not update handover recipient validation'; end if;
 execute new_def;
end $$;
