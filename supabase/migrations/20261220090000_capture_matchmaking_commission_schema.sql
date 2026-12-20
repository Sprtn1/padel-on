-- PADEL ON: capture matchmaking commission schema that already exists in production.
-- Verified read-only against the live project on 2026-12-20. Idempotent: it changes
-- nothing where the live database already matches, and lets a fresh environment
-- built from migrations behave like production. Not applied by this file's author.

alter table public.matchmakers
  add column if not exists commission_mode text not null default 'streak',
  add column if not exists commission_policy_started_at timestamptz;
alter table public.nazih_games
  add column if not exists commission_mode text,
  add column if not exists commission_rate_bps integer,
  add column if not exists commission_policy_started_at timestamptz;

do $$ begin
  if not exists(select 1 from pg_constraint where conname='matchmakers_commission_mode_check') then
    alter table public.matchmakers add constraint matchmakers_commission_mode_check check (commission_mode in ('streak','fixed'));
  end if;
  if not exists(select 1 from pg_constraint where conname='nazih_games_commission_mode_check') then
    alter table public.nazih_games add constraint nazih_games_commission_mode_check check (commission_mode in ('streak','fixed'));
  end if;
  if not exists(select 1 from pg_constraint where conname='nazih_games_commission_rate_bps_check') then
    alter table public.nazih_games add constraint nazih_games_commission_rate_bps_check check (commission_rate_bps>=0 and commission_rate_bps<=10000);
  end if;
end $$;

create or replace function public.set_matchmaker_commission_epoch()
returns trigger language plpgsql set search_path to 'public','pg_temp' as $f$
begin
 if new.commission_mode is distinct from old.commission_mode or (new.commission_mode='fixed' and new.commission_bps is distinct from old.commission_bps) then
  new.commission_policy_started_at=clock_timestamp();
 else new.commission_policy_started_at=old.commission_policy_started_at; end if;
 return new;
end $f$;

create or replace function public.snapshot_matchmaking_commission()
returns trigger language plpgsql set search_path to 'public','pg_temp' as $f$
begin
 if tg_op='UPDATE' then
  if new.matchmaker_id is not distinct from old.matchmaker_id and not (old.deleted_at is not null and new.deleted_at is null) then
   new.commission_mode=old.commission_mode;
   new.commission_rate_bps=old.commission_rate_bps;
   new.commission_policy_started_at=old.commission_policy_started_at;
   return new;
  end if;
 end if;
 select m.commission_mode,m.commission_bps,m.commission_policy_started_at into strict new.commission_mode,new.commission_rate_bps,new.commission_policy_started_at from public.matchmakers m where m.id=new.matchmaker_id;
 return new;
end $f$;

drop trigger if exists set_matchmaker_commission_epoch on public.matchmakers;
create trigger set_matchmaker_commission_epoch before update on public.matchmakers
  for each row execute function public.set_matchmaker_commission_epoch();
drop trigger if exists z_snapshot_matchmaking_commission on public.nazih_games;
create trigger z_snapshot_matchmaking_commission before insert or update on public.nazih_games
  for each row execute function public.snapshot_matchmaking_commission();
