import {reminderSchedule} from './whatsapp-reminders.js?v=20261216-dated';
// On-demand two-day reminder workspace; the existing Edge Function owns history and sending.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statusLabels={not_sent:'Not sent',accepted:'Sent · accepted',failed:'Failed',pending:'Submitting',unknown:'Needs review'};
const review=s=>['failed','pending','unknown'].includes(s);
export function reminderRows(rows,day,filter='all'){
 return rows.filter(r=>r.business_date===day&&(filter==='all'||(filter==='unsent'&&r.reminder.status==='not_sent')||(filter==='sent'&&r.reminder.accepted)||(filter==='review'&&review(r.reminder.status))))
 .sort((a,b)=>{const minute=r=>{const [h,m]=String(r.booking_start_time).split(':').map(Number);return h*60+m+(h*60+m<=60?1440:0);};return minute(a)-minute(b)||String(a.court_number).localeCompare(String(b.court_number))||a.id.localeCompare(b.id);});
}
export function createRemindersPage({api,today,addDays,heading,icon,rerender,allowed,openReminder,dialog,closeReminder}){
 let rows=[],day='',nextDay='',ready=false,loading=false,error='',configured=false,filter='all',seq=0;
 function reset(){seq++;rows=[];day='';nextDay='';ready=false;loading=false;error='';configured=false;filter='all';closeReminder();}
 async function load(){
  if(!allowed()||!api.getSession()?.access_token||loading)return;
  const ticket=++seq;loading=true;error='';rerender();
  try{const data=await api.reminderCall({action:'list'});
   if(ticket!==seq)return;
   if(!Array.isArray(data?.rows)||data.today!==today()||data.tomorrow!==addDays(data.today,1)||data.rows.some(r=>!r.reminder||!Object.hasOwn(statusLabels,r.reminder.status)))throw Error('Reminder data is stale or incomplete. Refresh and try again.');
   rows=data.rows;day=data.today;nextDay=data.tomorrow;configured=data.configured===true;ready=true;
  }catch(e){if(ticket===seq){rows=[];ready=false;error=e.message||'Could not load reminders.';}}
  finally{if(ticket===seq){loading=false;rerender();}}
 }
 async function recordOutcome(id,result){
  if(!allowed()||!api.getSession()?.access_token)return;
  const r=rows.find(row=>row.id===id),saved=result?.reminder;
  if(!ready||day!==today()||!r||result?.accepted!==true||saved?.status!=='accepted'||saved.accepted!==true||!saved.at){await load();return;}
  r.reminder=['pending','unknown'].includes(r.reminder.status)?{...r.reminder,accepted:true}:saved;
  rerender();
 }
 function page(){
  const top=heading('Customer communications','Reminders','Today and tomorrow · Beirut business days','<button type="button" class="btn btn-light" data-action="reminders-refresh"'+(loading?' disabled':'')+'>'+icon('refresh')+' Refresh</button>');
  const counts=[['Reservations',rows.length],['Not sent',rows.filter(r=>r.reminder.status==='not_sent').length],['Sent',rows.filter(r=>r.reminder.accepted).length],['Needs review',rows.filter(r=>review(r.reminder.status)).length]];
  const stats='<div class="reminders-stats">'+counts.map(([label,n])=>'<article class="ck-detail-box"><span class="ck-detail-label">'+label+'</span><strong>'+n+'</strong></article>').join('')+'</div>';
  const filters='<div class="reminders-filters" role="group" aria-label="Filter reminders">'+[['all','All'],['unsent','Not sent'],['sent','Sent'],['review','Needs review']].map(([value,label])=>'<button type="button" class="btn '+(filter===value?'btn-primary':'btn-light')+'" aria-pressed="'+(filter===value)+'" data-action="reminders-filter" data-filter="'+value+'">'+label+'</button>').join('')+'</div>';
  const section=(date,title)=>{const items=reminderRows(rows,date,filter);return '<section class="panel reminders-day"><div class="panel-head"><div><h2>'+title+'</h2><p>'+esc(date)+' · '+items.length+' reservations</p></div></div><div class="reminders-list">'+(items.map(r=>{
   const state=r.reminder.status,history=r.reminder.at?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',dateStyle:'medium',timeStyle:'short'}).format(new Date(r.reminder.at))+' · '+(r.reminder.actor||'Staff'):'No recorded reminder';
   const action=state==='accepted'?'Review / resend':state==='pending'?'Review status':state==='unknown'?'Review / resend':state==='failed'?'Review / retry':'Send Reminder';
   const bookingDate=reminderSchedule(r.business_date,String(r.booking_start_time).slice(0,5),day).dateEn;
   const phone=r.fixedContact?'Fixed contact · check on open':r.external_phone?'Phone imported':'Phone needed';
   return '<article class="reminders-row"><div class="reminders-time">'+esc(String(r.booking_start_time).slice(0,5))+'<small>'+esc(String(r.booking_end_time||'').slice(0,5))+'</small></div><div class="reminders-info"><strong>'+esc(r.customer_name||'Reservation')+'</strong><small>'+esc((r.sport||'padel')+' · '+r.court_number+' · '+(r.booking_type==='private_training'||r.private_client_id?'Private session':'Reservation'))+'</small><small>'+esc(bookingDate+' · '+phone)+'</small></div><div class="reminders-state"><span class="reminders-status" data-status="'+esc(state)+'">'+statusLabels[state]+'</span><small>'+esc(history)+'</small></div><button type="button" class="btn '+(state==='not_sent'?'btn-primary':'btn-light')+'" data-action="reminders-open" data-id="'+esc(r.id)+'"'+(loading?' disabled':'')+'>'+action+'</button></article>';
  }).join('')||'<div class="panel-empty">No reservations match this filter.</div>')+'</div></section>';};
  if(!ready)return top+'<div class="notice" role="status">'+esc(error||'Loading reminders…')+'</div>'+dialog();
  return top+(!configured?'<div class="notice">WhatsApp is not configured yet. You can review reservations and previews; sending is disabled.</div>':'')+(error?'<div class="notice warn">'+esc(error)+'</div>':'')+stats+filters+section(day,'Today')+section(nextDay,'Tomorrow')+dialog();
 }
 async function action(target){
  const a=target.dataset.action;if(!allowed())throw Error('Court Timetable access required.');
  if(a==='reminders-refresh'){await load();return true;}
  if(a==='reminders-filter'){const value=target.dataset.filter;if(['all','unsent','sent','review'].includes(value)){filter=value;rerender();}return true;}
  if(a==='reminders-open'){if(!ready||loading||day!==today())throw Error('Refresh the reminder list first.');const row=rows.find(r=>r.id===target.dataset.id);if(!row)throw Error('Reservation unavailable. Refresh.');await openReminder(row);return true;}
  return false;
 }
 return {page,load,reset,action,recordOutcome};
}
