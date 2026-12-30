-- Items staff add to Order Counter and Reem's Items List keep the category they were added to.
-- Null = no choice stored: the app sorts the item by its name (all items added before this change).
alter table public.order_catalog_items
 add column category text check (category is null or (char_length(category) between 1 and 60 and category=btrim(category)));

-- Staff who may add to a list may also move an added item to another category. Only this column can change.
grant update(category) on public.order_catalog_items to authenticated;
create policy order_catalog_categorize on public.order_catalog_items for update to authenticated
 using ((select public.is_staff())) with check ((select public.is_staff()));
create policy staff_order_scope_update on public.order_catalog_items as restrictive for update to authenticated
 using ((catalog='order' and (select public.staff_has_permission('order-counter_add'))) or (catalog='reem' and (select public.staff_has_permission('reem-items_add'))))
 with check ((catalog='order' and (select public.staff_has_permission('order-counter_add'))) or (catalog='reem' and (select public.staff_has_permission('reem-items_add'))));
