import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('all configurable staff workspaces are represented in the database, editor and endpoint',()=>{
 const manifest=JSON.parse(read('../docs/staff-permissions-manifest.json'));
 const app=read('../app.js'),edge=read('../supabase/functions/staff-user-management/index.ts'),sql=read('../supabase/migrations/20261208190000_staff_permissions_expansion.sql')+read('../supabase/migrations/20261214172500_cluba_usage.sql');
 for(const [page,actions] of Object.entries(manifest.sections)){
  assert.ok(actions.includes('view'));
  for(const action of actions){
   const key=page+'_'+action;
   assert.ok(edge.includes('"'+key+'"'),key);
   assert.ok(sql.includes("'"+key+"'"),key);
  }
 }
 assert.equal(Object.keys(manifest.sections).length,16);
 assert.match(app,/Object\.entries\(STAFF_PAGE_PERMISSIONS\)/);
 assert.match(app,/firstAllowedStaffTab/);
 assert.match(app,/completeReportAccess/);
 assert.match(sql,/staff_scope_read/);
 assert.match(sql,/staff_order_scope_read/);
 assert.match(sql,/Staff permission denied/);
});
