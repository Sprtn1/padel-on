-- Staged SQL: apply as a migration before deploying send-reservation-reminder.
-- No new tables. Serializes claims per reservation and preserves audit history.
create index if not exists audit_logs_whatsapp_reservation_idx on public.audit_logs(entity_id,happened_at desc) where entity='whatsapp_reminder';
create or replace function public.reserve_whatsapp_reminder(p_request_id uuid,p_reservation_id uuid,p_actor uuid,p_actor_name text,p_data jsonb,p_resend boolean)
returns text language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare existing public.audit_logs%rowtype;
begin
 if p_request_id is null or p_reservation_id is null or p_actor is null then return 'invalid'; end if;
 perform pg_advisory_xact_lock(hashtext('whatsapp_reminder'),hashtext(p_reservation_id::text));
 select * into existing from public.audit_logs where id=p_request_id;
 if found then
  if existing.entity='whatsapp_reminder' and existing.entity_id=p_reservation_id::text and existing.actor=p_actor and existing.after_data->>'status'='accepted' then return 'accepted'; end if;
  return 'duplicate';
 end if;
 if exists(select 1 from public.audit_logs where entity='whatsapp_reminder' and entity_id=p_reservation_id::text and after_data->>'status'='pending') then return 'pending'; end if;
 if not coalesce(p_resend,false) and exists(select 1 from public.audit_logs where entity='whatsapp_reminder' and entity_id=p_reservation_id::text and after_data->>'status' in ('accepted','unknown')) then return 'duplicate'; end if;
 insert into public.audit_logs(id,actor,actor_name,action,entity,entity_id,after_data)
 values(p_request_id,p_actor,p_actor_name,'WHATSAPP_REMINDER_PENDING','whatsapp_reminder',p_reservation_id::text,p_data||jsonb_build_object('status','pending'));
 return 'reserved';
end $$;
revoke all on function public.reserve_whatsapp_reminder(uuid,uuid,uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.reserve_whatsapp_reminder(uuid,uuid,uuid,text,jsonb,boolean) to service_role;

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
when 'whatsapp_reminder' then 'Court Timetable'
when 'matchpoint_sync_status' then 'Court Timetable' else 'Club activity' end as area
 from public.audit_logs l cross join bounds z left join public.staff_profiles s on s.id=l.actor
 where public.is_admin() and l.happened_at>=z.lo and l.happened_at<z.hi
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
 when entity='cafeteria_finance_entries' then concat(verb,' ',case cat when 'grips' then 'a grip purchase' when 'balls' then 'a ball purchase' when 'racket_rental' then 'a racket rental' when 'padel_courts' then 'a padel court entry' when 'pickleball_courts' then 'a pickleball court entry' when 'basketball_courts' then 'a basketball court entry' when 'gym_membership' then 'a gym membership' when 'padel_academy' then 'a padel academy payment' when 'cafeteria_stock' then 'a stock expense' when 'other_expense' then 'an expense' when 'other_income' then 'other income' when 'general_payment' then 'a general payment' when 'coaches' then 'a coach payment' else 'a cafeteria transaction' end,case when amt is not null then ' of '||amt end,case when who<>'a record' then ' for '||who end,case when kind='update' then case when (a ? 'amount_cents' and b ? 'amount_cents' and a->'amount_cents' is distinct from b->'amount_cents') then concat(' from ',case when (b->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((b->>'amount_cents')::numeric/100,'FM999999999999990.00') end,' to ',case when (a->>'amount_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((a->>'amount_cents')::numeric/100,'FM999999999999990.00') end) end end)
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
 when entity='whatsapp_reminder' then concat(case d->>'status' when 'accepted' then 'Submitted' when 'failed' then 'Failed to submit' when 'pending' then 'Started submitting' else 'Uncertain submission of' end,' WhatsApp ',case d->>'reminder_type' when 'private' then 'private session reminder' else 'reservation reminder' end,' for ',who)
 else concat(verb,' ',lower(area),' activity',case when who<>'a record' then ' for '||who end)
 end as summary,
 nullif(concat_ws(' · ',
 case when entity='court_payment_splits' then concat_ws(', ',case when d ? 'cash_cents' then 'Cash '||case when (d->>'cash_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'cash_cents')::numeric/100,'FM999999999999990.00') end end,case when d ? 'whish_cents' then 'Whish '||case when (d->>'whish_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'whish_cents')::numeric/100,'FM999999999999990.00') end end,case when d ? 'unpaid_cents' then 'Unpaid '||case when (d->>'unpaid_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'unpaid_cents')::numeric/100,'FM999999999999990.00') end end) end,
 case when entity in ('cafeteria_finance_entries','consignment_items') and d ? 'quantity' then 'Quantity: '||(d->>'quantity') end,
 case when entity='private_ledger_entries' and d ? 'paid_cents' and typ='session' then 'Paid: '||case when (d->>'paid_cents') ~ '^-?[0-9]{1,15}$' then '$'||to_char((d->>'paid_cents')::numeric/100,'FM999999999999990.00') end end,
 case when entity='whatsapp_reminder' then concat('Status: ',d->>'status',case when starts is not null then ' · Time: '||left(starts,5) end) end,
 case when entity='padel_court_reservations' and starts is not null then 'Time: '||left(starts,5)||coalesce(' to '||left(ends,5),'') end,
 case when entity='padel_court_reservations' and (a ? 'racket_rental_quantity' and b ? 'racket_rental_quantity' and a->'racket_rental_quantity' is distinct from b->'racket_rental_quantity') then 'Racket rentals: '||(a->>'racket_rental_quantity') end,
 case when entity='padel_court_reservations' and (a ? 'ball_can_quantity' and b ? 'ball_can_quantity' and a->'ball_can_quantity' is distinct from b->'ball_can_quantity') then 'Ball cans: '||(a->>'ball_can_quantity') end,
 case when entity='private_ledger_entries' and a ? 'coach_id' and b ? 'coach_id' and a->'coach_id' is distinct from b->'coach_id' and coach_name is not null then 'Coach changed to '||coach_name end,
 case when entity='private_clients' and a ? 'name' and b ? 'name' and a->'name' is distinct from b->'name' then concat('Renamed from ',b->>'name',' to ',a->>'name') end,
 case when d->>'payment_channel' in ('cash','whish') then 'Via '||initcap(d->>'payment_channel') end,
 case when kind='remove' then coalesce(nullif(d->>'void_reason',''),nullif(d->>'reason','')) end
 ),'') as detail
 from named n
)
select id,happened_at,actor_name,kind,area,summary,detail from descriptions
where nullif(btrim(p_search),'') is null or concat_ws(' ',actor_name,area,summary,detail) ilike '%'||left(btrim(p_search),100)||'%'
order by happened_at desc,id desc offset greatest(coalesce(p_offset,0),0) limit 51
$function$;
