-- Cafeteria Finances: small read-only summaries so the page no longer downloads
-- the whole Whish history on every day it opens, plus an admin list of past days
-- that still need closing or approval. Both run as the caller (RLS applies), and
-- change no data.

-- Whish wallet balance computed in the database: opening balance, current
-- balance, and balance through the selected day. Same rules as the browser
-- (lib/cafeteria-finances.js whishSummary): non-voided deposits/withdrawals,
-- excluding Cafeteria Debts payments.
create or replace function public.whish_wallet_balances(p_day date)
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 with opening as (
  select coalesce((select opening_balance_cents::bigint from public.whish_wallet_settings limit 1),60) as cents
 ), moves as (
  select w.entry_date,
   case when w.entry_type='deposit' then w.amount_cents::bigint else -w.amount_cents::bigint end as delta
  from public.whish_ledger_entries w
  where w.voided_at is null and w.source_cafeteria_debt_entry_id is null
   and w.entry_type in ('deposit','withdrawal')
 )
 select jsonb_build_object(
  'opening_cents',o.cents,
  'current_cents',o.cents+coalesce((select sum(delta) from moves),0),
  'through_day_cents',o.cents+coalesce((select sum(delta) from moves where entry_date<=p_day),0)
 ) from opening o
$$;
revoke all on function public.whish_wallet_balances(date) from public,anon;
grant execute on function public.whish_wallet_balances(date) to authenticated;

-- Past business days that are not approved yet: submitted (waiting for an
-- admin), reopened, or with activity but never closed. Newest first, capped.
create or replace function public.cafeteria_days_needing_attention()
returns table(day_date date,status text,closing_cash_cents bigint,closed_at timestamptz)
language sql stable security invoker set search_path=public,pg_temp as $$
 with today as (select (now() at time zone 'Asia/Beirut')::date as d),
 active as (
  select e.entry_date as d from public.cafeteria_finance_entries e, today t
   where e.voided_at is null and e.entry_date<t.d
  union select f.day_date from public.cafeteria_finance_days f, today t where f.day_date<t.d
  union select c.day_date from public.cafeteria_day_closings c, today t where c.day_date<t.d
 )
 select a.d,
  case when c.status='closed' then 'submitted' when c.status='reopened' then 'reopened' else 'not_closed' end,
  f.closing_cash_cents::bigint,c.closed_at
 from active a
 left join public.cafeteria_day_closings c on c.day_date=a.d
 left join public.cafeteria_finance_days f on f.day_date=a.d
 where coalesce(c.status,'open')<>'approved'
 order by a.d desc
 limit 200
$$;
revoke all on function public.cafeteria_days_needing_attention() from public,anon;
grant execute on function public.cafeteria_days_needing_attention() to authenticated;
