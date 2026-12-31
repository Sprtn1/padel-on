import {loadCourtMap,matchPointField,normalizeMatchPointRecord,pickNonDuplicate,uniqueCourtSlot,overlapsCourtSlot,minutesForClock,previousDate} from '../lib/matchpoint-normalize.js';
import {parseMatchPointPage} from '../lib/matchpoint-response.js';

function beirutToday(now=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function addDays(day,count){
 const date=new Date(day+'T12:00:00Z'); date.setUTCDate(date.getUTCDate()+count);
 return date.toISOString().slice(0,10);
}
export function matchpointLebanonSlot(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).formatToParts(now);
 const hour=Number(parts.find(p=>p.type==='hour')?.value);
 const minute=Number(parts.find(p=>p.type==='minute')?.value);
 // 31 half-hour slots, 09:00 through 23:30 plus 00:00 midnight (Beirut local time).
 if(!(hour>=9||(hour===0&&minute<30)))return null;
 return {day:beirutToday(now),hour,minute:minute<30?0:30};
}
// A staff "Sync now" may run at any hour; the database limits it to 10 per day.
function beirutClockSlot(now){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const minute=Number(parts.find(p=>p.type==='minute')?.value);
 return {day:beirutToday(now),hour:Number(parts.find(p=>p.type==='hour')?.value),minute:minute<30?0:30};
}
const keyOf=item=>[item.external_kind,item.external_id].join(':');
// Only venue/schedule fields belong in the remote snapshot. Contact and note
// metadata are stored separately; never include them in conflict snapshots.
export function matchpointBookingSnapshot(item){
 return {
  business_date:item.business_date,sport:item.sport,court_number:item.court_number,
  booking_start_time:String(item.booking_start_time||'').slice(0,5),
  booking_end_time:String(item.booking_end_time||'').slice(0,5),
  duration_minutes:Number(item.duration_minutes),
  customer_name:item.customer_name,status:item.status
 };
}
export function matchpointRemoteChanged(before,after){
 if(!before||typeof before!=='object')return false;
 return Object.keys(after).some(key=>String(before[key]??'')!==String(after[key]??''));
}
// Keep every local edit intact, including private-client links and cancelled
// status. An API refresh updates only remote metadata and review alerts.
export function matchpointReviewAcknowledged(existing,metadata){
 const ack=existing.external_review_ack;
 return !!ack&&ack.status===metadata.external_status&&
   JSON.stringify(Object.entries(ack.snapshot||{}).sort())===JSON.stringify(Object.entries(metadata.external_remote_snapshot||{}).sort());
}
// Racket and ball sales are recorded on the booking's day and voided if it is cancelled.
const hasSales=row=>Number(row.racket_rental_quantity)>0||Number(row.ball_can_quantity)>0;
export function matchpointNeedsManualCancellation(row,hasMoney=false){
 return !!(hasMoney||row.external_local_override||row.booking_type==='block'||
  row.private_client_id||row.private_session_entry_id||row.private_coach_id||
  hasSales(row)||
  (row.checkmarks||[]).some(Boolean)||String(row.notes||'').trim());
}
export function matchpointPaidMoveNeedsReview(row,item,hasMoney=false){
 if(!hasMoney&&!hasSales(row)&&!(row.checkmarks||[]).some(Boolean))return false;
 return row.business_date!==item.business_date||(row.sport||'padel')!==(item.sport||'padel');
}
// MatchPoint queries calendar dates, while local business dates use a 1 AM rollover.
// Check only dates certainly inside the requested range and do not infer a deletion
// for sessions already started. The upper boundary is deliberately excluded.
export function matchpointCanCheckMissing(row,from,to,now){
 const saved=row.external_remote_snapshot||matchpointBookingSnapshot(row);
 const minutes=minutesForClock(saved.booking_start_time);
 if(minutes===null||!/^\d{4}-\d{2}-\d{2}$/.test(saved.business_date||''))return false;
 const providerDate=minutes<=60?addDays(saved.business_date,1):saved.business_date;
 if(providerDate<from||providerDate>=to)return false;
 const hm=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
 return providerDate>from||(providerDate===from&&minutes>minutesForClock(hm));
}
// Bookings that only wait for each other (a swap, or a longer rotation) can move
// together. Drop any move whose new slot is held by a booking that stays, or by
// another move's new slot, until only complete rotations remain.
export function matchpointRotations(moves,occupancy){
 let group=moves.filter(m=>m.old.status!=='cancelled'); // a cancelled booking holds no slot to trade
 for(;;){
  const ids=new Set(group.map(m=>m.old.id));
  const next=group.filter(m=>!occupancy.some(x=>x.id!==m.old.id&&!ids.has(x.id)&&overlapsCourtSlot(x,m.item))&&
   !group.some(o=>o!==m&&overlapsCourtSlot(o.item,m.item)));
  if(next.length===group.length)return group;
  group=next;
 }
}
// Provider details that never change the reservation itself.
const SESSION_FIELDS=['external_private_session','external_coach_name'];
export function matchpointContactPatch(item){
 return Object.fromEntries(['external_phone',...SESSION_FIELDS].filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]));
}
const SLOT_FIELDS=['business_date','sport','court_number','booking_start_time','booking_end_time','duration_minutes'];
const slotDiffers=(a,b)=>SLOT_FIELDS.some(key=>String(a[key]??'')!==String(b[key]??''));
const pickSlot=item=>Object.fromEntries(SLOT_FIELDS.map(key=>[key,item[key]]));
const BLOCKED_ALERT='MatchPoint changed the booking, but its new time overlaps another Padel On reservation.';
const NAME_ALERT='MatchPoint now has a different client name on this booking. Padel On kept the name set by staff; check who is playing.';
// Staff edits such as a private client, a name or notes do not decide the time.
// While staff left the slot itself alone, it keeps following MatchPoint (for
// example a session extended by 30 minutes). Returns null when staff moved it.
export function matchpointFollowChanges(row,item,hasMoney=false){
 if(item.status!=='confirmed'||row.status==='cancelled'||row.booking_type==='block')return null;
 const local=matchpointBookingSnapshot(row),remote=matchpointBookingSnapshot(item),seen=row.external_remote_snapshot||local;
 // A move that was only waiting for its court still follows, unless staff edited it since.
 const waiting=row.external_alert===BLOCKED_ALERT&&!(Date.parse(row.external_local_edited_at||'')>Date.parse(row.external_seen_at||''));
 if(slotDiffers(local,seen)&&!waiting)return null;
 if((local.business_date!==remote.business_date||local.sport!==remote.sport)&&
  (hasMoney||row.private_client_id||hasSales(row)||(row.checkmarks||[]).some(Boolean)))return null;
 const ownName=!!row.private_client_id||local.customer_name!==seen.customer_name;
 const changes={...(slotDiffers(local,remote)?pickSlot(item):{}),
  ...(!ownName&&local.customer_name!==remote.customer_name?{customer_name:item.customer_name}:{})};
 if(!Object.keys(changes).length)return null;
 const newName=remote.customer_name!==local.customer_name&&(remote.customer_name!==seen.customer_name||row.external_alert===NAME_ALERT);
 return {...changes,external_alert:ownName&&newName?NAME_ALERT:null};
}
const plainName=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
const digits=value=>String(value??'').replace(/\D/g,'');
function sameClient(row,item){
 const name=plainName(item.customer_name);
 if(name.length>2&&!name.startsWith('matchpoint ')&&[row.customer_name,row.external_remote_snapshot?.customer_name].some(x=>plainName(x)===name))return true;
 return digits(item.external_phone).length>=8&&digits(item.external_phone)===digits(row.external_phone);
}
// MatchPoint often changes a booking by cancelling it and creating another one,
// and staff sometimes write a reservation here before entering it there. Pair the
// new booking with the reservation it stands for: same client, day and sport,
// overlapping times, and no second candidate on either side.
export function matchpointReplacements(rows,items,{gone,keep}){
 const pairs=[];
 for(const item of items)for(const row of rows){
  if(item.status!=='confirmed'||row.status==='cancelled'||(row.booking_type||'reservation')!=='reservation')continue;
  const local=!row.external_source;
  if(!local&&!(gone(row)&&keep(row)))continue;
  if(overlapsCourtSlot(local?row:{...row,court_number:item.court_number},item)&&sameClient(row,item))pairs.push([item,row]);
 }
 return pairs.filter(([item,row])=>pairs.filter(p=>p[0]===item||p[1]===row).length===1);
}
export function matchpointProtectedPatch(existing,item,now){
 const snapshot=matchpointBookingSnapshot(item);
 const previouslySeen=existing.external_remote_snapshot||matchpointBookingSnapshot(existing);
 const remoteChanged=matchpointRemoteChanged(previouslySeen,snapshot);
 const providerCancelled=item.status==='cancelled';
 const localCancelled=existing.status==='cancelled'&&item.status!=='cancelled';
 // Staff may already have corrected the booking by hand; matching MatchPoint again settles the old alert.
 const matchesRemote=!matchpointRemoteChanged(matchpointBookingSnapshot(existing),snapshot);
 const sameSlot=!slotDiffers(matchpointBookingSnapshot(existing),snapshot)&&existing.status===item.status;
 const existingAlert=existing.external_status==='MISSING'||matchesRemote||(sameSlot&&existing.external_alert!==NAME_ALERT)?'':String(existing.external_alert||'');
 let alert=existingAlert;
 if(remoteChanged&&sameSlot&&!matchesRemote&&previouslySeen.customer_name!==snapshot.customer_name)alert=NAME_ALERT;
 if(remoteChanged&&!sameSlot)alert='MatchPoint changed this booking after a local edit. Padel On kept your settings; review both schedules.';
 if(providerCancelled)alert=existing.status==='cancelled'?'':'MatchPoint cancelled this booking. Local Padel On changes were retained; review it before collecting payments.';
 if(localCancelled)alert='Cancelled locally in Padel On, but still active in MatchPoint. Cancel it there too if needed.';
 return {
  ...matchpointContactPatch(item),external_status:item.external_status,external_seen_at:now.toISOString(),
  external_remote_snapshot:snapshot,external_missing_count:0,
  external_review_ack:matchpointReviewAcknowledged(existing,{external_status:item.external_status,external_remote_snapshot:snapshot})?existing.external_review_ack:null,
  external_alert:matchpointReviewAcknowledged(existing,{external_status:item.external_status,external_remote_snapshot:snapshot})?null:alert||null,
  providerChangeDetected:!!alert&&!matchpointReviewAcknowledged(existing,{external_status:item.external_status,external_remote_snapshot:snapshot})
 };
}
const errorText=x=>typeof x==='string'?x:JSON.stringify(x);
export async function runMatchPointSync({env=process.env,fetcher=fetch,now=new Date(),logger=console,manualRequestId=null}={}){
 const required=['MATCHPOINT_HOST','MATCHPOINT_API_TOKEN','MATCHPOINT_COURT_MAP_JSON','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
 for(const name of required)if(!env[name])throw Error(name+' is required before MatchPoint synchronization can run');
 const map=loadCourtMap(env.MATCHPOINT_COURT_MAP_JSON);
 const host=new URL(env.MATCHPOINT_HOST);
 if(host.protocol!=='https:')throw Error('MatchPoint host must use HTTPS');
 const supabase=new URL(env.SUPABASE_URL);
 if(supabase.protocol!=='https:'||!supabase.hostname.endsWith('.supabase.co'))throw Error('Invalid Supabase project URL');
 const manual=typeof manualRequestId==='string'&&manualRequestId.length>0;
 const slot=manual?beirutClockSlot(now):matchpointLebanonSlot(now);
 if(!slot){
  logger.log('MatchPoint sync skipped: outside the 09:00–00:29 Beirut allowed slots.');
  return {skipped:true,reason:'outside_venue_hours'};
 }
 const from=slot.day;
 // Wider scan every six hours locally, at 09:00, 15:00 and 21:00.
 const isExtended=[9,15,21].includes(slot.hour)&&env.MATCHPOINT_EXTENDED_SCAN!=='false';
 const to=addDays(from,isExtended?89:Number(env.MATCHPOINT_LOOKAHEAD_DAYS||7));
 const backend=supabase.origin+'/rest/v1';
 const serviceHeaders={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'};
 const api=async(method,table,params={},data)=>{
  const url=new URL(backend+'/'+table);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const response=await fetcher(url.toString(),{method,headers:{...serviceHeaders,Prefer:'return=representation'},...(data===undefined?{}:{body:JSON.stringify(data)})});
  const text=await response.text();
  let body;try{body=text?JSON.parse(text):null}catch{body=text}
  if(!response.ok)throw Error('Supabase '+method+' '+table+' '+response.status+': '+errorText(body).slice(0,300));
  return body;
 };
 const readAll=async(table,filters,select='*')=>{
  let result=[],offset=0;
  for(let page=0;page<30;page++){
   const response=await fetcher((()=>{const u=new URL(backend+'/'+table);
    for(const [k,v] of Object.entries({...filters,select,offset:String(offset),limit:'1000'}))u.searchParams.set(k,v);
    return u.toString()})(),{headers:{...serviceHeaders,Prefer:'return=representation'}});
   if(!response.ok)throw Error('Supabase read '+table+': '+response.status);
   const rows=await response.json();
   if(!Array.isArray(rows))throw Error('Invalid Supabase '+table+' feed');
   result.push(...rows);
   if(rows.length<1000)return result;
   offset+=1000;
  }
  throw Error('Supabase pagination limit exceeded');
 };
 const query=async(kind)=>{
  // Reserve this one HTTP request atomically in Supabase *before* touching MatchPoint.
  // A failed request still consumes the quota; retries/manual actions cannot bypass it.
  // A manual "Sync now" spends its own single-use request, never a scheduled slot.
  const claimed=manual
   ?await api('POST','rpc/matchpoint_claim_manual_query_request',{},{p_request_id:manualRequestId,p_feed:kind})
   :await api('POST','rpc/matchpoint_claim_query_request',{}, {p_feed:kind});
  if(claimed!==true)throw Error('MatchPoint '+kind+' skipped: daily quota or local time-slot already used.');
  const url=new URL('/api/query/'+kind,host);
  url.searchParams.set('dateFrom',from);url.searchParams.set('dateTo',to);
  url.searchParams.set('canceled','yes');url.searchParams.set('offset','0');url.searchParams.set('limit','1000');
  if(kind==='bookings'&&env.MATCHPOINT_CENTER_CODE)url.searchParams.set('center',env.MATCHPOINT_CENTER_CODE);
  // Do not follow authentication redirects with a privileged token. Returning
  // the status makes unexpected 30x responses diagnosable without leaking it.
  const response=await fetcher(url.toString(),{
   headers:{'X-Api-Token':env.MATCHPOINT_API_TOKEN,Accept:'application/json'},
   redirect:'manual'
  });
  if(response.status>=300&&response.status<400)
   throw Error('MatchPoint '+kind+' HTTP '+response.status+' redirect; API host or Query API routing is not verified.');
  if(!response.ok)throw Error('MatchPoint '+kind+' HTTP '+response.status);
  const pageData=await response.json();
  // Accept provider's real PascalCase wrapper only with verified success,
  // safe pagination termination and no response error.
  const parsed=parseMatchPointPage(pageData,{feed:kind,limit:1000});
  return parsed.rows;
 };
 const state=await api('GET','matchpoint_sync_status',{id:'eq.1',select:'*'});
 const last=state?.[0]||{};
 // Suppress a repeat in the same local half-hour, not the next slot after a delayed run.
 // The database independently claims each feed once per slot, including failed attempts.
 const previousRun=Date.parse(last.last_run_at||'');
 const previousSlot=Number.isFinite(previousRun)?matchpointLebanonSlot(new Date(previousRun)):null;
 if(!manual&&previousSlot?.day===slot.day&&previousSlot?.hour===slot.hour&&previousSlot?.minute===slot.minute&&previousRun<=now.getTime()){
  logger.log('MatchPoint sync skipped: this local half-hour slot already completed.');
  return {skipped:true,reason:'hourly_cooldown',last_run_at:last.last_run_at};
 }
 // Production bookings-only: 31 half-hour passes/day (hard ceiling 31) plus up to 10 manual syncs.
 // The database claim RPC enforces the hard ceiling even after manual runs,
 // failed requests, overlapping jobs, or webhook retries.
 const allowed=['bookings','matches','activities'];
 const kinds=env.MATCHPOINT_FEEDS
  ?[...new Set(String(env.MATCHPOINT_FEEDS).split(',').map(k=>k.trim()).filter(Boolean))]
  :allowed;
 if(!kinds.length||kinds.some(k=>!allowed.includes(k)))throw Error('Invalid MATCHPOINT_FEEDS configuration');
 const fetched={},items=[],warnings=[];
 for(const kind of kinds){
  fetched[kind]=await query(kind);
  for(const record of fetched[kind]){
   try{
    const row=normalizeMatchPointRecord(kind,record,map);
    if(!row){warnings.push('Unmapped '+kind+':'+matchPointField(record,'id')+' court '+String(matchPointField(record,'resourceName')||''));continue;}
    items.push(row);
   }catch(e){warnings.push(String(e.message||e))}
  }
 }
 // Only a strictly parsed, fully normalized page with unique IDs supports
 // missing-record reconciliation. A failed/incomplete page never cancels anything.
 const bookingRows=items.filter(x=>x.external_kind==='bookings');
 const seenBookings=new Set(bookingRows.map(x=>x.external_id));
 const completeBookings=Array.isArray(fetched.bookings)&&
  fetched.bookings.length===bookingRows.length&&seenBookings.size===bookingRows.length;
 const unique=pickNonDuplicate(items);
 if(unique.length<items.length){
  const skipped=items.filter(x=>!unique.includes(x));
  warnings.push('MatchPoint has overlapping bookings on one court; check these there: '+skipped.slice(0,5).map(x=>x.external_id+' ('+x.court_number+' '+x.business_date+' '+x.booking_start_time+')').join(', '));
 }
 const existing=await readAll('padel_court_reservations',{and:'(business_date.gte.'+previousDate(from)+',business_date.lte.'+to+')'});
 // Only the reservation ID is needed for cancellation protection. Never transfer the payment amounts or names.
 const splitRows=await readAll('court_payment_splits',{source_kind:'eq.reservation',voided_at:'is.null'},'source_id');
 const withMoney=new Set(splitRows.map(x=>x.source_id));
 const byId=new Map(existing.filter(x=>x.external_source==='matchpoint').map(x=>[keyOf(x),x]));
 const occupancy=existing.filter(x=>x.status!=='cancelled');
 const findConflict=(item,ignoreId)=>occupancy.find(x=>x.id!==ignoreId&&overlapsCourtSlot(x,item));
 const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
 const sameValue=(field,value,previous)=>['booking_start_time','booking_end_time'].includes(field)
  ?minutesForClock(value)===minutesForClock(previous):['external_remote_snapshot','external_review_ack'].includes(field)
   ?JSON.stringify(canonical(value))===JSON.stringify(canonical(previous))
   :value===previous;
 let inserted=0,updated=0,cancelled=0,ignored=0,conflicts=0,writeFailures=0,unchangedMetadata=0;
 const blockingConflicts=[];
 const replaceOccupancy=(old,patch)=>{
  const idx=occupancy.findIndex(x=>x.id===old.id);if(idx>=0)occupancy.splice(idx,1);
  if((patch.status||old.status)!=='cancelled')occupancy.push({...old,...patch});
 };
 const writeExisting=async(old,patch,{metadata=false}={})=>{
  // A successful run updates the global sync status. The per-booking timestamp
  // is written only when meaningful metadata changes, just like unchanged regular bookings.
  if(metadata&&!Object.entries(patch).some(([key,value])=>key!=='external_seen_at'&&!sameValue(key,value,old[key]))){
   unchangedMetadata++;return old;
  }
  const filters={id:'eq.'+old.id,...(Number.isInteger(old.revision)?{revision:'eq.'+old.revision}:{})};
  const changes=metadata?patch:{...patch,updated_at:now.toISOString(),revision:Number(old.revision||1)+1};
  const result=await api('PATCH','padel_court_reservations',filters,changes);
  if(!Array.isArray(result)||!result.length)throw Error('Reservation changed during synchronization; retry on next sync');
  if(!metadata)replaceOccupancy(old,changes);
  return result[0];
 };
 const review=async(old,metadata,message)=>{
  const alert=matchpointReviewAcknowledged(old,metadata)?null:message;
  await writeExisting(old,{...metadata,external_alert:alert,external_review_ack:alert?null:old.external_review_ack},{metadata:true});
  if(alert)conflicts++;
 };
 const cancelOrReview=async(old,metadata,{confirmed=true,reason})=>{
  if(old.status==='cancelled'){
   await writeExisting(old,{...metadata,external_alert:null,external_review_ack:null},{metadata:true});return;
  }
  if(!confirmed||matchpointNeedsManualCancellation(old,withMoney.has(old.id))){
   await review(old,metadata,reason);return;
  }
  try{
   await writeExisting(old,{...metadata,status:'cancelled',external_alert:null,external_review_ack:null});
   cancelled++;updated++;
  }catch(e){
   // The DB independently blocks service cancellation if a payment, edit or
   // private training appeared after our read. Do not overwrite the new state.
   warnings.push('Cancellation requires review: '+keyOf(old));
   logger.warn('MatchPoint cancellation write rejected '+keyOf(old));
   writeFailures++;conflicts++;
  }
 };
 // A booking gone from MatchPoint whose client has a new booking there is the same
 // reservation: keep it, with its payments and training, under the new number.
 const cancelledKeys=new Set(unique.filter(x=>x.status==='cancelled').map(keyOf));
 const replaced=new Map(matchpointReplacements(existing,unique.filter(x=>x.external_kind==='bookings'&&!byId.has(keyOf(x))),{
  gone:row=>cancelledKeys.has(keyOf(row))||(completeBookings&&row.external_kind==='bookings'&&!seenBookings.has(String(row.external_id))&&matchpointCanCheckMissing(row,from,to,now)),
  keep:row=>!!row.matchmaker_id||matchpointNeedsManualCancellation(row,withMoney.has(row.id))
 }).map(([item,row])=>[keyOf(item),row]));
 const replacedIds=new Set([...replaced.values()].map(row=>row.id));
 const isOverlap=e=>/23P01/.test(String(e?.message||''));
 if(completeBookings){
  // Reconcile omissions before adding new bookings, but require two successful
  // observations. Never infer absence for out-of-range, old or started sessions.
  for(const old of byId.values()){
   if(replacedIds.has(old.id)||old.external_kind!=='bookings'||seenBookings.has(String(old.external_id))||
      !matchpointCanCheckMissing(old,from,to,now))continue;
   const missing=Math.min(2,Number(old.external_missing_count||0)+1);
   const metadata={external_status:'MISSING',external_missing_count:missing,
     external_remote_snapshot:old.external_remote_snapshot||matchpointBookingSnapshot(old)};
   try{
    await cancelOrReview(old,metadata,{confirmed:missing>=2,
      reason:missing<2?'Not returned by MatchPoint. Awaiting another complete sync before releasing the court.':
       'Booking missing from two complete MatchPoint responses. Local edits, training or payment details require review.'});
   }catch(e){warnings.push('Missing-booking review failed: '+keyOf(old));writeFailures++;conflicts++;}
  }
 }else if(fetched.bookings)warnings.push('Missing booking detection skipped: booking data was not fully valid.');
 // Explicit cancellations are applied first to release eligible court slots, then
 // changes to known bookings, and new bookings last, once moved bookings left.
 const order=item=>item.status==='cancelled'?0:byId.has(keyOf(item))||replaced.has(keyOf(item))?1:2;
 let waiting=[];
 const reportBlocked=(item,occupant)=>{
  blockingConflicts.push({external_id:item.external_id,external_kind:item.external_kind,external_status:item.external_status,remote_snapshot:matchpointBookingSnapshot(item),business_date:item.business_date,sport:item.sport,court_number:item.court_number,booking_start_time:item.booking_start_time,booking_end_time:item.booking_end_time,blocking_id:occupant.id,blocking_date:occupant.business_date,blocking_sport:occupant.sport,blocking_court:occupant.court_number,blocking_start:occupant.booking_start_time,blocking_end:occupant.booking_end_time});
  warnings.push('New MatchPoint booking '+item.external_id+' overlaps local court '+uniqueCourtSlot(item)+'; open Sync Issues to review.');
  ignored++;conflicts++;
 };
 // Linked bookings (staff edits kept, or a new MatchPoint number) need the guarded database move.
 const applyMoves=async moves=>{
  if(moves.length===1&&!moves[0].linked)await writeExisting(moves[0].old,moves[0].changes);
  else{
   await api('POST','rpc/matchpoint_apply_group_move',{},{p_moves:moves.map(m=>({id:m.old.id,revision:Number(m.old.revision||1),changes:m.changes}))});
   for(const m of moves)replaceOccupancy(m.old,m.changes);
  }
  updated+=moves.length;
 };
 const blocked=[];
 // Bookings can wait for each other's slots: retry while slots keep opening,
 // then move complete swaps together. Whatever is left really is blocked.
 const settleWaiting=async()=>{
  for(let progress=true;progress&&waiting.length;){
   progress=false;
   for(const move of [...waiting]){
    if(findConflict(move.item,move.old.id))continue;
    waiting=waiting.filter(x=>x!==move);progress=true;
    try{await applyMoves([move]);}
    catch(e){if(isOverlap(e)){blocked.push(move);continue;}logger.warn('MatchPoint booking update skipped '+keyOf(move.item));writeFailures++;conflicts++;}
   }
   if(progress)continue;
   const group=matchpointRotations(waiting,occupancy);
   if(group.length<2)break;
   try{
    await applyMoves(group);
    waiting=waiting.filter(x=>!group.includes(x));progress=true;
   }catch(e){logger.warn('MatchPoint swapped bookings need review');break;}
  }
  for(const {old,metadata,item,gone} of [...blocked,...waiting]){
   try{
    if(gone!==undefined){
     reportBlocked(item,findConflict(item,old.id)||old);
     if(gone)await review(old,gone,'Cancelled in MatchPoint. Review local booking changes, training or payments before cancellation.');
    }else await review(old,metadata,BLOCKED_ALERT);
   }
   catch(e){logger.warn('MatchPoint booking update skipped '+keyOf(item));writeFailures++;conflicts++;}
  }
  waiting=[];
 };
 let settled=false;
 for(const item of [...unique].sort((a,b)=>order(a)-order(b))){
  if(!settled&&order(item)===2){settled=true;await settleWaiting();}
  const old=byId.get(keyOf(item));
  if(item.status==='cancelled'&&(!old||replacedIds.has(old.id)))continue;
  const delta={...item,external_remote_snapshot:matchpointBookingSnapshot(item),external_seen_at:now.toISOString(),external_missing_count:0,external_review_ack:null};
  const metadata={...matchpointContactPatch(item),external_status:item.external_status,external_remote_snapshot:delta.external_remote_snapshot,
   external_seen_at:delta.external_seen_at,external_missing_count:0};
  try{
   if(old&&item.status==='cancelled'){
    await cancelOrReview(old,metadata,{reason:'Cancelled in MatchPoint. Review local booking changes, training or payments before cancellation.'});
    continue;
   }
   const twin=replaced.get(keyOf(item));
   if(twin){
    const seen=twin.external_remote_snapshot;
    const ownName=!!twin.private_client_id||(!!seen&&twin.customer_name!==seen.customer_name);
    waiting.push({old:twin,item,linked:true,
     // If it cannot move, a reservation cancelled in MatchPoint still needs its own review.
     gone:cancelledKeys.has(keyOf(twin))?{external_status:'CANCELED',external_missing_count:0}:null,
     changes:{...metadata,external_source:'matchpoint',external_kind:item.external_kind,external_id:item.external_id,
      ...pickSlot(item),...(ownName?{}:{customer_name:item.customer_name}),external_alert:null}});
    continue;
   }
   if(old?.external_local_override===true){
    const follow=matchpointFollowChanges(old,item,withMoney.has(old.id));
    if(follow){waiting.push({old,item,metadata,linked:true,changes:{...metadata,...follow}});continue;}
    const {providerChangeDetected,...patch}=matchpointProtectedPatch(old,item,now);
    await writeExisting(old,patch,{metadata:true});
    if(providerChangeDetected)conflicts++;
    continue;
   }
   if(old){
    const changes={};
    for(const [field,value] of Object.entries(delta)){
     if(field==='notes'||field==='external_seen_at')continue;
     if(!sameValue(field,value,old[field]))changes[field]=value;
    }
    if(!Object.keys(changes).length)continue;
    // A new private-session label must not count as a booking edit or make an open staff form stale.
    if(Object.keys(changes).every(field=>SESSION_FIELDS.includes(field))){
     await writeExisting(old,{...changes,external_seen_at:now.toISOString()},{metadata:true});updated++;
     continue;
    }
    // Recorded money stays tied to its booking day and sport. Follow time,
    // court and name changes, but send a date/sport move to staff review.
    if(matchpointPaidMoveNeedsReview(old,item,withMoney.has(old.id))){
     await review(old,metadata,'MatchPoint moved this paid booking to another day or sport. Review it before the payment follows.');
     continue;
    }
    changes.external_seen_at=now.toISOString();
    if(findConflict(item,old.id)){waiting.push({old,item,metadata,changes});continue;}
    // The database may know of an occupied slot this run could not see: review it.
    try{await writeExisting(old,changes);updated++;}
    catch(e){if(!isOverlap(e))throw e;blocked.push({old,item,metadata});}
   }else{
    const occupant=findConflict(item,null);
    if(occupant){
     reportBlocked(item,occupant);continue;
    }
    const added=await api('POST','padel_court_reservations',{},[delta]);
    if(!added?.[0]?.id)throw Error('Missing inserted reservation ID');
    occupancy.push(added[0]);inserted++;
   }
  }catch(e){logger.warn('MatchPoint booking update skipped '+keyOf(item));writeFailures++;conflicts++;}
 }
 if(!settled)await settleWaiting();
 if(writeFailures)warnings.unshift(writeFailures+' reservation write(s) failed; synchronization incomplete.');
 const stamps={last_run_at:now.toISOString(),last_error:warnings.length?warnings.slice(0,12).join('; ').slice(0,1000):null,last_conflict_count:conflicts,last_booking_conflicts:blockingConflicts};
 // Do not mark a failed import as a successful bookings refresh. The attempted
 // slot is still recorded; the next slot can retry without duplicate API calls.
 if(!writeFailures)for(const kind of kinds)stamps['last_'+kind+'_at']=now.toISOString();
 await api('PATCH','matchpoint_sync_status',{id:'eq.1'},stamps);
 const summary={from,to,extended:isExtended,feeds:Object.fromEntries(kinds.map(k=>[k,fetched[k].length])),inserted,updated,cancelled,ignored,conflicts,writeFailures,unchangedMetadata,warnings:warnings.length};
 logger.log('MatchPoint sync result',JSON.stringify(summary));
 if(warnings.length)logger.warn('MatchPoint mapping/validation warnings:',warnings.slice(0,20).join(' | '));
 return summary;
}
if(typeof process!=='undefined'&&process.argv?.[1]&&new URL('file://'+process.argv[1]).href===import.meta.url){
 if(process.env.MATCHPOINT_ENABLED!=='true')console.log('MatchPoint integration is disabled.');
 else if(process.env.MATCHPOINT_PAUSED==='true')console.log('MatchPoint integration paused using the GitHub Actions variable MATCHPOINT_PAUSED.');
 else runMatchPointSync().then(result=>{if(result?.writeFailures)process.exitCode=1}).catch(error=>{console.error('MatchPoint sync failed:',error.message);process.exitCode=1});
}
