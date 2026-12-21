-- Cafeteria Products: sales audit for any period (week, month, year or custom dates).
-- One read-only RPC returns a small summary computed on the server: per product
-- quantity and amount, totals by payment and by price option, and the invoice count.
-- Voided sales are left out (their count is reported separately). No raw sale rows
-- are downloaded, so a year costs the same single request as a day.
begin;

create index if not exists cafeteria_pos_sale_lines_sale on public.cafeteria_pos_sale_lines(sale_id);

create function public.cafeteria_pos_sales_report(p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can view the sales audit'; end if;
 if p_from is null or p_to is null or p_to<p_from then raise exception 'Choose a valid date range'; end if;
 if p_to-p_from>731 then raise exception 'Choose a range of up to 2 years'; end if;
 return (
  with s as (
   select * from public.cafeteria_pos_sales where entry_date between p_from and p_to
  ), live as (select * from s where voided_at is null),
  l as (
   select ln.product_id,ln.quantity,ln.amount_cents,ln.product_name,ln.category,lv.created_at,lv.price_list
   from public.cafeteria_pos_sale_lines ln join live lv on lv.id=ln.sale_id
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
   'total_cents',(select coalesce(sum(total_cents),0) from live),
   'by_payment',jsonb_build_object(
     'cash',(select coalesce(sum(cash_cents),0) from live),'whish',(select coalesce(sum(whish_cents),0) from live),
     'debt',(select coalesce(sum(debt_cents),0) from live),'family',(select coalesce(sum(family_cents),0) from live)),
   'by_price',coalesce((select jsonb_object_agg(price_list,jsonb_build_object('invoices',n,'total_cents',t))
     from (select price_list,count(*) n,sum(total_cents) t from live group by price_list) x),'{}'::jsonb),
   'products',coalesce((select jsonb_agg(jsonb_build_object('product_id',product_id,'name',name,'category',category,
     'quantity',quantity,'amount_cents',amount_cents,'discounted_quantity',coalesce(discounted_quantity,0))
     order by amount_cents desc,name) from per),'[]'::jsonb))
 );
end$$;
revoke all on function public.cafeteria_pos_sales_report(date,date) from public,anon;
grant execute on function public.cafeteria_pos_sales_report(date,date) to authenticated;

commit;
