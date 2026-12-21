-- Cafeteria selling: price options and product cost.
--  * Product cost (optional). The Products page suggests 1.5 x cost as the selling price;
--    the administrator sets the final price.
--  * Checkout price options: Regular, Club A and Pro Swim (a set % of the normal price,
--    80% by default, admin-editable), and Staff (the product's cost).
--  * L.L. totals can also be rounded to the nearest 50,000.
-- Each sale stores its price option, and each line keeps the unit price it was sold at, so
-- past sales never change. No new requests: cost and % travel with the cached catalog.
begin;

alter table public.cafeteria_products add column cost_cents bigint check (cost_cents between 1 and 10000000);
alter table public.cafeteria_pos_settings add column member_pct integer not null default 80 check (member_pct between 1 and 100);
alter table public.cafeteria_pos_settings drop constraint cafeteria_pos_settings_lbp_round_to_check;
alter table public.cafeteria_pos_settings add constraint cafeteria_pos_settings_lbp_round_to_check check (lbp_round_to in (1,1000,5000,10000,50000));
alter table public.cafeteria_pos_sales drop constraint cafeteria_pos_sales_lbp_round_to_check;
alter table public.cafeteria_pos_sales add constraint cafeteria_pos_sales_lbp_round_to_check check (lbp_round_to in (1,1000,5000,10000,50000));
alter table public.cafeteria_pos_sales add column price_list text not null default 'regular' check (price_list in ('regular','club_a','pro_swim','staff'));
-- Settings audit also records a change of the Club A / Pro Swim %.
drop trigger cafeteria_pos_settings_audit on public.cafeteria_pos_settings;
create trigger cafeteria_pos_settings_audit after update on public.cafeteria_pos_settings
 for each row when (old.lbp_rate is distinct from new.lbp_rate or old.lbp_round_to is distinct from new.lbp_round_to or old.member_pct is distinct from new.member_pct)
 execute function public.audit_change();

-- Unit price for a price option. Staff: the cost (null when no cost is set).
create function public.cafeteria_pos_unit_price(p_price bigint,p_cost bigint,p_list text,p_pct integer)
returns bigint language sql immutable set search_path=pg_catalog as $$
 select case p_list when 'regular' then p_price
  when 'club_a' then greatest(1,round(p_price*p_pct/100.0)::bigint)
  when 'pro_swim' then greatest(1,round(p_price*p_pct/100.0)::bigint)
  when 'staff' then p_cost end;
$$;
revoke all on function public.cafeteria_pos_unit_price(bigint,bigint,text,integer) from public,anon;
grant execute on function public.cafeteria_pos_unit_price(bigint,bigint,text,integer) to authenticated;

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
    'archived',p.archived_at is not null,'updated_at',p.updated_at,
    'barcodes',coalesce((select jsonb_agg(b.barcode order by b.created_at,b.barcode)
      from public.cafeteria_product_barcodes b where b.product_id=p.id),'[]'::jsonb))
    order by p.category,p.name)
   from public.cafeteria_products p where v_archived or p.archived_at is null),'[]'::jsonb));
end$$;


drop function public.cafeteria_product_save(uuid,text,text,bigint,boolean,text[],timestamptz);
create function public.cafeteria_product_save(
 p_id uuid,p_name text,p_category text,p_price_cents bigint,p_quick_tap boolean,
 p_barcodes text[],p_expected_updated_at timestamptz default null,p_cost_cents bigint default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.cafeteria_products%rowtype; v_name text:=regexp_replace(btrim(coalesce(p_name,'')),'[[:space:]]+',' ','g');
 v_category text:=regexp_replace(btrim(coalesce(p_category,'')),'[[:space:]]+',' ','g');
 v_codes text[]; v_current text[]; v_code text; v_owner public.cafeteria_products%rowtype; v_revision bigint;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can manage cafeteria products'; end if;
 if p_id is null then raise exception 'Missing product reference'; end if;
 if char_length(v_name) not between 1 and 120 then raise exception 'Product name must be 1 to 120 characters'; end if;
 if char_length(v_category) not between 1 and 60 then raise exception 'Category must be 1 to 60 characters'; end if;
 if p_price_cents is null or p_price_cents not between 1 and 10000000 then raise exception 'Enter a price above $0.00'; end if;
 if p_cost_cents is not null and p_cost_cents not between 1 and 10000000 then raise exception 'Cost must be between $0.01 and $100,000'; end if;
 v_codes:=public.cafeteria_pos_normalize_barcodes(p_barcodes);
 perform pg_advisory_xact_lock(hashtext('padelon_cafeteria_catalog'));
 select * into v_row from public.cafeteria_products where id=p_id for update;
 if found then
  select coalesce(array_agg(barcode order by barcode),'{}') into v_current from public.cafeteria_product_barcodes where product_id=p_id;
  -- Same values already saved (a retried request): nothing to do.
  if v_row.archived_at is null and v_row.name=v_name and v_row.category=v_category and v_row.price_cents=p_price_cents
   and v_row.quick_tap=coalesce(p_quick_tap,false) and v_row.cost_cents is not distinct from p_cost_cents and v_current=(select coalesce(array_agg(x order by x),'{}') from unnest(v_codes) x) then
   return jsonb_build_object('id',v_row.id,'updated_at',v_row.updated_at,'unchanged',true);
  end if;
  if v_row.archived_at is not null then raise exception 'This product is archived. Restore it before editing'; end if;
  if p_expected_updated_at is null or p_expected_updated_at is distinct from v_row.updated_at then
   raise exception 'This product was changed on another device. Refresh and try again';
  end if;
 elsif p_expected_updated_at is not null then
  raise exception 'This product no longer exists. Refresh and try again';
 end if;
 if exists(select 1 from public.cafeteria_products where archived_at is null and id<>p_id
   and name_key=lower(v_name)) then
  raise exception 'Another product is already called "%"', v_name;
 end if;
 foreach v_code in array v_codes loop
  select p.* into v_owner from public.cafeteria_product_barcodes b join public.cafeteria_products p on p.id=b.product_id
   where b.barcode=v_code and b.product_id<>p_id;
  if found and v_owner.archived_at is null then
   raise exception 'Barcode % already belongs to "%"', v_code, v_owner.name;
  end if;
 end loop;
 if v_row.id is null then
  insert into public.cafeteria_products(id,name,category,price_cents,cost_cents,quick_tap,created_by,updated_by)
  values(p_id,v_name,v_category,p_price_cents,p_cost_cents,coalesce(p_quick_tap,false),auth.uid(),auth.uid())
  returning * into v_row;
 else
  update public.cafeteria_products set name=v_name,category=v_category,price_cents=p_price_cents,cost_cents=p_cost_cents,
   quick_tap=coalesce(p_quick_tap,false),updated_at=clock_timestamp(),updated_by=auth.uid()
  where id=p_id returning * into v_row;
 end if;
 -- A barcode left on an archived product moves to this one.
 delete from public.cafeteria_product_barcodes where barcode=any(v_codes) and product_id<>p_id;
 delete from public.cafeteria_product_barcodes where product_id=p_id and not barcode=any(v_codes);
 insert into public.cafeteria_product_barcodes(barcode,product_id,created_by)
 select x,p_id,auth.uid() from unnest(v_codes) x on conflict (barcode) do nothing;
 v_revision:=public.cafeteria_pos_bump_revision();
 return jsonb_build_object('id',v_row.id,'updated_at',v_row.updated_at,'revision',v_revision);
end$$;


drop function public.cafeteria_pos_set_rate(integer,integer);
create function public.cafeteria_pos_set_rate(p_lbp_rate integer,p_lbp_round_to integer,p_member_pct integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.cafeteria_pos_settings%rowtype;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can change the exchange rate'; end if;
 if p_lbp_rate is null or p_lbp_rate not between 1000 and 10000000 then raise exception 'Enter a rate between 1,000 and 10,000,000 L.L.'; end if;
 if p_lbp_round_to is null or p_lbp_round_to not in (1,1000,5000,10000,50000) then raise exception 'Choose a valid L.L. rounding'; end if;
 if p_member_pct is not null and p_member_pct not between 1 and 100 then raise exception 'Club A / Pro Swim price must be 1%% to 100%% of the normal price'; end if;
 update public.cafeteria_pos_settings set lbp_rate=p_lbp_rate,lbp_round_to=p_lbp_round_to,member_pct=coalesce(p_member_pct,member_pct),
  catalog_revision=catalog_revision+1,updated_at=clock_timestamp(),updated_by=auth.uid()
 where id=1 and (lbp_rate<>p_lbp_rate or lbp_round_to<>p_lbp_round_to or member_pct<>coalesce(p_member_pct,member_pct)) returning * into v_row;
 if not found then select * into v_row from public.cafeteria_pos_settings where id=1; end if;
 return jsonb_build_object('lbp_rate',v_row.lbp_rate,'lbp_round_to',v_row.lbp_round_to,'member_pct',v_row.member_pct,'revision',v_row.catalog_revision);
end$$;


drop function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid);
create function public.cafeteria_pos_record_sale(
 p_sale_id uuid,p_entry_date date,p_lines jsonb,p_expected_total_cents bigint,
 p_payment text,p_whish_cents bigint default 0,p_debt_person_id uuid default null,p_price_list text default 'regular'
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_existing public.cafeteria_pos_sales%rowtype; v_settings public.cafeteria_pos_settings%rowtype;
 v_total bigint:=0; v_line record; v_no smallint:=0; v_invoice integer; v_summary text:='';
 v_cash bigint:=0; v_whish bigint:=0; v_debt bigint:=0; v_family bigint:=0;
 v_whish_id uuid; v_debt_id uuid; v_family_id uuid; v_count integer;
 v_list text:=coalesce(p_price_list,'regular'); v_missing text;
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
  round(round(v_total*v_settings.lbp_rate/100.0)/v_settings.lbp_round_to)*v_settings.lbp_round_to,auth.uid(),v_list);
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


revoke all on function public.cafeteria_product_save(uuid,text,text,bigint,boolean,text[],timestamptz,bigint) from public,anon;
revoke all on function public.cafeteria_pos_set_rate(integer,integer,integer) from public,anon;
revoke all on function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid,text) from public,anon;
grant execute on function public.cafeteria_product_save(uuid,text,text,bigint,boolean,text[],timestamptz,bigint) to authenticated;
grant execute on function public.cafeteria_pos_set_rate(integer,integer,integer) to authenticated;
grant execute on function public.cafeteria_pos_record_sale(uuid,date,jsonb,bigint,text,bigint,uuid,text) to authenticated;

-- Devices keep the product list by revision: bump it once so they pick up cost and %.
update public.cafeteria_pos_settings set catalog_revision=catalog_revision+1 where id=1;

commit;
