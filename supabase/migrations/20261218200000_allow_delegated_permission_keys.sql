begin;
-- Preserve the existing permission shape and role rules while allowing the two delegated grants.
alter table public.staff_profiles drop constraint staff_page_permissions_valid;
alter table public.staff_profiles add constraint staff_page_permissions_valid check (
 jsonb_typeof(page_permissions) = 'object'
 and (page_permissions - array['court-timetable_view','court-timetable_manage','court-timetable_confirm','reminders_view','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','private-clients_freeze','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','cluba-usage_view','cluba-usage_add','dashboard_view','activity_view','reports_view','reports_export','settings_view']::text[]) = '{}'::jsonb
 and not jsonb_path_exists(page_permissions, '$.*?(@.type() != "boolean")')
 and (role = 'staff' or page_permissions = '{}'::jsonb)
);
commit;
