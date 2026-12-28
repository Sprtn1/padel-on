import {COURT_SPORTS,normalizedCourt} from './club-court-sports.js';
import {clubSetup,courtName} from './club-config.js';
// Read-only dashboard presentation helpers. Never perform network requests.
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d/;
// Midnight bookings belong at the end of the same business day.
function businessMinutes(value){const [h,m]=value.slice(0,5).split(':').map(Number);const n=h*60+m;return n<60?n+1440:n;}
export function agendaRows(snapshot,day){
 if(!snapshot||snapshot.date!==day||snapshot.status!=='ready')return null;
 return (snapshot.rows||[]).filter(row=>row.business_date===day&&row.status!=='cancelled'&&timePattern.test(row.booking_start_time||'')&&timePattern.test(row.booking_end_time||''))
 .sort((a,b)=>businessMinutes(a.booking_start_time)-businessMinutes(b.booking_start_time)||String(a.court_number??'').localeCompare(String(b.court_number??'')))
 .map(row=>({id:row.id,start:row.booking_start_time.slice(0,5),end:row.booking_end_time.slice(0,5),sport:row.sport||'padel',court:row.court_number,name:row.customer_name||'Reservation',status:row.status||'confirmed',type:row.private_client_id?'private_training':row.booking_type||'reservation'}));
}
export function agendaTime(value){const [hour,minute]=value.split(':').map(Number);return (hour%12||12)+':'+String(minute).padStart(2,'0')+' '+(hour<12?'AM':'PM');}

function dayMinute(value){
 if(!timePattern.test(value||''))return null;
 const [h,m]=value.slice(0,5).split(':').map(Number),n=h*60+m;
 return n<360?n+1440:n;
}
// Planned court occupancy uses the union of scheduled intervals within opening hours.
// Includes blocked and tentative slots; does not claim paid or completed play.
export function plannedCourtOccupancy(snapshot,day){
 if(!snapshot||snapshot.date!==day||snapshot.status!=='ready')return null;
 const {open:DAY_START,close:DAY_END}=clubSetup();
 const courts=Object.values(COURT_SPORTS).flatMap(sport=>sport.courts.map(court=>({sport:sport.key,court,label:courtName(court,sport.key==='padel'?'Padel '+court.slice(1):sport.label),intervals:[]})));
 for(const row of snapshot.rows||[]){
  if(row.business_date!==day||['cancelled','canceled'].includes(row.status))continue;
  const sport=row.sport||'padel';
  if(!Object.hasOwn(COURT_SPORTS,sport))continue;
  const court=courts.find(c=>c.sport===sport&&c.court===normalizedCourt(row,sport));
  const a=dayMinute(row.booking_start_time),b=dayMinute(row.booking_end_time);
  if(!court||a===null||b===null||b<=a)continue;
  const start=Math.max(DAY_START,a),end=Math.min(DAY_END,b);
  if(end>start)court.intervals.push([start,end]);
 }
 let occupied=0;
 const results=courts.map(({intervals,...court})=>{
  let minutes=0,last=DAY_START;
  for(const [start,end] of intervals.sort((a,b)=>a[0]-b[0])){minutes+=Math.max(0,end-Math.max(start,last));last=Math.max(last,end);}
  occupied+=minutes;
  return {...court,minutes,percent:Math.round(100*minutes/(DAY_END-DAY_START))};
 });
 return {courts:results,percent:Math.round(100*occupied/(results.length*(DAY_END-DAY_START))),occupiedMinutes:occupied};
}
