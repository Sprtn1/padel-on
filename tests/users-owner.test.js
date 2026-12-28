import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tabs,NAV_SECTIONS,renderNavigation} from '../lib/navigation.js';
import {canAccessTab,resolveTabFromHash} from '../lib/hash-routing.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Users appears directly after Reports in Management & System, only for admins',()=>{
 const ids=tabs.map(t=>t[0]); assert.equal(ids[ids.indexOf('reports')+1],'users');
 assert.deepEqual(NAV_SECTIONS.find(s=>s.id==='system').tabs,['top-days','court-heatmap','reports','users','settings','logs']);
 for(const mobile of [true,false]){
  assert.match(renderNavigation('users',()=>'',mobile,true),/data-tab="users"/);
  assert.doesNotMatch(renderNavigation('users',()=>'',mobile,false),/data-tab="users"/);
 }
 assert.equal(canAccessTab('users',null),false);
 assert.equal(resolveTabFromHash('#users','staff'),'dashboard');
});
test('Staged backend validates caller identity and protects owner before any target change',()=>{
 const edge=read('../supabase/functions/staff-user-management/index.ts');
 assert.match(edge,/auth\.getUser\(jwt\)/);
 assert.match(edge,/if\(actor\.role!=="admin"\)return failure\("Administrator access required",403\)/);
 assert.match(edge,/target\.is_owner\|\|target\.id===actor\.id/);
 assert.match(edge,/role:"staff",display_name:displayName,is_owner:false/);
 assert.ok(edge.indexOf('if(!ownerSelf&&(target.is_owner')>0&&edge.indexOf('if(!ownerSelf&&(target.is_owner')<edge.lastIndexOf('auth.admin.updateUserById(target.id'));
 const migration=read('../supabase/migrations/20261208181000_staff_user_owner_identity.sql');
 assert.match(migration,/create unique index staff_single_owner/);
 assert.match(migration,/revoke insert, update, delete, truncate/);
 assert.match(migration,/Owner account is protected/);
});
test('Display name and protected owner identity appear in the header',()=>{
 const app=read('../app.js');
 assert.match(app,/state\.staff\?\.display_name\|\|state\.staff\?\.email/);
 assert.match(app,/state\.staff\?\.is_owner\?'owner'/);
 assert.match(app,/case'users':return usersPage\(\)/);
});
