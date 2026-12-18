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
