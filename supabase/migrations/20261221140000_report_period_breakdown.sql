-- Reports: income vs expenses by business line. Read-only.
-- One small request per period: totals are grouped in the database by
-- business day, line, item and payment channel, so the browser receives a few
-- hundred rows for a month instead of every ledger row.
--
-- Amounts are integer USD cents. Voided rows are excluded. Cafeteria debt
-- payments are excluded (that ledger is separate). Same money rules as the
-- daily cashbook (lib/cafeteria-finances.js cafeTotals):
-- * Court Cash = court ledger entries + dated timetable payment movements,
--   attributed to the booking's real sport (never defaulted to Padel).
-- * Private client receipts = session payments + top-ups; Cash from the
--   private ledger (channel not Whish), Whish from the Whish wallet.
-- * A Cash balance closure is cash paid out (an expense).
-- Lines: padel, pickleball, basketball, club_a, cafeteria, other, expense,
-- transfer, cash_count. Channels: cash, whish.
begin;

create or replace function public.report_period_breakdown(p_start date, p_end date)
returns table(
 day_date date,
 line text,
 item text,
 channel text,
 amount_cents bigint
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
 with split_sport as (
  -- The sport each court payment belongs to, from its booking or ledger entry.
  select s.id,
   case
    when s.source_kind='reservation' then nullif(r.sport,'')
    when s.source_kind='ledger' then case f.category
     when 'padel_courts' then 'padel' when 'pickleball_courts' then 'pickleball'
     when 'basketball_courts' then 'basketball' end
   end as sport
  from public.court_payment_splits s
  left join public.padel_court_reservations r on s.source_kind='reservation' and r.id=s.source_id
  left join public.cafeteria_finance_entries f on s.source_kind='ledger' and f.id=s.source_id
 ), fin as (
  select e.entry_date as d,
   case
    when e.category='padel_courts' then 'padel'
    when e.category='pickleball_courts' then 'pickleball'
    when e.category='basketball_courts' then 'basketball'
    when e.category in ('pt_gym','gym_membership','gymnastics','classes') then 'club_a'
    when e.category in ('grips','balls','racket_rental','clothes','racket_sold','shoes') then 'cafeteria'
    when e.category in ('general_payment','coaches','cafeteria_stock','family_debt','other_expense') then 'expense'
    else 'other' end as ln,
   case
    when e.category in ('padel_courts','pickleball_courts','basketball_courts') then 'court'
    when e.category='gym_membership' then 'pt_gym'
    when e.category='basketball_academy' then 'other_income'
    else e.category end as it,
   'cash'::text as ch,
   e.amount_cents::bigint as amt
  from public.cafeteria_finance_entries e
  where e.voided_at is null and e.entry_date between p_start and p_end
 ), mov as (
  select m.entry_date as d,
   case when ss.sport in ('padel','pickleball','basketball') then ss.sport else 'unverified_court' end as ln,
   'court'::text as it,'cash'::text as ch,m.cash_delta_cents::bigint as amt
  from public.court_payment_cash_movements m
  left join split_sport ss on ss.id=m.split_id
  where m.entry_date between p_start and p_end
 ), priv as (
  select p.entry_date as d,
   case when p.entry_type='balance_close' then 'expense' else 'padel' end as ln,
   case when p.entry_type='balance_close' then 'private_credit_returned' else 'private' end as it,
   'cash'::text as ch,
   (case when p.entry_type='session' then coalesce(p.paid_cents,0)
         when p.entry_type='deposit' then coalesce(p.deposit_cents,0)
         else coalesce(p.session_fee_cents,0) end)::bigint as amt
  from public.private_ledger_entries p
  where p.voided_at is null and p.entry_date between p_start and p_end
   and coalesce(p.payment_channel,'cash')<>'whish'
   and p.entry_type in ('session','deposit','balance_close')
 ), wh as (
  select w.entry_date as d,w.entry_type as typ,w.amount_cents::bigint as amt,
   w.source_court_split_id as split_id,w.source_private_entry_id as private_id,
   lower(regexp_replace(btrim(coalesce(w.name,'')),'\s+',' ','g')) as n
  from public.whish_ledger_entries w
  where w.voided_at is null and w.source_cafeteria_debt_entry_id is null
   and w.entry_type in ('deposit','withdrawal') and w.entry_date between p_start and p_end
 ), whc as (
  select wh.d,
   case
    when wh.typ='withdrawal' and wh.private_id is not null then 'expense'
    when wh.typ='withdrawal' and wh.n like 'transfer%' then 'transfer'
    when wh.typ='withdrawal' then 'expense'
    when wh.split_id is not null then
     case when ss.sport in ('padel','pickleball','basketball') then ss.sport else 'unverified_court' end
    when wh.private_id is not null then 'padel'
    when wh.n in ('padel court','padel courts','ملعب بادل') then 'padel'
    when wh.n in ('pickleball court','pickleball courts') then 'pickleball'
    when wh.n in ('basketball court','basketball courts','ملعب باسكت') then 'basketball'
    when wh.n in ('pt gym','gym','gym membership','gymnastic','gymnastics','class','classes') then 'club_a'
    when wh.n='goods sold' or wh.n ~ '^(balls?|grips?|clothes|ملابس|shoes|racket( rental| sold)?)( |$)' then 'cafeteria'
    else 'other' end as ln,
   case
    when wh.typ='withdrawal' and wh.private_id is not null then 'private_credit_returned'
    when wh.typ='withdrawal' and wh.n like 'transfer%' then 'whish_to_cash_box'
    when wh.typ='withdrawal' then 'whish_payment'
    when wh.split_id is not null then 'court'
    when wh.private_id is not null then 'private'
    when wh.n in ('padel court','padel courts','ملعب بادل','pickleball court','pickleball courts',
     'basketball court','basketball courts','ملعب باسكت') then 'court'
    when wh.n in ('pt gym','gym','gym membership') then 'pt_gym'
    when wh.n in ('gymnastic','gymnastics') then 'gymnastics'
    when wh.n in ('class','classes') then 'classes'
    when wh.n='goods sold' then 'goods_sold'
    when wh.n in ('padel academy','academy padel') then 'padel_academy'
    when wh.n ~ '^(balls?|grips?|clothes|ملابس|shoes|racket( rental| sold)?)( |$)' then 'shop_items'
    else 'other_income' end as it,
   'whish'::text as ch,wh.amt
  from wh left join split_sport ss on ss.id=wh.split_id
 ), counts as (
  select f.day_date as d,'cash_count'::text as ln,'closing_cash'::text as it,'cash'::text as ch,
   f.closing_cash_cents::bigint as amt
  from public.cafeteria_finance_days f
  where f.day_date between p_start and p_end and f.closing_cash_cents is not null
 ), allrows as (
  select * from fin union all select * from mov union all select * from priv
  union all select * from whc union all select * from counts
 )
 select a.d,a.ln,a.it,a.ch,sum(a.amt)::bigint
 from allrows a
 group by a.d,a.ln,a.it,a.ch
 having sum(a.amt)<>0 or a.ln='cash_count'
 order by a.d,a.ln,a.it,a.ch;
end;
$$;

revoke all on function public.report_period_breakdown(date,date) from public,anon,authenticated;
grant execute on function public.report_period_breakdown(date,date) to authenticated;

commit;
