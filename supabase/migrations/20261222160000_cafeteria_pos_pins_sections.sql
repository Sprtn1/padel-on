-- Sell tab: (1) pinned products, shared by every staff device, shown first in Quick tap;
-- (2) products that belong to another Transactions section (Grips, Balls, Clothes, Racket
-- Sold, Shoes). Selling them records the section's own income (cash) or a Whish deposit
-- named after the section, instead of cafeteria Goods Sold, so they count only once.
-- Past sales and entries are not changed.
begin;

alter table public.cafeteria_products add column if not exists pinned_at timestamptz;
alter table public.cafeteria_products add column if not exists finance_category text
 check (finance_category in ('grips','balls','clothes','racket_sold','shoes'));
alter table public.cafeteria_pos_sales add column if not exists section_cash_cents bigint not null default 0
 check (section_cash_cents>=0 and section_cash_cents<=cash_cents);
alter table public.cafeteria_finance_entries add column if not exists source_pos_sale_id uuid
 references public.cafeteria_pos_sales(id) on delete restrict;
create index if not exists cafeteria_finance_entries_pos_sale on public.cafeteria_finance_entries(source_pos_sale_id) where source_pos_sale_id is not null;

-- One sale may now have a Goods Sold deposit and one deposit per section.
drop index if exists public.whish_pos_sale_active_unique;
create unique index if not exists whish_pos_sale_name_active_unique on public.whish_ledger_entries(source_pos_sale_id,name)
 where source_pos_sale_id is not null and voided_at is null;

-- Section entries made by a sale change only by voiding the sale.
create or replace function public.cafeteria_protect_pos_sale_entry() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if old.source_pos_sale_id is not null and coalesce(current_setting('padelon.pos_sale_write',true),'')<>'on' then
  raise exception 'This entry comes from a scanned sale. Void the sale in Transactions instead';
 end if;
 return case when tg_op='DELETE' then old else new end;
end$$;
revoke all on function public.cafeteria_protect_pos_sale_entry() from public,anon,authenticated;
drop trigger if exists cafeteria_pos_sale_entry_protect on public.cafeteria_finance_entries;
create trigger cafeteria_pos_sale_entry_protect before update or delete on public.cafeteria_finance_entries
 for each row execute function public.cafeteria_protect_pos_sale_entry();

create or replace function public.cafeteria_pos_section_label(p_category text) returns text
language sql immutable set search_path=pg_catalog as $$
 select case p_category when 'grips' then 'Grips' when 'balls' then 'Balls' when 'clothes' then 'Clothes'
  when 'racket_sold' then 'Racket Sold' when 'shoes' then 'Shoes' end;
$$;
revoke all on function public.cafeteria_pos_section_label(text) from public,anon;
grant execute on function public.cafeteria_pos_section_label(text) to authenticated;

-- Any staff member who can sell may pin or unpin a product (Jad, 2026-12-22). Every device
-- picks it up with its next catalog check (the revision changes).
create or replace function public.cafeteria_pos_set_pinned(p_product_id uuid,p_pinned boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.cafeteria_products%rowtype; v_revision bigint;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_add') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 select * into v_row from public.cafeteria_products where id=p_product_id and archived_at is null for update;
 if not found then raise exception 'This product is not for sale'; end if;
 if (v_row.pinned_at is not null)=coalesce(p_pinned,false) then
  return jsonb_build_object('id',v_row.id,'pinned',v_row.pinned_at is not null,'unchanged',true,
   'revision',(select catalog_revision from public.cafeteria_pos_settings where id=1));
 end if;
 update public.cafeteria_products set pinned_at=case when p_pinned then clock_timestamp() end where id=p_product_id;
 v_revision:=public.cafeteria_pos_bump_revision();
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
 values(auth.uid(),case when p_pinned then 'PIN' else 'UNPIN' end,'cafeteria_products',p_product_id::text,null,jsonb_build_object('name',v_row.name));
 return jsonb_build_object('id',p_product_id,'pinned',coalesce(p_pinned,false),'revision',v_revision);
end$$;
revoke all on function public.cafeteria_pos_set_pinned(uuid,boolean) from public,anon;
grant execute on function public.cafeteria_pos_set_pinned(uuid,boolean) to authenticated;

-- Administrators choose which Transactions section a product's sales go to.
create or replace function public.cafeteria_product_set_section(p_product_id uuid,p_section text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.cafeteria_products%rowtype; v_section text:=nullif(btrim(coalesce(p_section,'')),''); v_revision bigint; v_old text;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can manage cafeteria products'; end if;
 if v_section is not null and v_section not in ('grips','balls','clothes','racket_sold','shoes') then raise exception 'Choose a valid section'; end if;
 select * into v_row from public.cafeteria_products where id=p_product_id for update;
 if not found then raise exception 'This product no longer exists. Refresh and try again'; end if;
 if v_row.finance_category is not distinct from v_section then
  return jsonb_build_object('id',p_product_id,'section',v_section,'unchanged',true);
 end if;
 v_old:=v_row.finance_category;
 update public.cafeteria_products set finance_category=v_section,updated_at=clock_timestamp(),updated_by=auth.uid() where id=p_product_id returning * into v_row;
 v_revision:=public.cafeteria_pos_bump_revision();
 insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
 values(auth.uid(),'UPDATE','cafeteria_products',p_product_id::text,jsonb_build_object('finance_category',v_old),jsonb_build_object('finance_category',v_section));
 return jsonb_build_object('id',p_product_id,'section',v_section,'updated_at',v_row.updated_at,'revision',v_revision);
end$$;
revoke all on function public.cafeteria_product_set_section(uuid,text) from public,anon;
grant execute on function public.cafeteria_product_set_section(uuid,text) to authenticated;

create or replace function public.cafeteria_pos_catalog(p_known_revision bigint default null,p_include_archived boolean default false)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare v_settings public.cafeteria_pos_settings%rowtype; v_archived boolean:=coalesce(p_include_archived,false);
begin
 if auth.uid() is null or not public.staff_has_permission('cafeteria-finances_view') then
  raise exception 'Cafeteria Finances access required';
 end if;
 if v_archived and not public.is_admin() then raise exception 'Only administrators can view archived products'; end if;
 select * into v_settings from public.cafeteria_pos_settings where id=1;
 if not found then raise exception 'Cafeteria selling settings are missing'; end if;
 if p_known_revision is not null and p_known_revision=v_settings.catalog_revision then
  return jsonb_build_object('revision',v_settings.catalog_revision,'unchanged',true);
 end if;
 return jsonb_build_object(
  'revision',v_settings.catalog_revision,'lbp_rate',v_settings.lbp_rate,'lbp_round_to',v_settings.lbp_round_to,'member_pct',v_settings.member_pct,
  'products',coalesce((select jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'category',p.category,'price_cents',p.price_cents,'cost_cents',p.cost_cents,'quick_tap',p.quick_tap,
    'archived',p.archived_at is not null,'updated_at',p.updated_at,'pinned',p.pinned_at is not null,'section',p.finance_category,
    'barcodes',coalesce((select jsonb_agg(b.barcode order by b.created_at,b.barcode)
      from public.cafeteria_product_barcodes b where b.product_id=p.id),'[]'::jsonb))
    order by p.category,p.name)
   from public.cafeteria_products p where v_archived or p.archived_at is null),'[]'::jsonb));
end$$;



create or replace function public.cafeteria_pos_record_sale(
 p_sale_id uuid,p_entry_date date,p_lines jsonb,p_expected_total_cents bigint,
 p_payment text,p_whish_cents bigint default 0,p_debt_person_id uuid default null,p_price_list text default 'regular'
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_existing public.cafeteria_pos_sales%rowtype; v_settings public.cafeteria_pos_settings%rowtype;
 v_total bigint:=0; v_line record; v_no smallint:=0; v_invoice integer; v_summary text:='';
 v_cash bigint:=0; v_whish bigint:=0; v_debt bigint:=0; v_family bigint:=0;
 v_whish_id uuid; v_debt_id uuid; v_family_id uuid; v_count integer;
 v_list text:=coalesce(p_price_list,'regular'); v_missing text;
 v_section bigint:=0; v_section_cash bigint:=0; v_section_whish bigint:=0; v_goods_whish bigint; v_entry uuid; v_sec record;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_add') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if p_sale_id is null then raise exception 'Missing sale reference'; end if;
 if p_entry_date is null or p_entry_date>(now() at time zone 'Asia/Beirut')::date then
  raise exception 'Choose today or an earlier date';
 end if;
 if p_payment is null or p_payment not in ('cash','whish','split','debt','family') then raise exception 'Choose how the customer paid'; end if;
 if v_list not in ('regular','club_a','pro_swim','staff') then raise exception 'Choose a valid price'; end if;
 if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 100 then
  raise exception 'The basket is empty';
 end if;

 select * into v_existing from public.cafeteria_pos_sales where id=p_sale_id;
 if found then
  if v_existing.created_by=auth.uid() and v_existing.voided_at is null and v_existing.entry_date=p_entry_date
   and v_existing.payment=p_payment and v_existing.total_cents=p_expected_total_cents and v_existing.price_list=v_list then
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
 select * into v_settings from public.cafeteria_pos_settings where id=1;
 -- Staff pay the cost price: every item needs one.
 if v_list='staff' then
  select string_agg(p.name,', ' order by p.name) into v_missing from pos_lines l join public.cafeteria_products p on p.id=l.product_id where p.cost_cents is null;
  if v_missing is not null then
   raise exception 'PRICES_CHANGED: no cost price for %. Ask an administrator to add it in Cafeteria Products', v_missing using errcode='P0001';
  end if;
 end if;
 select coalesce(sum(public.cafeteria_pos_unit_price(p.price_cents,p.cost_cents,v_list,v_settings.member_pct)*l.quantity),0) into v_total
 from pos_lines l join public.cafeteria_products p on p.id=l.product_id;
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

 -- Grips, balls, clothes, rackets and shoes go to their own Transactions sections, not
 -- cafeteria Goods Sold: cash as an income entry, Whish as a deposit named after the section.
 select coalesce(sum(public.cafeteria_pos_unit_price(p.price_cents,p.cost_cents,v_list,v_settings.member_pct)*l.quantity),0) into v_section
 from pos_lines l join public.cafeteria_products p on p.id=l.product_id where p.finance_category is not null;
 if v_section>0 then
  if p_payment='cash' then v_section_cash:=v_section;
  elsif p_payment='whish' then v_section_whish:=v_section;
  elsif p_payment='split' then
   if v_cash>=v_section then v_section_cash:=v_section;
   elsif v_whish>=v_section then v_section_whish:=v_section;
   else raise exception 'In a cash + Whish split, the cash part or the Whish part must cover the grips, balls and similar items. Sell them as a separate sale.';
   end if;
  end if;
 end if;

 perform pg_advisory_xact_lock(hashtext('padelon_pos_invoice'),p_entry_date-date '2000-01-01');
 select coalesce(max(invoice_no),0)+1 into v_invoice from public.cafeteria_pos_sales where entry_date=p_entry_date;

 for v_line in select l.quantity,p.* from pos_lines l join public.cafeteria_products p on p.id=l.product_id order by l.ord loop
  v_summary:=v_summary||case when v_summary='' then '' else ', ' end||v_line.quantity||'× '||v_line.name;
 end loop;
 v_summary:='Sale #'||v_invoice||case v_list when 'club_a' then ' (Club A price)' when 'pro_swim' then ' (Pro Swim price)' when 'staff' then ' (Staff, cost price)' else '' end||': '||v_summary;

 insert into public.cafeteria_pos_sales(id,entry_date,invoice_no,payment,total_cents,cash_cents,whish_cents,debt_cents,family_cents,
  debt_person_id,lbp_rate,lbp_round_to,total_lbp,created_by,price_list,section_cash_cents)
 values(p_sale_id,p_entry_date,v_invoice,p_payment,v_total,v_cash,v_whish,v_debt,v_family,
  case when p_payment='debt' then p_debt_person_id end,v_settings.lbp_rate,v_settings.lbp_round_to,
  round(round(v_total*v_settings.lbp_rate/100.0)/v_settings.lbp_round_to)*v_settings.lbp_round_to,auth.uid(),v_list,v_section_cash);
 for v_line in select l.quantity,p.*,public.cafeteria_pos_unit_price(p.price_cents,p.cost_cents,v_list,v_settings.member_pct) as unit
  from pos_lines l join public.cafeteria_products p on p.id=l.product_id order by l.ord loop
  v_no:=v_no+1;
  insert into public.cafeteria_pos_sale_lines(sale_id,line_no,product_id,product_name,category,unit_price_cents,quantity,amount_cents)
  values(p_sale_id,v_no,v_line.id,v_line.name,v_line.category,v_line.unit,v_line.quantity,v_line.unit*v_line.quantity);
 end loop;

 v_goods_whish:=v_whish-v_section_whish;
 if v_goods_whish>0 then
  v_whish_id:=gen_random_uuid();
  insert into public.whish_ledger_entries(id,entry_date,entry_type,name,amount_cents,created_by,source_pos_sale_id)
  values(v_whish_id,p_entry_date,'deposit','Goods Sold',v_goods_whish,auth.uid(),p_sale_id);
 end if;
 if v_section_whish>0 then
  for v_sec in select p.finance_category as cat,sum(public.cafeteria_pos_unit_price(p.price_cents,p.cost_cents,v_list,v_settings.member_pct)*l.quantity) as amount
   from pos_lines l join public.cafeteria_products p on p.id=l.product_id where p.finance_category is not null group by p.finance_category order by p.finance_category loop
   insert into public.whish_ledger_entries(id,entry_date,entry_type,name,amount_cents,created_by,source_pos_sale_id)
   values(gen_random_uuid(),p_entry_date,'deposit',public.cafeteria_pos_section_label(v_sec.cat),v_sec.amount,auth.uid(),p_sale_id);
  end loop;
 end if;
 if v_section_cash>0 then
  for v_line in select l.quantity,p.*,public.cafeteria_pos_unit_price(p.price_cents,p.cost_cents,v_list,v_settings.member_pct) as unit
   from pos_lines l join public.cafeteria_products p on p.id=l.product_id where p.finance_category is not null order by l.ord loop
   if v_line.finance_category in ('grips','balls') then
    v_entry:=public.cafeteria_finance_record_entry(gen_random_uuid(),p_entry_date,v_line.finance_category,left('Sale #'||v_invoice||': '||v_line.name,120),
     v_line.unit*v_line.quantity,v_line.quantity,v_line.unit,array[false,false,false,false]);
   else
    v_entry:=public.cafeteria_finance_record_entry(gen_random_uuid(),p_entry_date,v_line.finance_category,left('Sale #'||v_invoice||': '||v_line.quantity||'× '||v_line.name,120),
     v_line.unit*v_line.quantity,1,0,array[false,false,false,false]);
   end if;
   update public.cafeteria_finance_entries set source_pos_sale_id=p_sale_id where id=v_entry;
  end loop;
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
  'total_lbp',(select total_lbp from public.cafeteria_pos_sales where id=p_sale_id),'revision',v_settings.catalog_revision,'section_cash_cents',v_section_cash);
end$$;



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
 perform set_config('padelon.pos_sale_write','on',true);
 update public.cafeteria_pos_sales set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=v_reason where id=p_sale_id;
 -- Every Whish deposit and section income entry this sale created (Goods Sold, Grips, ...).
 update public.whish_ledger_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=left('Sale #'||v_sale.invoice_no||' voided: '||v_reason,300)
 where (id=v_sale.whish_entry_id or source_pos_sale_id=p_sale_id) and voided_at is null;
 update public.cafeteria_finance_entries set voided_at=clock_timestamp(),voided_by=auth.uid(),void_reason=left('Sale #'||v_sale.invoice_no||' voided: '||v_reason,300)
 where source_pos_sale_id=p_sale_id and voided_at is null;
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

revoke all on function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid,text) from public,anon;
grant execute on function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid,text) to authenticated;
revoke all on function public.cafeteria_pos_void_sale(uuid,text) from public,anon;
grant execute on function public.cafeteria_pos_void_sale(uuid,text) to authenticated;

select public.cafeteria_pos_bump_revision();
commit;
