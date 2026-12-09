CREATE OR REPLACE FUNCTION padelon_internal.capture_staff_action()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare b jsonb; a jsonb; rec jsonb; k text; ident text; who uuid := auth.uid(); label text;
begin
 -- Only the trusted staff management service can supply this header; browser JWTs cannot.
 if who is null and tg_table_name='staff_profiles' and auth.jwt()->>'role'='service_role' then
   select id into who from public.staff_profiles
    where id::text = coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-padelon-audit-actor'
      and role='admin' and not suspended;
 end if;
 if tg_op <> 'INSERT' then b := to_jsonb(old); end if;
 if tg_op <> 'DELETE' then a := to_jsonb(new); end if;
 if tg_table_name='padel_court_reservations' then
   b := b - array['external_remote_snapshot','external_seen_at','external_missing_count','updated_at'];
   a := a - array['external_remote_snapshot','external_seen_at','external_missing_count','updated_at'];
   if who is null then return coalesce(new,old); end if;
 end if;
 if tg_table_name='tournaments' then
   b := b - 'state'; a := a - 'state';
 end if;
 if b is not distinct from a then return coalesce(new,old); end if;
 rec := coalesce(a,b);
 ident := coalesce(rec->>'id',rec->>'day_date',rec->>'member_id',rec->>'tournament_id',rec->>'catalog','unknown');
 if who is not null then select coalesce(nullif(display_name,''),split_part(email,'@',1)) into label from public.staff_profiles where id=who; end if;
 insert into public.audit_logs(actor,actor_name,action,entity,entity_id,before_data,after_data)
 values(who,label,tg_op,tg_table_name,ident,b,a);
 return coalesce(new,old);
end $function$;
create or replace function public.record_staff_password_change(p_actor uuid,p_target uuid)
returns void language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
begin
 if auth.jwt()->>'role' is distinct from 'service_role' or not exists(select 1 from public.staff_profiles where id=p_actor and role='admin' and not suspended) then raise exception 'Unauthorized'; end if;
 insert into public.audit_logs(actor,actor_name,action,entity,entity_id,after_data)
 select p_actor,coalesce(nullif(a.display_name,''),split_part(a.email,'@',1)),'PASSWORD_CHANGED','staff_profiles',t.id::text,jsonb_build_object('display_name',t.display_name)
 from public.staff_profiles a cross join public.staff_profiles t where a.id=p_actor and t.id=p_target;
end $$;
revoke all on function public.record_staff_password_change(uuid,uuid) from public,anon,authenticated;
grant execute on function public.record_staff_password_change(uuid,uuid) to service_role;
