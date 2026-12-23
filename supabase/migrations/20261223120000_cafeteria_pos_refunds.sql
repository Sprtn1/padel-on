-- Cafeteria sales: refunds. A customer brings back all or part of a scanned sale.
--
-- Void and refund are different things:
--  * Void: the sale was a mistake. It is cancelled on its own day, which must be open.
--  * Refund: the sale was right, and something came back later. The sale and its day are
--    never changed; the refund is its own record on the day the money is given back.
--
-- Where the money comes from:
--  * Cash: kept only here, like cash sales. The drawer has less cash at closing, so the
--    calculated Goods Sold of that day goes down by itself.
--  * Whish: a Whish withdrawal named "Goods Sold refund", linked to the refund.
--  * Debt sales: taken off the person's Cafeteria Debts account. No money changes hands.
--  * Family debt sales took no money: void the sale instead.
-- Amounts come from the prices saved on the sale, never from the device or today's prices.
begin;

create table public.cafeteria_pos_refunds (
 id uuid primary key,
 sale_id uuid not null references public.cafeteria_pos_sales(id) on delete restrict,
 sale_date date not null,
 invoice_no integer not null,
 entry_date date not null,
 method text not null check (method in ('cash','whish','account')),
 total_cents bigint not null check (total_cents between 1 and 100000000),
 total_lbp bigint not null check (total_lbp>=0),
 reason text not null check (char_length(reason) between 3 and 300),
 whish_entry_id uuid references public.whish_ledger_entries(id),
 debt_entry_id uuid references public.cafeteria_debt_entries(id),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 voided_at timestamptz,
 voided_by uuid references auth.users(id),
 void_reason text,
 check (entry_date>=sale_date)
);
create index cafeteria_pos_refunds_sale on public.cafeteria_pos_refunds(sale_id);
create index cafeteria_pos_refunds_day on public.cafeteria_pos_refunds(entry_date);
create index cafeteria_pos_refunds_sale_day on public.cafeteria_pos_refunds(sale_date);

create table public.cafeteria_pos_refund_lines (
 refund_id uuid not null references public.cafeteria_pos_refunds(id) on delete restrict,
 sale_id uuid not null,
 line_no smallint not null,
 product_name text not null,
 quantity integer not null check (quantity between 1 and 999),
 amount_cents bigint not null check (amount_cents>0),
 primary key (refund_id,line_no),
 foreign key (sale_id,line_no) references public.cafeteria_pos_sale_lines(sale_id,line_no) on delete restrict
);
create index cafeteria_pos_refund_lines_sale on public.cafeteria_pos_refund_lines(sale_id,line_no);

alter table public.cafeteria_pos_refunds enable row level security;
alter table public.cafeteria_pos_refund_lines enable row level security;
revoke all on public.cafeteria_pos_refunds from public,anon,authenticated;
revoke all on public.cafeteria_pos_refund_lines from public,anon,authenticated;
grant select on public.cafeteria_pos_refunds to authenticated;
grant select on public.cafeteria_pos_refund_lines to authenticated;
create policy cafeteria_pos_refunds_read on public.cafeteria_pos_refunds for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy cafeteria_pos_refund_lines_read on public.cafeteria_pos_refund_lines for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));

-- The day the money is given back must be open. The day of the sale may be closed.
create trigger cafeteria_closed_pos_refunds_guard before insert or update or delete on public.cafeteria_pos_refunds
 for each row execute function public.cafeteria_guard_closed_day();

alter table public.whish_ledger_entries add column source_pos_refund_id uuid
 references public.cafeteria_pos_refunds(id) on delete restrict;
create unique index whish_pos_refund_active_unique on public.whish_ledger_entries(source_pos_refund_id)
 where source_pos_refund_id is not null and voided_at is null;
-- Lets Cafeteria Debts show a refund as a refund, not as a payment received.
alter table public.cafeteria_debt_entries add column source_pos_refund_id uuid
 references public.cafeteria_pos_refunds(id) on delete restrict;
create index cafeteria_debt_entries_pos_refund on public.cafeteria_debt_entries(source_pos_refund_id)
 where source_pos_refund_id is not null;

create or replace function public.whish_protect_pos_sale() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(current_setting('padelon.pos_sale_write',true),'')<>'on' then
  if old.source_pos_sale_id is not null then
   raise exception 'This Whish payment belongs to a cafeteria sale. Void the sale instead';
  end if;
  if old.source_pos_refund_id is not null then
   raise exception 'This Whish payment belongs to a cafeteria refund. Undo the refund instead';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end$$;
revoke all on function public.whish_protect_pos_sale() from public,anon,authenticated;

-- p_lines: [{"line_no":1,"quantity":2}, …] of the sale. p_expected_total_cents is the amount
-- staff saw. Retrying the same p_refund_id is safe. Items already returned cannot be
-- returned again: the sale row is locked while the quantities are checked.
create function public.cafeteria_pos_record_refund(
 p_refund_id uuid,p_sale_id uuid,p_entry_date date,p_lines jsonb,p_method text,p_expected_total_cents bigint,p_reason text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_sale public.cafeteria_pos_sales%rowtype; v_existing public.cafeteria_pos_refunds%rowtype; v_pct integer;
 v_reason text:=btrim(coalesce(p_reason,'')); v_total bigint; v_lbp bigint; v_prior_cents bigint; v_prior_lbp bigint;
 v_summary text; v_problem text; v_whish_id uuid; v_debt_id uuid;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_delete') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if p_refund_id is null or p_sale_id is null then raise exception 'Missing refund reference'; end if;
 if char_length(v_reason) not between 3 and 300 then raise exception 'Enter a reason (3 to 300 characters)'; end if;
 if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 100 then
  raise exception 'Choose at least one item to refund';
 end if;
 select * into v_sale from public.cafeteria_pos_sales where id=p_sale_id for update;
 if not found then raise exception 'Sale not found'; end if;

 select * into v_existing from public.cafeteria_pos_refunds where id=p_refund_id;
 if found then
  if v_existing.created_by=auth.uid() and v_existing.voided_at is null and v_existing.sale_id=p_sale_id
   and v_existing.entry_date=p_entry_date and v_existing.method=p_method and v_existing.total_cents=p_expected_total_cents then
   return jsonb_build_object('refund_id',v_existing.id,'invoice_no',v_existing.invoice_no,'total_cents',v_existing.total_cents,
    'total_lbp',v_existing.total_lbp,'retried',true);
  end if;
  raise exception 'Refund reference already used';
 end if;

 if v_sale.voided_at is not null then raise exception 'This sale is voided. There is nothing to refund'; end if;
 if v_sale.payment='family' then raise exception 'No money was taken for a Family debt sale. Void the sale instead'; end if;
 if p_method is null or p_method not in ('cash','whish','account') or (v_sale.payment='debt')<>(p_method='account') then
  raise exception 'Choose how the money is given back';
 end if;
 if p_entry_date is null or p_entry_date<v_sale.entry_date or p_entry_date>(now() at time zone 'Asia/Beirut')::date then
  raise exception 'The refund date must be between the sale and today';
 end if;

 drop table if exists pos_refund_lines;
 create temporary table pos_refund_lines on commit drop as
 select (l->>'line_no')::integer as line_no,sum((l->>'quantity')::integer)::integer as quantity
 from jsonb_array_elements(p_lines) l group by 1;
 if exists(select 1 from pos_refund_lines q left join public.cafeteria_pos_sale_lines s on s.sale_id=p_sale_id and s.line_no=q.line_no
   where s.line_no is null or q.quantity is null or q.quantity<1) then
  raise exception 'Choose the items and quantities to refund';
 end if;
 select string_agg(s.product_name,', ' order by s.line_no) into v_problem
 from pos_refund_lines q join public.cafeteria_pos_sale_lines s on s.sale_id=p_sale_id and s.line_no=q.line_no
 where q.quantity>s.quantity-coalesce((select sum(rl.quantity) from public.cafeteria_pos_refund_lines rl
   join public.cafeteria_pos_refunds r on r.id=rl.refund_id where rl.sale_id=p_sale_id and rl.line_no=s.line_no and r.voided_at is null),0);
 if v_problem is not null then
  raise exception 'Already refunded, or more than was sold: %. Refresh and check the sale', v_problem;
 end if;

 select sum(s.unit_price_cents*q.quantity),string_agg(q.quantity||'× '||s.product_name,', ' order by s.line_no)
 into v_total,v_summary
 from pos_refund_lines q join public.cafeteria_pos_sale_lines s on s.sale_id=p_sale_id and s.line_no=q.line_no;
 if p_expected_total_cents is distinct from v_total then raise exception 'The refund amount changed. Refresh and check the sale'; end if;

 -- L.L. shown to staff: the same rounding as the sale, and never more than is left of it.
 select coalesce(sum(total_cents),0),coalesce(sum(total_lbp),0) into v_prior_cents,v_prior_lbp
 from public.cafeteria_pos_refunds where sale_id=p_sale_id and voided_at is null;
 if v_prior_cents+v_total=v_sale.total_cents then v_lbp:=v_sale.total_lbp-v_prior_lbp;
 elsif v_sale.price_list='staff' then
  v_lbp:=round(round(v_total*v_sale.lbp_rate/100.0)/v_sale.lbp_round_to)*v_sale.lbp_round_to;
 else
  select case when v_sale.price_list='regular' then 100 else member_pct end into v_pct from public.cafeteria_pos_settings where id=1;
  select sum(public.cafeteria_pos_unit_lbp(round(s.unit_price_cents*100.0/v_pct)::bigint,v_sale.price_list,v_pct,v_sale.lbp_rate,v_sale.lbp_round_to)*q.quantity)
  into v_lbp from pos_refund_lines q join public.cafeteria_pos_sale_lines s on s.sale_id=p_sale_id and s.line_no=q.line_no;
 end if;
 v_lbp:=greatest(0,least(v_lbp,v_sale.total_lbp-v_prior_lbp));

 insert into public.cafeteria_pos_refunds(id,sale_id,sale_date,invoice_no,entry_date,method,total_cents,total_lbp,reason,created_by)
 values(p_refund_id,p_sale_id,v_sale.entry_date,v_sale.invoice_no,p_entry_date,p_method,v_total,v_lbp,v_reason,auth.uid());
 insert into public.cafeteria_pos_refund_lines(refund_id,sale_id,line_no,product_name,quantity,amount_cents)
 select p_refund_id,p_sale_id,s.line_no,s.product_name,q.quantity,s.unit_price_cents*q.quantity
 from pos_refund_lines q join public.cafeteria_pos_sale_lines s on s.sale_id=p_sale_id and s.line_no=q.line_no;

 if p_method='whish' then
  v_whish_id:=gen_random_uuid();
  insert into public.whish_ledger_entries(id,entry_date,entry_type,name,amount_cents,created_by,source_pos_refund_id)
  values(v_whish_id,p_entry_date,'withdrawal','Goods Sold refund',v_total,auth.uid(),p_refund_id);
 elsif p_method='account' then
  perform 1 from public.cafeteria_debt_people where id=v_sale.debt_person_id and deleted_at is null for update;
  if not found then raise exception 'This Cafeteria Debts account was removed. Ask an administrator'; end if;
  v_debt_id:=gen_random_uuid();
  insert into public.cafeteria_debt_entries(id,person_id,entry_type,amount_cents,entry_date,notes,created_by,source_pos_refund_id)
  values(v_debt_id,v_sale.debt_person_id,'payment',v_total,p_entry_date,
   left('Refund of sale #'||v_sale.invoice_no||' ('||v_sale.entry_date||'): '||v_summary,500),auth.uid(),p_refund_id);
 end if;
 if v_whish_id is not null or v_debt_id is not null then
  update public.cafeteria_pos_refunds set whish_entry_id=v_whish_id,debt_entry_id=v_debt_id where id=p_refund_id;
 end if;
 insert into public.audit_logs(actor,action,entity,entity_id,after_data)
 values(auth.uid(),'CREATE','cafeteria_pos_refunds',p_refund_id::text,jsonb_build_object('invoice_no',v_sale.invoice_no,
  'sale_date',v_sale.entry_date,'date',p_entry_date,'total_cents',v_total,'method',p_method,'items',v_summary,'reason',v_reason));
 return jsonb_build_object('refund_id',p_refund_id,'invoice_no',v_sale.invoice_no,'total_cents',v_total,'total_lbp',v_lbp);
end$$;
revoke all on function public.cafeteria_pos_record_refund(uuid,uuid,date,jsonb,text,bigint,text) from public,anon;
grant execute on function public.cafeteria_pos_record_refund(uuid,uuid,date,jsonb,text,bigint,text) to authenticated;

-- Undo a refund entered by mistake, while its day is still open. Nothing is deleted.
create function public.cafeteria_pos_void_refund(p_refund_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_refund public.cafeteria_pos_refunds%rowtype; v_reason text:=btrim(coalesce(p_reason,'')); v_note text;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_delete') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if p_refund_id is null or char_length(v_reason) not between 3 and 300 then raise exception 'Enter a reason (3 to 300 characters)'; end if;
 -- Same lock order as recording a refund or voiding a sale: the sale first.
 perform 1 from public.cafeteria_pos_sales where id=(select sale_id from public.cafeteria_pos_refunds where id=p_refund_id) for update;
 select * into v_refund from public.cafeteria_pos_refunds where id=p_refund_id for update;
 if not found then raise exception 'Refund not found'; end if;
 if v_refund.voided_at is not null then return jsonb_build_object('refund_id',p_refund_id,'unchanged',true); end if;
 v_note:=left('Refund of sale #'||v_refund.invoice_no||' undone: '||v_reason,300);
 update public.cafeteria_pos_refunds set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=v_reason where id=p_refund_id;
 perform set_config('padelon.pos_sale_write','on',true);
 if v_refund.whish_entry_id is not null then
  update public.whish_ledger_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=v_note
  where id=v_refund.whish_entry_id and voided_at is null;
 end if;
 perform set_config('padelon.pos_sale_write','',true);
 if v_refund.debt_entry_id is not null then
  update public.cafeteria_debt_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=v_note
  where id=v_refund.debt_entry_id and voided_at is null;
 end if;
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
 values(auth.uid(),'VOID','cafeteria_pos_refunds',p_refund_id::text,jsonb_build_object('invoice_no',v_refund.invoice_no,
  'date',v_refund.entry_date,'total_cents',v_refund.total_cents,'method',v_refund.method),jsonb_build_object('reason',v_reason));
 return jsonb_build_object('refund_id',p_refund_id,'invoice_no',v_refund.invoice_no);
end$$;
revoke all on function public.cafeteria_pos_void_refund(uuid,text) from public,anon;
grant execute on function public.cafeteria_pos_void_refund(uuid,text) to authenticated;

-- Same as before, except that a sale with a refund cannot be voided on top of it.
create or replace function public.cafeteria_pos_void_sale(p_sale_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_sale public.cafeteria_pos_sales%rowtype; v_reason text:=btrim(coalesce(p_reason,''));
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_delete') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if p_sale_id is null or char_length(v_reason) not between 3 and 300 then raise exception 'Enter a reason (3 to 300 characters)'; end if;
 select * into v_sale from public.cafeteria_pos_sales where id=p_sale_id for update;
 if not found then raise exception 'Sale not found'; end if;
 if v_sale.voided_at is not null then
  return jsonb_build_object('sale_id',v_sale.id,'invoice_no',v_sale.invoice_no,'unchanged',true);
 end if;
 if exists(select 1 from public.cafeteria_pos_refunds where sale_id=p_sale_id and voided_at is null) then
  raise exception 'This sale has a refund. Undo the refund first';
 end if;
 perform set_config('padelon.pos_sale_write','on',true);
 update public.cafeteria_pos_sales set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=v_reason where id=p_sale_id;
 if v_sale.whish_entry_id is not null then
  update public.whish_ledger_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=left('Sale #'||v_sale.invoice_no||' voided: '||v_reason,300)
  where id=v_sale.whish_entry_id and voided_at is null;
 end if;
 if v_sale.debt_entry_id is not null then
  update public.cafeteria_debt_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=left('Sale #'||v_sale.invoice_no||' voided: '||v_reason,300)
  where id=v_sale.debt_entry_id and voided_at is null;
 end if;
 if v_sale.family_entry_id is not null then
  update public.cafeteria_finance_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=left('Sale #'||v_sale.invoice_no||' voided: '||v_reason,300)
  where id=v_sale.family_entry_id and voided_at is null;
 end if;
 perform set_config('padelon.pos_sale_write','',true);
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
 values(auth.uid(),'VOID','cafeteria_pos_sales',p_sale_id::text,
  jsonb_build_object('invoice_no',v_sale.invoice_no,'date',v_sale.entry_date,'total_cents',v_sale.total_cents,'payment',v_sale.payment),
  jsonb_build_object('reason',v_reason));
 return jsonb_build_object('sale_id',p_sale_id,'invoice_no',v_sale.invoice_no);
end$$;

-- Sales audit: quantities and amounts are after refunds.
create or replace function public.cafeteria_pos_sales_report(p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can view the sales audit'; end if;
 if p_from is null or p_to is null or p_to<p_from then raise exception 'Choose a valid date range'; end if;
 if p_to-p_from>731 then raise exception 'Choose a range of up to 2 years'; end if;
 return (
  with s as (
   select * from public.cafeteria_pos_sales where entry_date between p_from and p_to
  ), live as (select * from s where voided_at is null),
  -- Refunds count on the day the money was given back, also for an older sale.
  back as (
   select r.*,sa.price_list from public.cafeteria_pos_refunds r join public.cafeteria_pos_sales sa on sa.id=r.sale_id
   where r.voided_at is null and r.entry_date between p_from and p_to
  ),
  l as (
   select ln.product_id,ln.quantity,ln.amount_cents,ln.product_name,ln.category,lv.created_at,lv.price_list
   from public.cafeteria_pos_sale_lines ln join live lv on lv.id=ln.sale_id
   union all
   select ln.product_id,-rl.quantity,-rl.amount_cents,ln.product_name,ln.category,b.created_at,b.price_list
   from public.cafeteria_pos_refund_lines rl join back b on b.id=rl.refund_id
   join public.cafeteria_pos_sale_lines ln on ln.sale_id=rl.sale_id and ln.line_no=rl.line_no
  ), per as (
   select l.product_id,
    (array_agg(l.product_name order by l.created_at desc))[1] as name,
    (array_agg(l.category order by l.created_at desc))[1] as category,
    sum(l.quantity)::bigint as quantity,sum(l.amount_cents)::bigint as amount_cents,
    sum(l.quantity) filter (where l.price_list<>'regular')::bigint as discounted_quantity
   from l group by l.product_id
  )
  select jsonb_build_object(
   'from',p_from,'to',p_to,
   'invoices',(select count(*) from live),
   'voided',(select count(*) from s where voided_at is not null),
   'items',(select coalesce(sum(quantity),0) from l),
   'refunds',(select count(*) from back),
   'refunded_cents',(select coalesce(sum(total_cents),0) from back),
   'total_cents',(select coalesce(sum(total_cents),0) from live)-(select coalesce(sum(total_cents),0) from back),
   'by_payment',jsonb_build_object(
     'cash',(select coalesce(sum(cash_cents),0) from live)-(select coalesce(sum(total_cents) filter (where method='cash'),0) from back),'whish',(select coalesce(sum(whish_cents),0) from live)-(select coalesce(sum(total_cents) filter (where method='whish'),0) from back),
     'debt',(select coalesce(sum(debt_cents),0) from live)-(select coalesce(sum(total_cents) filter (where method='account'),0) from back),'family',(select coalesce(sum(family_cents),0) from live)),
   'by_price',coalesce((select jsonb_object_agg(price_list,jsonb_build_object('invoices',n,'total_cents',t))
     from (select price_list,count(*) filter (where c>0) n,sum(c) t from (select price_list,total_cents as c from live
      union all select price_list,-total_cents from back) y group by price_list) x),'{}'::jsonb),
   'products',coalesce((select jsonb_agg(jsonb_build_object('product_id',product_id,'name',name,'category',category,
     'quantity',quantity,'amount_cents',amount_cents,'discounted_quantity',coalesce(discounted_quantity,0))
     order by amount_cents desc,name) from per),'[]'::jsonb))
 );
end$$;

-- Reports: a Whish refund lowers cafeteria Goods Sold, as a cash refund already does through
-- the cash count. Everything else in this function is unchanged.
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
   w.source_court_split_id as split_id,w.source_private_entry_id as private_id,w.source_pos_refund_id as refund_id,
   lower(regexp_replace(btrim(coalesce(w.name,'')),'\s+',' ','g')) as n
  from public.whish_ledger_entries w
  where w.voided_at is null and w.source_cafeteria_debt_entry_id is null
   and w.entry_type in ('deposit','withdrawal') and w.entry_date between p_start and p_end
 ), whc as (
  select wh.d,
   case
    when wh.refund_id is not null then 'cafeteria'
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
    when wh.refund_id is not null then 'goods_sold'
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
   'whish'::text as ch,case when wh.refund_id is not null then -wh.amt else wh.amt end as amt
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


commit;
