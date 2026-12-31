-- Top 10 days: also return Whish money moved to the cash box, so the page can
-- leave it out of Goods Sold. Read-only report; no data changes. The function is
-- dropped first because Postgres cannot add a returned column in place. Older
-- pages ignore the new column, and the new page works without it.
begin;

drop function if exists public.report_daily_income(date,date);
create function public.report_daily_income(p_start date, p_end date)
returns table(
 day_date date,
 closing_cash_cents bigint,
 cash_expense_cents bigint,
 court_cash_cents bigint,
 shop_cents bigint,
 other_income_cents bigint,
 club_a_cash_cents bigint,
 coaching_cash_cents bigint,
 whish_court_cents bigint,
 whish_coaching_cents bigint,
 whish_shop_cents bigint,
 whish_other_cents bigint,
 whish_club_a_cents bigint,
 whish_to_cash_cents bigint
)
language plpgsql stable security definer set search_path='' as $$
begin
 -- Complete totals need all three underlying views; never return partial totals.
 if not (public.staff_has_permission('reports_view')
   and public.staff_has_permission('cafeteria-finances_view')
   and public.staff_has_permission('private-clients_view')) then
  raise exception 'Reports, Cafeteria Finances and Private Sessions view access required.' using errcode='42501';
 end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then
  raise exception 'Choose a period of at most one year.' using errcode='22023';
 end if;

 return query
 with fin as (
  select e.entry_date as d,
   sum(e.amount_cents) filter (where e.category in ('general_payment','coaches','cafeteria_stock','family_debt','other_expense')) as expense,
   sum(e.amount_cents) filter (where e.category in ('padel_courts','pickleball_courts','basketball_courts')) as court,
   sum(e.amount_cents) filter (where e.category in ('grips','balls','racket_rental','clothes','racket_sold','shoes')) as shop,
   sum(e.amount_cents) filter (where e.category in ('summer_camp','padel_academy','other_income','basketball_academy')) as other,
   sum(e.amount_cents) filter (where e.category in ('pt_gym','gymnastics','classes','gym_membership')) as club_a
  from public.cafeteria_finance_entries e
  where e.voided_at is null and e.entry_date between p_start and p_end
  group by e.entry_date
 ), mov as (
  -- Timetable reservation Cash, dated by the day the money moved.
  select m.entry_date as d,sum(m.cash_delta_cents) as court
  from public.court_payment_cash_movements m
  where m.entry_date between p_start and p_end
  group by m.entry_date
 ), priv as (
  -- Private receipts paid in Cash (Whish receipts are counted from the Whish ledger).
  select p.entry_date as d,
   sum(case when p.entry_type='session' then greatest(coalesce(p.paid_cents,0),0)
            when p.entry_type='deposit' then greatest(coalesce(p.deposit_cents,0),0) else 0 end) as receipts,
   sum(case when p.entry_type='balance_close' then greatest(coalesce(p.session_fee_cents,0),0) else 0 end) as closings
  from public.private_ledger_entries p
  where p.voided_at is null and p.entry_date between p_start and p_end
   and coalesce(p.payment_channel,'cash')<>'whish'
  group by p.entry_date
 ), wh as (
  select w.entry_date as d,
   sum(w.amount_cents) filter (where w.source_court_split_id is not null) as court,
   sum(w.amount_cents) filter (where w.source_court_split_id is null and w.source_private_entry_id is not null) as coaching,
   sum(w.amount_cents) filter (where w.source_court_split_id is null and w.source_private_entry_id is null and w.kind='court') as manual_court,
   sum(w.amount_cents) filter (where w.source_court_split_id is null and w.source_private_entry_id is null and w.kind='shop') as shop,
   sum(w.amount_cents) filter (where w.source_court_split_id is null and w.source_private_entry_id is null and w.kind='club_a') as club_a,
   sum(w.amount_cents) filter (where w.source_court_split_id is null and w.source_private_entry_id is null and w.kind='other') as other
  from (
   select x.entry_date,x.amount_cents,x.source_court_split_id,x.source_private_entry_id,
    case
     when n in ('pt gym','gym','gym membership','gymnastic','gymnastics','class','classes') then 'club_a'
     when n in ('padel court','padel courts','pickleball court','pickleball courts','basketball court','basketball courts') then 'court'
     when n in ('goods sold') then 'shop'
     else 'other' end as kind
   from (
    select l.*,lower(regexp_replace(btrim(l.name),'\s+',' ','g')) as n
    from public.whish_ledger_entries l
    where l.voided_at is null and l.entry_type='deposit'
     and l.source_cafeteria_debt_entry_id is null
     and l.entry_date between p_start and p_end
   ) x
  ) w
  group by w.entry_date
 ), moved as (
  -- Whish money moved to the cash box: in the closing count, but not income.
  -- Same rule as report_period_breakdown.
  select t.entry_date as d,sum(t.amount_cents) as cents
  from public.whish_ledger_entries t
  where t.voided_at is null and t.entry_type='withdrawal'
   and t.source_cafeteria_debt_entry_id is null and t.source_private_entry_id is null
   and lower(btrim(t.name)) like 'transfer%'
   and t.entry_date between p_start and p_end
  group by t.entry_date
 ), counts as (
  select f.day_date as d,f.closing_cash_cents as closing
  from public.cafeteria_finance_days f
  where f.day_date between p_start and p_end
 ), days as (
  select d from fin union select d from mov union select d from priv
  union select d from wh union select d from moved union select d from counts
 )
 select days.d,
  counts.closing::bigint,
  (coalesce(fin.expense,0)+coalesce(priv.closings,0))::bigint,
  (coalesce(fin.court,0)+coalesce(mov.court,0))::bigint,
  coalesce(fin.shop,0)::bigint,
  coalesce(fin.other,0)::bigint,
  coalesce(fin.club_a,0)::bigint,
  coalesce(priv.receipts,0)::bigint,
  coalesce(wh.court,0)::bigint+coalesce(wh.manual_court,0)::bigint,
  coalesce(wh.coaching,0)::bigint,
  coalesce(wh.shop,0)::bigint,
  coalesce(wh.other,0)::bigint,
  coalesce(wh.club_a,0)::bigint,
  coalesce(moved.cents,0)::bigint
 from days
 left join fin on fin.d=days.d
 left join mov on mov.d=days.d
 left join priv on priv.d=days.d
 left join wh on wh.d=days.d
 left join moved on moved.d=days.d
 left join counts on counts.d=days.d
 order by days.d;
end;
$$;

revoke all on function public.report_daily_income(date,date) from public,anon,authenticated;
grant execute on function public.report_daily_income(date,date) to authenticated;

commit;
