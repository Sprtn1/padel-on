import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderNavigation} from '../lib/navigation.js';
import {canAccessTab} from '../lib/hash-routing.js';
test('Desktop and mobile navigation hide reminders for normal staff without affecting courts',()=>{
 for(const mobile of [false,true])for(const role of ['staff','admin']){
  const html=renderNavigation('court-timetable',()=>'',mobile,role==='admin',mobile?'mobile':'desktop',tab=>canAccessTab(tab,role));
  assert.equal(html.includes('data-tab="reminders"'),role==='admin');
  assert.match(html,/data-tab="court-timetable"/);
 }
});
test('Database migration restricts all reminder policies and confirmation entry point to active administrators',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261218124500_admin_only_whatsapp_reminders.sql',import.meta.url),'utf8');
 assert.match(sql,/alter policy manual_reminder_read[\s\S]*?using \(\(select public\.is_admin\(\)\)\)/);
 assert.match(sql,/alter policy manual_reminder_insert[\s\S]*?with check \(\(select public\.is_admin\(\)\)/);
 assert.match(sql,/alter policy manual_reminder_update[\s\S]*?using \(\(select public\.is_admin\(\)\)\)\s*with check \(\(select public\.is_admin\(\)\)/);
 assert.match(sql,/security invoker[\s\S]*?if not coalesce\(public\.is_admin\(\),false\) then[\s\S]*?42501/);
 assert.doesNotMatch(sql,/staff_has_permission|security definer/i);
});

test('Explicit grants reveal desktop and mobile navigation, without exposing other administrator workspaces',()=>{
 for(const mobile of [false,true]){
  const allowed=tab=>canAccessTab(tab,'staff',true);
  const html=renderNavigation('reminders',()=>'',mobile,false,mobile?'mobile':'desktop',allowed,true);
  assert.match(html,/data-tab="reminders"/);
  assert.doesNotMatch(html,/data-tab="(?:users|logs|cafeteria-payments)"/);
 }
});
test('New grants are opt-in, respect prerequisite permissions, and are checked by the database',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261218193000_delegated_reminders_and_bundle_expiry.sql',import.meta.url),'utf8');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=app.indexOf('function staffPermission('),end=app.indexOf('function canAccessTab(',start);
 const evaluate=new Function('state',app.slice(start,end)+'return staffPermission');
 const allow=(page_permissions,key,role='staff',suspended=false)=>evaluate({staff:{role,page_permissions,suspended}})(key);
 for(const key of ['reminders_view','private-clients_expire']){
  assert.equal(allow({},key),false);
  assert.equal(allow({[key]:true},key),true);
  assert.equal(allow({[key]:true},key,'staff',true),false);
  assert.equal(allow({},key,'admin'),true);
  assert.equal(allow({[key]:false},key),false);
 }
 assert.equal(allow({reminders_view:true,'court-timetable_view':false},'reminders_view'),false);
 assert.equal(allow({'private-clients_expire':true,'private-clients_confirm':false},'private-clients_expire'),false);
 assert.equal(allow({'private-clients_expire':true,'private-clients_view':false},'private-clients_expire'),false);
 assert.equal(allow({},'cluba-usage_add'),true);
 assert.match(sql,/when p_permission='reminders_view' then coalesce\(\(p\.page_permissions->>'reminders_view'\)::boolean,false\)/);
 assert.match(sql,/when p_permission='private-clients_expire' then coalesce\(\(p\.page_permissions->>'private-clients_expire'\)::boolean,false\)/);
 assert.match(sql,/alter policy manual_reminder_read[\s\S]*?using \(\(select public\.staff_has_permission\('reminders_view'\)\)\)/);
 assert.match(sql,/alter policy manual_reminder_insert[\s\S]*?with check \(\(select public\.staff_has_permission\('reminders_view'\)\)/);
 assert.match(sql,/alter policy manual_reminder_update[\s\S]*?using \(\(select public\.staff_has_permission\('reminders_view'\)\)\)\s*with check \(\(select public\.staff_has_permission\('reminders_view'\)\)/);
 assert.match(sql,/if not coalesce\(public\.staff_has_permission\('reminders_view'\),false\) then/);
 assert.match(sql,/not public\.staff_has_permission\('private-clients_expire'\)/);
 const edge=readFileSync(new URL('../supabase/functions/staff-user-management/index.ts',import.meta.url),'utf8');
 assert.match(edge,/"reminders_view"/);assert.match(edge,/"private-clients_expire"/);
 assert.match(edge,/\.eq\("role","staff"\)\.eq\("is_owner",false\)/);
});

test('Users disables dependent controls immediately and never silently re-grants them',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=app.indexOf('function staffPermissionDependencies('),end=app.indexOf("document.addEventListener('change',event=>",start);
 const update=new Function(app.slice(start,end)+'return updateStaffPermissionInputs')();
 const keys=['court-timetable_view','reminders_view','private-clients_view','private-clients_confirm','private-clients_expire','cluba-usage_view','cluba-usage_add'];
 const inputs=keys.map(name=>({name,checked:true,disabled:false}));
 const form={querySelectorAll:()=>inputs,elements:{namedItem:name=>inputs.find(i=>i.name===name)}};
 const get=name=>form.elements.namedItem(name);
 get('court-timetable_view').checked=false;get('private-clients_confirm').checked=false;get('cluba-usage_view').checked=false;
 update(form);
 for(const key of ['reminders_view','private-clients_expire','cluba-usage_add']){assert.equal(get(key).disabled,true);assert.equal(get(key).checked,false);}
 get('court-timetable_view').checked=true;update(form);
 assert.equal(get('reminders_view').disabled,false);assert.equal(get('reminders_view').checked,false);
});
test('Privileged bundle wrappers check permissions before reading records; existing RLS scope is retained',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261218193000_delegated_reminders_and_bundle_expiry.sql',import.meta.url),'utf8');
 const direct=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.private_log_bundle_entry'),sql.indexOf('CREATE OR REPLACE FUNCTION public.club_private_training_complete_bundle'));
 const training=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.club_private_training_complete_bundle'));
 assert.match(direct,/staff_has_permission\('private-clients_add'\)[\s\S]*?select \* into v_existing/);
 assert.match(training,/staff_has_permission\('court-timetable_manage'\)[\s\S]*?staff_has_permission\('private-clients_confirm'\)[\s\S]*?staff_has_permission\('private-clients_add'\)[\s\S]*?select private_client_id/);
 assert.match(sql,/alter policy nazih_insert[\s\S]*?created_by=\(select auth.uid\(\)\)/);
 assert.match(sql,/alter policy staff_read_profile[\s\S]*?id=\(select auth.uid\(\)\) and not suspended/);
});
test('Versioned bootstraps reuse release-specific assets rather than generating a new version on repeat loads',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const bootstrap=readFileSync(new URL('../bootstrap.js',import.meta.url),'utf8');
 const version=html.match(/bootstrap\.js\?v=([\w-]+)/)?.[1];
 assert.ok(version);
 const versionSource=bootstrap.match(/const v = (.*);/)?.[1];
 assert.ok(versionSource);
 const evaluate=new Function('URL','Date', 'return ('+versionSource.replace('import.meta.url','"https://example.com/bootstrap.js?v='+version+'"')+')');
 assert.equal(evaluate(URL,Date),version);
});
