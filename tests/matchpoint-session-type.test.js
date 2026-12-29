import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadCourtMap,normalizeMatchPointRecord} from '../lib/matchpoint-normalize.js';
import {matchpointContactPatch,matchpointBookingSnapshot,runMatchPointSync} from '../scripts/matchpoint-sync.mjs';
import {isUnlinkedMatchpointPrivate,matchpointCoachLabel,matchpointCoachId} from '../lib/matchpoint-private.js';
import {createCourtScheduler} from '../lib/court-scheduler-ui.js';

const map=loadCourtMap({'MAIN|Court 1':{sport:'padel',court:'C1'}});
const base={Id:12,VenueCode:'MAIN',ResourceName:'Court 1',Date:'2026-11-16',StartTime:'18:00',EndTime:'19:00',Status:'ACTIVE',Participants:[{Name:'Sara Example'}]};
const normalize=extra=>normalizeMatchPointRecord('bookings',{...base,...extra},map);
test('a MatchPoint private session is labelled, with the coach only from an explicit field',()=>{
 const r=normalize({Type:'reserva_clase_particular',Monitor:'Omar Coach'});
 assert.equal(r.external_private_session,true);assert.equal(r.external_coach_name,'Omar Coach');
 assert.equal(normalize({Type:'reserva_clase_particular',Coach:{Name:'Omar Coach'}}).external_coach_name,'Omar Coach');
 assert.equal(normalize({Type:'reserva_clase_particular',Description:'with Omar Coach'}).external_coach_name,null);
 assert.equal(r.booking_type,'reservation');assert.equal(r.notes,'');
 assert.equal('external_private_session' in matchpointBookingSnapshot(r),false,'a label must not raise a change alert');
});
test('court bookings, matches and open activities are not private sessions; a missing type changes nothing',()=>{
 for(const Type of ['reserva_individual','reserva_partida','reserva_actividad_abierta'])
  assert.equal(normalize({Type}).external_private_session,false,Type);
 assert.deepEqual(matchpointContactPatch(normalize({})),{});
});
test('labelling an already synced booking keeps its revision, and an unchanged label is not written again',async()=>{
 const writes=[],record={...base,Type:'reserva_clase_particular'},row=normalize(record);
 const stored={...row,id:'r1',revision:3,external_local_override:false,external_missing_count:0,external_review_ack:null,
  external_remote_snapshot:matchpointBookingSnapshot(row),checkmarks:[],external_private_session:false};
 const reply=data=>({ok:true,status:200,json:async()=>data,text:async()=>JSON.stringify(data)});
 const run=()=>runMatchPointSync({now:new Date('2026-11-16T10:00:00Z'),logger:{log(){},warn(){}},
  env:{MATCHPOINT_FEEDS:'bookings',MATCHPOINT_HOST:'https://matchpoint.example.com',MATCHPOINT_API_TOKEN:'t',
   MATCHPOINT_COURT_MAP_JSON:'{"MAIN|Court 1":{"sport":"padel","court":"C1"}}',SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'k'},
  fetcher:async(url,options={})=>{
   const path=new URL(url).pathname;
   if(path.startsWith('/api/query/'))return reply({Ok:true,Data:[record],HasMore:false});
   if(path.endsWith('matchpoint_claim_query_request'))return reply(true);
   if(path.endsWith('padel_court_reservations')){
    if(options.method==='PATCH'){const patch=JSON.parse(options.body);writes.push(patch);Object.assign(stored,patch);}
    return reply([{...stored}]);
   }
   return reply(path.endsWith('matchpoint_sync_status')?[{id:1}]:[]);
  }});
 await run();
 assert.equal(writes.length,1);assert.equal(writes[0].external_private_session,true);
 assert.equal('revision' in writes[0],false);assert.equal('updated_at' in writes[0],false);
 await run();assert.equal(writes.length,1);
});
const day='2026-11-16';
const booking={id:'b1',business_date:day,sport:'padel',court_number:'C1',booking_start_time:'18:00:00',booking_end_time:'19:00:00',duration_minutes:60,
 customer_name:'Sara Example',status:'confirmed',booking_type:'reservation',revision:1,checkmarks:[],external_source:'matchpoint',external_kind:'bookings',
 external_private_session:true,external_coach_name:'Zaghloul Omar'};
test('only an unlinked private session is flagged, and an unclear coach name selects nobody',()=>{
 assert(isUnlinkedMatchpointPrivate(booking));
 for(const change of [{private_client_id:'c'},{external_private_session:false},{booking_type:'block'},{status:'cancelled'},{external_source:null}])
  assert.equal(isUnlinkedMatchpointPrivate({...booking,...change}),false);
 assert.equal(matchpointCoachLabel({}),'Coach not given');
 const coaches=[{id:'o',name:'Omar Zaghloul'},{id:'r',name:'Rami Alayli'}];
 assert.equal(matchpointCoachId(coaches,'Zaghloul Omar'),'o');
 assert.equal(matchpointCoachId(coaches,'Omar'),'');assert.equal(matchpointCoachId(coaches,''),'');
});
async function open(row,splits=[]){
 const ui=createCourtScheduler({api:{getSession:()=>({access_token:'staff'}),listAll:async table=>table==='padel_court_reservations'?[row]:table==='court_payment_splits'?splits:
   table==='private_clients'?[{id:'c1',name:'Sara Example',client_code:'1',active:true}]:table==='private_coaches'?[{id:'o',name:'Omar Zaghloul',category:'A',active:true}]:[]},
  today:()=>day,addDays:value=>value,rerender(){},toast(){},onLedgerChanged:async()=>{}});
 await ui.load();
 return ui;
}
test('the timetable names the private session and coach, and one tap opens Private Client Training',async()=>{
 const ui=await open(booking);
 assert.match(ui.page(),/schedule-mp-private/);assert.match(ui.page(),/PRIVATE SESSION/);
 assert.match(ui.page(),/Coach Zaghloul Omar/);
 await ui.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:'b1'}});
 assert.match(ui.dialog(),/Private session in MatchPoint/);
 await ui.action({dataset:{action:'cafe-schedule-details-training'}});
 await new Promise(resolve=>setImmediate(resolve));
 const html=ui.dialog();
 assert.match(html,/value="private_training" selected/);
 assert.match(html,/name="private_client_search"[^>]*value="Sara Example"/);
});
test('an ordinary MatchPoint booking keeps its normal label',async()=>{
 const ui=await open({...booking,external_private_session:false,external_coach_name:null});
 assert.doesNotMatch(ui.page(),/PRIVATE SESSION/);assert.match(ui.page(),/>MATCHPOINT</);
});
test('MatchPoint labels are server-managed in the database',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261229100000_matchpoint_session_type.sql',import.meta.url),'utf8');
 assert.match(sql,/new\.external_private_session,new\.external_coach_name\)\s+is distinct from/);
 assert.match(sql,/current_user <> 'service_role'/);
});
