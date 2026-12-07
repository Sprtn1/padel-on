-- Additive payment-channel migration. Existing entries retain NULL (unspecified).
-- Old RPC remains available for older clients. No historical wallet backfill.
begin;
alter table public.cafeteria_debt_entries add column if not exists payment_channel text;
alter table public.cafeteria_debt_entries add constraint cafeteria_debt_payment_channel_valid
 check (payment_channel is null or (entry_type='payment' and payment_channel in ('cash','whish')));
alter table public.whish_ledger_entries add column if not exists source_cafeteria_debt_entry_id uuid
 references public.cafeteria_debt_entries(id) on delete restrict;
create unique index if not exists whish_cafeteria_receipt_active_unique
 on public.whish_ledger_entries(source_cafeteria_debt_entry_id)
 where source_cafeteria_debt_entry_id is not null and voided_at is null;
create or replace function public.cafeteria_sync_whish_receipt()
 returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_name text;
begin
 if new.entry_type='payment' and new.payment_channel='whish' and new.voided_at is null then
  select name into v_name from public.cafeteria_debt_people where id=new.person_id;
  insert into public.whish_ledger_entries(id,entry_date,entry_type,name,amount_cents,created_by,source_cafeteria_debt_entry_id)
   values(gen_random_uuid(),new.entry_date,'deposit',left('Cafeteria account: '||coalesce(v_name,'Account'),120),new.amount_cents,new.created_by,new.id)
   on conflict (source_cafeteria_debt_entry_id) where source_cafeteria_debt_entry_id is not null and voided_at is null do nothing;
 else
  update public.whish_ledger_entries set voided_at=now(),voided_by=coalesce(auth.uid(),new.voided_by),
   void_reason='Linked cafeteria payment voided or moved to cash'
   where source_cafeteria_debt_entry_id=new.id and voided_at is null;
 end if;
 return new;
end$$;
revoke all on function public.cafeteria_sync_whish_receipt() from public,anon,authenticated;
create trigger cafeteria_whish_receipt_sync after insert or update of voided_at,payment_channel
 on public.cafeteria_debt_entries for each row execute function public.cafeteria_sync_whish_receipt();

create or replace function public.whish_protect_cafeteria_receipt()
 returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if old.source_cafeteria_debt_entry_id is not null and pg_trigger_depth()<=1 then
  raise exception 'Correct linked Whish receipts through Cafeteria Debts';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end$$;
revoke all on function public.whish_protect_cafeteria_receipt() from public,anon,authenticated;
create trigger whish_cafeteria_receipt_protect before update or delete on public.whish_ledger_entries
 for each row execute function public.whish_protect_cafeteria_receipt();

-- Same person-level locking, prepaid-credit policy and audit as the existing RPC.
-- Explicit method is part of idempotency validation; never reclassify legacy rows.
create or replace function public.cafeteria_record_entry_with_channel(
 p_entry_id uuid,p_person_id uuid,p_entry_type text,p_amount_cents bigint,
 p_entry_date date,p_notes text,p_payment_channel text
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_person public.cafeteria_debt_people%rowtype; v_existing public.cafeteria_debt_entries%rowtype;
begin
 if auth.uid() is null or not coalesce(public.is_staff(),false) then raise exception 'Authorized staff only'; end if;
 if p_entry_id is null or p_person_id is null then raise exception 'Missing reference'; end if;
 if p_entry_type is null or p_entry_type not in ('charge','payment') then raise exception 'Invalid transaction type'; end if;
 if (p_entry_type='payment' and (p_payment_channel is null or p_payment_channel not in ('cash','whish')))
  or (p_entry_type='charge' and p_payment_channel is not null) then raise exception 'Choose a valid payment method'; end if;
 if p_entry_date is null or p_entry_date>(now() at time zone 'Asia/Beirut')::date then raise exception 'Date must be today or earlier (Beirut time)'; end if;
 if p_amount_cents is null or p_amount_cents not between 1 and 100000000000 then raise exception 'Enter a positive amount'; end if;
 if char_length(coalesce(p_notes,''))>500 then raise exception 'Notes too long'; end if;
 select * into v_person from public.cafeteria_debt_people where id=p_person_id for update;
 if not found or not v_person.active or v_person.deleted_at is not null then raise exception 'Select an active, non-removed person'; end if;
 select * into v_existing from public.cafeteria_debt_entries where id=p_entry_id;
 if found then
  if v_existing.created_by=auth.uid() and v_existing.person_id=p_person_id
   and v_existing.entry_type=p_entry_type and v_existing.amount_cents=p_amount_cents
   and v_existing.entry_date=p_entry_date and v_existing.voided_at is null
   and v_existing.payment_channel is not distinct from p_payment_channel then return p_entry_id; end if;
  raise exception 'Transaction reference already used';
 end if;
 insert into public.cafeteria_debt_entries(id,person_id,entry_type,amount_cents,entry_date,notes,created_by,payment_channel)
  values(p_entry_id,p_person_id,p_entry_type,p_amount_cents,p_entry_date,btrim(coalesce(p_notes,'')),auth.uid(),p_payment_channel);
 insert into public.audit_logs(actor,action,entity,entity_id,after_data)
  values(auth.uid(),'CREATE','cafeteria_debt_entries',p_entry_id::text,jsonb_build_object('person_id',p_person_id,'entry_type',p_entry_type,
    'amount_cents',p_amount_cents,'entry_date',p_entry_date,'payment_channel',p_payment_channel));
 return p_entry_id;
end$$;
revoke all on function public.cafeteria_record_entry_with_channel(uuid,uuid,text,bigint,date,text,text) from public,anon;
grant execute on function public.cafeteria_record_entry_with_channel(uuid,uuid,text,bigint,date,text,text) to authenticated;
commit;
