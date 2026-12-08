import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('suspended login clears credentials and renders an explicit alert without awaiting logout',()=>{
 const app=read('../app.js');
 const deny=app.slice(app.indexOf('function denyStaffAccess('),app.indexOf('async function loadData('));
 assert.match(deny,/void api\.signOut\(\)/);
 assert.match(deny,/renderAuth\(message\)/);
 assert.match(app,/if\(!profiles\.length\|\|profiles\[0\]\.suspended\)/);
 assert.match(app,/Your account has been suspended/);
 assert.match(app,/finally\{working=false;if\(button\.isConnected\)\{button\.disabled=false/);
});
test('login status is scoped to authenticated identity and auth network calls time out',()=>{
 const sql=read('../supabase/migrations/20261208192000_staff_login_status.sql');
 assert.match(sql,/where id=auth\.uid\(\)/);
 assert.match(sql,/revoke all .* from public,anon,authenticated/);
 assert.match(sql,/grant execute .* to authenticated/);
 assert.match(read('../lib/api.js'),/\(read\|\|authRequest\)\?new AbortController/);
});
