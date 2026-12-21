begin;
-- WhatsApp reminders for private coaching (PT) accounts with a negative balance.
-- Adds the 'pt_debt' kind to the reminder log, its read policy and the confirmation RPC.

alter table public.account_whatsapp_reminders drop constraint if exists account_whatsapp_reminders_kind_check;
alter table public.account_whatsapp_reminders add constraint account_whatsapp_reminders_kind_check
 check (kind in ('debt','pt_debt','bundle'));

drop policy if exists account_whatsapp_reminders_read on public.account_whatsapp_reminders;
create policy account_whatsapp_reminders_read on public.account_whatsapp_reminders
 for select to authenticated
 using ((select public.staff_has_permission('reminders_view')) and (
  (kind = 'debt' and (select public.staff_has_permission('debts_view'))) or
  (kind in ('bundle','pt_debt') and (select public.staff_has_permission('private-clients_view')))));

create or replace function public.confirm_account_whatsapp_reminder(
 p_kind text, p_account_id uuid, p_cycle_key text, p_phone text, p_save_contact boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_saved public.account_whatsapp_reminders%rowtype;
 v_phone text := btrim(coalesce(p_phone, ''));
 v_contact_saved boolean := false;
begin
 if auth.uid() is null or not coalesce(public.staff_has_permission('reminders_view'), false) then
  raise exception 'Reminders access required' using errcode = '42501';
 end if;
 if p_kind = 'debt' then
  if not coalesce(public.staff_has_permission('debts_view'), false) then
   raise exception 'Cafeteria Debts access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cafeteria_debt_people where id = p_account_id and deleted_at is null) then
   raise exception 'Cafeteria account not found. Refresh the list.';
  end if;
 elsif p_kind in ('bundle','pt_debt') then
  if not coalesce(public.staff_has_permission('private-clients_view'), false) then
   raise exception 'Private Sessions access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.private_clients where id = p_account_id and deleted_at is null) then
   raise exception 'Private client not found. Refresh the list.';
  end if;
 else
  raise exception 'Unknown reminder type';
 end if;
 if char_length(coalesce(p_cycle_key, '')) > 64 then raise exception 'Invalid reminder reference'; end if;

 if coalesce(p_save_contact, false) then
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'Invalid WhatsApp number'; end if;
  begin
   if p_kind = 'debt' then
    update public.cafeteria_debt_people set contact = v_phone where id = p_account_id and contact is distinct from v_phone;
   else
    update public.private_clients set contact = v_phone where id = p_account_id and contact is distinct from v_phone;
   end if;
   v_contact_saved := true;
  exception when others then
   v_contact_saved := false;
  end;
 end if;

 insert into public.account_whatsapp_reminders(kind, account_id, cycle_key, sent_at, sent_by)
 values (p_kind, p_account_id, coalesce(p_cycle_key, ''), now(), auth.uid())
 on conflict (kind, account_id) do update set cycle_key = excluded.cycle_key, sent_at = excluded.sent_at,
  sent_by = excluded.sent_by, send_count = public.account_whatsapp_reminders.send_count + 1
 returning * into v_saved;
 return jsonb_build_object('sent_at', v_saved.sent_at, 'cycle_key', v_saved.cycle_key, 'contact_saved', v_contact_saved);
end $$;
revoke all on function public.confirm_account_whatsapp_reminder(text, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.confirm_account_whatsapp_reminder(text, uuid, text, text, boolean) to authenticated;
commit;
