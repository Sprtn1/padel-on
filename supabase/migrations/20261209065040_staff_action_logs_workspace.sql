-- Append-only staff action history. Existing audit rows are preserved.
alter table public.audit_logs add column if not exists actor_name text;
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;
create index if not exists audit_logs_recent_idx on public.audit_logs(happened_at desc,id desc);
create schema if not exists padelon_internal;
create or replace function padelon_internal.capture_staff_action() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare b jsonb; a jsonb; rec jsonb; k text; ident text; who uuid := auth.uid(); label text;
begin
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
end $$;
revoke all on function padelon_internal.capture_staff_action() from public, anon, authenticated;
do $$
declare t text;
begin
 foreach t in array array['cafeteria_day_closings','cafeteria_debt_entries','cafeteria_debt_people','cafeteria_finance_days','cafeteria_finance_entries','cafeteria_payable_payments','cafeteria_payables','cafeteria_shift_handovers','cafeteria_todo_items','consignment_items','consignment_movements','court_payment_cash_movements','court_payment_splits','initial_balances','order_catalog_items','other_games','padel_court_reservations','private_coaches','reset_events','staff_profiles','team_games','team_matches','tournament_activity_events','tournament_registration_status','tournaments','whish_ledger_entries','whish_wallet_settings']
 loop
 execute format('create trigger padelon_action_history after insert or update or delete on public.%I for each row execute function padelon_internal.capture_staff_action()',t);
 end loop;
end $$;
create or replace function public.list_staff_action_logs(p_offset integer default 0,p_action text default null,p_search text default null)
returns table(id uuid,happened_at timestamptz,actor uuid,actor_name text,action text,entity text,entity_id text,record_label text,changed_fields text[])
language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select l.id,l.happened_at,l.actor,coalesce(l.actor_name,nullif(s.display_name,''),split_part(s.email,'@',1),case when l.actor is null then 'System / unattributed' else 'Unknown account' end),l.action,l.entity,l.entity_id,
 coalesce(l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'product_name',l.before_data->>'product_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name',l.after_data->>'event_type',l.before_data->>'event_type',l.entity_id),
 array(select k from jsonb_object_keys(coalesce(l.before_data,'{}'::jsonb)||coalesce(l.after_data,'{}'::jsonb)) as keys(k) where l.before_data->k is distinct from l.after_data->k order by k)
 from public.audit_logs l left join public.staff_profiles s on s.id=l.actor
 where public.is_admin() and (p_action is null or l.action=p_action)
 and (p_search is null or p_search='' or concat_ws(' ',l.actor_name,s.display_name,s.email,l.entity,l.entity_id,l.action,l.after_data->>'name',l.before_data->>'name',l.after_data->>'customer_name',l.before_data->>'customer_name',l.after_data->>'booking_name',l.before_data->>'booking_name',l.after_data->>'title',l.before_data->>'title',l.after_data->>'display_name',l.before_data->>'display_name') ilike '%'||left(p_search,100)||'%')
 order by l.happened_at desc,l.id desc offset greatest(coalesce(p_offset,0),0) limit 51
$$;
revoke all on function public.list_staff_action_logs(integer,text,text) from public,anon;
grant execute on function public.list_staff_action_logs(integer,text,text) to authenticated;
