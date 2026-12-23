import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCourtMap,normalizeMatchPointRecord} from '../lib/matchpoint-normalize.js';
import {runMatchPointSync,matchpointBookingSnapshot,matchpointPaidMoveNeedsReview} from '../scripts/matchpoint-sync.mjs';

// Regression: recording a price/payment on an imported booking used to mark it
// as a local override, so later MatchPoint time/court changes were never applied.
const mapping=loadCourtMap({'MAIN|Court 1':{sport:'padel',court:'C1'},'MAIN|Court 2':{sport:'padel',court:'C2'}});
const booking=(date='2026-11-18',start='18:00',end='19:00',resourceName='Court 1')=>({
 id:700,venueCode:'MAIN',venue:'Main Club',resourceName,date,startTime:start,endTime:end,status:'ACTIVE',
 participants:[{name:'Nadine Ahmad'}]
});
function fixture(remote,{paid=true,checkmarks=[false,false,false,false]}={}){
 const initial=normalizeMatchPointRecord('bookings',booking(),mapping);
 const existing={...initial,id:'mp-700',revision:3,external_remote_snapshot:matchpointBookingSnapshot(initial),
  external_missing_count:0,external_local_override:false,checkmarks,notes:'Paid by Karim'};
 const writes=[];
 const response=body=>({ok:true,status:200,text:async()=>JSON.stringify(body),json:async()=>body});
 const env={MATCHPOINT_HOST:'https://padelon-lb.matchpoint.com.es',MATCHPOINT_API_TOKEN:'token',
  MATCHPOINT_COURT_MAP_JSON:JSON.stringify({'MAIN|Court 1':{sport:'padel',court:'C1'},'MAIN|Court 2':{sport:'padel',court:'C2'}}),
  SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'secret',MATCHPOINT_FEEDS:'bookings',MATCHPOINT_EXTENDED_SCAN:'false'};
 const fetcher=async(url,opts={})=>{
  const u=new URL(url),path=u.pathname;
  if(path==='/api/query/bookings')return response({Ok:true,HasMore:false,Error:null,Data:[remote]});
  if(path.endsWith('/matchpoint_claim_query_request'))return response(true);
  if(path.endsWith('/matchpoint_sync_status'))return response([{id:1}]);
  if(path.endsWith('/court_payment_splits'))return response(paid?[{source_id:existing.id}]:[]);
  if(path.endsWith('/padel_court_reservations')){
   if(opts.method==='PATCH'){const patch=JSON.parse(opts.body);writes.push(patch);return response([{...existing,...patch}]);}
   if(opts.method==='POST')throw Error('must not reinsert');
   return response([existing]);
  }
  throw Error('Unexpected '+path);
 };
 return {writes,run:()=>runMatchPointSync({env,fetcher,now:new Date('2026-11-17T09:17:00+02:00'),logger:{log:()=>{},warn:()=>{}}})};
}

test('a paid MatchPoint booking follows a MatchPoint time and court change without touching money or notes',async()=>{
 const x=fixture(booking('2026-11-18','20:00','21:30','Court 2'));
 const r=await x.run();
 assert.equal(r.updated,1);assert.equal(r.conflicts,0);
 assert.equal(x.writes.length,1);
 const patch=x.writes[0];
 assert.equal(patch.court_number,'C2');assert.equal(patch.booking_start_time,'20:00');assert.equal(patch.duration_minutes,90);
 for(const local of ['notes','checkmarks','external_local_override','external_id','cash_cents','whish_cents'])assert.equal(local in patch,false);
});

test('a paid MatchPoint booking moved to another day goes to review instead of moving the payment',async()=>{
 const x=fixture(booking('2026-11-19','18:00','19:00'));
 const r=await x.run();
 assert.equal(r.updated,0);assert.equal(r.conflicts,1);
 assert.equal(x.writes.length,1);
 assert.equal('business_date' in x.writes[0],false);
 assert.match(x.writes[0].external_alert,/another day or sport/);
 assert.equal(x.writes[0].external_remote_snapshot.business_date,'2026-11-19');
});

test('paid-move review only applies to money or player marks',()=>{
 const row={business_date:'2026-11-18',sport:'padel',checkmarks:[false]};
 assert.equal(matchpointPaidMoveNeedsReview(row,{business_date:'2026-11-19',sport:'padel'},false),false);
 assert.equal(matchpointPaidMoveNeedsReview(row,{business_date:'2026-11-19',sport:'padel'},true),true);
 assert.equal(matchpointPaidMoveNeedsReview({...row,checkmarks:[true]},{business_date:'2026-11-18',sport:'pickleball'}),true);
 assert.equal(matchpointPaidMoveNeedsReview(row,{business_date:'2026-11-18',sport:'padel'},true),false);
});

test('the reservation editor flags an override only when the booking itself changes',async()=>{
 const sql=await readFile(new URL('../supabase/migrations/20261220130000_matchpoint_keep_link_after_payment_edit.sql',import.meta.url),'utf8');
 assert.match(sql,/THEN \(external_local_override OR '\|\|changed\|\|'\)/);
 assert.match(sql,/IS DISTINCT FROM \(p_court,p_start,p_duration,v_name,p_status,p_booking_type\)/);
 assert.match(sql,/raise exception 'club_court_reservation_save no longer matches/);
 // Re-link only upcoming, unconverted bookings that still match MatchPoint exactly.
 assert.match(sql,/business_date >= \(now\(\) at time zone 'Asia\/Beirut'\)::date/);
 assert.match(sql,/booking_type='reservation' and r\.private_client_id is null/);
 assert.match(sql,/enable trigger matchpoint_booking_ownership_guard/);
 assert.doesNotMatch(sql,/external_id\s*=/);
});

// Regression: converting a synced booking to private training failed when the
// private client's name equalled the booking name, because no booking field
// changed and the save left the override flag unset for the ownership guard.
test('private training conversion always marks a synced booking as locally edited',async()=>{
 const sql=await readFile(new URL('../supabase/migrations/20261223130000_court_training_same_name_conversion.sql',import.meta.url),'utf8');
 const base=await readFile(new URL('../supabase/migrations/20261119150000_local_reservations_matchpoint_bulk.sql',import.meta.url),'utf8');
 const target=sql.match(/old_update text:='([^']+)'/)[1];
 const save=base.slice(base.indexOf('FUNCTION public.club_private_training_save('));
 assert.equal(save.split(target).length,2,'the patched update must exist exactly once');
 assert.match(sql,/external_local_override=CASE WHEN external_source=''matchpoint'' THEN true ELSE external_local_override END/);
 assert.match(sql,/external_local_edited_at=CASE WHEN external_source=''matchpoint'' THEN now\(\) ELSE external_local_edited_at END/);
 assert.match(sql,/raise exception 'club_private_training_save no longer matches/);
 // The guard keeps protecting synced bookings; only the training save changes.
 assert.doesNotMatch(sql,/disable trigger|FUNCTION public\.guard_matchpoint_booking_ownership/i);
});
