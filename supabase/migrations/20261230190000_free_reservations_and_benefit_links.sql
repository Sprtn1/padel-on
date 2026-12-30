-- 1. An administrator can set a reservation's court price to 0 (birthday, invited match).
--    The free price is a normal payment record of 0, so "free" differs from "amount not recorded".
-- 2. A team match or a benefit game can be recorded from the reservation it was played in.
-- The live function text is patched in place: every other rule stays exactly as deployed.
begin;

alter table public.court_payment_splits drop constraint court_payment_splits_amount_cents_check;
alter table public.court_payment_splits add constraint court_payment_splits_amount_cents_check
 check (amount_cents between 0 and 100000000000 and (amount_cents>0 or source_kind='reservation'));

create function pg_temp.patch(p_fn regprocedure,p_from text,p_to text) returns void language plpgsql as $$
declare d text:=pg_get_functiondef(p_fn);
begin
 if (length(d)-length(replace(d,p_from,'')))/length(p_from)<>1 then raise exception 'Unexpected definition of %: %',p_fn,p_from; end if;
 execute replace(d,p_from,p_to);
end $$;

select pg_temp.patch('public.court_payment_split_save(text,uuid,bigint,bigint,bigint,bigint,integer,bigint)',
 'p_total_cents NOT BETWEEN 1 AND 100000000000','p_total_cents NOT BETWEEN 0 AND 100000000000');
select pg_temp.patch('public.court_payment_split_save(text,uuid,bigint,bigint,bigint,bigint,integer,bigint)',
 ' PERFORM pg_advisory_xact_lock(hashtext(''padelon_court_payments'')',
 ' IF p_total_cents=0 AND (p_source_kind<>''reservation'' OR NOT public.is_admin())
  THEN RAISE EXCEPTION ''Only an administrator can set a reservation price to 0'' USING errcode=''42501''; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(''padelon_court_payments'')');
-- A free record holds no money, so it may be priced on a later day; the receipt is dated that day.
select pg_temp.patch('public.court_payment_split_save(text,uuid,bigint,bigint,bigint,bigint,integer,bigint)',
 'IF v_old.payment_date<>v_date THEN','IF v_old.payment_date<>v_date AND v_old.amount_cents>0 THEN');
select pg_temp.patch('public.court_payment_split_save(text,uuid,bigint,bigint,bigint,bigint,integer,bigint)',
 'SET booking_name=v_name,voided_at=NULL,','SET booking_name=v_name,payment_date=v_date,voided_at=NULL,');
select pg_temp.patch('public.court_payment_split_save(text,uuid,bigint,bigint,bigint,bigint,integer,bigint)',
 'SET name=v_whish_name,amount_cents=p_whish_cents,','SET name=v_whish_name,entry_date=v_date,amount_cents=p_whish_cents,');
select pg_temp.patch('public.club_court_reservation_save(uuid,date,text,text,text,integer,text,text,text,text,integer,bigint,bigint,bigint,bigint,integer,boolean)',
 'p_payment_total_cents<1','p_payment_total_cents<0');
-- Cancelling a free reservation reverses nothing, so an earlier or closed day does not block it.
select pg_temp.patch('public.court_split_guard_reservation()',
 'IF v_split.payment_date<>v_today','IF v_split.amount_cents>0 AND v_split.payment_date<>v_today');
select pg_temp.patch('public.court_split_guard_reservation()',
 'IF EXISTS(SELECT 1 FROM public.cafeteria_day_closings','IF v_split.amount_cents>0 AND EXISTS(SELECT 1 FROM public.cafeteria_day_closings');

-- The link is filled by the column default inside the two functions below: one insert, one sync signal.
alter table public.team_matches add column reservation_id uuid references public.padel_court_reservations(id) on delete set null;
alter table public.other_games add column reservation_id uuid references public.padel_court_reservations(id) on delete set null;
alter table public.team_matches alter column reservation_id set default nullif(current_setting('app.benefit_reservation',true),'')::uuid;
alter table public.other_games alter column reservation_id set default nullif(current_setting('app.benefit_reservation',true),'')::uuid;
create unique index team_matches_one_per_reservation on public.team_matches(reservation_id) where reservation_id is not null and voided_at is null;
create unique index other_games_one_per_reservation on public.other_games(reservation_id,player_id) where reservation_id is not null;

create function club_internal.benefit_reservation(p_reservation_id uuid) returns public.padel_court_reservations
language plpgsql security definer set search_path to public,pg_temp as $$
declare r public.padel_court_reservations%rowtype;
begin
 if auth.uid() is null or not public.staff_has_permission('court-timetable_view') then raise exception 'Staff permission denied' using errcode='42501'; end if;
 -- The row lock makes two people recording the same reservation wait for each other.
 select * into r from public.padel_court_reservations where id=p_reservation_id for update;
 if not found or r.status='cancelled' or r.sport<>'padel' or r.booking_type<>'reservation' or r.private_client_id is not null
 then raise exception 'Open an active padel reservation first'; end if;
 return r;
end $$;
revoke all on function club_internal.benefit_reservation(uuid) from public,anon,authenticated;

create function public.club_reservation_team_match(p_reservation_id uuid,p_match_id uuid,p_member_ids uuid[]) returns uuid
language plpgsql security definer set search_path to public,pg_temp as $$
declare r public.padel_court_reservations%rowtype;
begin
 r:=club_internal.benefit_reservation(p_reservation_id);
 if exists(select 1 from public.team_matches where reservation_id=r.id and voided_at is null and id<>p_match_id)
 then raise exception 'A team match is already recorded for this reservation'; end if;
 perform set_config('app.benefit_reservation',r.id::text,true);
 perform public.record_quick_team_match(p_match_id,p_member_ids,4-coalesce(cardinality(p_member_ids),0),r.business_date,
  left('Reservation: '||r.customer_name||' · '||r.court_number||' '||to_char(r.booking_start_time,'HH24:MI'),500),'');
 perform set_config('app.benefit_reservation','',true);
 return p_match_id;
end $$;

create function public.club_reservation_benefit_game(p_reservation_id uuid,p_game_id uuid,p_player_id uuid,p_game_type text) returns uuid
language plpgsql security definer set search_path to public,pg_temp as $$
declare r public.padel_court_reservations%rowtype;
begin
 r:=club_internal.benefit_reservation(p_reservation_id);
 if exists(select 1 from public.other_games where reservation_id=r.id and player_id=p_player_id and id<>p_game_id)
 then raise exception 'This player is already recorded for this reservation'; end if;
 perform set_config('app.benefit_reservation',r.id::text,true);
 perform public.record_other_game(p_game_id,p_player_id,r.business_date,p_game_type,
  left('Reservation: '||r.customer_name||' · '||r.court_number||' '||to_char(r.booking_start_time,'HH24:MI'),500));
 perform set_config('app.benefit_reservation','',true);
 return p_game_id;
end $$;
revoke all on function public.club_reservation_team_match(uuid,uuid,uuid[]),public.club_reservation_benefit_game(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.club_reservation_team_match(uuid,uuid,uuid[]),public.club_reservation_benefit_game(uuid,uuid,uuid,text) to authenticated;

commit;
