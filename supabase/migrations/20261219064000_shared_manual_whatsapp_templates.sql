begin;
-- Singleton configuration only; no customer data, messages, storage or subscriptions.
create table if not exists public.manual_whatsapp_templates (
 id smallint primary key check (id=1),
 templates jsonb,
 revision integer not null default 1 check (revision>0),
 constraint manual_whatsapp_templates_valid check (
   templates is null or (
    jsonb_typeof(templates)='object'
    and templates ?& array['en','ar','private']
    and (templates - array['en','ar','private'])='{}'::jsonb
    and jsonb_typeof(templates->'en')='string'
    and jsonb_typeof(templates->'ar')='string'
    and jsonb_typeof(templates->'private')='string'
    and char_length(templates->>'en') between 1 and 2000
    and char_length(templates->>'ar') between 1 and 2000
    and char_length(templates->>'private') between 1 and 2000
    and (templates->>'en') like '%{{name}}%' and (templates->>'en') like '%{{date}}%' and (templates->>'en') like '%{{time}}%'
    and (templates->>'ar') like '%{{name}}%' and (templates->>'ar') like '%{{date}}%' and (templates->>'ar') like '%{{time}}%'
    and (templates->>'private') like '%{{coach}}%' and (templates->>'private') like '%{{date}}%' and (templates->>'private') like '%{{time}}%'
    and regexp_replace(templates->>'en','\{\{(name|date|time)\}\}','', 'g') !~ '[{}]'
    and regexp_replace(templates->>'ar','\{\{(name|date|time)\}\}','', 'g') !~ '[{}]'
    and regexp_replace(templates->>'private','\{\{(coach|date|time)\}\}','', 'g') !~ '[{}]'
   )
 )
);
insert into public.manual_whatsapp_templates(id) values(1) on conflict do nothing;
alter table public.manual_whatsapp_templates enable row level security;
revoke all on public.manual_whatsapp_templates from public,anon,authenticated;
grant select on public.manual_whatsapp_templates to authenticated;
grant update(templates,revision) on public.manual_whatsapp_templates to authenticated;
create policy manual_whatsapp_templates_read on public.manual_whatsapp_templates
 for select to authenticated
 using ((select public.staff_has_permission('reminders_view')) or (select public.is_admin()));
create policy manual_whatsapp_templates_update on public.manual_whatsapp_templates
 for update to authenticated
 using ((select public.is_admin()))
 with check ((select public.is_admin()));
commit;
