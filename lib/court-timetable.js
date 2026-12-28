import {sortCourtBookingsByTime} from './court-bookings.js';
import {sportInfo,normalizedCourt} from './club-court-sports.js';
import {onClubSetup,openingHours} from './club-config.js';
// These lanes visualize recorded bookings, never free/busy availability.
export function courtClock(value){
 const clock=String(value??'').match(/^([01]\d|2[0-3]):[0-5]\d/);
 return clock?clock[0]:null;
}
export function padelCourtLanes(rows=[],sport='padel'){
 const info=sportInfo(sport);
 const bookings=sortCourtBookingsByTime(rows.filter(row=>row&&!row.voided_at&&row.category===info.category));
 // A court removed in Club setup still shows on days it was used.
 const used=new Set(bookings.map(row=>normalizedCourt(row,sport)));
 const lanes=info.allCourts.filter(court=>info.courts.includes(court)||used.has(court)).map(court=>({court,bookings:[]}));
 const unassigned={court:'Unassigned',bookings:[]};
 for(const row of bookings){
  const lane=lanes.find(x=>x.court===normalizedCourt(row,sport))||unassigned;
  const start=courtClock(row.booking_start_time),end=courtClock(row.booking_end_time);
  lane.bookings.push({
   id:row.id,name:row.name||'Unnamed booking',start,end,
   overnight:!!(start&&end&&end<start),
   amountCents:Number(row.amount_cents)||0,
   paidCount:Array.isArray(row.checkmarks)?row.checkmarks.filter(x=>x===true).length:0,
   players:Array.isArray(row.checkmarks)?row.checkmarks.length:4,
    paymentMarkersKnown:Array.isArray(row.checkmarks),
    source:row.source||'ledger',
    reservationStatus:row.reservationStatus||null,
    revision:Number(row.revision||0),
    durationMinutes:Number(row.duration_minutes||0),
    notes:String(row.notes||row.court_notes||''),
    bookingType:row.booking_type||'booking'
  });
 }
 if(unassigned.bookings.length)lanes.push(unassigned);
 return lanes;
}
export function courtBookingStartHours(rows=[]){
 const counts=new Map();
 for(const row of rows){
  if(!row||row.voided_at||!['padel_courts','pickleball_courts','basketball_courts'].includes(row.category))continue;
  const time=courtClock(row.booking_start_time);
  if(!time)continue;
  const hour=time.slice(0,2)+':00';
  counts.set(hour,(counts.get(hour)||0)+1);
 }
 return [...counts.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([hour,count])=>({hour,count}));
}


// The visible business-day window: 09:00 until 01:00 the following day unless Club setup changes it.
// Positions are display-only and never imply an open/available court.
export let COURT_GRID_START_MINUTES,COURT_GRID_END_MINUTES,COURT_GRID_HEIGHT,COURT_GRID_HOURS;
export const COURT_GRID_HOUR_HEIGHT=64;

export function courtGridClockLabel(minutes){
 const hours=Math.floor(minutes/60)%24;
 return String(hours).padStart(2,'0')+':00'+(minutes>=24*60?' +1':'');
}
onClubSetup(({open,close})=>{
 COURT_GRID_START_MINUTES=open;COURT_GRID_END_MINUTES=close;
 COURT_GRID_HEIGHT=(close-open)/60*COURT_GRID_HOUR_HEIGHT;
 COURT_GRID_HOURS=Object.freeze(Array.from({length:(close-open)/60+1},(_,index)=>({
  minute:open+index*60,label:courtGridClockLabel(open+index*60),topPx:index*COURT_GRID_HOUR_HEIGHT
 })));
});

const clockMinutes=value=>{
 const clock=courtClock(value);
 return clock===null?null:Number(clock.slice(0,2))*60+Number(clock.slice(3,5));
};

// Build non-overlapping visual tracks when two saved bookings share the same court.
// Consecutive appointments (one ends when the next begins) keep the full width.
function assignVisualTracks(bookings){
 const groups=[];
 let group=[],lastEnd=-Infinity;
 for(const entry of [...bookings].sort((a,b)=>a.startMinute-b.startMinute||a.endMinute-b.endMinute||String(a.id).localeCompare(String(b.id)))){
  if(group.length&&entry.startMinute>=lastEnd){
   groups.push(group);
   group=[];lastEnd=-Infinity;
  }
  group.push(entry);lastEnd=Math.max(lastEnd,entry.endMinute);
 }
 if(group.length)groups.push(group);
 return groups.flatMap(entries=>{
  const ends=[];
  const allocated=entries.map(entry=>{
   let track=ends.findIndex(end=>end<=entry.startMinute);
   if(track<0){track=ends.length;ends.push(entry.endMinute)}
   else ends[track]=entry.endMinute;
   return {...entry,track};
  });
  return allocated.map(entry=>({...entry,tracks:ends.length}));
 });
}

export function padelCourtTimeGrid(rows=[],sport='padel'){
 const info=sportInfo(sport);
 const lanes=padelCourtLanes(rows,sport);
 const unplaced=[];
 const courts=lanes.map(lane=>lane.court).filter(court=>court!=='Unassigned');
 const columns=courts.map(court=>{
  const source=lanes.find(lane=>lane.court===court)?.bookings||[];
  const placed=[];
  for(const item of source){
   const rawStart=clockMinutes(item.start),rawEnd=clockMinutes(item.end);
   if(rawStart===null||rawEnd===null){
    unplaced.push({...item,court,reason:'Booking time not recorded'});
    continue;
   }
   // 00:00–01:00 belongs to the business day's following morning.
   // Starts before 09:00 (e.g. 08:30) are clipped onto the 09:00 line
   // rather than incorrectly interpreted as tomorrow's 08:30.
   const startMinute=rawStart<=60?rawStart+1440:rawStart;
   let endMinute=rawEnd;
   if(endMinute<=startMinute)endMinute+=1440;
   const clippedStart=Math.max(COURT_GRID_START_MINUTES,startMinute);
   const clippedEnd=Math.min(COURT_GRID_END_MINUTES,endMinute);
   if(clippedEnd<=clippedStart){
    unplaced.push({...item,court,reason:'Outside '+openingHours()+' timetable'});
    continue;
   }
   const marksKnown=item.paymentMarkersKnown;
   const paymentState=!marksKnown?'unknown':item.paidCount===0?'none':item.paidCount===item.players?'all':'some';
   placed.push({
    ...item,court,startMinute:clippedStart,endMinute:clippedEnd,
    clipped:clippedStart!==startMinute||clippedEnd!==endMinute,
    paymentState,
    topPx:Math.round((clippedStart-COURT_GRID_START_MINUTES)*COURT_GRID_HOUR_HEIGHT/60),
    heightPx:Math.max(1,Math.round((clippedEnd-clippedStart)*COURT_GRID_HOUR_HEIGHT/60))
   });
  }
  return {court,bookings:assignVisualTracks(placed)};
 });
 for(const item of lanes.find(lane=>lane.court==='Unassigned')?.bookings||[]){
  unplaced.push({...item,court:'Unassigned',reason:'No assigned court'});
 }
 const conflicts=columns.flatMap(({court,bookings})=>{
  const found=[];
  for(let i=0;i<bookings.length;i++){
   for(let j=i+1;j<bookings.length;j++){
    const a=bookings[i],b=bookings[j];
    // Back-to-back bookings are not a scheduling conflict.
    if(a.startMinute<b.endMinute&&b.startMinute<a.endMinute)
     found.push({court,first:{id:a.id,name:a.name,start:a.start,end:a.end},
      second:{id:b.id,name:b.name,start:b.start,end:b.end}});
   }
  }
  return found;
 });
 return {columns,unplaced,conflicts,allCount:lanes.reduce((count,lane)=>count+lane.bookings.length,0),
  hours:COURT_GRID_HOURS,heightPx:COURT_GRID_HEIGHT,sport,courts};
}
