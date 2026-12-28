-- Administrators can bring a private client's balance to zero without recording a payment or a refund.
-- The adjustment is its own noncash entry type, so cash, Whish, daily finances and reports never count it.
begin;

alter table public.private_ledger_entries drop constraint private_ledger_entries_entry_type_check;
alter table public.private_ledger_entries add constraint private_ledger_entries_entry_type_check
 check (entry_type in ('session','deposit','balance_close','bundle_expire','balance_clear'));
alter table public.private_ledger_entries drop constraint private_payment_channel_valid;
alter table public.private_ledger_entries add constraint private_payment_channel_valid check (
 (entry_type in ('bundle_expire','balance_clear') and payment_channel='noncash')
 or (entry_type not in ('bundle_expire','balance_clear') and payment_channel in ('cash','whish')));
alter table public.private_ledger_entries drop constraint private_entry_type_fields;
-- balance_clear: deposit_cents holds a cleared debt, session_fee_cents a cleared credit, never both.
alter table public.private_ledger_entries add constraint private_entry_type_fields check (
 (entry_type='session' and coach_id is not null and deposit_cents=0)
 or (entry_type='deposit' and coach_id is null and deposit_cents>0 and session_fee_cents=0 and paid_cents=0)
 or (entry_type='balance_close' and coach_id is null and session_fee_cents>0 and paid_cents=0 and deposit_cents=0)
 or (entry_type='bundle_expire' and coach_id is null and paid_cents=0 and deposit_cents=0 and bundle_id is not null and bundle_size between 2 and 50)
 or (entry_type='balance_clear' and coach_id is null and paid_cents=0 and (session_fee_cents>0)<>(deposit_cents>0)));

-- A noncash clearing changes nothing in the daily cashbook, so a closed day does not block it or its correction.
drop trigger cafeteria_closed_private_insert_guard on public.private_ledger_entries;
create trigger cafeteria_closed_private_insert_guard before insert on public.private_ledger_entries
 for each row when (new.entry_type not in ('bundle_expire','balance_clear')) execute function public.cafeteria_guard_closed_day();
drop trigger cafeteria_closed_private_guard on public.private_ledger_entries;
create trigger cafeteria_closed_private_guard before delete or update on public.private_ledger_entries
 for each row when (old.entry_type<>'balance_clear') execute function public.cafeteria_guard_closed_day();

-- Clearing a debt does not end a running bundle: these functions look past it for the latest entry.
do $$
declare v_name text; v_def text; v_new text;
begin
 foreach v_name in array array['private_bundle_prepare','private_expire_bundle','private_set_bundle_freeze'] loop
  select pg_get_functiondef(p.oid) into strict v_def from pg_proc p
   where p.pronamespace='public'::regnamespace and p.proname=v_name;
  v_new:=regexp_replace(v_def,'(client_id=p_client_id and voided_at is null)(\s+order by entry_date desc,created_at desc,id desc limit 1)',
   '\1 and not (entry_type=''balance_clear'' and deposit_cents>0)\2');
  if v_new=v_def then raise exception 'Unexpected definition of %',v_name; end if;
  execute v_new;
 end loop;
 select pg_get_functiondef(p.oid) into strict v_def from pg_proc p
  where p.pronamespace='public'::regnamespace and p.proname='list_staff_activity_feed';
 v_new:=replace(v_def,$q$when typ='balance_close' then 'private balance closure'$q$,
  $q$when typ='balance_close' then 'private balance closure' when typ='balance_clear' then 'balance clearing (not a payment)'$q$);
 if v_new=v_def then raise exception 'Unexpected definition of list_staff_activity_feed'; end if;
 execute v_new;
end$$;

create function public.private_clear_balance(p_entry_id uuid,p_client_id uuid,p_expected_balance bigint,p_notes text default '')
returns bigint language plpgsql security definer set search_path='public','pg_temp' as $$
declare
 v_client public.private_clients%rowtype;
 v_existing public.private_ledger_entries%rowtype;
 v_latest public.private_ledger_entries%rowtype;
 v_balance bigint;
 v_bundle boolean;
begin
 if auth.uid() is null or not public.is_admin() then
  raise exception 'Only an administrator can clear a client balance' using errcode='42501'; end if;
 if p_entry_id is null or p_client_id is null or p_expected_balance is null then raise exception 'Missing client or balance'; end if;
 if char_length(coalesce(p_notes,''))>500 then raise exception 'Notes too long'; end if;

 select * into v_client from public.private_clients where id=p_client_id and deleted_at is null for update;
 if not found then raise exception 'Client not found'; end if;

 -- A repeated request returns the first result instead of recording twice.
 select * into v_existing from public.private_ledger_entries where id=p_entry_id;
 if found then
  if v_existing.client_id=p_client_id and v_existing.entry_type='balance_clear' and v_existing.created_by=auth.uid()
   and v_existing.voided_at is null and v_existing.session_fee_cents-v_existing.deposit_cents=p_expected_balance
  then return p_expected_balance; end if;
  raise exception 'Reference already in use';
 end if;

 select v_client.opening_balance_cents+coalesce(sum(deposit_cents+paid_cents-session_fee_cents),0) into v_balance
 from public.private_ledger_entries where client_id=p_client_id and voided_at is null;
 if v_balance<>p_expected_balance then raise exception 'Balance changed; refresh and confirm again'; end if;
 if v_balance=0 then raise exception 'This balance is already zero'; end if;

 -- Keep the clearing inside the client's current bundle, when there is one.
 select * into v_latest from public.private_ledger_entries
 where client_id=p_client_id and voided_at is null and not (entry_type='balance_clear' and deposit_cents>0)
 order by entry_date desc,created_at desc,id desc limit 1;
 v_bundle:=coalesce(v_latest.bundle_id is not null and v_latest.entry_type in ('session','deposit'),false);
 perform set_config('app.private_bundle_id',case when v_bundle then v_latest.bundle_id::text else '' end,true);
 perform set_config('app.private_bundle_size',case when v_bundle then v_latest.bundle_size::text else '' end,true);
 insert into public.private_ledger_entries(id,client_id,entry_type,entry_date,coach_id,session_fee_cents,paid_cents,deposit_cents,notes,created_by,payment_channel)
 values(p_entry_id,p_client_id,'balance_clear',(now() at time zone 'Asia/Beirut')::date,null,
  greatest(v_balance,0),0,greatest(-v_balance,0),btrim(coalesce(p_notes,'')),auth.uid(),'noncash');
 perform set_config('app.private_bundle_id','',true);
 perform set_config('app.private_bundle_size','',true);
 return v_balance;
end$$;
revoke all on function public.private_clear_balance(uuid,uuid,bigint,text) from public,anon;
grant execute on function public.private_clear_balance(uuid,uuid,bigint,text) to authenticated;

commit;
