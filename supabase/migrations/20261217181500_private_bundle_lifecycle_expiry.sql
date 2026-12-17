-- Automatic private coaching bundles. Keep all historical financial rows untouched.
begin;

alter table public.private_ledger_entries
 drop constraint private_ledger_entries_entry_type_check,
 drop constraint private_entry_type_fields,
 drop constraint private_payment_channel_valid;
alter table public.private_ledger_entries
 add constraint private_ledger_entries_entry_type_check
 check (entry_type in ('session','deposit','balance_close','bundle_expire')),
 add constraint private_entry_type_fields check (
 (entry_type='session' and coach_id is not null and deposit_cents=0)
 or (entry_type='deposit' and coach_id is null and deposit_cents>0 and session_fee_cents=0 and paid_cents=0)
 or (entry_type='balance_close' and coach_id is null and session_fee_cents>0 and paid_cents=0 and deposit_cents=0)
 or (entry_type='bundle_expire' and coach_id is null and paid_cents=0 and deposit_cents=0
     and bundle_id is not null and bundle_size in (6,12))),
 add constraint private_payment_channel_valid check (
 (entry_type='bundle_expire' and payment_channel='noncash')
 or (entry_type<>'bundle_expire' and payment_channel in ('cash','whish')));

-- Non-cash expiration is a new account adjustment, never an edit to an old
-- financial row. All financial INSERTs and all UPDATE/DELETEs still honor the lock.
drop trigger cafeteria_closed_private_guard on public.private_ledger_entries;
create trigger cafeteria_closed_private_guard before update or delete on public.private_ledger_entries
 for each row execute function public.cafeteria_guard_closed_day();
create trigger cafeteria_closed_private_insert_guard before insert on public.private_ledger_entries
 for each row when (new.entry_type<>'bundle_expire') execute function public.cafeteria_guard_closed_day();

-- Existing wrappers call this helper in their transaction and use their existing
-- date/permission/price validation. No historical metadata UPDATE is permitted.
create or replace function public.private_bundle_prepare(
 p_client_id uuid,p_bundle_id uuid,p_bundle_size integer,p_bundle_new boolean,
 p_is_session boolean,p_prior_session_ids uuid[]
) returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 v_client public.private_clients%rowtype;
 v_latest public.private_ledger_entries%rowtype;
 v_count integer:=0;
 v_balance bigint;
 v_continue boolean:=false;
begin
 if auth.uid() is null or not public.is_staff() then raise exception 'Staff authorization required'; end if;
 if cardinality(coalesce(p_prior_session_ids,'{}'::uuid[]))>0 then
  raise exception 'Historical classification is no longer supported; refresh the application';
 end if;
 select * into v_client from public.private_clients where id=p_client_id and active and deleted_at is null for update;
 if not found then raise exception 'Client not active'; end if;
 select v_client.opening_balance_cents+coalesce(sum(deposit_cents+paid_cents-session_fee_cents),0)
 into v_balance from public.private_ledger_entries where client_id=p_client_id and voided_at is null;
 select * into v_latest from public.private_ledger_entries
 where client_id=p_client_id and voided_at is null
 order by entry_date desc,created_at desc,id desc limit 1;
 if v_latest.bundle_id is not null and v_latest.entry_type in ('session','deposit') then
  select count(*) into v_count from public.private_ledger_entries
  where client_id=p_client_id and bundle_id=v_latest.bundle_id and entry_type='session' and voided_at is null;
  v_continue:=v_count<v_latest.bundle_size or (not p_is_session and v_balance<0);
 end if;
 if v_continue then
  if p_bundle_new is distinct from false or p_bundle_id is distinct from v_latest.bundle_id
    or p_bundle_size is distinct from v_latest.bundle_size then
   raise exception 'The active bundle changed. Refresh the account and try again';
  end if;
  return;
 end if;
 if p_bundle_id is null and p_bundle_size is null and p_bundle_new is false then return; end if;
 if v_balance<>0 then raise exception 'A new bundle starts from a zero balance'; end if;
 if p_bundle_new is distinct from true or p_bundle_id is null
  or p_bundle_size is null or p_bundle_size not in (6,12) then
  raise exception 'Choose 6 sessions, 12 sessions or Other';
 end if;
 if exists(select 1 from public.private_ledger_entries where bundle_id=p_bundle_id) then
  raise exception 'Bundle reference already used; refresh the account';
 end if;
end $$;
revoke all on function public.private_bundle_prepare(uuid,uuid,integer,boolean,boolean,uuid[]) from public,anon,authenticated;

-- Prevent a backdated session/payment from being inserted before its bundle's
-- first recorded installment/session. Normal financial closed-day checks remain.
create or replace function public.private_bundle_insert_context()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_start date; v_last date;
begin
 new.bundle_id:=nullif(current_setting('app.private_bundle_id',true),'')::uuid;
 new.bundle_size:=nullif(current_setting('app.private_bundle_size',true),'')::smallint;
 if new.bundle_id is not null and new.entry_type in ('session','deposit') then
  select min(entry_date) into v_start from public.private_ledger_entries
   where client_id=new.client_id and bundle_id=new.bundle_id and voided_at is null;
  if v_start is not null and new.entry_date<v_start then raise exception 'Entry date precedes bundle start'; end if;
  if v_start is null then
   select max(entry_date) into v_last from public.private_ledger_entries where client_id=new.client_id and voided_at is null;
   if v_last is not null and new.entry_date<v_last then raise exception 'New bundle cannot start before the latest account entry'; end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function public.private_bundle_insert_context() from public,anon,authenticated;

-- Staff with the existing private-clients_confirm permission can explicitly
-- close an expired bundle. Lock the account, recheck eligibility and the exact
-- balance displayed in the confirmation, and make one auditable non-cash entry.
create or replace function public.private_expire_bundle(
 p_entry_id uuid,p_client_id uuid,p_bundle_id uuid,p_expected_balance bigint
) returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_client public.private_clients%rowtype;
 v_latest public.private_ledger_entries%rowtype;
 v_existing public.private_ledger_entries%rowtype;
 v_today date:=(now() at time zone 'Asia/Beirut')::date;
 v_start date;
 v_count integer;
 v_balance bigint;
begin
 if auth.uid() is null or not public.is_staff() or not public.staff_has_permission('private-clients_confirm')
  then raise exception 'Private Sessions confirmation permission required' using errcode='42501'; end if;
 if p_entry_id is null or p_client_id is null or p_bundle_id is null or p_expected_balance is null then
  raise exception 'Missing bundle reference or expected balance'; end if;
 select * into v_client from public.private_clients where id=p_client_id and deleted_at is null for update;
 if not found then raise exception 'Client not found'; end if;
 select * into v_existing from public.private_ledger_entries where id=p_entry_id;
 if found then
  if v_existing.client_id=p_client_id and v_existing.bundle_id=p_bundle_id and v_existing.entry_type='bundle_expire'
   and v_existing.created_by=auth.uid() and v_existing.voided_at is null
   and v_existing.session_fee_cents=p_expected_balance then return v_existing.session_fee_cents; end if;
  raise exception 'Request reference already used';
 end if;
 select * into v_latest from public.private_ledger_entries
 where client_id=p_client_id and voided_at is null order by entry_date desc,created_at desc,id desc limit 1;
 if v_latest.bundle_id is distinct from p_bundle_id or v_latest.entry_type not in ('session','deposit')
  or v_latest.bundle_size is null then raise exception 'Bundle is no longer current'; end if;
 select min(entry_date),count(*) filter(where entry_type='session') into v_start,v_count
 from public.private_ledger_entries where client_id=p_client_id and bundle_id=p_bundle_id
 and voided_at is null and entry_type in ('session','deposit');
 if v_start is null or v_count>=v_latest.bundle_size then raise exception 'Bundle has already been completed'; end if;
 if v_today<=((v_start+interval '2 months')::date+10) then raise exception 'Bundle grace period has not ended'; end if;
 select v_client.opening_balance_cents+coalesce(sum(deposit_cents+paid_cents-session_fee_cents),0)
 into v_balance from public.private_ledger_entries where client_id=p_client_id and voided_at is null;
 if v_balance<0 then raise exception 'Outstanding debt cannot be cleared as expired credit'; end if;
 if v_balance<>p_expected_balance then raise exception 'Balance changed; refresh and confirm again'; end if;
 -- Never forfeit unrelated pre-existing credit, including legacy manually
 -- classified records whose linked monetary amounts do not reconcile.
 if v_balance>0 and v_balance>(select coalesce(sum(deposit_cents+paid_cents-session_fee_cents),0)
   from public.private_ledger_entries where client_id=p_client_id and bundle_id=p_bundle_id and voided_at is null)
 then raise exception 'Unrelated or unclassified credit exists; review the account before clearing'; end if;
 perform set_config('app.private_bundle_id',p_bundle_id::text,true);
 perform set_config('app.private_bundle_size',v_latest.bundle_size::text,true);
 insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,coach_id,session_fee_cents,paid_cents,deposit_cents,notes,created_by,payment_channel)
 values(p_entry_id,p_client_id,'bundle_expire',v_today,null,v_balance,0,0,
 'Expired bundle credit cleared by staff (non-cash; no refund)',auth.uid(),'noncash');
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_balance;
end $$;
revoke all on function public.private_expire_bundle(uuid,uuid,uuid,bigint) from public,anon;
grant execute on function public.private_expire_bundle(uuid,uuid,uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
