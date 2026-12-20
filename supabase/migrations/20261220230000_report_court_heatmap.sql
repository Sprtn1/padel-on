-- Court occupancy heatmap: booked and blocked minutes per court, weekday and
-- timetable hour, grouped by calendar month. Read-only.
-- Aggregation happens in the database, so a whole year is one small response
-- (at most 12 months x 5 courts x 7 weekdays = 420 rows of two 16-slot arrays)
-- instead of every reservation and ledger row.
--
-- Same rules as the Court occupancy panel (lib/court-occupancy.js):
-- * Business day 09:00 to 01:00; after-midnight time belongs to its business day.
-- * Reservations (not cancelled) and timetable-linked court ledger entries
--   (not voided) are combined; overlapping time on one court counts once.
-- * A block only counts as blocked where no booking covers the same minutes.
-- * Rows without a valid time or Padel court cannot be placed and are skipped.
-- Slot 0 = 09:00-10:00 ... slot 15 = 00:00-01:00. Weekday is ISO (1 = Monday).
begin;

create or replace function public.report_court_heatmap(p_start date, p_end date)
returns table(
 month_start date,
 sport text,
 court text,
 weekday smallint,
 booked_minutes integer[],
 blocked_minutes integer[]
)
language plpgsql stable security definer set search_path='' as $$
begin
 -- Same access as the Court occupancy panel; never return partial data.
 if not (public.staff_has_permission('reports_view')
   and public.staff_has_permission('court-timetable_view')
   and public.staff_has_permission('cafeteria-finances_view')) then
  raise exception 'Reports, Court Timetable and Cafeteria Finances view access required.' using errcode='42501';
 end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then
  raise exception 'Choose a period of at most one year.' using errcode='22023';
 end if;

 return query
 with src as (
  select r.business_date as d,coalesce(r.sport,'padel') as sp,r.court_number as cn,
   r.booking_start_time as st,r.booking_end_time as et,(r.booking_type='block') as blk
  from public.padel_court_reservations r
  where r.business_date between p_start and p_end and r.status<>'cancelled'
  union all
  select e.entry_date,
   case e.category when 'padel_courts' then 'padel' when 'pickleball_courts' then 'pickleball' else 'basketball' end,
   e.court_number,e.booking_start_time,e.booking_end_time,false
  from public.cafeteria_finance_entries e
  where e.entry_date between p_start and p_end and e.voided_at is null
   and e.category in ('padel_courts','pickleball_courts','basketball_courts')
 ), clocked as (
  select s.d,s.sp,s.blk,
   case s.sp when 'pickleball' then 'P1' when 'basketball' then 'B1' else s.cn end as ct,
   (extract(hour from s.st)*60+extract(minute from s.st))::int as rs,
   (extract(hour from s.et)*60+extract(minute from s.et))::int as re
  from src s
  where s.st is not null and s.et is not null
 ), shifted as (
  -- Starts up to 01:00 belong to the previous business day's late hours.
  select c.d,c.sp,c.ct,c.blk,c.re,case when c.rs<=60 then c.rs+1440 else c.rs end as a0
  from clocked c
  where c.rs<>c.re and c.sp in ('padel','pickleball','basketball')
   and (c.sp<>'padel' or c.ct in ('C1','C2','C3'))
 ), spans as (
  select x.d,x.sp,x.ct,x.blk,x.a0,
   case when x.re>x.a0 then x.re when x.re+1440>x.a0 then x.re+1440 else x.re+2880 end as b0
  from shifted x
 ), placed as (
  select p.d,p.sp,p.ct,p.blk,greatest(p.a0,540) as a,least(p.b0,1500) as b
  from spans p
  where p.b0-p.a0<=960
 ), seg as (
  select p.d,p.sp,p.ct,p.blk,h.h,greatest(p.a,540+60*h.h) as a,least(p.b,600+60*h.h) as b
  from placed p
  join generate_series(0,15) as h(h) on 540+60*h.h<p.b and 600+60*h.h>p.a
 ), all_union as (
  -- Union length: each interval adds only what extends past earlier intervals.
  select u.d,u.sp,u.ct,u.h,sum(greatest(0,u.b-greatest(u.a,coalesce(u.prev_end,u.a))))::int as m
  from (select s.*,max(s.b) over (partition by s.d,s.sp,s.ct,s.h order by s.a,s.b rows between unbounded preceding and 1 preceding) as prev_end from seg s) u
  group by u.d,u.sp,u.ct,u.h
 ), booked_union as (
  select u.d,u.sp,u.ct,u.h,sum(greatest(0,u.b-greatest(u.a,coalesce(u.prev_end,u.a))))::int as m
  from (select s.*,max(s.b) over (partition by s.d,s.sp,s.ct,s.h order by s.a,s.b rows between unbounded preceding and 1 preceding) as prev_end from seg s where not s.blk) u
  group by u.d,u.sp,u.ct,u.h
 ), cells as (
  select date_trunc('month',a.d)::date as mo,a.sp,a.ct,extract(isodow from a.d)::smallint as wd,a.h,
   sum(coalesce(b.m,0))::int as booked,sum(a.m-coalesce(b.m,0))::int as blocked
  from all_union a
  left join booked_union b on b.d=a.d and b.sp=a.sp and b.ct=a.ct and b.h=a.h
  group by 1,2,3,4,5
 ), keys as (
  select distinct c.mo,c.sp,c.ct,c.wd from cells c
 )
 select k.mo,k.sp,k.ct,k.wd,
  array_agg(coalesce(c.booked,0) order by g.h)::integer[],
  array_agg(coalesce(c.blocked,0) order by g.h)::integer[]
 from keys k
 cross join generate_series(0,15) as g(h)
 left join cells c on c.mo=k.mo and c.sp=k.sp and c.ct=k.ct and c.wd=k.wd and c.h=g.h
 group by k.mo,k.sp,k.ct,k.wd
 order by k.mo,k.sp,k.ct,k.wd;
end;
$$;

revoke all on function public.report_court_heatmap(date,date) from public,anon,authenticated;
grant execute on function public.report_court_heatmap(date,date) to authenticated;

commit;
