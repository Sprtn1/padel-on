alter table public.audit_logs add column if not exists audit_origin text not null default 'explicit';
alter table public.audit_logs add column if not exists duplicate_of uuid;
create index if not exists audit_logs_event_match_idx on public.audit_logs(entity,entity_id,happened_at);
create or replace function padelon_internal.same_staff_action(p_auto public.audit_logs,p_event public.audit_logs)
returns boolean language plpgsql immutable set search_path=pg_catalog,public,pg_temp as $$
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
end $$;
revoke all on function padelon_internal.same_staff_action(public.audit_logs,public.audit_logs) from public,anon,authenticated;

-- Historical entries from the new generic trigger have an actor snapshot. Only
-- classify rows with an unambiguous source and preserve all original rows.
update public.audit_logs l set audit_origin='automatic'
where l.actor_name is not null and l.happened_at>='2026-12-09 06:50:40+00' and l.action in ('INSERT','UPDATE','DELETE')
and exists(select 1 from information_schema.triggers t where t.trigger_schema='public' and t.trigger_name='padelon_action_history' and t.event_object_table=l.entity);
with candidates as (
 select a.id auto_id,e.id event_id,count(*) over(partition by a.id) ac,count(*) over(partition by e.id) ec
 from public.audit_logs a join public.audit_logs e on a.entity=e.entity and a.entity_id=e.entity_id and a.happened_at=e.happened_at and a.actor is not distinct from e.actor
 where a.audit_origin='automatic' and e.audit_origin='explicit' and padelon_internal.same_staff_action(a,e)
), pairs as (select auto_id,event_id from candidates where ac=1 and ec=1)
update public.audit_logs a set duplicate_of=pairs.event_id from pairs where a.id=pairs.auto_id;

-- Keep the semantic action and enrich it with the generic snapshot. Future
-- matched pairs are represented by one stored audit row, irrespective of order.
create or replace function padelon_internal.coalesce_staff_action() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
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
end $$;
revoke all on function padelon_internal.coalesce_staff_action() from public,anon,authenticated;
create trigger padelon_coalesce_staff_action before insert on public.audit_logs for each row execute function padelon_internal.coalesce_staff_action();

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
 insert into public.audit_logs(actor,actor_name,action,entity,entity_id,before_data,after_data,audit_origin)
 values(who,label,tg_op,tg_table_name,ident,b,a,'automatic');
 return coalesce(new,old);
end $function$;
CREATE OR REPLACE FUNCTION public.audit_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 insert into public.audit_logs(actor, action, entity, entity_id, before_data, after_data, audit_origin)
 values(auth.uid(),tg_op,tg_table_name,coalesce(new.id,old.id)::text,
    case when tg_op <> 'INSERT' then to_jsonb(old) else null end,
    case when tg_op <> 'DELETE' then to_jsonb(new) else null end, 'automatic');
 if tg_op='DELETE' then return old;else return new;end if;
end$function$;
CREATE OR REPLACE FUNCTION public.list_staff_activity_feed(p_offset integer DEFAULT 0, p_action text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_period text DEFAULT '24h'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(id uuid, happened_at timestamp with time zone, actor_name text, kind text, area text, summary text, detail text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
with bounds as (
 select case p_period when '24h' then now()-interval '24 hours' when '7d' then now()-interval '168 hours'
 when 'month' then date_trunc('month',now() at time zone 'Asia/Beirut') at time zone 'Asia/Beirut'
 when '3m' then ((now() at time zone 'Asia/Beirut')-interval '3 months') at time zone 'Asia/Beirut'
 when 'custom' then p_from::timestamp at time zone 'Asia/Beirut' end as lo,
 case when p_period='custom' then least((p_to+1)::timestamp at time zone 'Asia/Beirut',now()) else now() end as hi
 where p_period in ('24h','7d','month','3m') or (p_period='custom' and p_from is not null and p_to is not null and isfinite(p_from) and isfinite(p_to) and p_from<=p_to and p_to<=(now() at time zone 'Asia/Beirut')::date)
), base as (
 select l.id,l.happened_at,l.entity,l.entity_id,l.action,
 coalesce(l.actor_name,nullif(s.display_name,''),split_part(s.email,'@',1),case when l.actor is null then 'System / unattributed' else 'Unknown account' end) as actor_name,
 coalesce(l.before_data,'{}'::jsonb) b,coalesce(l.after_data,'{}'::jsonb) a,
 (coalesce(l.before_data,'{}'::jsonb)||coalesce(l.after_data,'{}'::jsonb)) d,
 case when l.action in ('INSERT','CREATE') then 'create' when l.action in ('DELETE','VOID','REMOVE','CANCEL_REVERSE') or (l.after_data->>'voided_at' is not null and l.before_data->>'voided_at' is null) or (l.after_data->>'deleted_at' is not null and l.before_data->>'deleted_at' is null) or (l.after_data->>'status'='cancelled' and l.before_data->>'status' is distinct from 'cancelled') then 'remove'
 when l.action in ('CLOSE','APPROVE','COMPLETE','RESTORE','REOPEN','PASSWORD_CHANGED','RESET') then lower(l.action) else 'update' end as kind,
 case l.entity when 'cafeteria_debt_entries' then 'Cafeteria Debts'
when 'cafeteria_debt_people' then 'Cafeteria Debts'
when 'cafeteria_finance_entries' then 'Cafeteria Finances'
when 'cafeteria_finance_days' then 'Cafeteria Finances'
when 'cafeteria_day_closings' then 'Cafeteria Finances'
when 'court_payment_splits' then 'Court Payments'
when 'court_payment_cash_movements' then 'Court Payments'
when 'padel_court_reservations' then 'Court Timetable'
when 'court_private_training' then 'Private Sessions'
when 'private_clients' then 'Private Sessions'
when 'private_ledger_entries' then 'Private Sessions'
when 'private_coaches' then 'Private Sessions'
when 'whish_ledger_entries' then 'Whish'
when 'whish_wallet_settings' then 'Whish'
when 'team_matches' then 'Team Members'
when 'team_games' then 'Team Members'
when 'team_members' then 'Team Members'
when 'initial_balances' then 'Team Members'
when 'reset_events' then 'Team Members'
when 'other_games' then 'Other Benefits'
when 'other_players' then 'Other Benefits'
when 'nazih_games' then 'Matchmaking'
when 'nazih_settlements' then 'Matchmaking'
when 'matchmakers' then 'Matchmaking'
when 'staff_profiles' then 'Users'
when 'cafeteria_payables' then 'Cafeteria Payments'
when 'cafeteria_payable_payments' then 'Cafeteria Payments'
when 'cafeteria_todo_items' then 'To Do List'
when 'cafeteria_shift_handovers' then 'Shift Handover'
when 'consignment_items' then 'Inventory'
when 'consignment_movements' then 'Inventory'
when 'tournaments' then 'Tournaments'
when 'tournament_activity_events' then 'Tournaments'
when 'tournament_registration_status' then 'Tournaments'
when 'order_catalog_items' then 'Ordering'
when 'matchpoint_sync_status' then 'Court Timetable' else 'Club activity' end as area
 from public.audit_logs l cross join bounds z left join public.staff_profiles s on s.id=l.actor
 where public.is_admin() and l.duplicate_of is null and l.happened_at>=z.lo and l.happened_at<z.hi
), picked as (
 select * from base where p_action is null or kind=p_action
 order by happened_at desc,id desc
 limit case when nullif(btrim(p_search),'') is null then greatest(coalesce(p_offset,0),0)::bigint+51 else null end
), named as (
 select x.*,coalesce(nullif(d->>'name',''),nullif(d->>'customer_name',''),nullif(d->>'booking_name',''),case when jsonb_typeof(d->'player')='string' and (d->>'player') !~ '^[0-9]+$' then nullif(d->>'player','') end,nullif(d->>'product_name',''),nullif(d->>'title',''),nullif(d->>'display_name',''),dp.name,pc.name,pm.name,tm.name,op.name,ci.product_name,r.customer_name,cp.booking_name,fe.name,t.name,case when entity='cafeteria_debt_entries' then 'a cafeteria account' when entity in ('private_ledger_entries','court_private_training') then 'a private client' when entity in ('padel_court_reservations','court_payment_splits') then 'a court booking' else 'a record' end) as who,
 coalesce(d->>'entry_type',d->>'type','') as typ,
 coalesce(d->>'category',fe.category,'') as cat,
 coalesce(d->>'court_number',d->>'court',r.court_number) as court,
 coalesce(d->>'business_date',d->>'entry_date',d->>'date',d->>'payment_date',d->>'day_date',case when entity='cafeteria_day_closings' or entity='cafeteria_finance_days' then entity_id end) as event_day,
 coalesce(d->>'booking_start_time',d->>'start') as starts,coalesce(d->>'booking_end_time',d->>'end') as ends,
 coach.name as coach_name,case when (coalesce(d->>'amount_cents',d->>'total_cents',d->>'fee_cents',d->>'session_fee_cents')) ~ '^-?[0-9]{1,15}$' then '$'||to_char((coalesce(d->>'amount_cents',d->>'total_cents',d->>'fee_cents',d->>'session_fee_cents'))::numeric/100,'FM999999999999990.00') end as amt,
 case when kind='create' then 'Added' when kind='remove' then 'Removed' else 'Updated' end as verb
 from picked x
 left join public.cafeteria_debt_people dp on dp.id=case when (case when entity='cafeteria_debt_people' then entity_id else d->>'person_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='cafeteria_debt_people' then entity_id else d->>'person_id' end)::uuid end
 left join public.private_clients pc on pc.id=case when (case when entity='private_clients' then entity_id else coalesce(d->>'client_id',d->>'private_client_id') end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='private_clients' then entity_id else coalesce(d->>'client_id',d->>'private_client_id') end)::uuid end
 left join public.private_coaches coach on coach.id=case when (case when entity='private_coaches' then entity_id else coalesce(d->>'coach_id',d->>'private_coach_id') end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='private_coaches' then entity_id else coalesce(d->>'coach_id',d->>'private_coach_id') end)::uuid end
 left join public.matchmakers pm on pm.id=case when (case when entity='matchmakers' then entity_id else d->>'matchmaker_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='matchmakers' then entity_id else d->>'matchmaker_id' end)::uuid end
 left join public.team_members tm on tm.id=case when (case when entity='team_members' then entity_id else d->>'member_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='team_members' then entity_id else d->>'member_id' end)::uuid end
 left join public.other_players op on op.id=case when (case when entity='other_players' then entity_id else d->>'player_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='other_players' then entity_id else d->>'player_id' end)::uuid end
 left join public.consignment_items ci on ci.id=case when (case when entity='consignment_items' then entity_id else d->>'item_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='consignment_items' then entity_id else d->>'item_id' end)::uuid end
 left join public.padel_court_reservations r on r.id=case when (case when entity in ('padel_court_reservations','court_private_training') then entity_id when entity='court_payment_splits' and d->>'source_kind'='reservation' then d->>'source_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity in ('padel_court_reservations','court_private_training') then entity_id when entity='court_payment_splits' and d->>'source_kind'='reservation' then d->>'source_id' end)::uuid end
 left join public.court_payment_splits cp on cp.id=case when (case when entity='court_payment_splits' then entity_id else d->>'split_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='court_payment_splits' then entity_id else d->>'split_id' end)::uuid end
 left join public.cafeteria_finance_entries fe on fe.id=case when (case when entity='cafeteria_finance_entries' then entity_id end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='cafeteria_finance_entries' then entity_id end)::uuid end
 left join public.tournaments t on t.id=case when (case when entity='tournaments' then entity_id else d->>'tournament_id' end) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (case when entity='tournaments' then entity_id else d->>'tournament_id' end)::uuid end
), descriptions as (
 select n.*,
 case
 when entity in ('cafeteria_finance_entries','padel_court_reservations') and a->>'paid' in ('true','false') and a->>'player' ~ '^[0-9]+$' then concat('Marked player ',a->>'player',case when a->>'paid'='true' then ' as paid' else ' as unpaid' end,case when who not in ('a record','a court booking') then ' for '||who end,case when court is not null then ' on '||court end)
 when entity='cafeteria_debt_entries' then concat(case when kind='remove' then 'Voided ' when kind='update' then 'Updated ' else 'Recorded ' end,case when typ='charge' then 'a debt' when typ='payment' then 'a payment' else 'an account transaction' end,case when amt is not null then ' of '||amt end,case when typ='payment' then ' from ' else ' for ' end,who,case when (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) end)
 when entity='cafeteria_finance_entries' and cat in ('padel_courts','pickleball_courts','basketball_courts') and kind='update' and a ? 'amount_cents' and (not (b ? 'amount_cents') or (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents')) then concat('Set court amount',case when (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) end,case when not (b ? 'amount_cents') and amt is not null then ' to '||amt end,' for ',who)
 when entity='cafeteria_finance_entries' then concat(case when kind='remove' then 'Voided ' when kind='create' then 'Recorded ' else 'Updated ' end,category_label,case when direction_label is not null then ' '||direction_label end,case when kind='update' and (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') and (case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end) is not null and (case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) is not null then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) when amt is not null then ' of '||amt end,case when who<>'a record' then ' - '||who end)
 when entity='court_payment_splits' then concat(case when kind='remove' then 'Reversed court payment' when kind='create' then 'Recorded court payment' else 'Updated court payment' end,case when amt is not null then ' to '||amt end,' for ',who)
 when entity='whish_ledger_entries' then concat(case when kind='remove' then 'Voided ' when kind='update' then 'Updated ' else 'Recorded ' end,case when typ='deposit' then 'Whish deposit' when typ='withdrawal' then 'Whish withdrawal' else 'Whish transaction' end,case when amt is not null then ' of '||amt end,case when who<>'a record' then ' - '||who end)
 when entity='private_ledger_entries' then concat(case when kind='remove' then 'Voided ' when kind='update' then 'Updated ' else 'Recorded ' end,case when typ='session' then 'private session' when typ='deposit' then 'private-session payment' when typ='balance_close' then 'private balance closure' else 'private transaction' end,case when typ='deposit' and case when (d->>'deposit_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'deposit_cents')::numeric/100,'FM999999999999990.00') end is not null then ' of '||case when (d->>'deposit_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'deposit_cents')::numeric/100,'FM999999999999990.00') end when amt is not null then ' of '||amt end,' for ',who,case when coach_name is not null then ' with '||coach_name end)
 when entity='court_private_training' then concat(case when kind='complete' then 'Completed' when kind='remove' then 'Cancelled' when kind='create' then 'Booked' else 'Updated' end,' private training for ',who,case when amt is not null then ' - '||amt end,case when coach_name is not null then ' with '||coach_name end)
 when entity='padel_court_reservations' and a ? 'racket_rental_quantity' and b ? 'racket_rental_quantity' and a->'racket_rental_quantity' is distinct from b->'racket_rental_quantity' then concat('Changed racket rentals from ',b->>'racket_rental_quantity',' to ',a->>'racket_rental_quantity',' for ',who)
 when entity='padel_court_reservations' and a ? 'ball_can_quantity' and b ? 'ball_can_quantity' and a->'ball_can_quantity' is distinct from b->'ball_can_quantity' then concat('Changed ball cans from ',b->>'ball_can_quantity',' to ',a->>'ball_can_quantity',' for ',who)
 when entity='padel_court_reservations' then concat(case when kind='remove' then 'Cancelled' when kind='create' then 'Booked' when action='MATCHPOINT_ACCEPT_REMOTE' then 'Accepted external change to' when action='MATCHPOINT_KEEP_LOCAL' then 'Kept local version of' else 'Updated' end,' ',coalesce(nullif(initcap(d->>'sport'),''),'court'),' reservation',case when who<>'a court booking' then ' for '||who end,case when court is not null then ' on '||court end)
 when entity='cafeteria_day_closings' then concat(case when kind='close' or d->>'status'='closed' then 'Closed' when kind='approve' or d->>'status'='approved' then 'Approved' when kind='reopen' or d->>'status'='reopened' then 'Reopened' else 'Updated' end,' cafeteria day ',coalesce(event_day,''))
 when entity='cafeteria_finance_days' then concat('Set closing cash',case when case when (d->>'closing_cash_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'closing_cash_cents')::numeric/100,'FM999999999999990.00') end is not null then ' to '||case when (d->>'closing_cash_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'closing_cash_cents')::numeric/100,'FM999999999999990.00') end end,case when event_day is not null then ' for '||event_day end)
 when entity='staff_profiles' then concat(case when kind='password_changed' then 'Changed password for' when kind='create' then 'Created staff account' when (a ? 'suspended' and b ? 'suspended' and a->'suspended' is distinct from b->'suspended') then case when a->>'suspended'='true' then 'Suspended' else 'Restored access for' end when (a ? 'page_permissions' and b ? 'page_permissions' and a->'page_permissions' is distinct from b->'page_permissions') then 'Changed permissions for' when (a ? 'email' and b ? 'email' and a->'email' is distinct from b->'email') then 'Changed username for' else 'Updated account' end,' ',who)
 when entity='private_clients' then concat(case when kind='restore' then 'Restored' else verb end,' private client ',who)
 when entity='cafeteria_debt_people' then concat(verb,' cafeteria account ',who)
 when entity='private_coaches' then concat(verb,' coach ',coalesce(coach_name,who))
 when entity='team_members' then concat(case when kind='reset' then 'Reset weekly benefits for' else verb||' team member' end,' ',who)
 when entity='team_matches' then concat(verb,' team match',case when event_day is not null then ' on '||event_day end)
 when entity='team_games' then concat(verb,' team game for ',who)
 when entity='other_games' then concat(verb,' benefit game for ',who)
 when entity='other_players' then concat(verb,' benefit settings for ',who)
 when entity='nazih_games' then concat(verb,' matchmaking game',case when amt is not null then ' of '||amt end,' for ',who)
 when entity='nazih_settlements' then concat(verb,' matchmaking settlement for ',who,case when case when (d->>'amount_paid_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'amount_paid_cents')::numeric/100,'FM999999999999990.00') end is not null then ' - '||case when (d->>'amount_paid_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'amount_paid_cents')::numeric/100,'FM999999999999990.00') end end)
 when entity='matchmakers' then concat(verb,' commission settings for ',who)
 when entity='cafeteria_payables' then concat(verb,' payable ',who,case when case when (d->>'total_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'total_cents')::numeric/100,'FM999999999999990.00') end is not null then ' - '||case when (d->>'total_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'total_cents')::numeric/100,'FM999999999999990.00') end end)
 when entity='cafeteria_payable_payments' then concat(verb,' payable payment',case when amt is not null then ' of '||amt end)
 when entity='cafeteria_todo_items' then concat(case when a->>'completed_at' is not null and b->>'completed_at' is null then 'Completed' else verb end,' task ',who)
 when entity='consignment_items' then concat(verb,' inventory item ',who)
 when entity='consignment_movements' then concat('Recorded stock movement for ',who,case when d->>'delta' is not null then ' ('||(d->>'delta')||' units)' end)
 when entity='tournaments' then concat(verb,' tournament ',who)
 when entity='tournament_registration_status' then concat('Updated tournament registration for ',who)
 when entity='tournament_activity_events' then concat('Recorded tournament activity for ',who)
 when entity='order_catalog_items' then concat(verb,' order-list item ',who)
 when entity='cafeteria_shift_handovers' then concat(verb,' shift handover',case when event_day is not null then ' for '||event_day end)
 else concat(verb,' ',lower(area),' activity',case when who<>'a record' then ' for '||who end)
 end as summary,
 nullif(concat_ws(' · ',
 case when entity='cafeteria_finance_entries' then concat('Transaction: ',category_label,case when direction_label is not null then ' ('||direction_label||')' end) end,
 case when entity='cafeteria_finance_entries' and event_day is not null then 'Transaction date: '||event_day end,
 case when entity='cafeteria_finance_entries' and a ? 'category' and b ? 'category' and a->'category' is distinct from b->'category' then 'Transaction type changed' end,
 case when entity='court_payment_splits' then concat_ws(', ',case when d ? 'cash_cents' then 'Cash '||case when (d->>'cash_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'cash_cents')::numeric/100,'FM999999999999990.00') end end,case when d ? 'whish_cents' then 'Whish '||case when (d->>'whish_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'whish_cents')::numeric/100,'FM999999999999990.00') end end,case when d ? 'unpaid_cents' then 'Unpaid '||case when (d->>'unpaid_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'unpaid_cents')::numeric/100,'FM999999999999990.00') end end) end,
 case when entity in ('cafeteria_finance_entries','consignment_items') and d ? 'quantity' then 'Quantity: '||(d->>'quantity') end,
 case when entity='private_ledger_entries' and d ? 'paid_cents' and typ='session' then 'Paid: '||case when (d->>'paid_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'paid_cents')::numeric/100,'FM999999999999990.00') end end,
 case when entity='padel_court_reservations' and starts is not null then 'Time: '||left(starts,5)||coalesce(' to '||left(ends,5),'') end,
 case when entity='padel_court_reservations' and (a ? 'racket_rental_quantity' and b ? 'racket_rental_quantity' and a->'racket_rental_quantity' is distinct from b->'racket_rental_quantity') then 'Racket rentals: '||(a->>'racket_rental_quantity') end,
 case when entity='padel_court_reservations' and (a ? 'ball_can_quantity' and b ? 'ball_can_quantity' and a->'ball_can_quantity' is distinct from b->'ball_can_quantity') then 'Ball cans: '||(a->>'ball_can_quantity') end,
 case when entity='private_ledger_entries' and a ? 'coach_id' and b ? 'coach_id' and a->'coach_id' is distinct from b->'coach_id' and coach_name is not null then 'Coach changed to '||coach_name end,
 case when entity='private_clients' and a ? 'name' and b ? 'name' and a->'name' is distinct from b->'name' then concat('Renamed from ',b->>'name',' to ',a->>'name') end,
 case when d->>'payment_channel' in ('cash','whish') then 'Via '||initcap(d->>'payment_channel') end,
 case when kind='remove' then coalesce(nullif(d->>'void_reason',''),nullif(d->>'reason','')) end
 ),'') as detail
 from (select named.*, case cat when 'padel_courts' then 'Padel Courts' when 'pickleball_courts' then 'Pickleball Courts' when 'basketball_courts' then 'Basketball Courts' when 'grips' then 'Grips' when 'balls' then 'Balls' when 'racket_rental' then 'Racket Rental' when 'clothes' then 'Clothes' when 'racket_sold' then 'Racket Sold' when 'gymnastics' then 'Gymnastics' when 'classes' then 'Classes' when 'pt_gym' then 'PT Gym' when 'summer_camp' then 'Summer Camp' when 'shoes' then 'Shoes' when 'padel_academy' then 'Padel Academy' when 'other_income' then 'Other Income' when 'general_payment' then 'General Payment' when 'coaches' then 'Coaches' when 'cafeteria_stock' then 'Cafeteria Stock' when 'family_debt' then 'Family Debt' when 'other_expense' then 'Other Payments' when 'gym_membership' then 'Gym Membership' when 'basketball_academy' then 'Basketball Academy' else 'Unspecified transaction type' end as category_label, case when cat in ('padel_courts','pickleball_courts','basketball_courts','grips','balls','racket_rental','clothes','racket_sold','gymnastics','classes','pt_gym','summer_camp','shoes','padel_academy','other_income','gym_membership','basketball_academy') then 'income' when cat in ('general_payment','coaches','cafeteria_stock','family_debt','other_expense') then 'expense' end as direction_label from named) n
)
select id,happened_at,actor_name,kind,area,summary,detail from descriptions
where nullif(btrim(p_search),'') is null or concat_ws(' ',actor_name,area,summary,detail) ilike '%'||left(btrim(p_search),100)||'%'
order by happened_at desc,id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;
CREATE OR REPLACE FUNCTION public.list_staff_action_logs_period(p_offset integer DEFAULT 0, p_action text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_period text DEFAULT '24h'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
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
 where public.is_admin() and l.duplicate_of is null and l.happened_at>=b.lower_bound and l.happened_at<b.upper_bound and (p_action is null or l.action=p_action)
 and (p_search is null or p_search='' or concat_ws(' ',l.actor_name,s.display_name,s.email,l.entity,l.entity_id,l.action,l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name') ilike '%'||left(p_search,100)||'%')
 order by l.happened_at desc,l.id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;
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
 where public.is_admin() and l.duplicate_of is null and l.happened_at>=now()-interval '24 hours' and l.happened_at<now() and (p_action is null or l.action=p_action)
 and (p_search is null or p_search='' or concat_ws(' ',l.actor_name,s.display_name,s.email,l.entity,l.entity_id,l.action,l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name') ilike '%'||left(p_search,100)||'%')
 order by l.happened_at desc,l.id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;