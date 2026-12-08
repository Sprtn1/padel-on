-- Stage 1: owner identity and staff account display names.
-- Existing admin role remains for compatibility with legacy admin-only policies.
-- Owner identity must be assigned to the verified existing account by a trusted
-- deployment operator, not via the browser or the staff management endpoint.
alter table public.staff_profiles add column if not exists display_name text;
alter table public.staff_profiles add column if not exists is_owner boolean not null default false;
alter table public.staff_profiles add constraint staff_owner_must_be_admin check (not is_owner or role='admin');
alter table public.staff_profiles add constraint staff_display_name_length check (display_name is null or length(btrim(display_name)) between 1 and 80);
create unique index staff_single_owner on public.staff_profiles (is_owner) where is_owner;
revoke insert, update, delete, truncate on public.staff_profiles from anon, authenticated, public;
grant select, insert, update, delete on public.staff_profiles to service_role;
create or replace function public.protect_staff_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
 if (tg_op = 'DELETE' and old.is_owner)
 or (tg_op = 'UPDATE' and (old.is_owner or new.is_owner))
 or (tg_op = 'INSERT' and new.is_owner) then
  if current_user not in ('postgres','supabase_admin') then
   raise exception 'Owner account is protected' using errcode='42501';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;
revoke all on function public.protect_staff_owner() from public, anon, authenticated;
create trigger protect_staff_owner before insert or update or delete on public.staff_profiles
for each row execute function public.protect_staff_owner();
