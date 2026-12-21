-- Cafeteria barcode selling, part 1: product catalog, barcodes and the L.L. exchange rate.
-- No sales are recorded here and no existing cash, Whish or debt record is touched.
-- Reads: one small catalog RPC that answers "unchanged" when the device copy is current.
-- Writes: admin-only RPCs. Only the settings row signals other devices (one event per save).
begin;

create table public.cafeteria_products (
 id uuid primary key,
 name text not null check (char_length(name) between 1 and 120 and name=btrim(name)),
 name_key text generated always as (lower(regexp_replace(name,'[[:space:]]+',' ','g'))) stored,
 category text not null check (char_length(category) between 1 and 60 and category=btrim(category)),
 price_cents bigint not null check (price_cents between 1 and 10000000),
 quick_tap boolean not null default false,
 created_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),
 updated_by uuid not null references auth.users(id),
 archived_at timestamptz,
 archived_by uuid references auth.users(id)
);
-- Two active products cannot share a name; archived ones keep their history.
create unique index cafeteria_products_active_name on public.cafeteria_products(name_key) where archived_at is null;

-- One product can have several barcodes (single item, box, new packaging).
create table public.cafeteria_product_barcodes (
 barcode text primary key check (barcode ~ '^[0-9A-Za-z._/+-]{3,64}$'),
 product_id uuid not null references public.cafeteria_products(id) on delete restrict,
 created_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id)
);
create index cafeteria_product_barcodes_product on public.cafeteria_product_barcodes(product_id);

-- Single settings row. catalog_revision rises on every product or rate change so devices
-- can keep their copy and only download the catalog again when it actually changed.
create table public.cafeteria_pos_settings (
 id smallint primary key default 1 check (id=1),
 lbp_rate integer not null default 90000 check (lbp_rate between 1000 and 10000000),
 lbp_round_to integer not null default 5000 check (lbp_round_to in (1,1000,5000,10000)),
 catalog_revision bigint not null default 1 check (catalog_revision>0),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
insert into public.cafeteria_pos_settings(id) values (1);

alter table public.cafeteria_products enable row level security;
alter table public.cafeteria_product_barcodes enable row level security;
alter table public.cafeteria_pos_settings enable row level security;
revoke all on public.cafeteria_products from public,anon,authenticated;
revoke all on public.cafeteria_product_barcodes from public,anon,authenticated;
revoke all on public.cafeteria_pos_settings from public,anon,authenticated;
grant select on public.cafeteria_products to authenticated;
grant select on public.cafeteria_product_barcodes to authenticated;
grant select on public.cafeteria_pos_settings to authenticated;
-- Staff who can open Cafeteria Finances can read prices (needed to sell). Writes go through RPCs.
create policy cafeteria_products_read on public.cafeteria_products for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy cafeteria_product_barcodes_read on public.cafeteria_product_barcodes for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy cafeteria_pos_settings_read on public.cafeteria_pos_settings for select to authenticated
 using ((select public.staff_has_permission('cafeteria-finances_view')));

-- Price and name history in Logs. Revision-only bumps of the settings row are not logged.
create trigger cafeteria_product_audit after insert or update on public.cafeteria_products
 for each row execute function public.audit_change();
create trigger cafeteria_pos_settings_audit after update on public.cafeteria_pos_settings
 for each row when (old.lbp_rate is distinct from new.lbp_rate or old.lbp_round_to is distinct from new.lbp_round_to)
 execute function public.audit_change();
-- One realtime signal per save, from the settings row only.
create trigger padelon_staff_sync after insert or update or delete or truncate on public.cafeteria_pos_settings
 for each statement execute function padelon_internal.notify_staff_data_change();

create function public.cafeteria_pos_normalize_barcodes(p_barcodes text[])
returns text[] language plpgsql immutable set search_path=pg_catalog as $$
declare v text; v_out text[]:='{}';
begin
 foreach v in array coalesce(p_barcodes,'{}'::text[]) loop
  v:=btrim(coalesce(v,''));
  if v='' then continue; end if;
  if v !~ '^[0-9A-Za-z._/+-]{3,64}$' then raise exception 'Barcode "%" is not valid', left(v,64); end if;
  if not v=any(v_out) then v_out:=v_out||v; end if;
 end loop;
 if cardinality(v_out)>20 then raise exception 'A product can have at most 20 barcodes'; end if;
 return v_out;
end$$;
revoke all on function public.cafeteria_pos_normalize_barcodes(text[]) from public,anon,authenticated;

-- Catalog for the Products page and (next) the Sell tab. Pass the revision the device
-- already has: the answer is then {revision, unchanged:true}, a few bytes.
create function public.cafeteria_pos_catalog(p_known_revision bigint default null,p_include_archived boolean default false)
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
  'revision',v_settings.catalog_revision,'lbp_rate',v_settings.lbp_rate,'lbp_round_to',v_settings.lbp_round_to,
  'products',coalesce((select jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'category',p.category,'price_cents',p.price_cents,'quick_tap',p.quick_tap,
    'archived',p.archived_at is not null,'updated_at',p.updated_at,
    'barcodes',coalesce((select jsonb_agg(b.barcode order by b.created_at,b.barcode)
      from public.cafeteria_product_barcodes b where b.product_id=p.id),'[]'::jsonb))
    order by p.category,p.name)
   from public.cafeteria_products p where v_archived or p.archived_at is null),'[]'::jsonb));
end$$;

create function public.cafeteria_pos_bump_revision() returns bigint
language sql volatile security definer set search_path=pg_catalog,public as $$
 update public.cafeteria_pos_settings set catalog_revision=catalog_revision+1 where id=1 returning catalog_revision;
$$;
revoke all on function public.cafeteria_pos_bump_revision() from public,anon,authenticated;

-- Create or edit a product and its full barcode list in one step.
-- p_expected_updated_at: null for a new product, the loaded updated_at for an edit, so a
-- stale screen cannot silently overwrite someone else's price change. Retries are safe.
create function public.cafeteria_product_save(
 p_id uuid,p_name text,p_category text,p_price_cents bigint,p_quick_tap boolean,
 p_barcodes text[],p_expected_updated_at timestamptz default null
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
 v_codes:=public.cafeteria_pos_normalize_barcodes(p_barcodes);
 perform pg_advisory_xact_lock(hashtext('padelon_cafeteria_catalog'));
 select * into v_row from public.cafeteria_products where id=p_id for update;
 if found then
  select coalesce(array_agg(barcode order by barcode),'{}') into v_current from public.cafeteria_product_barcodes where product_id=p_id;
  -- Same values already saved (a retried request): nothing to do.
  if v_row.archived_at is null and v_row.name=v_name and v_row.category=v_category and v_row.price_cents=p_price_cents
   and v_row.quick_tap=coalesce(p_quick_tap,false) and v_current=(select coalesce(array_agg(x order by x),'{}') from unnest(v_codes) x) then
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
  insert into public.cafeteria_products(id,name,category,price_cents,quick_tap,created_by,updated_by)
  values(p_id,v_name,v_category,p_price_cents,coalesce(p_quick_tap,false),auth.uid(),auth.uid())
  returning * into v_row;
 else
  update public.cafeteria_products set name=v_name,category=v_category,price_cents=p_price_cents,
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

-- Archive hides a product from selling; past sales keep pointing to it. Restore brings it back.
create function public.cafeteria_product_set_archived(p_id uuid,p_archived boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.cafeteria_products%rowtype; v_revision bigint;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can manage cafeteria products'; end if;
 if p_id is null or p_archived is null then raise exception 'Missing product reference'; end if;
 perform pg_advisory_xact_lock(hashtext('padelon_cafeteria_catalog'));
 select * into v_row from public.cafeteria_products where id=p_id for update;
 if not found then raise exception 'Product not found'; end if;
 if (v_row.archived_at is not null)=p_archived then
  return jsonb_build_object('id',v_row.id,'updated_at',v_row.updated_at,'unchanged',true);
 end if;
 if not p_archived and exists(select 1 from public.cafeteria_products where archived_at is null and id<>p_id and name_key=v_row.name_key) then
  raise exception 'Another active product is already called "%"', v_row.name;
 end if;
 update public.cafeteria_products set
  archived_at=case when p_archived then clock_timestamp() end,
  archived_by=case when p_archived then auth.uid() end,
  updated_at=clock_timestamp(),updated_by=auth.uid()
 where id=p_id returning * into v_row;
 v_revision:=public.cafeteria_pos_bump_revision();
 return jsonb_build_object('id',v_row.id,'updated_at',v_row.updated_at,'revision',v_revision);
end$$;

create function public.cafeteria_pos_set_rate(p_lbp_rate integer,p_lbp_round_to integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.cafeteria_pos_settings%rowtype;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can change the exchange rate'; end if;
 if p_lbp_rate is null or p_lbp_rate not between 1000 and 10000000 then raise exception 'Enter a rate between 1,000 and 10,000,000 L.L.'; end if;
 if p_lbp_round_to is null or p_lbp_round_to not in (1,1000,5000,10000) then raise exception 'Choose a valid L.L. rounding'; end if;
 update public.cafeteria_pos_settings set lbp_rate=p_lbp_rate,lbp_round_to=p_lbp_round_to,
  catalog_revision=catalog_revision+1,updated_at=clock_timestamp(),updated_by=auth.uid()
 where id=1 and (lbp_rate<>p_lbp_rate or lbp_round_to<>p_lbp_round_to) returning * into v_row;
 if not found then select * into v_row from public.cafeteria_pos_settings where id=1; end if;
 return jsonb_build_object('lbp_rate',v_row.lbp_rate,'lbp_round_to',v_row.lbp_round_to,'revision',v_row.catalog_revision);
end$$;

revoke all on function public.cafeteria_pos_catalog(bigint,boolean) from public,anon;
revoke all on function public.cafeteria_product_save(uuid,text,text,bigint,boolean,text[],timestamptz) from public,anon;
revoke all on function public.cafeteria_product_set_archived(uuid,boolean) from public,anon;
revoke all on function public.cafeteria_pos_set_rate(integer,integer) from public,anon;
grant execute on function public.cafeteria_pos_catalog(bigint,boolean) to authenticated;
grant execute on function public.cafeteria_product_save(uuid,text,text,bigint,boolean,text[],timestamptz) to authenticated;
grant execute on function public.cafeteria_product_set_archived(uuid,boolean) to authenticated;
grant execute on function public.cafeteria_pos_set_rate(integer,integer) to authenticated;

commit;
