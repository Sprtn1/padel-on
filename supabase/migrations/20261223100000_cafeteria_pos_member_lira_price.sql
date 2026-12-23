-- Club A and Pro Swim L.L. prices. The rounding step (nearest 50,000) now applies to each
-- product's normal price; the member % is taken from that and the total is not rounded again.
-- Before, 80% of a 100,000 L.L. item ($0.88 = 79,200) was rounded back up to 100,000.
-- Only the L.L. total saved with new sales changes: dollar amounts and past sales do not.
begin;

create function public.cafeteria_pos_unit_lbp(p_price bigint,p_list text,p_pct integer,p_rate integer,p_step integer)
returns bigint language sql immutable set search_path=pg_catalog as $$
 -- A price too small for the step (it would round to 0) keeps its exact L.L. amount.
 select case when p_list in ('club_a','pro_swim') then round(n.lbp*p_pct/100.0)::bigint else n.lbp end
 from (select coalesce(nullif((round(round(p_price*p_rate/100.0)/p_step)*p_step)::bigint,0),round(p_price*p_rate/100.0)::bigint) as lbp) n;
$$;
revoke all on function public.cafeteria_pos_unit_lbp(bigint,text,integer,integer,integer) from public,anon,authenticated;

create or replace function public.cafeteria_pos_record_sale(
 p_sale_id uuid,p_entry_date date,p_lines jsonb,p_expected_total_cents bigint,
 p_payment text,p_whish_cents bigint default 0,p_debt_person_id uuid default null,p_price_list text default 'regular'
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_existing public.cafeteria_pos_sales%rowtype; v_settings public.cafeteria_pos_settings%rowtype;
 v_total bigint:=0; v_line record; v_no smallint:=0; v_invoice integer; v_summary text:='';
 v_cash bigint:=0; v_whish bigint:=0; v_debt bigint:=0; v_family bigint:=0;
 v_whish_id uuid; v_debt_id uuid; v_family_id uuid; v_count integer;
 v_list text:=coalesce(p_price_list,'regular'); v_missing text; v_total_lbp bigint;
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

 -- Staff pay cost: the L.L. total is rounded. Other prices are rounded per product instead.
 if v_list='staff' then
  v_total_lbp:=round(round(v_total*v_settings.lbp_rate/100.0)/v_settings.lbp_round_to)*v_settings.lbp_round_to;
 else
  select sum(public.cafeteria_pos_unit_lbp(p.price_cents,v_list,v_settings.member_pct,v_settings.lbp_rate,v_settings.lbp_round_to)*l.quantity) into v_total_lbp
  from pos_lines l join public.cafeteria_products p on p.id=l.product_id;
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

 perform pg_advisory_xact_lock(hashtext('padelon_pos_invoice'),p_entry_date-date '2000-01-01');
 select coalesce(max(invoice_no),0)+1 into v_invoice from public.cafeteria_pos_sales where entry_date=p_entry_date;

 for v_line in select l.quantity,p.* from pos_lines l join public.cafeteria_products p on p.id=l.product_id order by l.ord loop
  v_summary:=v_summary||case when v_summary='' then '' else ', ' end||v_line.quantity||'× '||v_line.name;
 end loop;
 v_summary:='Sale #'||v_invoice||case v_list when 'club_a' then ' (Club A price)' when 'pro_swim' then ' (Pro Swim price)' when 'staff' then ' (Staff, cost price)' else '' end||': '||v_summary;

 insert into public.cafeteria_pos_sales(id,entry_date,invoice_no,payment,total_cents,cash_cents,whish_cents,debt_cents,family_cents,
  debt_person_id,lbp_rate,lbp_round_to,total_lbp,created_by,price_list)
 values(p_sale_id,p_entry_date,v_invoice,p_payment,v_total,v_cash,v_whish,v_debt,v_family,
  case when p_payment='debt' then p_debt_person_id end,v_settings.lbp_rate,v_settings.lbp_round_to,
  v_total_lbp,auth.uid(),v_list);
 for v_line in select l.quantity,p.*,public.cafeteria_pos_unit_price(p.price_cents,p.cost_cents,v_list,v_settings.member_pct) as unit
  from pos_lines l join public.cafeteria_products p on p.id=l.product_id order by l.ord loop
  v_no:=v_no+1;
  insert into public.cafeteria_pos_sale_lines(sale_id,line_no,product_id,product_name,category,unit_price_cents,quantity,amount_cents)
  values(p_sale_id,v_no,v_line.id,v_line.name,v_line.category,v_line.unit,v_line.quantity,v_line.unit*v_line.quantity);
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

commit;
