-- Standalone ClubA water-case tracker. No finance or stock ledger writes.
alter table public.staff_profiles drop constraint staff_page_permissions_valid;
alter table public.staff_profiles add constraint staff_page_permissions_valid check (
 jsonb_typeof(page_permissions)='object'
 and (page_permissions - array['court-timetable_view','court-timetable_manage','court-timetable_confirm','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','cluba-usage_view','cluba-usage_add','dashboard_view','activity_view','reports_view','reports_export','settings_view'])='{}'::jsonb
 and not jsonb_path_exists(page_permissions,'$.* ? (@.type() != "boolean")')
 and (role='staff' or page_permissions='{}'::jsonb)
);
create or replace function public.staff_has_permission(p_permission text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_profiles p where p.id=auth.uid() and not p.suspended
 and p_permission=any(array['court-timetable_view','court-timetable_manage','court-timetable_confirm','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','cluba-usage_view','cluba-usage_add','dashboard_view','activity_view','reports_view','reports_export','settings_view'])
 and (p.role='admin' or (coalesce((p.page_permissions->>p_permission)::boolean,true)
 and coalesce((p.page_permissions->>(regexp_replace(p_permission,'_[^_]+$','')||'_view'))::boolean,true))));
$$;

create table public.cluba_usage_entries (
 id uuid primary key default gen_random_uuid(),
 taken_on date not null check (taken_on <= (now() at time zone 'Asia/Beirut')::date),
 large_cases integer not null default 0 check (large_cases between 0 and 10000),
 small_cases integer not null default 0 check (small_cases between 0 and 10000),
 created_at timestamptz not null default now(),
 recorded_by uuid not null default auth.uid(),
 check (large_cases + small_cases > 0)
);
create index cluba_usage_date_idx on public.cluba_usage_entries(taken_on desc,created_at desc);
create table public.cluba_monthly_prices (
 effective_month date primary key check (extract(day from effective_month)=1 and effective_month <= date_trunc('month',now() at time zone 'Asia/Beirut')::date),
 large_cents integer not null check (large_cents between 0 and 100000000),
 small_cents integer not null check (small_cents between 0 and 100000000)
);
alter table public.cluba_usage_entries enable row level security;
alter table public.cluba_monthly_prices enable row level security;
revoke all on public.cluba_usage_entries,public.cluba_monthly_prices from public,anon,authenticated;
grant select,delete on public.cluba_usage_entries to authenticated;
grant insert (taken_on,large_cases,small_cases) on public.cluba_usage_entries to authenticated;
grant select,insert,update on public.cluba_monthly_prices to authenticated;
create policy cluba_usage_read on public.cluba_usage_entries for select to authenticated using ((select public.staff_has_permission('cluba-usage_view')));
create policy cluba_usage_add on public.cluba_usage_entries for insert to authenticated with check ((select public.staff_has_permission('cluba-usage_add')) and recorded_by=(select auth.uid()));
create policy cluba_usage_admin_delete on public.cluba_usage_entries for delete to authenticated using ((select public.is_admin()) and (select public.staff_has_permission('cluba-usage_view')));
create policy cluba_prices_read on public.cluba_monthly_prices for select to authenticated using ((select public.staff_has_permission('cluba-usage_view')));
create policy cluba_prices_admin_add on public.cluba_monthly_prices for insert to authenticated with check ((select public.is_admin()) and (select public.staff_has_permission('cluba-usage_view')));
create policy cluba_prices_admin_update on public.cluba_monthly_prices for update to authenticated using ((select public.is_admin()) and (select public.staff_has_permission('cluba-usage_view'))) with check ((select public.is_admin()) and (select public.staff_has_permission('cluba-usage_view')));
