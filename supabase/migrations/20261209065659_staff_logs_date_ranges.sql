CREATE OR REPLACE FUNCTION public.list_staff_action_logs_period(p_offset integer DEFAULT 0, p_action text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_period text DEFAULT '24h', p_from date DEFAULT NULL, p_to date DEFAULT NULL)
 RETURNS TABLE(id uuid, happened_at timestamp with time zone, actor uuid, actor_name text, action text, entity text, entity_id text, record_label text, changed_fields text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
 with bounds as (
 select case p_period
  when '24h' then now()-interval '24 hours'
  when '7d' then now()-interval '168 hours'
  when 'month' then date_trunc('month',now() at time zone 'Asia/Beirut') at time zone 'Asia/Beirut'
  when '3m' then ((now() at time zone 'Asia/Beirut')-interval '3 months') at time zone 'Asia/Beirut'
  when 'custom' then p_from::timestamp at time zone 'Asia/Beirut'
  end as lower_bound,
  case when p_period='custom' then least((p_to+1)::timestamp at time zone 'Asia/Beirut',now()) else now() end as upper_bound
 where p_period in ('24h','7d','month','3m') or
 (p_period='custom' and p_from is not null and p_to is not null and p_from<=p_to and p_to<=(now() at time zone 'Asia/Beirut')::date and isfinite(p_from) and isfinite(p_to))
 )
 select l.id,l.happened_at,l.actor,coalesce(l.actor_name,nullif(s.display_name,''),split_part(s.email,'@',1),case when l.actor is null then 'System / unattributed' else 'Unknown account' end),l.action,l.entity,l.entity_id,
 coalesce(l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'product_name',l.before_data->>'product_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name',l.after_data->>'event_type',l.before_data->>'event_type',l.entity_id),
 array(select k from jsonb_object_keys(coalesce(l.before_data,'{}'::jsonb)||coalesce(l.after_data,'{}'::jsonb)) as keys(k) where l.before_data->k is distinct from l.after_data->k order by k)
 from public.audit_logs l left join public.staff_profiles s on s.id=l.actor
 cross join bounds b
 where public.is_admin() and l.happened_at>=b.lower_bound and l.happened_at<b.upper_bound and (p_action is null or l.action=p_action)
 and (p_search is null or p_search='' or concat_ws(' ',l.actor_name,s.display_name,s.email,l.entity,l.entity_id,l.action,l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name') ilike '%'||left(p_search,100)||'%')
 order by l.happened_at desc,l.id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;
revoke all on function public.list_staff_action_logs_period(integer,text,text,text,date,date) from public,anon;
grant execute on function public.list_staff_action_logs_period(integer,text,text,text,date,date) to authenticated;
CREATE OR REPLACE FUNCTION public.list_staff_action_logs(p_offset integer DEFAULT 0, p_action text DEFAULT NULL::text, p_search text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, happened_at timestamp with time zone, actor uuid, actor_name text, action text, entity text, entity_id text, record_label text, changed_fields text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
 select l.id,l.happened_at,l.actor,coalesce(l.actor_name,nullif(s.display_name,''),split_part(s.email,'@',1),case when l.actor is null then 'System / unattributed' else 'Unknown account' end),l.action,l.entity,l.entity_id,
 coalesce(l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'product_name',l.before_data->>'product_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name',l.after_data->>'event_type',l.before_data->>'event_type',l.entity_id),
 array(select k from jsonb_object_keys(coalesce(l.before_data,'{}'::jsonb)||coalesce(l.after_data,'{}'::jsonb)) as keys(k) where l.before_data->k is distinct from l.after_data->k order by k)
 from public.audit_logs l left join public.staff_profiles s on s.id=l.actor
 where public.is_admin() and l.happened_at>=now()-interval '24 hours' and l.happened_at<now() and (p_action is null or l.action=p_action)
 and (p_search is null or p_search='' or concat_ws(' ',l.actor_name,s.display_name,s.email,l.entity,l.entity_id,l.action,l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name') ilike '%'||left(p_search,100)||'%')
 order by l.happened_at desc,l.id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;
