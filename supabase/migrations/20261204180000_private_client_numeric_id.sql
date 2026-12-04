-- Require canonical positive numerical IDs on new clients and ID changes.
-- Existing legacy IDs remain intact, including edits that leave the ID unchanged.
create or replace function public.private_validate_client_code()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if tg_op = 'UPDATE' then
  if new.client_code is not distinct from old.client_code then return new; end if;
 end if;
 if new.client_code is null or new.client_code !~ '^[1-9][0-9]{0,39}$' then
  raise exception using errcode='23514', message='Client ID must be a positive numerical ID (1 to 40 digits).';
 end if;
 return new;
end;
$$;
revoke all on function public.private_validate_client_code() from public;
drop trigger if exists private_client_code_required on public.private_clients;
create trigger private_client_code_required before insert or update of client_code
on public.private_clients for each row execute function public.private_validate_client_code();
