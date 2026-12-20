begin;
-- Debt and coaching-bundle WhatsApp reminders (manual: staff press Send in WhatsApp).
-- Stores one row per reminded account (latest send only), never message text.

-- Optional WhatsApp number for cafeteria debt accounts (private clients already have `contact`).
alter table public.cafeteria_debt_people add column if not exists contact text not null default ''
 check (char_length(contact) <= 64);

create table if not exists public.account_whatsapp_reminders (
 kind text not null check (kind in ('debt','bundle')),
 account_id uuid not null,
 cycle_key text not null default '' check (char_length(cycle_key) <= 64),
 sent_at timestamptz not null default now(),
 sent_by uuid not null references auth.users(id),
 send_count integer not null default 1 check (send_count > 0),
 primary key (kind, account_id)
);
alter table public.account_whatsapp_reminders enable row level security;
revoke all on public.account_whatsapp_reminders from public, anon, authenticated;
grant select on public.account_whatsapp_reminders to authenticated;
drop policy if exists account_whatsapp_reminders_read on public.account_whatsapp_reminders;
create policy account_whatsapp_reminders_read on public.account_whatsapp_reminders
 for select to authenticated
 using ((select public.staff_has_permission('reminders_view')) and (
  (kind = 'debt' and (select public.staff_has_permission('debts_view'))) or
  (kind = 'bundle' and (select public.staff_has_permission('private-clients_view')))));

-- Record a send after staff confirm they pressed Send. Optionally saves the verified number
-- to the account; a contact that cannot be saved never blocks the confirmation.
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
 elsif p_kind = 'bundle' then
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

-- Shared templates: allow the optional debt/bundle messages alongside the original three.
alter table public.manual_whatsapp_templates drop constraint if exists manual_whatsapp_templates_valid;
alter table public.manual_whatsapp_templates add constraint manual_whatsapp_templates_valid check (
 templates is null or (
  jsonb_typeof(templates) = 'object'
  and templates ?& array['en','ar','private']
  and (templates - array['en','ar','private','debt_en','debt_ar','bundle_en','bundle_ar']) = '{}'::jsonb
  and jsonb_typeof(templates->'en') = 'string'
  and jsonb_typeof(templates->'ar') = 'string'
  and jsonb_typeof(templates->'private') = 'string'
  and char_length(templates->>'en') between 1 and 2000
  and char_length(templates->>'ar') between 1 and 2000
  and char_length(templates->>'private') between 1 and 2000
  and (templates->>'en') like '%{{name}}%' and (templates->>'en') like '%{{date}}%' and (templates->>'en') like '%{{time}}%'
  and (templates->>'ar') like '%{{name}}%' and (templates->>'ar') like '%{{date}}%' and (templates->>'ar') like '%{{time}}%'
  and (templates->>'private') like '%{{coach}}%' and (templates->>'private') like '%{{date}}%' and (templates->>'private') like '%{{time}}%'
  and regexp_replace(templates->>'en','\{\{(name|date|time)\}\}','', 'g') !~ '[{}]'
  and regexp_replace(templates->>'ar','\{\{(name|date|time)\}\}','', 'g') !~ '[{}]'
  and regexp_replace(templates->>'private','\{\{(coach|date|time)\}\}','', 'g') !~ '[{}]'
  and (not templates ? 'debt_en' or (jsonb_typeof(templates->'debt_en') = 'string' and char_length(templates->>'debt_en') between 1 and 2000
   and (templates->>'debt_en') like '%{{name}}%' and (templates->>'debt_en') like '%{{amount}}%'
   and regexp_replace(templates->>'debt_en','\{\{(name|amount)\}\}','', 'g') !~ '[{}]'))
  and (not templates ? 'debt_ar' or (jsonb_typeof(templates->'debt_ar') = 'string' and char_length(templates->>'debt_ar') between 1 and 2000
   and (templates->>'debt_ar') like '%{{name}}%' and (templates->>'debt_ar') like '%{{amount}}%'
   and regexp_replace(templates->>'debt_ar','\{\{(name|amount)\}\}','', 'g') !~ '[{}]'))
  and (not templates ? 'bundle_en' or (jsonb_typeof(templates->'bundle_en') = 'string' and char_length(templates->>'bundle_en') between 1 and 2000
   and (templates->>'bundle_en') like '%{{name}}%' and (templates->>'bundle_en') like '%{{details}}%'
   and regexp_replace(templates->>'bundle_en','\{\{(name|details)\}\}','', 'g') !~ '[{}]'))
  and (not templates ? 'bundle_ar' or (jsonb_typeof(templates->'bundle_ar') = 'string' and char_length(templates->>'bundle_ar') between 1 and 2000
   and (templates->>'bundle_ar') like '%{{name}}%' and (templates->>'bundle_ar') like '%{{details}}%'
   and regexp_replace(templates->>'bundle_ar','\{\{(name|details)\}\}','', 'g') !~ '[{}]'))
 )
);
commit;
