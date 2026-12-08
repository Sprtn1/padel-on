create or replace function public.staff_login_status() returns text
language sql stable security definer set search_path='' as $$
 select coalesce((select case when suspended then 'suspended' else 'active' end from public.staff_profiles where id=auth.uid()),'missing');
$$;
revoke all on function public.staff_login_status() from public,anon,authenticated;
grant execute on function public.staff_login_status() to authenticated;
