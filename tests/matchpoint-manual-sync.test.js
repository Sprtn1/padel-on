import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runMatchPointSync} from '../scripts/matchpoint-sync.mjs';
import {matchpointManualSyncsLeft,MATCHPOINT_MANUAL_SYNC_LIMIT} from '../lib/cafeteria-finances.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const env={MATCHPOINT_HOST:'https://matchpoint.example.com',MATCHPOINT_API_TOKEN:'secret',
 MATCHPOINT_COURT_MAP_JSON:JSON.stringify({'MAIN|Court 1':{sport:'padel',court:'C1'}}),
 SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'private-key',
 MATCHPOINT_FEEDS:'bookings',MATCHPOINT_EXTENDED_SCAN:'false'};
const reply=body=>({ok:true,status:200,text:async()=>JSON.stringify(body),json:async()=>body});

test('manual sync spends its own single-use claim, never a scheduled slot, and ignores the half-hour cooldown',async()=>{
 const now=new Date('2026-11-15T17:40:00+02:00');
 const calls=[];
 const fetcher=async(url,options={})=>{
  const path=new URL(url).pathname;calls.push({path,body:options.body});
  if(path.endsWith('/matchpoint_sync_status')&&(options.method||'GET')==='GET')return reply([{id:1,last_run_at:new Date(now.getTime()-5*60*1000).toISOString()}]);
  if(path.endsWith('/rpc/matchpoint_claim_manual_query_request'))return reply(false);
  if(path.endsWith('/rpc/matchpoint_claim_query_request'))throw Error('scheduled claim must not be used');
  throw Error('Unexpected request '+path);
 };
 await assert.rejects(()=>runMatchPointSync({env,fetcher,now,manualRequestId:'req-1',logger:{log:()=>{},warn:()=>{}}}),/daily quota or local time-slot already used/);
 const claim=calls.find(c=>c.path.endsWith('/rpc/matchpoint_claim_manual_query_request'));
 assert.deepEqual(JSON.parse(claim.body),{p_request_id:'req-1',p_feed:'bookings'});
 assert.equal(calls.filter(c=>c.path.includes('/api/query/')).length,0);
});

test('manual sync may run outside the automatic hours',async()=>{
 const now=new Date('2026-11-15T03:10:00+02:00');
 let claimed=0;
 const fetcher=async(url,options={})=>{
  const path=new URL(url).pathname;
  if(path.endsWith('/matchpoint_sync_status'))return reply([{id:1}]);
  if(path.endsWith('/rpc/matchpoint_claim_manual_query_request')){claimed++;return reply(false);}
  throw Error('Unexpected request '+path);
 };
 await assert.rejects(()=>runMatchPointSync({env,fetcher,now,manualRequestId:'req-2',logger:{log:()=>{},warn:()=>{}}}));
 assert.equal(claimed,1);
 const auto=await runMatchPointSync({env,fetcher:async()=>{throw Error('no requests')},now,logger:{log:()=>{}}});
 assert.equal(auto.reason,'outside_venue_hours');
});

test('manual syncs left resets at Beirut midnight',()=>{
 assert.equal(MATCHPOINT_MANUAL_SYNC_LIMIT,10);
 const now=new Date('2026-12-20T21:00:00Z'); // 23:00 Beirut
 assert.equal(matchpointManualSyncsLeft({manual_sync_date:'2026-12-20',manual_sync_count:3},now),7);
 assert.equal(matchpointManualSyncsLeft({manual_sync_date:'2026-12-20',manual_sync_count:12},now),0);
 assert.equal(matchpointManualSyncsLeft({manual_sync_date:'2026-12-20',manual_sync_count:10},new Date('2026-12-20T22:05:00Z')),10);
 assert.equal(matchpointManualSyncsLeft(null,now),10);
});

test('database enforces 31 scheduled slots and 10 manual syncs per Beirut day, server-side',async()=>{
 const sql=await read('supabase/migrations/20261220210000_matchpoint_late_hours_and_manual_sync.sql');
 assert.match(sql,/v_hour between 9 and 23 or \(v_hour=0 and v_minute<30\)/);
 assert.equal((sql.match(/>=31/g)||[]).length,2);
 assert.match(sql,/v_limit constant integer:=10/);
 assert.match(sql,/staff_has_permission\('court-timetable_manage'\)/);
 assert.match(sql,/pg_advisory_xact_lock\(774818/);
 assert.match(sql,/grant execute on function public\.matchpoint_request_manual_sync\(\) to authenticated/);
 for(const fn of ['matchpoint_get_manual_sync_config(uuid)','matchpoint_claim_manual_query_request(uuid,text)']){
  assert.match(sql,new RegExp('revoke all on function public\\.'+fn.replace(/[()]/g,'\\$&')+' from public,anon,authenticated'));
 }
 assert.match(sql,/revoke all on public\.matchpoint_manual_sync_requests from public,anon,authenticated/);
 // Manual requests expire and can call MatchPoint only once.
 assert.match(sql,/consumed_at is null and requested_at>clock_timestamp\(\)-interval '3 minutes'/);
});

test('edge function keeps cron signature auth and adds a JWT-only manual path',async()=>{
 const edge=await read('supabase/functions/matchpoint-sync/index.ts');
 assert.match(edge,/matchpoint_get_cron_config/);
 assert.match(edge,/rpc\/matchpoint_request_manual_sync/);
 assert.match(edge,/Authorization:"Bearer "\+jwt/);
 assert.match(edge,/manualRequestId:reserved\.request_id/);
 assert.match(edge,/req\.method==="OPTIONS"/);
});

test('Sync now does not reload data when nothing changed and keeps the read cache',async()=>{
 const src=await read('lib/cafeteria-finances.js');
 const block=src.slice(src.indexOf("case 'cafe-matchpoint-sync-now'"),src.indexOf("case 'cafe-workspace-view'"));
 assert.match(block,/functionCall\('matchpoint-sync',\{action:'manual'\},\{keepCache:true\}\)/);
 assert.match(block,/if\(changes>0\)\{[\s\S]*await load\(true,true\)/);
 assert.doesNotMatch(block,/refreshMatchpointStatus/);
 const app=await read('app.js');
 assert.match(app,/canSyncMatchpoint:\(\)=>staffPermission\('court-timetable_manage'\)/);
});
