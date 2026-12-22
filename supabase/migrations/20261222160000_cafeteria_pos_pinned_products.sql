-- Sell tab: pinned products, shared by every staff device and shown first in Quick tap
-- (Jad, 2026-12-22). Nothing about money or past records changes.
begin;

alter table public.cafeteria_products add column if not exists pinned_at timestamptz;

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
    'archived',p.archived_at is not null,'updated_at',p.updated_at,'pinned',p.pinned_at is not null,
    'barcodes',coalesce((select jsonb_agg(b.barcode order by b.created_at,b.barcode)
      from public.cafeteria_product_barcodes b where b.product_id=p.id),'[]'::jsonb))
    order by p.category,p.name)
   from public.cafeteria_products p where v_archived or p.archived_at is null),'[]'::jsonb));
end$$;

select public.cafeteria_pos_bump_revision();
commit;
