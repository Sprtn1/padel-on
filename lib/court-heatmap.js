// Court occupancy heatmap. Read-only scheduled occupancy by weekday and hour;
// it never infers attendance, revenue or cash from bookings.
// Data comes from the report_court_heatmap RPC: booked and blocked minutes per
// month, court, weekday and timetable hour, so a whole year is one small
// request. A loaded year is kept in memory; every month, quarter and court
// filter of that year is derived from it without another request. Nothing is
// fetched until the page is opened, and nothing refreshes in the background.
import {onClubSetup,padelCourts,courtName} from './club-config.js';
import {periodRange,yearFetchRange,quarterOfMonth,PERIOD_KINDS} from './top-days-report.js';

// One slot per opening hour, 09:00 to 01:00 unless Club setup changes it.
export let HEATMAP_HOURS;
let openHour,HEATMAP_SLOTS;
onClubSetup(({open,close})=>{
 openHour=open/60;HEATMAP_SLOTS=(close-open)/60;
 HEATMAP_HOURS=Object.freeze(Array.from({length:HEATMAP_SLOTS},(_,i)=>String((openHour+i)%24).padStart(2,'0')+':00'));
});
export const HEATMAP_WEEKDAYS=Object.freeze(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']); // ISO 1..7
const SHORT_DAYS=HEATMAP_WEEKDAYS.map(d=>d.slice(0,3));
const courtList=()=>[...padelCourts().map(court=>['padel',court]),['pickleball','P1'],['basketball','B1']];
export const courtFilters=()=>[['padel','All Padel courts'],...padelCourts().map(court=>[court,courtName(court,'Padel '+court)]),['P1',courtName('P1','Pickleball')],['B1',courtName('B1','Basketball')],['all','All courts']];
export const HOT_SLOT_LIMIT=5;
const DAY=86400000;
const ms=date=>Date.parse(date+'T00:00:00Z');

export function courtsFor(filter){
 const COURTS=courtList();
 if(filter==='all')return COURTS.map(([sport,court])=>({sport,court}));
 if(filter==='padel')return COURTS.filter(([s])=>s==='padel').map(([sport,court])=>({sport,court}));
 const hit=COURTS.find(([,court])=>court===filter);
 if(!hit)throw Error('Choose a valid court.');
 return [{sport:hit[0],court:hit[1]}];
}

// Business days per ISO weekday (index 0 = Monday) between two dates, inclusive.
export function weekdayCounts(start,end){
 const counts=[0,0,0,0,0,0,0];
 if(!start||!end||end<start)return counts;
 const days=(ms(end)-ms(start))/DAY+1,first=(new Date(ms(start)).getUTCDay()+6)%7;
 for(let i=0;i<7;i++)counts[(first+i)%7]=Math.floor(days/7)+(i<days%7?1:0);
 return counts;
}

export const slotLabel=h=>HEATMAP_HOURS[h]+'–'+String((openHour+1+h)%24).padStart(2,'0')+':00';
function minutes(list,starts=false){
 // 19 slots start at 06:00; 16 slots come from the older database function and start at 09:00.
 if(!Array.isArray(list)||![16,19].includes(list.length))throw Error('Unexpected heatmap data.');
 const values=list.map(v=>{const n=Number(v??0);if(!Number.isSafeInteger(n)||n<0)throw Error('Unexpected heatmap data.');return n;});
 const first=list.length===19?6:9;
 const shown=Array.from({length:HEATMAP_SLOTS},(_,h)=>values[openHour+h-first]??0);
 // A reservation that began before opening counts in the first hour shown.
 if(starts)for(let h=first;h<openHour;h++)shown[0]+=values[h-first];
 return shown;
}
const rateOf=c=>c.capacity?c.booked/c.capacity:0;

// Builds the weekday × hour grid for one period and court filter.
// Capacity counts every business day of the period up to today, 60 minutes per
// court per hour, including today's later hours (scheduled bookings count).
export function buildHeatmap(rows,{start,end,today,filter='padel'}){
 const courts=courtsFor(filter),keys=new Set(courts.map(c=>c.sport+'|'+c.court));
 const last=today<end?today:end,started=start<=last;
 const counts=started?weekdayCounts(start,last):[0,0,0,0,0,0,0];
 const cells=HEATMAP_WEEKDAYS.map((_,d)=>Array.from({length:HEATMAP_SLOTS},(_,h)=>({day:d,hour:h,booked:0,blocked:0,reservations:0,capacity:counts[d]*60*courts.length})));
 // Reservation counts arrive with the newer database function; older responses lack them.
 let hasCounts=true;
 for(const row of rows){
  const month=String(row.month_start).slice(0,10);
  if(month<start.slice(0,8)+'01'||month>end||!keys.has(row.sport+'|'+row.court))continue;
  const d=Number(row.weekday)-1;if(!Number.isInteger(d)||d<0||d>6)throw Error('Unexpected heatmap data.');
  const booked=minutes(row.booked_minutes),blocked=minutes(row.blocked_minutes);
  const started=row.reservation_counts==null?null:minutes(row.reservation_counts,true);
  if(!started)hasCounts=false;
  for(let h=0;h<HEATMAP_SLOTS;h++){cells[d][h].booked+=booked[h];cells[d][h].blocked+=blocked[h];if(started)cells[d][h].reservations+=started[h];}
 }
 for(const row of cells)for(const c of row){
  // Recorded time can never exceed capacity; clamp so a data glitch can't show over 100%.
  c.booked=Math.min(c.booked,c.capacity);c.blocked=Math.min(c.blocked,c.capacity-c.booked);c.rate=rateOf(c);
 }
 const sum=list=>list.reduce((t,c)=>({booked:t.booked+c.booked,blocked:t.blocked+c.blocked,reservations:t.reservations+c.reservations,capacity:t.capacity+c.capacity}),{booked:0,blocked:0,reservations:0,capacity:0});
 const withRate=t=>({...t,rate:rateOf(t)});
 const byDay=cells.map(row=>withRate(sum(row)));
 const byHour=HEATMAP_HOURS.map((_,h)=>withRate(sum(cells.map(row=>row[h]))));
 const total=withRate(sum(cells.flat()));
 const open=cells.flat().filter(c=>c.capacity>0);
 const busiest=[...open].filter(c=>c.booked>0).sort((a,b)=>b.rate-a.rate||a.day-b.day||a.hour-b.hour).slice(0,HOT_SLOT_LIMIT);
 const quietest=[...open].sort((a,b)=>a.rate-b.rate||a.day-b.day||a.hour-b.hour).slice(0,HOT_SLOT_LIMIT);
 return {start,end:last,started,filter,courts:courts.length,days:counts.reduce((a,b)=>a+b,0),cells,byDay,byHour,total,busiest,quietest,
  hasCounts,maxReservations:Math.max(0,...cells.flat().map(c=>c.reservations))};
}

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const percent=r=>Math.round(r*100)+'%';
const hours=m=>(m/60).toLocaleString('en-US',{maximumFractionDigits:1})+' h';
export const cellName=c=>HEATMAP_WEEKDAYS[c.day]+' '+slotLabel(c.hour);

export function createCourtHeatmap({api,today,canRead,owner,render}){
 const now=today();
 let scope=null,version=0,kind='month',year=Number(now.slice(0,4)),index=Number(now.slice(5,7)),filter='padel';
 let loading=false,error='';
 const cache=new Map(); // year -> {rows,loadedAt}; cleared with the session.
 function reset(){version++;scope=null;loading=false;error='';cache.clear();filter='padel';}
 const allowed=()=>Boolean(scope&&scope===owner()&&canRead());
 function open(){
  if(scope!==owner()){reset();scope=owner();}
  const t=today();if(!cache.size){year=Number(t.slice(0,4));index=Number(t.slice(5,7));kind='month';}
 }
 async function load(force=false){
  if(!allowed()||loading)return;
  if(!force&&cache.has(year))return;
  const request=++version,requestedYear=year;loading=true;error='';render();
  try{
   const range=yearFetchRange(requestedYear,today());
   const rows=await api.rpc('report_court_heatmap',{p_start:range.start,p_end:range.end});
   if(!Array.isArray(rows))throw Error('Unexpected heatmap response.');
   if(request===version&&allowed())cache.set(requestedYear,{rows,loadedAt:new Date()});
  }catch(e){
   if(request===version&&allowed())error=/report_court_heatmap|PGRST202|Could not find the function/i.test(String(e?.message))?
    'The court heatmap database function is not installed yet.':(e?.message||'Unable to load the heatmap.');
  }finally{if(request===version){loading=false;if(allowed())render();}}
 }
 // Only choosing a different year reads again; period and court switches are local.
 function change(key,value){
  if(!allowed()||loading)return false;
  if(key==='kind'&&PERIOD_KINDS.includes(value)){
   if(value==='quarter'&&kind==='month')index=quarterOfMonth(index);
   else if(value==='month'&&kind==='quarter')index=(index-1)*3+1;
   else if(value!=='year'&&kind==='year')index=value==='quarter'?quarterOfMonth(Number(today().slice(5,7))):Number(today().slice(5,7));
   kind=value;
  }else if(key==='year'){const y=Number(value);if(!Number.isInteger(y))return false;year=y;}
  else if(key==='index'){const i=Number(value);if(!Number.isInteger(i))return false;index=i;}
  else if(key==='court'){if(!courtFilters().some(([id])=>id===value))return false;filter=value;}
  else return false;
  error='';render();
  if(!cache.has(year))void load();
  return true;
 }
 function snapshot(){
  if(!allowed())return null;
  const range=periodRange(kind,year,kind==='year'?1:index),entry=cache.get(year);
  return {kind,year,index,filter,loading,error,range,loadedAt:entry?.loadedAt||null,
   result:entry?buildHeatmap(entry.rows,{start:range.start,end:range.end,today:today(),filter}):null};
 }
 return {open,reset,load,change,snapshot};
}

// Page markup. Helpers come from app.js to keep the shared look.
export function courtHeatmapPageHTML(s,{heading,today,summaryCard,firstYear=2026}){
 const disabled=s.loading?'disabled':'';
 const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
 const thisYear=Number(today().slice(0,4)),years=[];for(let y=thisYear;y>=firstYear;y--)years.push(y);
 const opt=(v,label,sel)=>'<option value="'+v+'" '+(String(v)===String(sel)?'selected':'')+'>'+esc(label)+'</option>';
 const periodSelect=s.kind==='month'?MONTHS.map((m,i)=>opt(i+1,m,s.index)).join(''):
  s.kind==='quarter'?[1,2,3,4].map(q=>opt(q,'Q'+q+' ('+MONTHS[(q-1)*3].slice(0,3)+'–'+MONTHS[(q-1)*3+2].slice(0,3)+')',s.index)).join(''):'';
 const title=heading('Reports & Analytics','Court heatmap','Which hours and weekdays are full or empty, to plan peak and off-peak prices and promos.');
 const toolbar='<section class="panel settings-box heatmap-toolbar"><div class="form-cols">'+
  '<label class="form-field"><span>View</span><select class="form-input" id="heatmap-kind" '+disabled+'>'+opt('month','Monthly',s.kind)+opt('quarter','Quarterly',s.kind)+opt('year','Yearly',s.kind)+'</select></label>'+
  '<label class="form-field"><span>Year</span><select class="form-input" id="heatmap-year" '+disabled+'>'+years.map(y=>opt(y,y,s.year)).join('')+'</select></label>'+
  (periodSelect?'<label class="form-field"><span>'+(s.kind==='month'?'Month':'Quarter')+'</span><select class="form-input" id="heatmap-index" '+disabled+'>'+periodSelect+'</select></label>':'')+
  '<label class="form-field"><span>Courts</span><select class="form-input" id="heatmap-court" '+disabled+'>'+courtFilters().map(([id,label])=>opt(id,label,s.filter)).join('')+'</select></label>'+
  '</div><div class="toolbar heatmap-actions"><button type="button" class="btn btn-light" data-action="heatmap-refresh" '+disabled+'>'+(s.loading?'Loading…':'Refresh')+'</button>'+
  '<span class="heatmap-loaded">'+(s.loadedAt?'Loaded '+esc(s.loadedAt.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Beirut'}))+' · switching month, quarter or court in the same year uses no extra data':'')+'</span></div></section>';
 if(s.error)return title+toolbar+'<div class="notice warn" role="alert">'+esc(s.error)+'</div>';
 if(s.loading||!s.result)return title+toolbar+'<div class="panel-empty" role="status">Loading court occupancy…</div>';
 const r=s.result;
 if(!r.started)return title+toolbar+'<div class="panel-empty">This period has not started yet.</div>';
 const top=r.busiest[0],low=r.quietest[0];
 const cards='<section class="finance-grid four-up heatmap-cards">'+
  summaryCard('Booked occupancy',percent(r.total.rate),esc(s.range.label)+' · '+r.days+' days','activity',true)+
  summaryCard('Busiest slot',top?percent(top.rate):'—',top?esc(cellName(top)):'No bookings yet','calendar')+
  summaryCard('Quietest slot',low?percent(low.rate):'—',low?esc(cellName(low)):'—','clock')+
  summaryCard('Booked court hours',hours(r.total.booked),'of '+hours(r.total.capacity)+(r.hasCounts?' · '+r.total.reservations.toLocaleString('en-US')+' reservations':'')+' · '+hours(r.total.blocked)+' blocked','grid')+'</section>';
 const pct=c=>percent(c.rate);
 const cell=c=>{
  if(!c.capacity)return '<td class="heatmap-cell heatmap-none" aria-label="Not in this period">—</td>';
  const pct=Math.round(c.rate*100);
  const tip=cellName(c)+': '+pct+'% booked · '+hours(c.booked)+' of '+hours(c.capacity)+(r.hasCounts?' · '+c.reservations+' reservation'+(c.reservations===1?'':'s'):'')+(c.blocked?' · '+hours(c.blocked)+' blocked':'');
  return '<td class="heatmap-cell'+(pct>=55?' heatmap-hot':'')+'" style="--heat:'+pct+'%" title="'+esc(tip)+'" aria-label="'+esc(tip)+'">'+pct+'<span class="heatmap-pct">%</span></td>';
 };
 const grid='<article class="panel heatmap-panel"><div class="panel-head"><div><h2>Booked occupancy · '+esc(s.range.label)+'</h2>'+
  '<p>'+esc(courtFilters().find(([id])=>id===s.filter)?.[1]||'')+' · share of court time booked in each hour, Beirut business days.</p></div></div>'+
  '<div class="heatmap-wrap"><table class="heatmap-grid"><thead><tr><th scope="col"><span class="sr-only">Hour</span></th>'+SHORT_DAYS.map((d,i)=>'<th scope="col" title="'+HEATMAP_WEEKDAYS[i]+'">'+d+'</th>').join('')+'<th scope="col" class="heatmap-total">Week</th></tr></thead><tbody>'+
  HEATMAP_HOURS.map((label,h)=>'<tr><th scope="row">'+label+'</th>'+r.cells.map(row=>cell(row[h])).join('')+'<td class="heatmap-total">'+(r.byHour[h].capacity?percent(r.byHour[h].rate):'—')+'</td></tr>').join('')+
  '</tbody><tfoot><tr><th scope="row">Day</th>'+r.byDay.map(d=>'<td class="heatmap-total">'+(d.capacity?percent(d.rate):'—')+'</td>').join('')+'<td class="heatmap-total"><strong>'+percent(r.total.rate)+'</strong></td></tr></tfoot></table></div>'+
  '<div class="heatmap-legend" aria-hidden="true"><span>0%</span><i></i><span>100%</span></div>'+
  '<p class="club-insight-note">Hover or tap a cell for booked and blocked hours. Blocked time counts as neither booked nor free. 00:00 is the last hour of the business day that started the morning before.</p></article>';
 const countCell=c=>{
  if(!c.capacity)return '<td class="heatmap-cell heatmap-none" aria-label="Not in this period">—</td>';
  const heat=r.maxReservations?Math.round(100*c.reservations/r.maxReservations):0;
  const tip=cellName(c)+': '+c.reservations+' reservation'+(c.reservations===1?'':'s')+' starting · '+pct(c)+' booked';
  return '<td class="heatmap-cell'+(heat>=55?' heatmap-hot':'')+'" style="--heat:'+heat+'%" title="'+esc(tip)+'" aria-label="'+esc(tip)+'">'+c.reservations+'</td>';
 };
 const counts=!r.hasCounts?'<article class="panel heatmap-panel"><div class="panel-head"><div><h2>Reservations</h2></div></div><p class="club-insight-note">Reservation counts need the latest database update. Booked hours above are complete.</p></article>':
  '<article class="panel heatmap-panel"><div class="panel-head"><div><h2>Reservations · '+esc(s.range.label)+'</h2>'+
  '<p>Number of reservations starting in each hour. Blocks are not counted.</p></div></div>'+
  '<div class="heatmap-wrap"><table class="heatmap-grid heatmap-counts"><thead><tr><th scope="col"><span class="sr-only">Hour</span></th>'+SHORT_DAYS.map((d,i)=>'<th scope="col" title="'+HEATMAP_WEEKDAYS[i]+'">'+d+'</th>').join('')+'<th scope="col" class="heatmap-total">Week</th></tr></thead><tbody>'+
  HEATMAP_HOURS.map((label,h)=>'<tr><th scope="row">'+label+'</th>'+r.cells.map(row=>countCell(row[h])).join('')+'<td class="heatmap-total">'+r.byHour[h].reservations+'</td></tr>').join('')+
  '</tbody><tfoot><tr><th scope="row">Day</th>'+r.byDay.map(d=>'<td class="heatmap-total">'+d.reservations+'</td>').join('')+'<td class="heatmap-total"><strong>'+r.total.reservations+'</strong></td></tr></tfoot></table></div>'+
  '<div class="heatmap-legend" aria-hidden="true"><span>0</span><i></i><span>'+r.maxReservations+'</span></div>'+
  '<p class="club-insight-note">A reservation is counted once, in the hour it starts, even if it runs longer.</p></article>';
 const list=(items,empty)=>items.length?'<ol class="heatmap-list">'+items.map(c=>'<li><span>'+esc(cellName(c))+'</span><span class="heatmap-list-value">'+(r.hasCounts?'<small>'+c.reservations+' res.</small> ':'')+'<strong>'+percent(c.rate)+'</strong></span></li>').join('')+'</ol>':'<p class="club-insight-note">'+empty+'</p>';
 const slots='<section class="heatmap-slots"><article class="panel"><div class="panel-head"><div><h2>Busiest slots</h2><p>Candidates for peak pricing.</p></div></div>'+list(r.busiest,'No booked time in this period.')+'</article>'+
  '<article class="panel"><div class="panel-head"><div><h2>Quietest slots</h2><p>Candidates for off-peak prices or promos.</p></div></div>'+list(r.quietest,'—')+'</article></section>';
 return title+toolbar+cards+'<section class="heatmap-pair">'+grid+counts+'</section>'+slots;
}
