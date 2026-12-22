-- Cafeteria Debts: a debt paid by Whish counts as Goods Sold on the day it is paid
-- (Jad, 2026-12-22). Until now the linked Whish deposit was named after the person and
-- was left out of the day's Whish box, Goods Sold, the Arabic PDF, Reports and the
-- app's Whish balance, so that money was never counted.
--
-- From now on a Whish debt payment writes a Whish deposit named exactly "Goods Sold"
-- (printed as مبيع متفرقات), linked through the new column goods_from_debt_entry_id.
-- Every screen already counts Whish deposits whose source_cafeteria_debt_entry_id is
-- empty, so no read changes are needed and the new deposit is counted once.
--
-- History is not altered: the earlier linked deposits keep their name and their
-- source_cafeteria_debt_entry_id, so they stay out of past days exactly as before.
-- Voiding the debt payment (or moving it to cash) still voids its Whish deposit, and
-- the deposit can only be corrected through Cafeteria Debts.
begin;

alter table public.whish_ledger_entries add column if not exists goods_from_debt_entry_id uuid
 references public.cafeteria_debt_entries(id) on delete restrict;
create unique index if not exists whish_debt_goods_active_unique
 on public.whish_ledger_entries(goods_from_debt_entry_id)
 where goods_from_debt_entry_id is not null and voided_at is null;

create or replace function public.cafeteria_sync_whish_receipt()
 returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.entry_type='payment' and new.payment_channel='whish' and new.voided_at is null then
  if not exists(select 1 from public.whish_ledger_entries
    where (source_cafeteria_debt_entry_id=new.id or goods_from_debt_entry_id=new.id) and voided_at is null) then
   insert into public.whish_ledger_entries(id,entry_date,entry_type,name,amount_cents,created_by,goods_from_debt_entry_id)
    values(gen_random_uuid(),new.entry_date,'deposit','Goods Sold',new.amount_cents,new.created_by,new.id)
    on conflict (goods_from_debt_entry_id) where goods_from_debt_entry_id is not null and voided_at is null do nothing;
  end if;
 else
  if exists(select 1 from public.whish_ledger_entries
    where (source_cafeteria_debt_entry_id=new.id or goods_from_debt_entry_id=new.id) and voided_at is null) then
   update public.whish_ledger_entries set voided_at=now(),voided_by=coalesce(auth.uid(),new.voided_by),
    void_reason='Linked cafeteria payment voided or moved to cash'
    where (source_cafeteria_debt_entry_id=new.id or goods_from_debt_entry_id=new.id) and voided_at is null;
  end if;
 end if;
 return new;
end$$;
revoke all on function public.cafeteria_sync_whish_receipt() from public,anon,authenticated;

create or replace function public.whish_protect_cafeteria_receipt()
 returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if (old.source_cafeteria_debt_entry_id is not null or old.goods_from_debt_entry_id is not null) and pg_trigger_depth()<=1 then
  raise exception 'Correct linked Whish receipts through Cafeteria Debts';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end$$;
revoke all on function public.whish_protect_cafeteria_receipt() from public,anon,authenticated;

commit;
