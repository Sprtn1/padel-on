import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../lib/cafeteria-finances.js',import.meta.url),'utf8');
test('Both existing and skipped sync conflicts have individual resolution controls',()=>{
 for(const action of ['cafe-sync-use-remote','cafe-sync-skipped-local','cafe-sync-skipped-remote','cafe-review-sync-blocker']) {
  assert.ok(src.includes('data-action="'+action+'"'));
  assert.ok(src.includes("case '"+action+"'"));
 }
 assert.match(src,/!syncIssueCount\(\)\|\|matchpointIssuesError\|\|writing/);
 assert.match(src,/blocking\.length\?await api\.rpc\('matchpoint_resolve_skipped'/);
});
