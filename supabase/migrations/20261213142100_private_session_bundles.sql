-- Bundle membership is independent of the existing USD ledger.
-- Existing entries remain unclassified unless a staff member explicitly assigns them.
begin;
alter table public.private_ledger_entries
 add column if not exists bundle_id uuid,
 add column if not exists bundle_size smallint;
alter table public.private_ledger_entries
 add constraint private_ledger_bundle_valid check (
  (bundle_id is null and bundle_size is null) or
  (bundle_id is not null and bundle_size is not null and bundle_size in (6,12)));
create index if not exists private_ledger_bundle_idx
 on public.private_ledger_entries(bundle_id) where bundle_id is not null;

-- Set the metadata as part of the original INSERT, not a second financial write.
create or replace function public.private_bundle_insert_context()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 new.bundle_id:=nullif(current_setting('app.private_bundle_id',true),'')::uuid;
 new.bundle_size:=nullif(current_setting('app.private_bundle_size',true),'')::smallint;
 return new;
end $$;
revoke all on function public.private_bundle_insert_context() from public,anon,authenticated;
create trigger private_bundle_insert_context before insert on public.private_ledger_entries
for each row execute function public.private_bundle_insert_context();

-- Internal helper: called only inside the existing-authorized logging/completion
-- transaction. Client locking serializes capacity checks for simultaneous staff.
create or replace function public.private_bundle_prepare(
 p_client_id uuid,p_bundle_id uuid,p_bundle_size integer,p_bundle_new boolean,
 p_is_session boolean,p_prior_session_ids uuid[]
) returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_prior uuid[]:=coalesce(p_prior_session_ids,'{}'::uuid[]);
 v_count integer; v_valid integer; v_latest_id uuid; v_latest_size integer;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 perform 1 from public.private_clients where id=p_client_id and active for update;
 if not found then raise exception 'Client not active'; end if;
 if p_bundle_id is null and p_bundle_size is null then
  if cardinality(v_prior)>0 or p_bundle_new is true then raise exception 'Invalid bundle classification'; end if;
  return;
 end if;
 if p_bundle_id is null or p_bundle_size is null or p_bundle_size not in (6,12) or p_bundle_new is null
 then raise exception 'Choose a 6- or 12-session bundle'; end if;
 if exists(select 1 from public.private_ledger_entries where bundle_id=p_bundle_id
  and (client_id<>p_client_id or bundle_size<>p_bundle_size))
 then raise exception 'Bundle belongs to another account or has a different size'; end if;
 if p_bundle_new then
  if exists(select 1 from public.private_ledger_entries where bundle_id=p_bundle_id)
  then raise exception 'Bundle already exists; refresh the account'; end if;
  select bundle_id,bundle_size into v_latest_id,v_latest_size
   from public.private_ledger_entries where client_id=p_client_id and voided_at is null
   and entry_type in ('session','deposit') order by entry_date desc,created_at desc,id desc limit 1;
  if v_latest_id is not null and
   (select count(*) from public.private_ledger_entries where bundle_id=v_latest_id and entry_type='session' and voided_at is null)<v_latest_size
  then raise exception 'An unfinished bundle already exists; refresh the account'; end if;
  if cardinality(v_prior)+(case when p_is_session then 1 else 0 end)>p_bundle_size
  then raise exception 'Too many sessions for this bundle'; end if;
  select count(*) into v_valid from public.private_ledger_entries where id=any(v_prior)
   and client_id=p_client_id and bundle_id is null and entry_type='session' and voided_at is null;
  if v_valid<>cardinality(v_prior) then raise exception 'Previous sessions have changed; refresh the account'; end if;
  -- Explicit historical classification only; no financial columns are changed.
  if cardinality(v_prior)>0 then
   update public.private_ledger_entries set bundle_id=p_bundle_id,bundle_size=p_bundle_size
    where id=any(v_prior) and client_id=p_client_id and bundle_id is null;
  end if;
 else
  if cardinality(v_prior)>0 then raise exception 'Cannot add historical sessions to an existing bundle'; end if;
  if not exists(select 1 from public.private_ledger_entries where bundle_id=p_bundle_id
   and client_id=p_client_id and voided_at is null)
  then raise exception 'Bundle unavailable; refresh the account'; end if;
  select count(*) into v_count from public.private_ledger_entries where bundle_id=p_bundle_id
   and client_id=p_client_id and entry_type='session' and voided_at is null;
  if p_is_session and v_count>=p_bundle_size then raise exception 'Bundle is complete; start a new bundle'; end if;
 end if;
end $$;
revoke all on function public.private_bundle_prepare(uuid,uuid,integer,boolean,boolean,uuid[]) from public,anon,authenticated;

-- Delegate every financial operation and its permission/date/price validations to
-- the existing RPC. Classification and the financial entry succeed or roll back together.
create or replace function public.private_log_bundle_entry(
 p_entry_id uuid,p_client_id uuid,p_entry_type text,p_entry_date date,p_coach_id uuid,
 p_session_fee_cents bigint,p_paid_cents bigint,p_deposit_cents bigint,p_notes text,
 p_bundle_id uuid,p_bundle_size integer,p_bundle_new boolean,p_prior_session_ids uuid[]
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_entry uuid; v_existing public.private_ledger_entries%rowtype;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 -- Preserve the legacy RPC's request-ID idempotency.
 select * into v_existing from public.private_ledger_entries where id=p_entry_id;
 if found then
  if v_existing.client_id<>p_client_id or v_existing.bundle_id is distinct from p_bundle_id
    or v_existing.bundle_size is distinct from p_bundle_size
  then raise exception 'Request reference already used for a different bundle'; end if;
  return public.private_log_entry(p_entry_id,p_client_id,p_entry_type,p_entry_date,p_coach_id,
   p_session_fee_cents,p_paid_cents,p_deposit_cents,p_notes);
 end if;
 perform public.private_bundle_prepare(p_client_id,p_bundle_id,p_bundle_size,p_bundle_new,
  p_entry_type='session',p_prior_session_ids);
 perform set_config('app.private_bundle_id',coalesce(p_bundle_id::text,''),true);
 perform set_config('app.private_bundle_size',coalesce(p_bundle_size::text,''),true);
 v_entry:=public.private_log_entry(p_entry_id,p_client_id,p_entry_type,p_entry_date,p_coach_id,
  p_session_fee_cents,p_paid_cents,p_deposit_cents,p_notes);
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_entry;
end $$;

create or replace function public.club_private_training_complete_bundle(
 p_booking_id uuid,p_coach_id uuid,p_bundle_id uuid,p_bundle_size integer,
 p_bundle_new boolean,p_prior_session_ids uuid[]
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_client_id uuid; v_entry uuid;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 select private_client_id into v_client_id from public.padel_court_reservations
  where id=p_booking_id for update;
 if not found or v_client_id is null then raise exception 'Training booking unavailable'; end if;
 perform public.private_bundle_prepare(v_client_id,p_bundle_id,p_bundle_size,p_bundle_new,true,p_prior_session_ids);
 perform set_config('app.private_bundle_id',coalesce(p_bundle_id::text,''),true);
 perform set_config('app.private_bundle_size',coalesce(p_bundle_size::text,''),true);
 v_entry:=public.club_private_training_complete(p_booking_id,p_coach_id);
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_entry;
end $$;

revoke all on function public.private_log_bundle_entry(uuid,uuid,text,date,uuid,bigint,bigint,bigint,text,uuid,integer,boolean,uuid[]) from public,anon;
revoke all on function public.club_private_training_complete_bundle(uuid,uuid,uuid,integer,boolean,uuid[]) from public,anon;
grant execute on function public.private_log_bundle_entry(uuid,uuid,text,date,uuid,bigint,bigint,bigint,text,uuid,integer,boolean,uuid[]) to authenticated;
grant execute on function public.club_private_training_complete_bundle(uuid,uuid,uuid,integer,boolean,uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
