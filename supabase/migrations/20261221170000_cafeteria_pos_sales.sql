-- Cafeteria barcode selling, part 2: record a scanned sale in one step.
-- Accounting stays exactly as today:
--  * Cash part: kept only in the sale tables. The cash count still produces Goods Sold
--    (closing cash + payments − recorded income), so scanned cash sales are part of it.
--  * Whish part: a normal Whish deposit named "Goods Sold", linked to the sale.
--  * Debt: a normal charge on the person's Cafeteria Debts account.
--  * Family debt: a normal "Family debt" finance entry (counted with payments, as today).
-- Prices come from the product table on the server, never from the device.
-- No realtime signal per sale: other devices see sales when they open or refresh the page.
begin;

create table public.cafeteria_pos_sales (
 id uuid primary key,
 entry_date date not null,
 invoice_no integer not null check (invoice_no between 1 and 100000),
 payment text not null check (payment in ('cash','whish','split','debt','family')),
 total_cents bigint not null check (total_cents between 1 and 100000000),
 cash_cents bigint not null default 0 check (cash_cents>=0),
 whish_cents bigint not null default 0 check (whish_cents>=0),
 debt_cents bigint not null default 0 check (debt_cents>=0),
 family_cents bigint not null default 0 check (family_cents>=0),
 debt_person_id uuid references public.cafeteria_debt_people(id),
 debt_entry_id uuid references public.cafeteria_debt_entries(id),
 family_entry_id uuid references public.cafeteria_finance_entries(id),
 whish_entry_id uuid references public.whish_ledger_entries(id),
 lbp_rate integer not null check (lbp_rate between 1000 and 10000000),
 lbp_round_to integer not null check (lbp_round_to in (1,1000,5000,10000)),
 total_lbp bigint not null check (total_lbp>=0),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 voided_at timestamptz,
 voided_by uuid references auth.users(id),
 void_reason text,
 unique (entry_date,invoice_no),
 constraint cafeteria_pos_sale_parts check (cash_cents+whish_cents+debt_cents+family_cents=total_cents),
 constraint cafeteria_pos_sale_payment_parts check (
  (payment='cash' and cash_cents=total_cents) or
  (payment='whish' and whish_cents=total_cents) or
  (payment='split' and cash_cents>0 and whish_cents>0 and debt_cents=0 and family_cents=0) or
  (payment='debt' and debt_cents=total_cents and debt_person_id is not null) or
  (payment='family' and family_cents=total_cents))
);
create index cafeteria_pos_sales_day on public.cafeteria_pos_sales(entry_date);

create table public.cafeteria_pos_sale_lines (
 sale_id uuid not null references public.cafeteria_pos_sales(id) on delete restrict,
 line_no smallint not null check (line_no between 1 and 100),
 product_id uuid not null references public.cafeteria_products(id),
 product_name text not null check (char_length(product_name) between 1 and 120),
 category text not null,
 unit_price_cents bigint not null check (unit_price_cents between 1 and 10000000),
 quantity integer not null check (quantity between 1 and 999),
 amount_cents bigint not null,
 primary key (sale_id,line_no),
 constraint cafeteria_pos_line_amount check (amount_cents=unit_price_cents*quantity)
);
create index cafeteria_pos_sale_lines_product on public.cafeteria_pos_sale_lines(product_id);

alter table public.cafeteria_pos_sales enable row level security;
alter table public.cafeteria_pos_sale_lines enable row level security;
revoke all on public.cafeteria_pos_sales from public,anon,authenticated;
revoke all on public.cafeteria_pos_sale_lines from public,anon,authenticated;
grant select on public.cafeteria_pos_sales to authenticated;
grant select on public.cafeteria_pos_sale_lines to authenticated;
create policy cafeteria_pos_sales_read on public.cafeteria_pos_sales for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy cafeteria_pos_sale_lines_read on public.cafeteria_pos_sale_lines for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));

-- Closed or approved days cannot get new sales or changes, like every other daily record.
create trigger cafeteria_closed_pos_sales_guard before insert or update or delete on public.cafeteria_pos_sales
 for each row execute function public.cafeteria_guard_closed_day();

-- The Whish deposit of a sale is corrected through the sale, never directly in the Whish tab.
alter table public.whish_ledger_entries add column if not exists source_pos_sale_id uuid
 references public.cafeteria_pos_sales(id) on delete restrict;
create unique index if not exists whish_pos_sale_active_unique on public.whish_ledger_entries(source_pos_sale_id)
 where source_pos_sale_id is not null and voided_at is null;
create function public.whish_protect_pos_sale() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if old.source_pos_sale_id is not null and coalesce(current_setting('padelon.pos_sale_write',true),'')<>'on' then
  raise exception 'This Whish payment belongs to a cafeteria sale. Void the sale instead';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end$$;
revoke all on function public.whish_protect_pos_sale() from public,anon,authenticated;
create trigger whish_pos_sale_protect before update or delete on public.whish_ledger_entries
 for each row execute function public.whish_protect_pos_sale();

-- p_lines: [{"product_id":"…","quantity":2}, …]. p_expected_total_cents is the total the
-- device showed; a different server total (a price changed) is refused so staff never
-- charge an amount they did not see. Retrying the same p_sale_id is safe.
create function public.cafeteria_pos_record_sale(
 p_sale_id uuid,p_entry_date date,p_lines jsonb,p_expected_total_cents bigint,
 p_payment text,p_whish_cents bigint default 0,p_debt_person_id uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_existing public.cafeteria_pos_sales%rowtype; v_settings public.cafeteria_pos_settings%rowtype;
 v_total bigint:=0; v_line record; v_no smallint:=0; v_invoice integer; v_summary text:='';
 v_cash bigint:=0; v_whish bigint:=0; v_debt bigint:=0; v_family bigint:=0;
 v_whish_id uuid; v_debt_id uuid; v_family_id uuid; v_count integer;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_add') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if p_sale_id is null then raise exception 'Missing sale reference'; end if;
 if p_entry_date is null or p_entry_date>(now() at time zone 'Asia/Beirut')::date then
  raise exception 'Choose today or an earlier date';
 end if;
 if p_payment is null or p_payment not in ('cash','whish','split','debt','family') then raise exception 'Choose how the customer paid'; end if;
 if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 100 then
  raise exception 'The basket is empty';
 end if;

 select * into v_existing from public.cafeteria_pos_sales where id=p_sale_id;
 if found then
  if v_existing.created_by=auth.uid() and v_existing.voided_at is null and v_existing.entry_date=p_entry_date
   and v_existing.payment=p_payment and v_existing.total_cents=p_expected_total_cents then
   return jsonb_build_object('sale_id',v_existing.id,'invoice_no',v_existing.invoice_no,'total_cents',v_existing.total_cents,
    'total_lbp',v_existing.total_lbp,'revision',(select catalog_revision from public.cafeteria_pos_settings where id=1),'retried',true);
  end if;
  raise exception 'Sale reference already used';
 end if;

 -- Merge repeated products, read today's prices, and keep the product names on the sale.
 drop table if exists pos_lines;
 create temporary table pos_lines on commit drop as
 select q.product_id,sum(q.quantity)::integer as quantity,min(q.ord) as ord
 from (select (l->>'product_id')::uuid as product_id,(l->>'quantity')::integer as quantity,o as ord
       from jsonb_array_elements(p_lines) with ordinality as t(l,o)) q
 group by q.product_id;
 if exists(select 1 from pos_lines where product_id is null or quantity is null or quantity not between 1 and 999) then
  raise exception 'Each item needs a quantity between 1 and 999';
 end if;
 select count(*) into v_count from pos_lines l join public.cafeteria_products p on p.id=l.product_id and p.archived_at is null;
 if v_count<>(select count(*) from pos_lines) then
  raise exception 'PRICES_CHANGED: an item is no longer for sale. The product list was refreshed' using errcode='P0001';
 end if;
 select coalesce(sum(p.price_cents*l.quantity),0) into v_total from pos_lines l join public.cafeteria_products p on p.id=l.product_id;
 if v_total<1 or v_total>100000000 then raise exception 'Invalid basket total'; end if;
 if p_expected_total_cents is distinct from v_total then
  raise exception 'PRICES_CHANGED: a price changed. Check the new total before taking payment' using errcode='P0001';
 end if;

 if p_payment='cash' then v_cash:=v_total;
 elsif p_payment='whish' then v_whish:=v_total;
 elsif p_payment='split' then
  if p_whish_cents is null or p_whish_cents<1 or p_whish_cents>=v_total then
   raise exception 'For a split, the Whish part must be more than $0 and less than the total';
  end if;
  v_whish:=p_whish_cents; v_cash:=v_total-p_whish_cents;
 elsif p_payment='debt' then
  if p_debt_person_id is null then raise exception 'Choose the account to charge'; end if;
  v_debt:=v_total;
 else v_family:=v_total;
 end if;

 select * into v_settings from public.cafeteria_pos_settings where id=1;
 perform pg_advisory_xact_lock(hashtext('padelon_pos_invoice'),p_entry_date-date '2000-01-01');
 select coalesce(max(invoice_no),0)+1 into v_invoice from public.cafeteria_pos_sales where entry_date=p_entry_date;

 for v_line in select l.quantity,p.* from pos_lines l join public.cafeteria_products p on p.id=l.product_id order by l.ord loop
  v_summary:=v_summary||case when v_summary='' then '' else ', ' end||v_line.quantity||'× '||v_line.name;
 end loop;
 v_summary:='Sale #'||v_invoice||': '||v_summary;

 insert into public.cafeteria_pos_sales(id,entry_date,invoice_no,payment,total_cents,cash_cents,whish_cents,debt_cents,family_cents,
  debt_person_id,lbp_rate,lbp_round_to,total_lbp,created_by)
 values(p_sale_id,p_entry_date,v_invoice,p_payment,v_total,v_cash,v_whish,v_debt,v_family,
  case when p_payment='debt' then p_debt_person_id end,v_settings.lbp_rate,v_settings.lbp_round_to,
  round(round(v_total*v_settings.lbp_rate/100.0)/v_settings.lbp_round_to)*v_settings.lbp_round_to,auth.uid());
 for v_line in select l.quantity,p.* from pos_lines l join public.cafeteria_products p on p.id=l.product_id order by l.ord loop
  v_no:=v_no+1;
  insert into public.cafeteria_pos_sale_lines(sale_id,line_no,product_id,product_name,category,unit_price_cents,quantity,amount_cents)
  values(p_sale_id,v_no,v_line.id,v_line.name,v_line.category,v_line.price_cents,v_line.quantity,v_line.price_cents*v_line.quantity);
 end loop;

 if v_whish>0 then
  v_whish_id:=gen_random_uuid();
  insert into public.whish_ledger_entries(id,entry_date,entry_type,name,amount_cents,created_by,source_pos_sale_id)
  values(v_whish_id,p_entry_date,'deposit','Goods Sold',v_whish,auth.uid(),p_sale_id);
 end if;
 if v_debt>0 then
  v_debt_id:=public.cafeteria_record_entry_with_channel(gen_random_uuid(),p_debt_person_id,'charge',v_debt,p_entry_date,left(v_summary,500),null);
 end if;
 if v_family>0 then
  v_family_id:=public.cafeteria_finance_record_entry(gen_random_uuid(),p_entry_date,'family_debt',left(v_summary,120),v_family,1,0,array[false,false,false,false]);
 end if;
 if v_whish_id is not null or v_debt_id is not null or v_family_id is not null then
  update public.cafeteria_pos_sales set whish_entry_id=v_whish_id,debt_entry_id=v_debt_id,family_entry_id=v_family_id where id=p_sale_id;
 end if;

 return jsonb_build_object('sale_id',p_sale_id,'invoice_no',v_invoice,'total_cents',v_total,
  'total_lbp',(select total_lbp from public.cafeteria_pos_sales where id=p_sale_id),'revision',v_settings.catalog_revision);
end$$;

revoke all on function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid) from public,anon;
grant execute on function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid) to authenticated;

-- Void a sale with a reason (wrong items, customer changed their mind). Nothing is deleted:
-- the sale and its linked Whish deposit, debt charge or family entry are all marked void.
create function public.cafeteria_pos_void_sale(p_sale_id uuid,p_reason text)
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
revoke all on function public.cafeteria_pos_void_sale(uuid,text) from public,anon;
grant execute on function public.cafeteria_pos_void_sale(uuid,text) to authenticated;

commit;
