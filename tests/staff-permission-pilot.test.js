import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('owner self-edit requires identity match and password reauthentication',()=>{
 const edge=read('../supabase/functions/staff-user-management/index.ts');
 assert.match(edge,/ownerSelf=target\.is_owner&&actor\.is_owner&&target\.id===actor\.id/);
 assert.match(edge,/signInWithPassword/);
 assert.match(edge,/staff_owner_self_profile/);
 assert.match(read('../app.js'),/name="current_password"/);
});
test('permission pilot applies database restrictions and protects privileged accounts',()=>{
 const sql=read('../supabase/migrations/20261208161831_staff_owner_self_edit_and_permission_pilot.sql');
 assert.match(sql,/staff_has_permission/);
 assert.match(sql,/as restrictive/i);
 assert.match(sql,/other_add/);
 const edge=read('../supabase/functions/staff-user-management/index.ts');
 assert.match(edge,/action==="permissions"/);
 assert.match(edge,/eq\("role","staff"\)\.eq\("is_owner",false\)/);
 assert.match(read('../app.js'),/staff-permissions-form/);
});
