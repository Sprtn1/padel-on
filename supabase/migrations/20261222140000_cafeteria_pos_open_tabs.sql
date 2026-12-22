-- Open tabs on the Sell tab: a basket named after a person or a court that stays open
-- (on every staff phone) until it is paid. A tab holds only product ids and quantities;
-- prices are read again when the sale is completed, as for any basket.
-- Completing the sale uses the tab id as the sale id, so the sale closes its own tab in
-- the same transaction (trigger below). Nothing here touches money or past records.
begin;

create table public.cafeteria_pos_open_tabs (
 id uuid primary key,
 name text not null check (char_length(btrim(name)) between 1 and 40),
 lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines)='array' and jsonb_array_length(lines)<=100),
 price_list text not null default 'regular' check (price_list in ('regular','club_a','pro_swim','staff')),
 version integer not null default 1,
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_by uuid,
 updated_at timestamptz not null default now()
);

alter table public.cafeteria_pos_open_tabs enable row level security;
revoke all on public.cafeteria_pos_open_tabs from public,anon,authenticated;
grant select on public.cafeteria_pos_open_tabs to authenticated;
create policy cafeteria_pos_open_tabs_read on public.cafeteria_pos_open_tabs for select to authenticated
 using ((select public.is_staff()) and (select public.staff_has_permission('cafeteria-finances_add')));

-- Save a tab. p_version null creates it; otherwise the save only applies to the version
-- this phone last saw, so two phones never overwrite each other's items silently.
create or replace function public.cafeteria_pos_tab_save(
 p_id uuid,p_name text,p_lines jsonb,p_price_list text default 'regular',p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_row public.cafeteria_pos_open_tabs; v_name text:=btrim(coalesce(p_name,''));
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_add') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 if p_id is null then raise exception 'Missing tab reference'; end if;
 if char_length(v_name) not between 1 and 40 then raise exception 'Give the tab a name (up to 40 letters)'; end if;
 if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)>100 then raise exception 'Too many items on this tab'; end if;
 if exists(select 1 from jsonb_array_elements(p_lines) l
   where jsonb_typeof(l)<>'object' or (l->>'product_id') !~ '^[0-9a-fA-F-]{36}$'
    or (l->>'quantity') !~ '^[0-9]{1,3}$' or (l->>'quantity')::integer not between 1 and 999) then
  raise exception 'Each item needs a quantity between 1 and 999';
 end if;
 if coalesce(p_price_list,'regular') not in ('regular','club_a','pro_swim','staff') then raise exception 'Unknown price list'; end if;
 if exists(select 1 from public.cafeteria_pos_sales where id=p_id) then raise exception 'TAB_CLOSED: This tab was already paid.'; end if;

 if p_version is null then
  if (select count(*) from public.cafeteria_pos_open_tabs)>=60 then raise exception 'Too many open tabs. Close some first.'; end if;
  insert into public.cafeteria_pos_open_tabs(id,name,lines,price_list,created_by,updated_by)
  values(p_id,v_name,p_lines,coalesce(p_price_list,'regular'),auth.uid(),auth.uid())
  on conflict (id) do nothing returning * into v_row;
  if v_row.id is null then raise exception 'TAB_CHANGED: Another phone changed this tab.'; end if;
 else
  update public.cafeteria_pos_open_tabs set name=v_name,lines=p_lines,price_list=coalesce(p_price_list,'regular'),
   version=version+1,updated_by=auth.uid(),updated_at=now()
  where id=p_id and version=p_version returning * into v_row;
  if v_row.id is null then
   if exists(select 1 from public.cafeteria_pos_open_tabs where id=p_id) then raise exception 'TAB_CHANGED: Another phone changed this tab.'; end if;
   raise exception 'TAB_CLOSED: This tab was closed on another phone.';
  end if;
 end if;
 return jsonb_build_object('id',v_row.id,'version',v_row.version,'updated_at',v_row.updated_at);
end $$;

-- Close a tab without a sale (for example an empty tab, or items put back). A tab that
-- still had items is written to the audit log so nothing disappears unseen.
create or replace function public.cafeteria_pos_tab_discard(p_id uuid,p_version integer)
returns void language plpgsql security definer set search_path=public as $$
declare v_row public.cafeteria_pos_open_tabs;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('cafeteria-finances_add') then
  raise exception 'Staff permission denied' using errcode='42501';
 end if;
 delete from public.cafeteria_pos_open_tabs where id=p_id and version=p_version returning * into v_row;
 if v_row.id is null then
  if exists(select 1 from public.cafeteria_pos_open_tabs where id=p_id) then raise exception 'TAB_CHANGED: Another phone changed this tab.'; end if;
  return;
 end if;
 if jsonb_array_length(v_row.lines)>0 then
  insert into public.audit_logs(actor,action,entity,entity_id,before_data,after_data)
  values(auth.uid(),'cafeteria_pos_tab_discard','cafeteria_pos_open_tabs',v_row.id::text,to_jsonb(v_row),null);
 end if;
end $$;

-- A completed sale closes the open tab with the same id, in the same transaction.
create or replace function public.cafeteria_pos_close_paid_tab()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 delete from public.cafeteria_pos_open_tabs where id=new.id;
 return new;
end $$;
create trigger cafeteria_pos_sales_close_tab after insert on public.cafeteria_pos_sales
 for each row execute function public.cafeteria_pos_close_paid_tab();

revoke all on function public.cafeteria_pos_tab_save(uuid,text,jsonb,text,integer) from public,anon;
revoke all on function public.cafeteria_pos_tab_discard(uuid,integer) from public,anon;
revoke all on function public.cafeteria_pos_close_paid_tab() from public,anon,authenticated;
grant execute on function public.cafeteria_pos_tab_save(uuid,text,jsonb,text,integer) to authenticated;
grant execute on function public.cafeteria_pos_tab_discard(uuid,integer) to authenticated;

commit;
