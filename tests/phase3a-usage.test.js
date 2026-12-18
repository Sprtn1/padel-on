import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadCache} from '../lib/read-cache.js';
import {createInFlightCoalescer} from '../lib/inflight-reads.js';
import {ALL,shouldReadDataset,accountMutationRefresh,manualAccountRefreshTables} from '../lib/refresh-policy.js';

const apiSource=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
const appSource=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const candidates=['private_clients','private_coaches','private_ledger_entries','padel_court_reservations'];
const selected=(scope,loaded=true)=>candidates.filter(table=>shouldReadDataset({background:true,loaded,tables:scope.tables,table,knownTables:ALL}));
test('Account-only forms select only necessary datasets, but incomplete loads still read all',()=>{
 assert.deepEqual(selected(accountMutationRefresh('save-private-client','private-clients')),['private_clients']);
 assert.deepEqual(selected(accountMutationRefresh('save-private-deposit','private-clients')),['private_clients','private_ledger_entries']);
 assert.deepEqual(selected(accountMutationRefresh('correct-private-training','private-clients')),['private_clients','private_ledger_entries','padel_court_reservations']);
 assert.deepEqual(selected(accountMutationRefresh('save-private-client','private-clients'),false),candidates);
 assert.deepEqual(accountMutationRefresh('save-debt-person','debts',true).tables,['cafeteria_debt_people']);
 assert.deepEqual(accountMutationRefresh('save-debt-person','debts',false).tables,['cafeteria_debt_people','cafeteria_debt_entries']);
 assert.equal(accountMutationRefresh('save-private-client','dashboard'),null);
 assert.equal(accountMutationRefresh('unknown','private-clients'),null);
});
test('Explicit account refresh targets only relevant tables and booking balance markers',()=>{
 assert.deepEqual(manualAccountRefreshTables('debts'),['cafeteria_debt_people','cafeteria_debt_entries']);
 const tables=manualAccountRefreshTables('private-clients');
 assert.ok(candidates.every(t=>tables.includes(t)));
 assert.ok(tables.includes('cafeteria_debt_entries'));
 for(const t of ['team_games','nazih_games','whish_ledger_entries','audit_logs'])assert.ok(!tables.includes(t));
 assert.equal(manualAccountRefreshTables('reports'),null);
});
test('Scoped epochs accept unrelated in-flight reads and reject same-table or broad invalidations',()=>{
 const cache=createReadCache();cache.enable(true);
 const epoch=cache.generation('private_coaches');
 cache.invalidate('audit_logs');cache.put('coaches','private_coaches',[{id:'c'}],epoch);
 assert.deepEqual(cache.get('coaches','private_coaches'),[{id:'c'}]);
 const stale=cache.generation('private_clients');cache.invalidate('private_clients');
 cache.put('client','private_clients',[{id:'old'}],stale);
 assert.equal(cache.get('client','private_clients'),undefined);
 const beforeAll=cache.generation('private_coaches');cache.invalidate();
 cache.put('coaches','private_coaches',[{id:'old'}],beforeAll);
 assert.equal(cache.get('coaches','private_coaches'),undefined);
});
function fixture(fetchJSON){
 const readCache=createReadCache(),historicalCache=createReadCache();
 for(const c of [readCache,historicalCache])c.enable(true);
 const session={access_token:'synthetic',expires_at:Date.now()/1000+3600};
 const start=apiSource.indexOf('export async function request('),end=apiSource.indexOf('export function historicalSearchRead',start);
 const listStart=apiSource.indexOf('export function listAll('),listEnd=apiSource.indexOf('export const insert=',listStart);
 const source=apiSource.slice(start,end).replace('export async function','async function')+apiSource.slice(listStart,listEnd).replace('export function','function')+'return {request,listAll};';
 const build=new Function('token','SUPABASE_PUBLISHABLE_KEY','READ_ONLY_RPCS','readCache','historicalCache','fetchJSON','base','session','coalesceListAll','networkMetrics',source);
 return {...build(async()=>session.access_token,'key',new Set(),readCache,historicalCache,fetchJSON,'https://test.invalid',session,createInFlightCoalescer(),{cacheHit(){}}),readCache,historicalCache};
}
test('Metadata edits preserve unrelated live and historical data, including when the write fails',async()=>{
 let fail=false;const f=fixture(async(_url,opts)=>{if(fail&&opts.method==='POST')throw Error('timeout');return [];});
 const tables=['private_clients','private_coaches','private_ledger_entries','team_members','cafeteria_debt_people','audit_logs'];
 for(const c of [f.readCache,f.historicalCache])for(const t of tables)c.put(t,t,[{id:t}],c.generation(t));
 await f.request('POST','rpc/private_update_client',{p_name:'Synthetic'});
 for(const c of [f.readCache,f.historicalCache]){
  assert.equal(c.get('private_clients','private_clients'),undefined);
  assert.equal(c.get('audit_logs','audit_logs'),undefined);
  for(const t of ['private_coaches','private_ledger_entries','team_members','cafeteria_debt_people'])assert.deepEqual(c.get(t,t),[{id:t}]);
 }
 fail=true;await assert.rejects(f.request('POST','rpc/cafeteria_update_person',{}),/timeout/);
 for(const c of [f.readCache,f.historicalCache]){
  assert.equal(c.get('cafeteria_debt_people','cafeteria_debt_people'),undefined);
  assert.deepEqual(c.get('team_members','team_members'),[{id:'team_members'}]);
 }
});
test('Unrelated invalidations neither split concurrent GETs nor discard their cache outcome',async()=>{
 let calls=0,resolve;const f=fixture(async()=>{calls++;return new Promise(r=>{resolve=r;});});
 const first=f.listAll('private_coaches');await Promise.resolve();await Promise.resolve();
 f.readCache.invalidate('audit_logs');const second=f.listAll('private_coaches');
 resolve([{id:'coach'}]);assert.deepEqual(await first,[{id:'coach'}]);assert.deepEqual(await second,[{id:'coach'}]);
 assert.deepEqual(await f.listAll('private_coaches'),[{id:'coach'}]);assert.equal(calls,1);
});
test('Targeted post-save refresh waits for a pre-save read and is not followed by global loadData',async()=>{
 const start=appSource.indexOf('async function runMutation('),end=appSource.indexOf('async function runQuickDebtSettlement',start);
 const calls=[],state={tab:'private-clients'};let finish;
 const oldRead=new Promise(r=>{finish=r;});
 const source=appSource.slice(start,end)+'return runMutation;';
 const build=new Function('api','state','document','closeModal','toast','loadData','loadPrivateClients','loadDebtData','privateBalanceStore','render','initialSharedDataReady','privateDataPending','debtDataPending','working',source);
 const run=build({getSession:()=>({user:{id:'staff'}})},state,{getElementById:()=>null},()=>{},()=>{},async()=>calls.push('global'),async opts=>calls.push(opts.tables),async()=>calls.push('debt'),{load:async()=>calls.push('balance')},()=>calls.push('paint'),true,oldRead,null,false);
 const task=run(async()=>{},'saved',accountMutationRefresh('save-private-client','private-clients'));
 await Promise.resolve();assert.deepEqual(calls,[]);finish();await task;
 assert.deepEqual(calls,[['private_clients'],'balance','paint']);
});
