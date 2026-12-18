import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadCache} from '../lib/read-cache.js';
import {ALL,shouldReadDataset} from '../lib/refresh-policy.js';
const apiSource=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
const appSource=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('Expiry RPC preserves unrelated live and historical cache entries',async()=>{
 const cache=()=>{const c=createReadCache();c.enable(true);for(const table of ['private_ledger_entries','audit_logs','private_clients','private_coaches','padel_court_reservations','cafeteria_finance_entries'])c.put(table,table,[{id:table}],c.generation());return c;};
 const readCache=cache(),historicalCache=cache(),calls=[];
 const start=apiSource.indexOf('export async function request('),end=apiSource.indexOf('export function historicalSearchRead',start);
 assert.ok(start>=0&&end>start);
 const build=new Function('token','SUPABASE_PUBLISHABLE_KEY','READ_ONLY_RPCS','readCache','historicalCache','fetchJSON','base',apiSource.slice(start,end).replace('export async function','async function')+'return request;');
 const request=build(async()=> 'token','key',new Set(),readCache,historicalCache,async(...args)=>{calls.push(args);return 100;},'https://test.invalid');
 await request('POST','rpc/private_expire_bundle',{p_expected_balance:100});
 assert.equal(calls.length,1);
 for(const c of [readCache,historicalCache]){
  for(const table of ['private_ledger_entries','audit_logs'])assert.equal(c.get(table,table),undefined);
  for(const table of ['private_clients','private_coaches','padel_court_reservations','cafeteria_finance_entries'])assert.deepEqual(c.get(table,table),[{id:table}]);
 }
});
test('Expiry refresh selects ledger only; cold or incomplete data still loads safely',()=>{
 const block=appSource.slice(appSource.indexOf("case 'private-expire-bundle':"),appSource.indexOf("case 'private-complete-training':"));
 assert.ok(block.includes("loadPrivateClients({background:true,tables:['private_ledger_entries']})"));
 const tables=['private_ledger_entries'], candidates=['private_clients','private_coaches','private_ledger_entries','padel_court_reservations'];
 const reads=loaded=>candidates.filter(table=>shouldReadDataset({background:true,loaded,tables,table,knownTables:ALL}));
 assert.deepEqual(reads(true),tables);assert.deepEqual(reads(false),candidates);
});

import {privateBundleExpiry} from '../lib/private-history.js';
const bundle={id:'b',size:6,sessions:1,closed:false,rows:[{entry:{entry_type:'session',entry_date:'2026-10-31'}}]};
test('Frozen days extend calendar-month expiry and grace, including multiple pauses',()=>{
 const history=[{bundle_id:'b',frozen_on:'2026-11-01',resumed_on:'2026-11-11'},{bundle_id:'b',frozen_on:'2026-12-01',resumed_on:null,reason:'Travel'},{bundle_id:'old',frozen_on:'2026-10-01',resumed_on:'2026-11-01'}];
 const first=privateBundleExpiry(bundle,'2026-12-18',history);
 const next=privateBundleExpiry(bundle,'2026-12-19',history);
 assert.equal(first.status,'frozen');assert.equal(first.freeze.days,27);
 assert.equal(first.daysLeft,next.daysLeft);
 assert.equal(first.expires,'2027-01-27');assert.equal(first.graceEnds,'2027-02-06');
 history[1].resumed_on='2026-12-19';
 const resumed=privateBundleExpiry(bundle,'2026-12-19',history);
 assert.equal(resumed.status,'active');assert.equal(resumed.expires,'2027-01-28');
 assert.equal(privateBundleExpiry(bundle,'2027-02-08',history).status,'review');
});
test('Frozen bundle protection is enforced in the expiry and all ledger insertion paths',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261218193000_delegated_reminders_and_bundle_expiry.sql',import.meta.url),'utf8');
 assert.match(sql,/private_set_bundle_freeze[\s\S]*?staff_has_permission\('private-clients_freeze'\)/);
 assert.match(sql,/private_guard_frozen_bundle[\s\S]*?('session','bundle_expire','balance_close')/);
 assert.match(sql,/create trigger private_guard_frozen_bundle before insert on public.private_ledger_entries/);
 assert.match(sql,/private_expire_bundle[\s\S]*?not public.is_admin\(\)[\s\S]*?Frozen bundle cannot be cleared/);
 assert.match(sql,/v_frozen_days\+10/);
 assert.match(sql,/private_guard_frozen_bundle_correction before update/);
 assert.match(sql,/new.bundle_id is distinct from \(v_active->>'bundle_id'\)::uuid/);
 assert.doesNotMatch(sql,/\bas \$(?!\$|function\$)\s*\n|end \$;/);
 assert.doesNotMatch(sql,/'private-clients_expire'/);
});
test('Freeze mutation invalidates only client and audit caches',async()=>{
 const cache=()=>{const c=createReadCache();c.enable(true);for(const table of ['private_clients','audit_logs','private_ledger_entries','private_coaches','padel_court_reservations'])c.put(table,table,[{id:table}],c.generation());return c;};
 const readCache=cache(),historicalCache=cache(),calls=[];
 const start=apiSource.indexOf('export async function request('),end=apiSource.indexOf('export function historicalSearchRead',start);
 const build=new Function('token','SUPABASE_PUBLISHABLE_KEY','READ_ONLY_RPCS','readCache','historicalCache','fetchJSON','base',apiSource.slice(start,end).replace('export async function','async function')+'return request;');
 const request=build(async()=> 'token','key',new Set(),readCache,historicalCache,async(...args)=>{calls.push(args);return [];},'https://test.invalid');
 await request('POST','rpc/private_set_bundle_freeze',{p_resume:false});
 assert.equal(calls.length,1);
 for(const c of [readCache,historicalCache]){
  for(const table of ['private_clients','audit_logs'])assert.equal(c.get(table,table),undefined);
  for(const table of ['private_ledger_entries','private_coaches','padel_court_reservations'])assert.deepEqual(c.get(table,table),[{id:table}]);
 }
});

test('Activity feed migration preserves regex anchors, currency strings and one transaction',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261218193000_delegated_reminders_and_bundle_expiry.sql',import.meta.url),'utf8');
 assert.equal(sql.split('\n').filter(line=>line==='commit;').length,1);
 assert.ok(sql.includes("'^[0-9]+$'"));
 assert.ok(sql.includes("'$'||to_char"));
 assert.match(sql,/Froze bundle for/);
 assert.match(sql,/Resumed bundle for/);
});
