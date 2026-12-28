// Warnings shown above every page. The database works them out twice an hour and
// signals only when one starts or ends, so they cost no regular requests.
const HIDDEN='padelon_hidden_alerts_v1';
const when=value=>{const d=new Date(value||'');return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(d);};
export function clubAlerts(value,{admin=false,timetable=false}={}){
 const list=[],v=value||{};
 if(v.matchpoint&&(admin||timetable))list.push({id:'matchpoint',title:'MatchPoint bookings have stopped arriving',
  text:(when(v.matchpoint.since)?'Last update: '+when(v.matchpoint.since)+'. ':'')+'Check MatchPoint directly before you take a booking.'});
 if(v.skipped&&(admin||timetable))list.push({id:'skipped',title:'Some MatchPoint bookings were skipped',
  text:'They may be missing from the timetable. The reason is in Cafeteria Finances, Reservations.'+(admin?' If a court name is new, add it in Settings, Club setup.':'')});
 if(v.backup&&admin)list.push({id:'backup',title:v.backup.since?'The daily backup has stopped':'No daily backup has finished yet',
  text:v.backup.since?'Last good backup: '+when(v.backup.since)+'.':'Club data has no automatic copy. The Owner can download all data in Settings, Club.'});
 if(v.reports?.count>0&&admin)list.push({id:'reports',title:v.reports.count===1?'1 problem report is open':v.reports.count+' problem reports are open',text:'',help:true});
 return list;
}
const hidden=storage=>{try{return JSON.parse(storage.getItem(HIDDEN)||'{}')||{};}catch{return {};}};
export function hideAlert(storage,id,day){
 try{storage.setItem(HIDDEN,JSON.stringify({...Object.fromEntries(Object.entries(hidden(storage)).filter(([,d])=>d===day)),[id]:day}));}catch{/* It shows again after a reload. */}
}
export function alertsHTML(list,{esc,btn,storage,day}){
 const off=hidden(storage),shown=list.filter(a=>off[a.id]!==day);
 return shown.length?'<section class="club-alerts" aria-label="Alerts">'+shown.map(a=>'<div class="notice warn" role="status"><div><strong>'+esc(a.title)+'</strong>'+(a.text?'<p>'+esc(a.text)+'</p>':'')+'</div><div>'+
  (a.help?btn('Open','club-alert-help','btn-light btn-xs'):'')+btn('Hide until tomorrow','club-alert-hide','btn-light btn-xs','data-id="'+a.id+'"')+'</div></div>').join('')+'</section>':'';
}
