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
