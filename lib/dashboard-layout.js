// Read-only dashboard presentation helpers. Never perform network requests.
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d/;
export function agendaRows(snapshot,day){
 if(!snapshot||snapshot.date!==day||snapshot.status!=='ready')return null;
 return (snapshot.rows||[]).filter(row=>row.business_date===day&&row.status!=='cancelled'&&timePattern.test(row.booking_start_time||'')&&timePattern.test(row.booking_end_time||''))
 .sort((a,b)=>a.booking_start_time.localeCompare(b.booking_start_time)||Number(a.court_number)-Number(b.court_number))
 .map(row=>({id:row.id,start:row.booking_start_time.slice(0,5),end:row.booking_end_time.slice(0,5),sport:row.sport||'padel',court:row.court_number,name:row.customer_name||'Reservation',status:row.status||'confirmed',type:row.private_client_id?'private_training':row.booking_type||'reservation'}));
}
export function agendaTime(value){const [hour,minute]=value.split(':').map(Number);return (hour%12||12)+':'+String(minute).padStart(2,'0')+' '+(hour<12?'AM':'PM');}
