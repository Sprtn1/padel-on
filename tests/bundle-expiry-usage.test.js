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
