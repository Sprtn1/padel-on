import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadCache} from '../lib/read-cache.js';
import {createInFlightCoalescer} from '../lib/inflight-reads.js';
const apiSource=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
const table='padel_court_reservations',filter='business_date=eq.2026-12-18',projection='id,manual_whatsapp_reminder_confirmations(booking_revision,confirmed_at)';
function fixture(){
 const readCache=createReadCache(),historicalCache=createReadCache();
 for(const c of [readCache,historicalCache])c.enable(true);
 historicalCache.put('historic',table,[{id:'historic'}],historicalCache.generation());
 const session={access_token:'synthetic',expires_at:Date.now()/1000+3600};
 const calls=[];let confirmed=false;
 const fetchJSON=async(url,options)=>{
  calls.push({url,method:options.method});
  if(options.method==='POST'){confirmed=true;return {booking_revision:1};}
  return url.includes('manual_whatsapp_reminder_confirmations')?[{id:'r',confirmed}]:[{id:'r'}];
 };
 const start=apiSource.indexOf('export async function request('),end=apiSource.indexOf('export function historicalSearchRead',start);
 const listStart=apiSource.indexOf('export function listAll('),listEnd=apiSource.indexOf('export const insert=',listStart);
 const source=apiSource.slice(start,end).replace('export async function','async function')+apiSource.slice(listStart,listEnd).replace('export function','function')+'return {request,listAll};';
 const build=new Function('token','SUPABASE_PUBLISHABLE_KEY','READ_ONLY_RPCS','readCache','historicalCache','fetchJSON','base','session','coalesceListAll','networkMetrics',source);
 return {...build(async()=>session.access_token,'key',new Set(),readCache,historicalCache,fetchJSON,'https://test.invalid',session,createInFlightCoalescer(),{cacheHit(){}}),calls,readCache,historicalCache};
}
test('Refreshing reminders leaves normal timetable cache warm and always reads confirmation status fresh',async()=>{
 const f=fixture();
 await f.listAll(table,filter);
 const first=await f.listAll(table,filter,{select:projection,cache:false});
 assert.equal(first[0].confirmed,false);
 await f.listAll(table,filter);
 assert.equal(f.calls.length,2);
 const generation=f.readCache.generation(),historicGeneration=f.historicalCache.generation();
 await f.request('POST','rpc/confirm_manual_whatsapp_reminder',{p_reservation_id:'r',p_booking_revision:1});
 const second=await f.listAll(table,filter,{select:projection,cache:false});
 assert.equal(second[0].confirmed,true);
 await f.listAll(table,filter);
 assert.equal(f.calls.length,4);
 assert.equal(f.readCache.generation(),generation);
 assert.equal(f.historicalCache.generation(),historicGeneration);
 assert.deepEqual(f.historicalCache.get('historic',table),[{id:'historic'}]);
});
test('Concurrent uncached reads coalesce; subsequent explicit refresh is fresh',async()=>{
 const f=fixture();
 const options={select:projection,cache:false};
 await Promise.all([f.listAll(table,filter,options),f.listAll(table,filter,options)]);
 assert.equal(f.calls.length,1);
 await f.listAll(table,filter,options);
 assert.equal(f.calls.length,2);
});
test('Ordinary booking writes still invalidate live and historical reservation caches',async()=>{
 const f=fixture();
 await f.listAll(table,filter);
 await f.request('PATCH',table+'?id=eq.r',{status:'cancelled'});
 await f.listAll(table,filter);
 assert.equal(f.calls.length,3);
 assert.equal(f.historicalCache.get('historic',table),undefined);
});
