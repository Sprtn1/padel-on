create table public.order_catalog_items (
 catalog text not null check (catalog in ('order','reem')),
 id text not null check (id ~ '^custom-[a-z0-9-]{5,64}$'),
 name text not null check (char_length(name) between 1 and 100 and name = btrim(name)),
 name_key text generated always as (lower(regexp_replace(btrim(name), '[[:space:]]+', ' ', 'g'))) stored,
 primary key (catalog,id), unique(catalog,name_key)
);
alter table public.order_catalog_items enable row level security;
revoke all on public.order_catalog_items from public, anon, authenticated;
grant select, insert on public.order_catalog_items to authenticated;
create policy order_catalog_read on public.order_catalog_items for select to authenticated using ((select public.is_staff()));
create policy order_catalog_add on public.order_catalog_items for insert to authenticated with check ((select public.is_staff()));
insert into public.order_catalog_items(catalog,id,name) values
('order','custom-seed-twirl','Twirl'),
('order','custom-seed-cadbury-hot-chocolate','Cadburry Hot Chocolate box (10 sachets per box)'),
('order','custom-seed-paper-cupz-4oz','Paper Cupz 4oz'),
('order','custom-seed-paper-cups-9oz','Paper Cups 9oz'),
('order','custom-seed-najjar-cardamom','Najjar Raqwa Classic with Cardamom'),
('reem','custom-seed-mango-tango','Lipton Iced Tea - Mango Tango'),
('reem','custom-seed-indomie-curry','Indomie Cup - Curry')
on conflict do nothing;
