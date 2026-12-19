-- Only confirmed reminder name corrections; no messages, bookings, polling or realtime.
begin;
create table public.reminder_contacts (
 phone text primary key check (phone ~ '^[1-9][0-9]{6,14}$'),
 english_name text not null check (char_length(english_name) between 1 and 60 and english_name !~ '[[:cntrl:]]'),
 arabic_name text check (char_length(arabic_name) between 1 and 60 and arabic_name ~ '[؀-ۿ]' and arabic_name !~ '[[:cntrl:]]')
);
create table public.reminder_name_dictionary (
 english_key text primary key check (char_length(english_key) between 1 and 60 and english_key=lower(english_key) and english_key !~ '[[:space:][:cntrl:]]'),
 arabic_name text not null check (char_length(arabic_name) between 1 and 60 and arabic_name ~ '[؀-ۿ]' and arabic_name !~ '[[:cntrl:]]')
);
alter table public.reminder_contacts enable row level security;
alter table public.reminder_name_dictionary enable row level security;
revoke all on public.reminder_contacts, public.reminder_name_dictionary from public,anon,authenticated;
grant select,insert,update on public.reminder_contacts,public.reminder_name_dictionary to authenticated;
create policy reminder_contacts_read on public.reminder_contacts for select to authenticated using ((select public.staff_has_permission('reminders_view')));
create policy reminder_contacts_insert on public.reminder_contacts for insert to authenticated with check ((select public.staff_has_permission('reminders_view')));
create policy reminder_contacts_update on public.reminder_contacts for update to authenticated using ((select public.staff_has_permission('reminders_view'))) with check ((select public.staff_has_permission('reminders_view')));
create policy reminder_dictionary_read on public.reminder_name_dictionary for select to authenticated using ((select public.staff_has_permission('reminders_view')));
create policy reminder_dictionary_insert on public.reminder_name_dictionary for insert to authenticated with check ((select public.staff_has_permission('reminders_view')));
create policy reminder_dictionary_update on public.reminder_name_dictionary for update to authenticated using ((select public.staff_has_permission('reminders_view'))) with check ((select public.staff_has_permission('reminders_view')));

-- Both lookups in a single request. Only return matching keys, not the directory.
create function public.reminder_names_lookup(p_phones text[],p_names text[])
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if not coalesce(public.staff_has_permission('reminders_view'),false) then raise exception 'Reminders access required' using errcode='42501'; end if;
 if coalesce(cardinality(p_phones),0)>150 or coalesce(cardinality(p_names),0)>150 then raise exception 'Too many reminder lookup keys'; end if;
 with contacts as (
   select c.phone,c.english_name,c.arabic_name from public.reminder_contacts c where c.phone=any(p_phones)
 ), dictionary as (
   select d.english_key,d.arabic_name from public.reminder_name_dictionary d
   where d.english_key=any(p_names) or d.english_key in (select lower(split_part(english_name,' ',1)) from contacts)
 )
 select jsonb_build_object('contacts',coalesce((select jsonb_agg(to_jsonb(c)) from contacts c),'[]'::jsonb),
 'dictionary',coalesce((select jsonb_agg(to_jsonb(d)) from dictionary d),'[]'::jsonb)) into result;
 return result;
end $$;
revoke all on function public.reminder_names_lookup(text[],text[]) from public,anon,authenticated;
grant execute on function public.reminder_names_lookup(text[],text[]) to authenticated;

-- Reuse the existing revision and access checks. Name learning and the
-- confirmation are atomic; no additional network call when staff mark as sent.
create function public.confirm_manual_reminder_with_names(
 p_reservation_id uuid,p_booking_revision integer,p_phone text,p_english_name text,p_arabic_name text,p_learn boolean
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; en text:=btrim(p_english_name); ar text:=nullif(btrim(p_arabic_name),''); k text;
begin
 if not coalesce(public.staff_has_permission('reminders_view'),false) then raise exception 'Reminders access required' using errcode='42501'; end if;
 k:=lower(split_part(en,' ',1));
 if en is null or char_length(en) not between 1 and 60 or en ~ '[[:cntrl:]]' or k !~ '^[[:alpha:]][[:alpha:]''’–-]*$' then raise exception 'Invalid English first name'; end if;
 if p_learn and ar is null then raise exception 'Arabic correction required'; end if;
 result:=public.confirm_manual_whatsapp_reminder(p_reservation_id,p_booking_revision);
 if p_phone is not null then
   insert into public.reminder_contacts as c(phone,english_name,arabic_name) values(p_phone,en,ar)
   on conflict(phone) do update set english_name=excluded.english_name,
    arabic_name=coalesce(excluded.arabic_name,case when lower(split_part(c.english_name,' ',1))=k then c.arabic_name end)
   where c.english_name is distinct from excluded.english_name
      or (excluded.arabic_name is not null and c.arabic_name is distinct from excluded.arabic_name);
 end if;
 if p_learn then
   insert into public.reminder_name_dictionary as d(english_key,arabic_name) values(k,ar)
   on conflict(english_key) do update set arabic_name=excluded.arabic_name
   where d.arabic_name is distinct from excluded.arabic_name;
 end if;
 return result;
end $$;
revoke all on function public.confirm_manual_reminder_with_names(uuid,integer,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.confirm_manual_reminder_with_names(uuid,integer,text,text,text,boolean) to authenticated;
commit;
