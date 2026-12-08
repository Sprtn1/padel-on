-- Compound functions must respect permissions for their secondary mutations.
do $migration$
declare f record; def text; revised text; marker text; extra text;
begin
 for f in select p.oid,p.proname,p.proargnames from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('club_court_reservation_save','club_court_reservation_finance_save','cafeteria_finance_record_entry','tournament_change') loop
  select pg_get_functiondef(f.oid) into def;
  marker:=null;extra:=null;
  if f.proname='club_court_reservation_save' then
   marker:='IF NOT FOUND THEN RAISE EXCEPTION ''Reservation no longer exists'';END IF;';
   extra:='
   IF v_old.private_client_id IS NOT NULL AND NOT public.staff_has_permission(''private-clients_edit'') THEN
    RAISE EXCEPTION ''Private training edit permission required'' USING errcode=''42501'';
   END IF;
   IF p_status=''cancelled'' AND EXISTS(SELECT 1 FROM public.court_payment_splits WHERE source_kind=''reservation'' AND source_id=p_id AND voided_at IS NULL) AND NOT public.staff_has_permission(''cafeteria-finances_edit'') THEN
    RAISE EXCEPTION ''Court payment edit permission required'' USING errcode=''42501'';
   END IF;';
  elsif f.proname='club_court_reservation_finance_save' then
   marker:='RAISE EXCEPTION ''Unexpected player marker revision'';END IF;';
   extra:='
   IF ((p_id IS NULL AND true=ANY(p_checkmarks)) OR (p_id IS NOT NULL AND v_old.checkmarks IS DISTINCT FROM p_checkmarks))
     AND (NOT public.staff_has_permission(''court-timetable_confirm'') OR NOT public.staff_has_permission(''cafeteria-finances_confirm'')) THEN
    RAISE EXCEPTION ''Player payment confirmation permission required'' USING errcode=''42501'';
   END IF;';
  elsif f.proname='cafeteria_finance_record_entry' and not ('p_court_notes'=any(f.proargnames)) then
   marker:='IF p_entry_id IS NULL THEN RAISE EXCEPTION ''Missing entry ID''; END IF;';
   extra:='
   IF true=ANY(v_markers) AND NOT public.staff_has_permission(''cafeteria-finances_confirm'') THEN
    RAISE EXCEPTION ''Player payment confirmation permission required'' USING errcode=''42501'';
   END IF;';
  elsif f.proname='tournament_change' then
   marker:='if p_action in (''due'',''pay'') then';
   extra:='
    if not public.staff_has_permission(''tournament_confirm'') then
     raise exception ''Tournament payment confirmation permission required'' using errcode=''42501'';
    end if;';
  end if;
  if marker is not null then
   revised:=replace(def,marker,marker||extra);
   if revised=def then raise exception 'Unable to harden %',f.proname;end if;
   execute revised;
  end if;
 end loop;
end $migration$;
