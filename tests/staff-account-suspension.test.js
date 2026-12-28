import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('suspension excludes the owner, and only the owner can suspend an administrator',()=>{
 const edge=read('../supabase/functions/staff-user-management/index.ts');
 assert.match(edge,/target\.is_owner\|\|target\.id===actor\.id\|\|\(target\.role!=="staff"&&!actor\.is_owner\)/);
 assert.match(edge,/!actor\|\|actor\.suspended/);
 const migration=read('../supabase/migrations/20261208183500_staff_account_suspension.sql');
 assert.match(migration,/staff_owner_cannot_be_suspended/);
 assert.match(migration,/where id=auth.uid\(\) and not suspended/);
 assert.match(migration,/staff_sync_read/);
 assert.match(read('../app.js'),/data-staff-user-suspend/);
});
