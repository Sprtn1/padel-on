// Read-only scheduled occupancy. Never infer attendance, revenue or cash from bookings.
import {COURT_SPORTS, bookingSportForCategory, normalizedCourt} from './club-court-sports.js';
import {courtName} from './club-config.js';
import {COURT_GRID_START_MINUTES as OPEN, COURT_GRID_END_MINUTES as CLOSE} from './court-timetable.js';
import {addDays} from './date.js';

const MAX_DAYS=31, DAY=86400000;
export const OCCUPANCY_RESERVATION_FIELDS='id,business_date,sport,court_number,booking_start_time,booking_end_time,booking_type,status';
export const OCCUPANCY_LEDGER_FIELDS='id,entry_date,category,court_number,booking_start_time,booking_end_time,voided_at';
const dateMs=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?Date.parse(value+'T00:00:00Z'):NaN;
const validDate=value=>Number.isFinite(dateMs(value))&&new Date(dateMs(value)).toISOString().slice(0,10)===value;
export function occupancyDays(from,to,maxDate){
 if(!validDate(from)||!validDate(to)||!validDate(maxDate)||from>to||to>maxDate)throw Error('Choose valid dates ending today or earlier.');
 const count=(dateMs(to)-dateMs(from))/DAY+1;
 if(count>MAX_DAYS)throw Error('Select at most 31 days.');
 return Array.from({length:count},(_,i)=>addDays(from,i));
}
function clock(value){
 const match=String(value??'').match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/);
 return match?Number(match[1])*60+Number(match[2]):null;
}
export function occupancyInterval(row){
 const rawStart=clock(row.booking_start_time),rawEnd=clock(row.booking_end_time);
 if(rawStart===null||rawEnd===null||rawStart===rawEnd)return null;
 const start=rawStart<=60?rawStart+1440:rawStart;
 let end=rawEnd;
 while(end<=start)end+=1440;
 if(end-start>CLOSE-OPEN)return null;
 const a=Math.max(start,OPEN),b=Math.min(end,CLOSE);
 return b>a?[a,b]:null;
}
const zero=()=>({booked:0,blocked:0,capacity:0});
const merge=(target,source)=>{for(const k of ['booked','blocked','capacity'])target[k]+=source[k];return target;};
export const occupancyRate=row=>row.capacity?100*row.booked/row.capacity:0;

// Split by all interval endpoints; overlapping bookings count once and a block
// overlapping a booking is not counted again as blocked-only capacity.
function totalsFor(intervals,start=OPEN,end=CLOSE){
 const points=new Set([start,end]);
 for(const {a,b} of intervals){if(b>start&&a<end){points.add(Math.max(a,start));points.add(Math.min(b,end));}}
 const edges=[...points].sort((a,b)=>a-b),t={...zero(),capacity:end-start};
 for(let i=1;i<edges.length;i++){
  const a=edges[i-1],b=edges[i],active=intervals.filter(x=>x.a<b&&x.b>a);
  if(active.some(x=>!x.block))t.booked+=b-a;
  else if(active.length)t.blocked+=b-a;
 }
 return t;
}
export function buildCourtOccupancy(reservations,ledger,days){
 const dates=new Set(days),groups=new Map(),excluded=Object.fromEntries(Object.keys(COURT_SPORTS).map(s=>[s,0]));
 function add(row,source){
  if(!row||source==='reservation'&&row.status==='cancelled'||source==='ledger'&&row.voided_at)return;
  const date=source==='reservation'?row.business_date:row.entry_date;
  if(!dates.has(date))return;
  const sport=source==='reservation'?(row.sport||'padel'):bookingSportForCategory(row.category);
  if(!Object.hasOwn(COURT_SPORTS,sport))return;
  const court=normalizedCourt(row,sport),interval=occupancyInterval(row);
  // Older ledger entries without a time or assigned Padel court cannot establish occupancy.
  if(!COURT_SPORTS[sport].courts.includes(court)||!interval){excluded[sport]++;return;}
  const key=[date,sport,court].join('|'),items=groups.get(key)||[];
  items.push({a:interval[0],b:interval[1],block:source==='reservation'&&row.booking_type==='block'});
  groups.set(key,items);
 }
 for(const row of reservations)add(row,'reservation');
 for(const row of ledger)add(row,'ledger');
 const sports=Object.entries(COURT_SPORTS).map(([sport,info])=>{
  const total=zero(),courts=info.courts.map(court=>({label:court,...zero()})),
   daily=days.map(date=>({label:date,...zero()})),
   hourly=Array.from({length:(CLOSE-OPEN)/60},(_,i)=>({label:String((OPEN/60+i)%24).padStart(2,'0')+':00'+(OPEN+i*60>=1440?' +1':''),...zero()}));
  days.forEach((date,di)=>courts.forEach(court=>{
   const intervals=groups.get([date,sport,court.label].join('|'))||[];
   const t=totalsFor(intervals);
   merge(court,t);merge(daily[di],t);merge(total,t);
   hourly.forEach((hour,i)=>merge(hour,totalsFor(intervals,OPEN+i*60,OPEN+(i+1)*60)));
  }));
  return {sport,label:info.label,total,courts,daily,hourly,excluded:excluded[sport]};
 });
 return {sports,days:[...days]};
}
export function occupancyView(result,sport='all'){
 const sports=result.sports.filter(s=>sport==='all'||s.sport===sport);
 const sumRows=key=>sports[0]?.[key].map((row,i)=>sports.reduce((t,s)=>merge(t,s[key][i]),{label:row.label,...zero()}))||[];
 return {total:sports.reduce((t,s)=>merge(t,s.total),zero()),courts:sports.flatMap(s=>s.courts.map(c=>({...c,label:courtName(c.label,s.label+' '+c.label)}))),
  sports:sports.map(s=>({label:s.label,...s.total})),daily:sumRows('daily'),hourly:sumRows('hourly'),excluded:sports.reduce((n,s)=>n+s.excluded,0)};
}
export async function readCourtOccupancy(api,from,to,maxDate){
 const days=occupancyDays(from,to,maxDate);
 const dates=(key)=>key+'=gte.'+from+'&'+key+'=lte.'+to;
 const [reservations,ledger]=await Promise.all([
  api.listAll('padel_court_reservations',dates('business_date')+'&status=neq.cancelled&order=business_date.asc,id.asc',{select:OCCUPANCY_RESERVATION_FIELDS,cache:false}),
  api.listAll('cafeteria_finance_entries',dates('entry_date')+'&category=in.(padel_courts,pickleball_courts,basketball_courts)&voided_at=is.null&order=entry_date.asc,id.asc',{select:OCCUPANCY_LEDGER_FIELDS,cache:false})
 ]);
 if(!Array.isArray(reservations)||!Array.isArray(ledger))throw Error('Incomplete court records.');
 return buildCourtOccupancy(reservations,ledger,days);
}
// Requests are explicit. Session/permission changes and leaving the panel invalidate pending reads.
export function createCourtOccupancy({api,today,canRead,owner,render}){
 let version=0,scope=null,from='',to='',sport='all',loading=false,error='',result=null;
 function reset(){version++;scope=null;from='';to='';sport='all';loading=false;error='';result=null;}
 function open(){reset();scope=owner();to=today();from=addDays(to,-6);}
 const allowed=()=>Boolean(scope&&scope===owner()&&canRead());
 function snapshot(){return allowed()?{from,to,sport,loading,error,result}:null;}
 function change(key,value){
  if(!allowed()||loading)return;
  if(key==='sport'&&['all',...Object.keys(COURT_SPORTS)].includes(value)){sport=value;render();return;}
  if(key==='from'||key==='to'){if(key==='from')from=value;else to=value;result=null;error='';render();}
 }
 async function load(){
  if(!allowed()||loading)return;
  const request=++version;result=null;error='';loading=true;render();
  try{const next=await readCourtOccupancy(api,from,to,today());if(request===version&&allowed())result=next;}
  catch(e){if(request===version&&allowed())error=e.message||'Unable to load occupancy.';}
  finally{if(request===version){loading=false;if(allowed())render();}}
 }
 return {open,reset,snapshot,change,load};
}
