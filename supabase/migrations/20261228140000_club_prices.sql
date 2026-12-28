-- Prices administrators can change in Settings. Recorded sales keep the price they were made at.
begin;
create table public.club_settings(
 id text primary key check (id in ('prices','setup','alerts')),
 value jsonb not null check (jsonb_typeof(value)='object'),
 revision integer not null default 1,
 updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid
);
alter table public.club_settings enable row level security;
revoke all on public.club_settings from public,anon,authenticated;
grant select on public.club_settings to authenticated,service_role;
create policy club_settings_read on public.club_settings for select to authenticated using ((select public.is_staff()));
insert into public.club_settings(id,value) values('prices','{
 "padel":{"60":2500,"90":3200,"120":4000},
 "basketball":{"60":2000,"90":3000,"120":4000},
 "pickleball2":{"60":900,"90":1200,"120":1500},
 "pickleball4":{"60":600,"90":750,"120":900},
 "racket_rental":200}');
-- Alerts change by themselves, so they are not staff actions.
create trigger padelon_action_history after insert or update on public.club_settings
 for each row when (new.id<>'alerts') execute function padelon_internal.capture_staff_action();
create trigger padelon_staff_sync after insert or update or delete or truncate on public.club_settings
 for each statement execute function padelon_internal.notify_staff_data_change();

create function public.club_prices_save(p_prices jsonb,p_expected_revision integer) returns public.club_settings
language plpgsql security definer set search_path='' as $$
declare v_row public.club_settings%rowtype; v_clean jsonb:='{}'::jsonb; v_group text; v_minutes text; v_price jsonb;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Only administrators can change prices' using errcode='42501'; end if;
 if p_prices is null or jsonb_typeof(p_prices)<>'object' then raise exception 'Enter every price'; end if;
 foreach v_group in array array['padel','basketball','pickleball2','pickleball4'] loop
  v_clean:=v_clean||jsonb_build_object(v_group,'{}'::jsonb);
  foreach v_minutes in array array['60','90','120'] loop
   v_price:=p_prices->v_group->v_minutes;
   if v_price is null or jsonb_typeof(v_price)<>'number' or v_price::text !~ '^[0-9]{1,7}$' or v_price::text::integer not between 1 and 1000000
    then raise exception 'Enter a price between $0.01 and $10,000'; end if;
   v_clean:=jsonb_set(v_clean,array[v_group,v_minutes],v_price);
  end loop;
 end loop;
 v_price:=p_prices->'racket_rental';
 if v_price is null or jsonb_typeof(v_price)<>'number' or v_price::text !~ '^[0-9]{1,7}$' or v_price::text::integer not between 1 and 1000000
  then raise exception 'Enter a price between $0.01 and $10,000'; end if;
 v_clean:=v_clean||jsonb_build_object('racket_rental',v_price);
 select * into v_row from public.club_settings where id='prices' for update;
 if v_row.value=v_clean then return v_row; end if;
 if v_row.revision is distinct from p_expected_revision then raise exception 'Someone else changed the prices. Refresh and try again.'; end if;
 update public.club_settings set value=v_clean,revision=revision+1,updated_at=clock_timestamp(),updated_by=auth.uid()
  where id='prices' returning * into v_row;
 return v_row;
end$$;
revoke all on function public.club_prices_save(jsonb,integer) from public,anon;
grant execute on function public.club_prices_save(jsonb,integer) to authenticated;

-- Racket rentals: each reservation remembers the price it was first rented at.
alter table public.padel_court_reservations add column racket_rental_unit_price_cents bigint
 check (racket_rental_unit_price_cents>0);
alter table public.cafeteria_finance_entries drop constraint cafeteria_finance_rental_price;
alter table public.cafeteria_finance_entries add constraint cafeteria_finance_rental_price
 check (category<>'racket_rental' or unit_price_cents>0);
alter table public.cafeteria_finance_entries drop constraint linked_racket_rental_category;
alter table public.cafeteria_finance_entries add constraint linked_racket_rental_category
 check (rental_reservation_id is null or (category='racket_rental' and unit_price_cents>0 and amount_cents=quantity*unit_price_cents));

create or replace function club_internal.normalize_reservation_rental() returns trigger
language plpgsql set search_path to 'public','pg_temp' as $$
begin
 if tg_op='UPDATE' and current_user='service_role' then new.racket_rental_quantity=old.racket_rental_quantity; end if;
 if new.status='cancelled' or new.sport<>'padel' or new.booking_type<>'reservation' or new.private_client_id is not null then new.racket_rental_quantity=0; end if;
 if new.racket_rental_quantity>0 and new.business_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Racket rentals can only be recorded on today or earlier; clear rentals before moving to a future day'; end if;
 if coalesce(new.racket_rental_quantity,0)=0 then new.racket_rental_unit_price_cents=null;
 elsif tg_op='UPDATE' and old.racket_rental_quantity>0 then
  -- Null means the rental was recorded before prices could change, at $2.
  new.racket_rental_unit_price_cents=old.racket_rental_unit_price_cents;
 else
  select (value->>'racket_rental')::bigint into strict new.racket_rental_unit_price_cents from public.club_settings where id='prices';
 end if;
 return new;
end $$;

do $patch$ declare v_old text; v_new text;
begin
 v_old:=pg_get_functiondef('club_internal.sync_reservation_rental()'::regprocedure);
 v_new:=replace(v_old,'v_quantity*200,v_quantity,200,','v_quantity*coalesce(new.racket_rental_unit_price_cents,200),v_quantity,coalesce(new.racket_rental_unit_price_cents,200),');
 v_new:=replace(v_new,'amount_cents=excluded.amount_cents,voided_at=null','amount_cents=excluded.amount_cents,unit_price_cents=excluded.unit_price_cents,voided_at=null');
 v_new:=replace(v_new,'(cafeteria_finance_entries.name,cafeteria_finance_entries.quantity,cafeteria_finance_entries.voided_at) is distinct from (excluded.name,excluded.quantity,null::timestamptz)',
  '(cafeteria_finance_entries.name,cafeteria_finance_entries.quantity,cafeteria_finance_entries.unit_price_cents,cafeteria_finance_entries.voided_at) is distinct from (excluded.name,excluded.quantity,excluded.unit_price_cents,null::timestamptz)');
 if v_new like '%v_quantity*200%' or v_new not like '%unit_price_cents=excluded.unit_price_cents%' or v_new not like '%excluded.quantity,excluded.unit_price_cents,null%'
  then raise exception 'Unexpected racket rental function'; end if;
 execute v_new;
 v_old:=pg_get_functiondef('public.cafeteria_finance_record_entry(uuid,date,text,text,bigint,integer,bigint,boolean[])'::regprocedure);
 v_new:=replace(v_old,'p_unit_price_cents<>200','p_unit_price_cents is distinct from (select (value->>''racket_rental'')::bigint from public.club_settings where id=''prices'')');
 v_new:=replace(v_new,'Racket rental is fixed at $2.00 each','The racket rental price changed. Refresh and try again');
 if v_new=v_old or v_new like '%<>200%' then raise exception 'Unexpected record entry function'; end if;
 execute v_new;
 v_old:=pg_get_functiondef('public.list_staff_activity_feed(integer,text,text,text,date,date)'::regprocedure);
 v_new:=replace(v_old,' when entity=''matchmakers'' then concat(',' when entity=''club_settings'' then case entity_id when ''prices'' then ''Changed the club prices'' when ''matchpoint'' then ''Changed the MatchPoint court names'' when ''export'' then ''Downloaded all club data'' else ''Changed the club setup'' end
 when entity=''matchmakers'' then concat(');
 if v_new=v_old then raise exception 'Unexpected activity feed function'; end if;
 execute v_new;
end $patch$;
notify pgrst,'reload schema';
commit;
