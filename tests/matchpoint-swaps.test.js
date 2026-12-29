import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadCourtMap,normalizeMatchPointRecord} from '../lib/matchpoint-normalize.js';
import {runMatchPointSync,matchpointBookingSnapshot,matchpointProtectedPatch,matchpointRotations} from '../scripts/matchpoint-sync.mjs';

// Regression (2026-12-29): two C2 sessions swapped times in MatchPoint. Each was
// refused because the other still held its slot, so neither ever moved.
const courts={'Court 1':{sport:'padel',court:'C1'},'Court 2':{sport:'padel',court:'C2'},'Court 3':{sport:'padel',court:'C3'}};
const map=loadCourtMap(courts);
const booking=(id,start,court='Court 2')=>({id,resourceName:court,date:'2026-11-18',startTime:start,
 endTime:String(Number(start.slice(0,2))+1).padStart(2,'0')+start.slice(2),status:'ACTIVE',participants:[{name:'Client '+id}]});
const stored=(id,start,court,extra={})=>{
 const row=normalizeMatchPointRecord('bookings',booking(id,start,court),map);
 return {...row,id:'row-'+id,revision:1,external_remote_snapshot:matchpointBookingSnapshot(row),external_missing_count:0,external_local_override:false,external_review_ack:null,checkmarks:[],...extra};
};
async function sync(rows,remote,{groupFails=false}={}){
 const db=new Map(rows.map(r=>[r.id,{...r}])),calls=[];let status;
 const response=(body,ok=true)=>({ok,status:ok?200:400,text:async()=>JSON.stringify(body),json:async()=>body});
 const env={MATCHPOINT_HOST:'https://mp.example.com',MATCHPOINT_API_TOKEN:'t',MATCHPOINT_COURT_MAP_JSON:JSON.stringify(courts),
  SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'k',MATCHPOINT_FEEDS:'bookings'};
 const fetcher=async(url,opts={})=>{
  const u=new URL(url),path=u.pathname,body=opts.body?JSON.parse(opts.body):null;
  if(path==='/api/query/bookings')return response({ok:true,data:remote,hasMore:false});
  if(path.endsWith('claim_query_request'))return response(true);
  if(path.endsWith('/matchpoint_sync_status')){if(opts.method==='PATCH')status=body;return response([{id:1}]);}
  if(path.endsWith('/court_payment_splits'))return response([]);
  if(path.endsWith('/matchpoint_apply_group_move')){
   calls.push('group:'+body.p_moves.map(m=>m.id).sort().join(','));
   if(groupFails)return response({message:'changed'},false);
   for(const m of body.p_moves)Object.assign(db.get(m.id),m.changes);return response(body.p_moves.length);
  }
  if(opts.method==='PATCH'){const id=u.searchParams.get('id').slice(3);calls.push('patch:'+id);Object.assign(db.get(id),body);return response([db.get(id)]);}
  if(opts.method==='POST'){const row={...body[0],id:'new-'+body[0].external_id};calls.push('insert:'+row.id);db.set(row.id,row);return response([row]);}
  return response(rows);
 };
 const result=await runMatchPointSync({env,fetcher,now:new Date('2026-11-17T10:00:00+02:00'),logger:{log(){},warn(){}}});
 return {result,calls,status,at:id=>db.get(id).court_number+' '+db.get(id).booking_start_time.slice(0,5),alert:id=>db.get(id).external_alert};
}

test('two sessions swapped in MatchPoint move together in one request',async()=>{
 const x=await sync([stored(1,'14:30','Court 2'),stored(2,'13:30','Court 2')],[booking(1,'13:30'),booking(2,'14:30')]);
 assert.deepEqual(x.calls,['group:row-1,row-2']);
 assert.equal(x.at('row-1'),'C2 13:30');assert.equal(x.at('row-2'),'C2 14:30');
 assert.equal(x.result.updated,2);assert.equal(x.result.conflicts,0);
});
test('a chain of moves applies in the order that frees each court, with the new booking last',async()=>{
 const x=await sync([stored(1,'10:00','Court 1'),stored(2,'11:00','Court 1')],[booking(1,'11:00','Court 1'),booking(2,'12:00','Court 1'),booking(3,'10:00','Court 1')]);
 assert.deepEqual(x.calls,['patch:row-2','patch:row-1','insert:new-3']);
 assert.equal(x.result.conflicts,0);assert.deepEqual(x.status.last_booking_conflicts,[]);
});
test('a slot held by a local reservation or a locally edited booking still goes to review',async()=>{
 const local={...stored(9,'13:30','Court 2'),external_source:null,external_id:null};
 const x=await sync([stored(1,'14:30','Court 2'),local],[booking(1,'13:30')]);
 assert.equal(x.at('row-1'),'C2 14:30');assert.match(x.alert('row-1'),/overlaps another Padel On/);assert.equal(x.result.conflicts,1);
 const y=await sync([stored(1,'14:30','Court 2'),stored(2,'13:30','Court 2',{external_local_override:true})],[booking(1,'13:30'),booking(2,'14:30')]);
 assert.equal(y.calls.some(c=>c.startsWith('group')),false);assert.equal(y.result.conflicts,2);
});
test('a refused group move leaves both bookings in place for review',async()=>{
 const x=await sync([stored(1,'14:30','Court 2'),stored(2,'13:30','Court 2')],[booking(1,'13:30'),booking(2,'14:30')],{groupFails:true});
 assert.equal(x.at('row-1'),'C2 14:30');assert.equal(x.at('row-2'),'C2 13:30');
 assert.match(x.alert('row-1'),/overlaps/);assert.match(x.alert('row-2'),/overlaps/);assert.equal(x.result.conflicts,2);
});
test('rotations exclude moves that depend on a booking that stays',()=>{
 const a=stored(1,'10:00','Court 1'),b=stored(2,'10:00','Court 2'),c=stored(3,'10:00','Court 3'),stay=stored(4,'12:00','Court 1');
 const move=(old,start,court)=>({old,item:normalizeMatchPointRecord('bookings',booking(old.external_id,start,court),map)});
 const swap=[move(a,'10:00','Court 2'),move(b,'10:00','Court 1')];
 assert.deepEqual(matchpointRotations([...swap,move(c,'12:00','Court 1')],[a,b,c,stay]),swap);
});
test('an alert clears once staff made the booking match MatchPoint by hand',()=>{
 const row=stored(1,'13:30','Court 2',{external_local_override:true,external_alert:'MatchPoint changed the booking, but its new time overlaps another Padel On reservation.'});
 const item=normalizeMatchPointRecord('bookings',booking(1,'13:30'),map);
 const fixed=matchpointProtectedPatch({...row,booking_start_time:'13:30:00',booking_end_time:'14:30:00'},item,new Date());
 assert.equal(fixed.external_alert,null);assert.equal(fixed.providerChangeDetected,false);
 const different=matchpointProtectedPatch({...row,court_number:'C3'},item,new Date());
 assert.match(different.external_alert,/overlaps/);
});
test('resolving says when linked bookings move and how many local reservations were replaced',()=>{
 const src=readFileSync(new URL('../lib/cafeteria-finances.js',import.meta.url),'utf8');
 assert.match(src,/bookings that swapped slots move together/);
 assert.match(src,/reservation\(s\) replaced/);
});
