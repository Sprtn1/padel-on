\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function public.is_staff() returns boolean language sql stable as $$ select current_setting('test.staff',true)='yes' $$;
create table public.cafeteria_debt_people(id uuid primary key,name text not null,active boolean not null default true,deleted_at timestamptz);
create table public.cafeteria_debt_entries(id uuid primary key,person_id uuid references public.cafeteria_debt_people(id),entry_type text not null,amount_cents bigint not null,entry_date date not null,notes text,created_by uuid not null,voided_at timestamptz,voided_by uuid,void_reason text);
create table public.whish_ledger_entries(id uuid primary key,entry_date date not null,entry_type text not null,name text not null,amount_cents bigint not null,created_by uuid not null,voided_at timestamptz,voided_by uuid,void_reason text);
create table public.audit_logs(actor uuid,action text,entity text,entity_id text,after_data jsonb);
insert into public.cafeteria_debt_people(id,name) values('00000000-0000-0000-0000-000000000001','Synthetic');
insert into public.cafeteria_debt_entries(id,person_id,entry_type,amount_cents,entry_date,created_by) values('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001','payment',100,current_date,'00000000-0000-0000-0000-000000000002');
\ir ../supabase/migrations/20261207162810_cafeteria_account_payment_channels.sql
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select set_config('test.staff','yes',false);
set role authenticated;
select public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','payment',3200,current_date,'test','whish');
select public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','payment',3200,current_date,'retry','whish');
select public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001','payment',4000,current_date,'test','cash');
select public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000001','charge',2500,current_date,'test',null);
do $$begin
 begin perform public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','payment',3200,current_date,'retry','cash');raise exception 'Unexpected success';exception when others then if sqlerrm not like '%reference already used%' then raise;end if;end;
 begin perform public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001','payment',100,current_date,'legacy','whish');raise exception 'Unexpected success';exception when others then if sqlerrm not like '%reference already used%' then raise;end if;end;
 begin perform public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000001','payment',100,current_date,'invalid',null);raise exception 'Unexpected success';exception when others then if sqlerrm not like '%valid payment method%' then raise;end if;end;
end$$;
reset role;
do $$begin
 if (select count(*) from public.whish_ledger_entries)<>1 or (select sum(amount_cents) from public.whish_ledger_entries)<>3200 then raise exception 'Wallet totals changed or duplicated';end if;
 if (select count(*) from public.audit_logs)<>3 then raise exception 'Audit or idempotency failed';end if;
 if (select payment_channel from public.cafeteria_debt_entries where id='00000000-0000-0000-0000-000000000010') is not null then raise exception 'Legacy payment altered';end if;
 if has_function_privilege('anon','public.cafeteria_record_entry_with_channel(uuid,uuid,text,bigint,date,text,text)','execute') then raise exception 'Anonymous RPC grant';end if;
 begin update public.whish_ledger_entries set amount_cents=1;raise exception 'Unexpected direct wallet correction';exception when others then if sqlerrm not like '%Correct linked Whish receipts%' then raise;end if;end;
end$$;
update public.cafeteria_debt_entries set voided_at=now(),voided_by=auth.uid() where id='00000000-0000-0000-0000-000000000011';
do $$begin if exists(select 1 from public.whish_ledger_entries where voided_at is null) then raise exception 'Linked receipt not voided';end if;end$$;
select set_config('test.staff','no',false);
set role authenticated;
do $$begin begin perform public.cafeteria_record_entry_with_channel('00000000-0000-0000-0000-000000000015','00000000-0000-0000-0000-000000000001','payment',100,current_date,'forbidden','whish');raise exception 'Unexpected success';exception when others then if sqlerrm not like '%Authorized staff only%' then raise;end if;end;end$$;
reset role;
select 'Account channel SQL tests passed' as result;
