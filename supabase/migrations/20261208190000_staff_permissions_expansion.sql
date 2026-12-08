-- Expanded regular-staff permissions. Missing values preserve existing access.
alter table public.staff_profiles drop constraint staff_page_permissions_valid;
alter table public.staff_profiles add constraint staff_page_permissions_valid check (
 jsonb_typeof(page_permissions)='object'
 and (page_permissions - array['court-timetable_view','court-timetable_manage','court-timetable_confirm','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','dashboard_view','activity_view','reports_view','reports_export','settings_view'])='{}'::jsonb
 and not jsonb_path_exists(page_permissions,'$.* ? (@.type() != "boolean")')
 and (role='staff' or page_permissions='{}'::jsonb)
);
create or replace function public.staff_has_permission(p_permission text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_profiles p where p.id=auth.uid() and not p.suspended
 and p_permission=any(array['court-timetable_view','court-timetable_manage','court-timetable_confirm','cafeteria-finances_view','cafeteria-finances_add','cafeteria-finances_edit','cafeteria-finances_delete','cafeteria-finances_confirm','debts_view','debts_add','debts_edit','debts_delete','private-clients_view','private-clients_add','private-clients_edit','private-clients_delete','private-clients_confirm','team_view','team_add','team_delete','other_view','other_add','finance_view','finance_add','finance_edit','tournament_view','tournament_add','tournament_edit','tournament_confirm','consignment_view','order-counter_view','order-counter_add','reem-items_view','reem-items_add','dashboard_view','activity_view','reports_view','reports_export','settings_view'])
 and (p.role='admin' or (coalesce((p.page_permissions->>p_permission)::boolean,true)
 and coalesce((p.page_permissions->>(regexp_replace(p_permission,'_[^_]+$','')||'_view'))::boolean,true))));
$$;
create policy staff_scope_read on public.padel_court_reservations as restrictive for select to authenticated using ((select public.staff_has_permission('court-timetable_view')));
create policy staff_scope_read on public.matchpoint_sync_status as restrictive for select to authenticated using ((select public.staff_has_permission('court-timetable_view')));
create policy staff_scope_read on public.cafeteria_day_closings as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.cafeteria_finance_days as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.cafeteria_finance_entries as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.cafeteria_shift_handovers as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.whish_ledger_entries as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.whish_wallet_settings as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.court_payment_cash_movements as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.court_payment_splits as restrictive for select to authenticated using ((select public.staff_has_permission('cafeteria-finances_view')));
create policy staff_scope_read on public.cafeteria_debt_entries as restrictive for select to authenticated using ((select public.staff_has_permission('debts_view')));
create policy staff_scope_read on public.cafeteria_debt_people as restrictive for select to authenticated using ((select public.staff_has_permission('debts_view')));
create policy staff_scope_read on public.private_clients as restrictive for select to authenticated using ((select public.staff_has_permission('private-clients_view')));
create policy staff_scope_read on public.private_coaches as restrictive for select to authenticated using ((select public.staff_has_permission('private-clients_view')));
create policy staff_scope_read on public.private_ledger_entries as restrictive for select to authenticated using ((select public.staff_has_permission('private-clients_view')));
create policy staff_scope_read on public.initial_balances as restrictive for select to authenticated using ((select public.staff_has_permission('team_view')));
create policy staff_scope_read on public.reset_events as restrictive for select to authenticated using ((select public.staff_has_permission('team_view')));
create policy staff_scope_read on public.team_games as restrictive for select to authenticated using ((select public.staff_has_permission('team_view')));
create policy staff_scope_read on public.team_matches as restrictive for select to authenticated using ((select public.staff_has_permission('team_view')));
create policy staff_scope_read on public.team_members as restrictive for select to authenticated using ((select public.staff_has_permission('team_view')));
create policy staff_scope_read on public.matchmakers as restrictive for select to authenticated using ((select public.staff_has_permission('finance_view')));
create policy staff_scope_read on public.nazih_games as restrictive for select to authenticated using ((select public.staff_has_permission('finance_view')));
create policy staff_scope_read on public.nazih_settlements as restrictive for select to authenticated using ((select public.staff_has_permission('finance_view')));
create policy staff_scope_read on public.tournament_activity_events as restrictive for select to authenticated using ((select public.staff_has_permission('tournament_view')));
create policy staff_scope_read on public.tournament_registration_status as restrictive for select to authenticated using ((select public.staff_has_permission('tournament_view')));
create policy staff_scope_read on public.tournaments as restrictive for select to authenticated using ((select public.staff_has_permission('tournament_view')));
create policy staff_scope_insert on public.nazih_games as restrictive for insert to authenticated with check ((select public.staff_has_permission('finance_add')));
create policy staff_scope_update on public.nazih_games as restrictive for update to authenticated using ((select public.staff_has_permission('finance_edit'))) with check ((select public.staff_has_permission('finance_edit')));
create policy staff_order_scope_read on public.order_catalog_items as restrictive for select to authenticated using ((catalog='order' and (select public.staff_has_permission('order-counter_view'))) or (catalog='reem' and (select public.staff_has_permission('reem-items_view'))));
create policy staff_order_scope_insert on public.order_catalog_items as restrictive for insert to authenticated with check ((catalog='order' and (select public.staff_has_permission('order-counter_add'))) or (catalog='reem' and (select public.staff_has_permission('reem-items_add'))));
-- Every overload gets the same explicit permission check, before existing business logic.
do $migration$
declare item record; f record; def text; revised text; guard text; n integer;
begin
 for item in select * from (values
 ('cafeteria_add_person',array['debts_add']),
 ('cafeteria_record_entry',array['debts_add']),
 ('cafeteria_record_entry_with_channel',array['debts_add']),
 ('cafeteria_update_person',array['debts_edit']),
 ('cafeteria_set_person_removed',array['debts_delete']),
 ('cafeteria_void_entry',array['debts_delete']),
 ('cafeteria_change_day_status',array['cafeteria-finances_confirm','private-clients_view']),
 ('cafeteria_finance_record_entry',array['cafeteria-finances_add']),
 ('cafeteria_finance_record_court_booking',array['cafeteria-finances_add','court-timetable_manage']),
 ('cafeteria_finance_record_pickleball_booking',array['cafeteria-finances_add','court-timetable_manage']),
 ('cafeteria_finance_set_booking_details',array['cafeteria-finances_edit','court-timetable_manage']),
 ('cafeteria_finance_set_closing_cash',array['cafeteria-finances_confirm']),
 ('cafeteria_finance_set_court_amount',array['cafeteria-finances_edit']),
 ('cafeteria_finance_set_court_notes',array['cafeteria-finances_edit']),
 ('cafeteria_finance_set_marks',array['cafeteria-finances_confirm']),
 ('cafeteria_finance_set_player_paid',array['cafeteria-finances_confirm']),
 ('cafeteria_finance_update_pickleball_booking',array['cafeteria-finances_edit','court-timetable_manage']),
 ('cafeteria_finance_void_entry',array['cafeteria-finances_delete']),
 ('cafeteria_handover_accept',array['cafeteria-finances_confirm']),
 ('cafeteria_handover_record',array['cafeteria-finances_confirm','private-clients_view']),
 ('cafeteria_handover_snapshot',array['cafeteria-finances_view','private-clients_view']),
 ('cafeteria_handover_staff_directory',array['cafeteria-finances_view']),
 ('cafeteria_handover_void',array['cafeteria-finances_delete']),
 ('whish_record_entry',array['cafeteria-finances_add']),
 ('whish_void_entry',array['cafeteria-finances_delete']),
 ('club_court_reservation_extras_save',array['court-timetable_manage','cafeteria-finances_edit']),
 ('club_court_reservation_finance_save',array['court-timetable_manage','cafeteria-finances_edit']),
 ('club_court_reservation_priced_save',array['court-timetable_manage','cafeteria-finances_edit']),
 ('club_court_reservation_rental_save',array['court-timetable_manage','cafeteria-finances_edit']),
 ('club_court_reservation_save',array['court-timetable_manage']),
 ('club_court_reservation_matchmaker_set',array['court-timetable_manage','finance_edit']),
 ('club_ledger_reposition',array['court-timetable_manage','cafeteria-finances_edit']),
 ('padel_ledger_reposition',array['court-timetable_manage','cafeteria-finances_edit']),
 ('padel_reservation_save',array['court-timetable_manage']),
 ('padel_reservation_save_with_split',array['court-timetable_manage','cafeteria-finances_edit']),
 ('court_payment_split_save',array['court-timetable_manage','cafeteria-finances_edit']),
 ('club_reservation_set_player_paid',array['court-timetable_confirm','cafeteria-finances_confirm']),
 ('matchpoint_keep_local',array['court-timetable_manage']),
 ('matchpoint_resolve_all_remote',array['court-timetable_manage']),
 ('matchpoint_resolve_skipped',array['court-timetable_manage']),
 ('club_private_training_save',array['court-timetable_manage','private-clients_add','private-clients_edit']),
 ('club_private_training_complete',array['court-timetable_manage','private-clients_confirm','private-clients_add']),
 ('club_private_training_correct',array['court-timetable_manage','private-clients_edit','private-clients_delete']),
 ('private_add_client',array['private-clients_add']),
 ('private_log_entry',array['private-clients_add']),
 ('private_close_balance',array['private-clients_confirm']),
 ('private_set_arabic_name',array['private-clients_edit']),
 ('private_set_client_removed',array['private-clients_delete']),
 ('private_set_payment_channel',array['private-clients_edit']),
 ('private_update_client',array['private-clients_edit']),
 ('private_void_entry',array['private-clients_delete']),
 ('record_quick_team_match',array['team_add']),
 ('record_team_match',array['team_add']),
 ('void_team_match',array['team_delete']),
 ('record_other_game',array['other_add']),
 ('tournament_create',array['tournament_add']),
 ('tournament_create_v2',array['tournament_add']),
 ('tournament_change',array['tournament_edit']),
 ('tournament_close',array['tournament_confirm']),
 ('tournament_americano_score',array['tournament_edit']),
 ('tournament_americano_start_final',array['tournament_confirm']),
 ('tournament_americano_set_schedule',array['tournament_edit']),
 ('tournament_reseed',array['tournament_edit']),
 ('tournament_resize_teams',array['tournament_edit']),
 ('tournament_set_group_scoring',array['tournament_edit']),
 ('tournament_set_knockout_scoring',array['tournament_edit']),
 ('tournament_set_match_schedule',array['tournament_edit']),
 ('tournament_set_match_time',array['tournament_edit']),
 ('tournament_set_member_note',array['tournament_edit']),
 ('tournament_set_shuffle_lock',array['tournament_edit']),
 ('tournament_shuffle_groups',array['tournament_edit']),
 ('tournament_update_registration_status',array['tournament_edit']),
 ('tournament_update_settings',array['tournament_edit'])
 ) as v(name,permissions) loop
  n:=0;
  select string_agg(format('not public.staff_has_permission(%L)', x),' or ') into guard from unnest(item.permissions) x;
  for f in select p.oid from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace join pg_language l on l.oid=p.prolang where ns.nspname='public' and p.proname=item.name and p.prokind='f' and l.lanname='plpgsql' and has_function_privilege('authenticated',p.oid,'EXECUTE') loop
   select pg_get_functiondef(f.oid) into def;
   revised:=regexp_replace(def,'\mbegin\M', 'BEGIN' || chr(10) || ' if auth.uid() is not null and (' || guard || ') then raise exception ''Staff permission denied'' using errcode=''42501''; end if;' ,'i');
   if revised=def then raise exception 'Unable to protect function %',item.name;end if;
   execute revised;n:=n+1;
  end loop;
  if n=0 then raise exception 'Missing expected staff function %',item.name;end if;
 end loop;
end $migration$;
