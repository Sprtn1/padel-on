-- Merging of duplicate log lines exists in the live database but was never
-- captured in supabase/migrations. Structure only, needed by the staging copy.
alter table public.audit_logs add column audit_origin text not null default 'explicit';
alter table public.audit_logs add column duplicate_of uuid;
create index if not exists audit_logs_event_match_idx on public.audit_logs(entity,entity_id,happened_at);

create function padelon_internal.same_staff_action(p_auto public.audit_logs, p_event public.audit_logs) returns boolean
language plpgsql immutable set search_path to 'pg_catalog','public','pg_temp' as $function$
declare aa jsonb:=coalesce(p_auto.after_data,'{}'); ab jsonb:=coalesce(p_auto.before_data,'{}'); ea jsonb:=coalesce(p_event.after_data,'{}'); eb jsonb:=coalesce(p_event.before_data,'{}'); k text; ak text; v jsonb; idx int; matched int:=0;
begin
 if p_auto.entity is distinct from p_event.entity or p_auto.entity_id is distinct from p_event.entity_id or p_auto.actor is distinct from p_event.actor or p_auto.happened_at is distinct from p_event.happened_at then return false; end if;
 if p_auto.action='INSERT' and p_event.action in ('CREATE','INSERT') then
  for k,v in select key,value from jsonb_each(ea) loop
   ak:=case k when 'date' then case when aa?'entry_date' then 'entry_date' else 'business_date' end when 'type' then case when aa?'entry_type' then 'entry_type' else 'booking_type' end when 'markers' then 'checkmarks' when 'total_cents' then 'amount_cents' when 'court' then 'court_number' when 'start' then 'booking_start_time' else k end;
   if aa?ak then
    if aa->ak is distinct from v then return false; end if;
    if ak in ('amount_cents','category','person_id','name','entry_type','day_date','closing_cash_cents','booking_type','sport','court_number','client_id','member_id','status') then matched:=matched+1; end if;
   end if;
  end loop;
  return matched>0;
 end if;
 if p_auto.action='DELETE' and p_event.action='DELETE' then return ab=eb and ab<>'{}'::jsonb;end if;
 if p_auto.action<>'UPDATE' then return false;end if;
 if p_event.action='VOID' then return aa->>'voided_at' is not null and ab->>'voided_at' is null and (eb='{}'::jsonb or ab @> eb) and (not(ea?'reason') or aa->>'void_reason' is not distinct from ea->>'reason');end if;
 if p_event.action in ('CLOSE','APPROVE','REOPEN') then return ea?'status' and aa->'status'=ea->'status' and ab->'status' is distinct from aa->'status';end if;
 if p_event.action in ('UPDATE','EDIT') and ea->>'player' ~ '^[1-6]$' and ea->>'paid' in ('true','false') and jsonb_typeof(aa->'checkmarks')='array' then
  idx:=(ea->>'player')::int-1;
  return aa->'checkmarks'->idx=ea->'paid' and ab->'checkmarks'->idx is distinct from aa->'checkmarks'->idx;
 end if;
 if p_event.action not in ('UPDATE','EDIT') then return false; end if;
 for k,v in select key,value from jsonb_each(ea) loop
  ak:=case k when 'date' then case when aa?'entry_date' then 'entry_date' else 'business_date' end when 'type' then case when aa?'entry_type' then 'entry_type' else 'booking_type' end when 'markers' then 'checkmarks' when 'total_cents' then 'amount_cents' when 'court' then 'court_number' when 'start' then 'booking_start_time' else k end;
  if aa?ak then
   if aa->ak is distinct from v then return false;end if;
   if eb?k and ab?ak and ab->ak is distinct from eb->k then return false;end if;
   if ab->ak is distinct from aa->ak and ak not in ('updated_at','revision','created_at','updated_by') then matched:=matched+1;end if;
  end if;
 end loop;
 return matched>0;
end $function$;

create function padelon_internal.coalesce_staff_action() returns trigger language plpgsql security definer
set search_path to 'pg_catalog','public','pg_temp' as $function$
declare found_row public.audit_logs; matches int; generic_row public.audit_logs; semantic_row public.audit_logs;
begin
 if new.audit_origin not in ('automatic','explicit') then return new;end if;
 select count(*) into matches from public.audit_logs l
 where l.entity=new.entity and l.entity_id=new.entity_id and l.happened_at=new.happened_at and l.actor is not distinct from new.actor and l.duplicate_of is null
 and ((new.audit_origin='automatic' and l.audit_origin='explicit' and padelon_internal.same_staff_action(new,l)) or (new.audit_origin='explicit' and l.audit_origin='automatic' and padelon_internal.same_staff_action(l,new)));
 if matches<>1 then return new;end if;
 select l.* into found_row from public.audit_logs l
 where l.entity=new.entity and l.entity_id=new.entity_id and l.happened_at=new.happened_at and l.actor is not distinct from new.actor and l.duplicate_of is null
 and ((new.audit_origin='automatic' and l.audit_origin='explicit' and padelon_internal.same_staff_action(new,l)) or (new.audit_origin='explicit' and l.audit_origin='automatic' and padelon_internal.same_staff_action(l,new))) limit 1;
 if new.audit_origin='automatic' then generic_row:=new;semantic_row:=found_row;else generic_row:=found_row;semantic_row:=new;end if;
 update public.audit_logs set
  action=semantic_row.action,
  actor_name=coalesce(semantic_row.actor_name,generic_row.actor_name),
  before_data=case when generic_row.before_data is null and semantic_row.before_data is null then null else coalesce(generic_row.before_data,'{}')||coalesce(semantic_row.before_data,'{}') end,
  after_data=case when generic_row.after_data is null and semantic_row.after_data is null then null else coalesce(generic_row.after_data,'{}')||coalesce(semantic_row.after_data,'{}') end,
  audit_origin='merged'
 where id=found_row.id;
 return null;
end $function$;
revoke all on function padelon_internal.same_staff_action(public.audit_logs,public.audit_logs),padelon_internal.coalesce_staff_action() from public;
create trigger padelon_coalesce_staff_action before insert on public.audit_logs
 for each row execute function padelon_internal.coalesce_staff_action();

-- Automatic log lines carry their origin so they can be merged with explicit ones.
do $$ declare def text; begin
 def:=replace(pg_get_functiondef('public.audit_change()'::regprocedure),'before_data, after_data)','before_data, after_data, audit_origin)');
 def:=replace(def,'then to_jsonb(new) else null end)','then to_jsonb(new) else null end, ''automatic'')');
 execute def;
 def:=replace(pg_get_functiondef('padelon_internal.capture_staff_action()'::regprocedure),'before_data,after_data)','before_data,after_data,audit_origin)');
 def:=replace(def,'ident,b,a)','ident,b,a,''automatic'')');
 execute def;
end $$;
