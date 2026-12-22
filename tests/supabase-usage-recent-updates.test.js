// Guards against extra Supabase reads from the December barcode, finance and approval updates.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaFinances} from '../lib/cafeteria-finances.js';

const store=new Map([['padelon_auth_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'u1'}})]]);
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const calls=[];
globalThis.fetch=async(url,options={})=>{
 const path=String(url).split('/rest/v1/')[1];calls.push(path);
 const body=path.startsWith('rpc/whish_wallet_balances')?{opening_cents:60,current_cents:100,through_day_cents:100}:path.startsWith('rpc/')?{}:[{id:path.split('?')[0]}];
 return {ok:true,status:200,text:async()=>JSON.stringify(body)};
};
const api=await import('../lib/api.js?v=usage-test');
const TABLES=['cafeteria_finance_entries','cafeteria_day_closings','whish_ledger_entries','cafeteria_debt_entries','private_clients','padel_court_reservations','team_members'];
async function warm(){api.invalidateReadCache();api.setReadCacheActive(true);for(const t of TABLES)await api.listAll(t);calls.length=0;}
// Tables that must be downloaded again after an action.
async function reread(action){
 await warm();await action();calls.length=0;
 for(const t of TABLES)await api.listAll(t);
 return calls.map(path=>path.split('?')[0]).sort();
}

test('a barcode sale only refreshes the ledger its payment uses',async()=>{
 const sale=payment=>()=>api.rpc('cafeteria_pos_record_sale',{p_payment:payment});
 // Cash can add a Grips/Balls/... income entry for section products (2026-12-22).
 assert.deepEqual(await reread(sale('cash')),['cafeteria_finance_entries']);
 assert.deepEqual(await reread(sale('whish')),['whish_ledger_entries']);
 assert.deepEqual(await reread(sale('split')),['cafeteria_finance_entries','whish_ledger_entries']);
 assert.deepEqual(await reread(sale('debt')),['cafeteria_debt_entries']);
 assert.deepEqual(await reread(sale('family')),['cafeteria_finance_entries']);
 assert.deepEqual(await reread(sale('something-new')),[...TABLES].sort(),'unknown payments stay conservative');
 assert.deepEqual(await reread(()=>api.rpc('cafeteria_pos_void_sale',{})),['cafeteria_debt_entries','cafeteria_finance_entries','whish_ledger_entries']);
});
test('approving a day, a Whish entry and a product price edit keep unrelated data',async()=>{
 assert.deepEqual(await reread(()=>api.rpc('cafeteria_change_day_status',{})),['cafeteria_day_closings']);
 assert.deepEqual(await reread(()=>api.rpc('whish_record_entry',{})),['whish_ledger_entries']);
 assert.deepEqual(await reread(()=>api.invalidateReadCache('cafeteria_pos_settings')),[]);
 assert.deepEqual(await reread(()=>api.invalidateReadCache('unknown_table')),[...TABLES].sort());
});
test('the Whish balance is asked again only after the Whish wallet changes',async()=>{
 const ask=day=>api.rpc('whish_wallet_balances',{p_day:day});
 await warm();
 const first=await ask('2026-12-21');await ask('2026-12-21');
 assert.equal(calls.length,1);assert.equal(first.current_cents,100);
 await ask('2026-12-20');assert.equal(calls.length,2,'another day is its own request');
 api.invalidateReadCache('padel_court_reservations');await ask('2026-12-21');assert.equal(calls.length,2);
 api.invalidateReadCache('whish_ledger_entries');await ask('2026-12-21');assert.equal(calls.length,3);
 api.invalidateReadCache('whish_wallet_settings');await ask('2026-12-21');assert.equal(calls.length,4);
 api.setReadCacheActive(false);api.invalidateReadCache();
 await ask('2026-12-21');await ask('2026-12-21');assert.equal(calls.length,6,'no caching while live updates are disconnected');
});
test('background refresh waits while Approve all is running',async()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const pump=app.slice(app.indexOf('async function pumpStaffSync'),app.indexOf('function syncStaffPresence'));
 assert.ok(pump.indexOf('bulkApproving()')>0&&pump.indexOf('bulkApproving()')<pump.indexOf('realtimePending=false'),'signals stay queued until the end');
 const seen=[];let page;
 const mock={getSession:()=>({access_token:'t',user:{id:'u1'}}),listAll:async()=>[],
  rpc:async(name)=>{
   if(name==='cafeteria_days_needing_attention')return [{day_date:'2026-12-19',status:'submitted'},{day_date:'2026-12-18',status:'submitted'}];
   if(name==='whish_wallet_balances')return {opening_cents:60,current_cents:60,through_day_cents:60};
   if(name==='cafeteria_change_day_status')seen.push(page.bulkApproving());
   return [];
  }};
 page=createCafeteriaFinances({api:mock,heading:()=>'',icon:()=>'',amount:String,today:()=>'2026-12-21',addDays:d=>d,rerender:()=>{},toast:()=>{},isAdmin:()=>true});
 await page.load();page.page();await new Promise(r=>setTimeout(r,0));
 globalThis.confirm=()=>true;
 assert.equal(page.bulkApproving(),false);
 await page.action({dataset:{action:'cafe-attention-approve-all'}});
 assert.deepEqual(seen,[true,true]);assert.equal(page.bulkApproving(),false);
});
