import {capitalizeFirstName,capitalizeNameField,buildWhatsAppReminder,normalizeWhatsAppPhone,reminderFirstName,reminderArabicName,reminderBookingTime,reminderSchedule,openWhatsAppDraft,whatsappOpenLabel,whatsappHandoffNotice,confirmManualReminder,reminderConfirmationCurrent,loadReminderCoaches,reminderCoachOptions,requireReminderCoach} from './whatsapp-reminders.js?v=20261222-reminder-names';
import {isFixedMatchpointReservation} from './court-scheduler-ui.js?v=20261230-free-reservations';
import {createAccountReminders} from './account-reminders.js?v=20261229-private-sessions';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sportLabels={padel:'Padel',pickleball:'Pickleball',basketball:'Basketball'};
// Keep the two-day read lean: no finance, notes, full customer directory or paid API.
export const REMINDER_PROJECTION='id,business_date,booking_start_time,booking_end_time,customer_name,court_number,sport,booking_type,status,revision,private_client_id,private_coach_id,private_session_entry_id,external_phone,external_source,external_kind,external_alert,fixed_title:external_remote_snapshot->>customer_name,manual_whatsapp_reminder_confirmations(booking_revision,confirmed_at,confirmed_business_date,confirmed_start_time,confirmed_sport,confirmed_customer_name)';
export const eligibleReminder=r=>r&&r.booking_type!=='block'&&r.status!=='cancelled'&&!r.private_session_entry_id;
const confirmation=r=>Array.isArray(r.manual_whatsapp_reminder_confirmations)?r.manual_whatsapp_reminder_confirmations[0]:r.manual_whatsapp_reminder_confirmations;
export const reminderSent=r=>reminderConfirmationCurrent(confirmation(r),r);
// Wall-clock 'YYYY-MM-DD HH:MM' in Beirut, comparable as text.
const beirutMinute=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const clockText=date=>{const p=Object.fromEntries(beirutMinute.formatToParts(date).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute;};
// 00:00-01:00 slots fall on the calendar morning after their business date.
const startText=r=>{const start=String(r.booking_start_time).slice(0,5);return reminderSchedule(r.business_date,start).calendarDate+' '+start;};
export function upcomingReminder(row,now=new Date()){
 try{return startText(row)>clockText(now);}catch{return true;} // never hide a booking whose time cannot be read
}
export function reminderRows(rows,day,filter='all',contactStatus=()=> 'unknown'){
 const minute=r=>{const [h,m]=String(r.booking_start_time).split(':').map(Number);return h*60+m+(h===0?1440:0)};
 return rows.filter(r=>eligibleReminder(r)&&r.business_date===day&&(filter==='all'||(filter==='unsent'&&!reminderSent(r))||(filter==='sent'&&reminderSent(r))||(filter==='phone'&&contactStatus(r)!=='valid')||(filter==='changed'&&!!confirmation(r)?.confirmed_at&&!reminderSent(r))))
  .sort((a,b)=>minute(a)-minute(b)||String(a.court_number).localeCompare(String(b.court_number))||String(a.id).localeCompare(String(b.id)));
}
const fixed=r=>isFixedMatchpointReservation({...r,external_remote_snapshot:{customer_name:r.fixed_title}});
const isPrivate=r=>r.booking_type==='private_training'||!!r.private_client_id;
const textTime=r=>reminderBookingTime(r.business_date,r.booking_start_time).clock;
export function reminderContactStatus(row,cache={}){
 if(fixed(row))return 'review';
 const client=isPrivate(row)?(cache.clients||[]).find(c=>c.id===row.private_client_id):null;
 const phone=client?.contact||row.external_phone;
 if(!phone)return isPrivate(row)&&!client?'review':'missing';
 try{normalizeWhatsAppPhone(phone);return 'valid';}catch{return 'invalid';}
}
function preview(r,draft,templates){try{return buildWhatsAppReminder({...draft,templates,businessDate:r.business_date,start:r.booking_start_time,sport:sportLabels[r.sport]||'Padel'});}catch{return '';}}
function dateLabel(date){return new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).format(new Date(date+'T12:00:00Z'));}
// unref exists only in Node, where a pending page timer must not hold the process open.
const startTimeout=(run,ms)=>{const timer=setTimeout(run,ms);timer?.unref?.();return timer;};
export function createRemindersPage({api,today,addDays,heading,icon,rerender,allowed,toast=()=>{},privateAllowed=()=>false,cachedContacts=()=>({}),openDraft=openWhatsAppDraft,confirm=confirmManualReminder,loadTemplates=null,reminderNameMemory=null,approveResend=message=>globalThis.confirm?.(message)??true,now=()=>new Date(),setTimer=startTimeout,clearTimer=timer=>clearTimeout(timer),accountAllowed=()=>false,accountSource=()=>null,accountEnsure=async()=>{},openAccountDraft=openDraft,confirmAccount}){
 let rows=[],day='',tomorrow='',filter='all',ready=false,loading=false,error='',selected=null,seq=0,mode='bookings',startTimer=null;
 // Debt and bundle reminders share the page but load their data only when their tab is opened.
 const accounts=createAccountReminders({api,today,rerender,toast,loadTemplates,approveResend,openDraft:openAccountDraft,...(confirmAccount?{confirm:confirmAccount}:{}),allowedKind:kind=>allowed()&&accountAllowed(kind),source:accountSource,ensure:accountEnsure});
 const MODES=[['bookings','Bookings',null],['debt','Cafeteria Debts','debt'],['pt_debt','PT Debts','pt_debt'],['bundle','Bundles','bundle']];
 function reset(){seq++;stopTimer();rows=[];day='';tomorrow='';filter='all';ready=false;loading=false;error='';selected=null;mode='bookings';accounts.reset();}
 const active=()=>allowed()&&!!api.getSession()?.access_token;
 const upcoming=()=>{const at=now();return rows.filter(r=>upcomingReminder(r,at));};
 const requireUpcoming=row=>{if(!upcomingReminder(row,now()))throw Error('This reservation has already started. No reminder is needed.');};
 function stopTimer(){if(startTimer!==null)clearTimer(startTimer);startTimer=null;}
 // Drop a reservation from the open page at its start time, from the rows already loaded (no request).
 function watchNextStart(){
  stopTimer();
  const at=now(),clock=clockText(at),next=rows.filter(r=>upcomingReminder(r,at)).map(r=>{try{return startText(r);}catch{return '';}}).filter(Boolean).sort()[0];
  if(!next)return;
  const minutes=(Date.parse(next.replace(' ','T')+'Z')-Date.parse(clock.replace(' ','T')+'Z'))/60000;
  startTimer=setTimer(()=>{
   startTimer=null;if(!active())return;
   // Leave an open composer alone; it is redrawn when staff close it or mark it as sent.
   if(mode==='bookings'&&!selected)rerender();
   watchNextStart();
  },Math.max(1000,minutes*60000-at.getTime()%60000));
 }
 async function load(){
  if(!active()||loading)return;
  const ticket=++seq,now=today(),next=addDays(now,1);
  selected=null;loading=true;error='';ready=false;stopTimer();rerender();
  try{
   // Exact projection and two days only. A refresh is intentional, not a background poll.
   // Confirmations are not in the revision stream: always read this projection fresh,
   // without evicting the ordinary court/finance reservation caches.
   const data=await api.listAll('padel_court_reservations','business_date=in.('+now+','+next+')&status=neq.cancelled&booking_type=neq.block&private_session_entry_id=is.null&order=business_date.asc,booking_start_time.asc',{select:REMINDER_PROJECTION,cache:false});
   if(ticket!==seq||!active())return;
   if(!Array.isArray(data)||today()!==now)throw Error('Reminder dates changed. Refresh again.');
   rows=data.filter(r=>eligibleReminder(r)&&[now,next].includes(r.business_date));day=now;tomorrow=next;ready=true;watchNextStart();
  }catch(e){if(ticket===seq){rows=[];error=e.message||'Could not load reminders.';}}
  finally{if(ticket===seq){loading=false;rerender();}}
 }
 async function open(row){
  const cache=cachedContacts()||{},privateSession=isPrivate(row);
  const cachedClient=privateSession?(cache.clients||[]).find(c=>c.id===row.private_client_id):null;
  const name=reminderFirstName(cachedClient?.name||row.customer_name);
  const current={row,draft:{type:privateSession?'private':'reservation',name,arabicName:reminderArabicName(name),phone:cachedClient?.contact||(!fixed(row)?row.external_phone:'')||'',coach:'',language:'both'},busy:false,opened:false,notice:'',coaches:[],coachStatus:'idle'};
  selected=current;
  const pending=[];
  if(loadTemplates)pending.push(loadTemplates().then(value=>{current.templates=value.templates;}).catch(()=>{current.templateError=true;current.notice='Shared templates unavailable. Close and reopen to retry.';}));
  if(fixed(row))pending.push(api.rpc('fixed_booking_contact_get',{p_reservation_id:row.id}).then(c=>{if(!c?.review_required)current.draft.phone=c?.phone||row.external_phone||'';else current.notice='The recurring contact needs review. Enter the verified number manually.';}).catch(()=>{current.notice='Saved contact unavailable. Enter the verified number manually.';}));
  if(privateSession&&privateAllowed()){
   // Only request the particular linked account, and only if not already cached.
   if(row.private_client_id&&!cachedClient)pending.push(api.listAll('private_clients','id=eq.'+encodeURIComponent(row.private_client_id),{select:'id,name,contact'}).then(([c])=>{if(c){current.draft.name=reminderFirstName(c.name);current.draft.arabicName=reminderArabicName(current.draft.name);current.draft.phone=c.contact||current.draft.phone;}}).catch(()=>{}));
  }
  if(privateSession)pending.push(ensureCoaches(current,false));
  current.busy=pending.length>0||Boolean(reminderNameMemory&&!privateSession);rerender();
  await Promise.all(pending);
  if(selected!==current||!active())return;
  if(reminderNameMemory&&!privateSession){
   try{
    // On the first opened reminder, batch only the visible two-day bookings.
    await reminderNameMemory.load([current.draft,...upcoming().filter(r=>!isPrivate(r)).map(r=>({name:reminderFirstName(r.customer_name),phone:fixed(r)?'':r.external_phone}))]);
    if(selected===current&&active())current.draft=reminderNameMemory.resolve(current.draft);
   }catch{current.notice='Saved names unavailable. Review names manually.';}
  }
  if(selected===current&&active()){current.busy=false;rerender();}
 }
 async function ensureCoaches(current,render=true){
  if(!active()||['loading','ready'].includes(current.coachStatus))return;
  current.coachStatus='loading';
  if(render)rerender();
  try{
   current.coaches=await loadReminderCoaches(api,cachedContacts()?.coaches,privateAllowed());
   current.coachStatus='ready';
   if(!current.coaches.some(c=>c.name===current.draft.coach))current.draft.coach=current.coaches.find(c=>c.id===current.row.private_coach_id)?.name||'';
  }catch{current.coachStatus='error';current.coaches=[];current.draft.coach='';}
  if(render&&selected===current&&active())rerender();
 }
 function composer(r){
  if(selected?.row.id!==r.id)return '';
  const {draft,busy,opened,notice}=selected;
  const opt=(v,label,key)=>'<option value="'+v+'"'+(draft[key]===v?' selected':'')+'>'+label+'</option>';
  return '<section class="ck-detail-box ck-whatsapp-reminder reminders-composer" data-reminder-composer aria-label="Prepare WhatsApp reminder">'+
   '<div class="reminders-composer-head"><strong>Review reminder</strong><button type="button" class="btn btn-light" data-action="reminders-close"'+(selected.saving?' disabled':'')+'>Close</button></div>'+
   (busy?'<p role="status">Checking saved contact…</p>':'<div class="reminders-fields">'+
   '<label>Reminder type<select name="type">'+opt('reservation','Reservation','type')+opt('private','Private session','type')+'</select></label>'+
   '<label data-reminders-language'+(draft.type==='private'?' hidden':'')+'>Language<select name="language">'+opt('both','English + العربية','language')+opt('en','English','language')+opt('ar','العربية','language')+'</select></label>'+
   '<label data-reminders-first'+(draft.type==='private'||draft.language==='ar'?' hidden':'')+'>English first name<input name="name" maxlength="60" autocomplete="off" autocapitalize="words" value="'+esc(draft.name)+'"></label>'+
   '<label data-reminders-arabic'+(draft.type==='private'||draft.language==='en'?' hidden':'')+'>Arabic first name<input name="arabicName" dir="rtl" maxlength="60" autocomplete="off" value="'+esc(draft.arabicName)+'"></label>'+
   (reminderNameMemory&&draft.type==='reservation'?'<small>Corrected names are remembered when you mark the reminder as sent.</small>':'')+
   '<label>WhatsApp number<input name="phone" type="tel" maxlength="64" autocomplete="off" placeholder="+961 or local number" value="'+esc(draft.phone)+'"></label>'+
   '<label data-reminders-coach'+(draft.type!=='private'?' hidden':'')+'>Coach<select name="coach"'+(selected.coachStatus!=='ready'?' disabled':'')+'>'+reminderCoachOptions(selected.coaches,draft.coach,selected.coachStatus)+'</select>'+(selected.coachStatus==='error'?'<small>Unable to load coaches. Check access or reopen the reminder to retry.</small>':'')+'</label></div>'+
   '<label>Message preview<textarea name="preview" rows="'+(draft.type==='reservation'&&draft.language==='both'?14:7)+'" readonly dir="auto">'+esc(preview(r,draft,selected.templates))+'</textarea></label>'+
   '<div class="reminders-actions"><button type="button" class="btn btn-primary" data-action="reminders-send"'+(selected.saving||selected.opening||selected.templateError?' disabled':'')+'>'+whatsappOpenLabel()+'</button><button type="button" class="btn btn-light" data-action="reminders-copy"'+(selected.saving||selected.templateError?' disabled':'')+'>Copy message (no refresh)</button>'+
   (opened?'<button type="button" class="btn btn-light" data-action="reminders-confirm"'+(selected.saving?' disabled':'')+'>Mark as sent</button>':'')+'</div>'+
   '<p role="status" data-reminders-notice>'+esc(notice||'Press Send in WhatsApp, then return here and mark as sent.')+'</p>')+'</section>';
 }
 function modeTabs(){
  const modes=MODES.filter(([,,kind])=>!kind||accountAllowed(kind));
  if(modes.length<2)return '';
  return '<div class="reminders-filters reminders-modes" role="group" aria-label="Reminder type">'+modes.map(([value,label])=>'<button type="button" class="btn '+(mode===value?'btn-primary':'btn-light')+'" aria-pressed="'+(mode===value)+'" data-action="reminders-mode" data-mode="'+value+'">'+label+'</button>').join('')+'</div>';
 }
 function page(){
  if(!active())return '';
  const subtitle=mode==='debt'?'Unpaid cafeteria balances · staff press Send in WhatsApp':mode==='pt_debt'?'Unpaid private session balances · staff press Send in WhatsApp':mode==='bundle'?'Coaching bundles nearly used up or expiring':'Upcoming reservations today and tomorrow · Beirut time';
  const top=heading('Customer communications','Reminders',subtitle,'<button type="button" class="btn btn-light" data-action="reminders-refresh"'+(loading||selected?.saving?' disabled':'')+'>'+icon('refresh')+' Refresh</button>')+modeTabs();
  if(mode!=='bookings')return top+accounts.view(mode);
  if(!ready)return top+'<section class="panel reminders-message" role="status">'+esc(error||'Loading reminders…')+'</section>';
  // Started reservations need no reminder. One being handled stays until it is closed or marked as sent.
  const at=now(),visible=rows.filter(r=>r===selected?.row||upcomingReminder(r,at));
  const sent=visible.filter(reminderSent).length,contactStatus=r=>reminderContactStatus(r,cachedContacts()||{}),phoneReview=visible.filter(r=>contactStatus(r)!=='valid').length;
  const stats='<div class="reminders-stats">'+[['Upcoming',visible.length],['Not sent',visible.length-sent],['Marked as sent',sent],['Phone review',phoneReview]].map(([label,n])=>'<article class="ck-detail-box"><span>'+label+'</span><strong>'+n+'</strong></article>').join('')+'</div>';
  const filters='<div class="reminders-filters" role="group" aria-label="Filter reminders">'+[['all','All'],['unsent','Not sent'],['sent','Marked as sent'],['phone','Phone review'],['changed','Booking changed']].map(([value,label])=>'<button type="button" class="btn '+(filter===value?'btn-primary':'btn-light')+'" aria-pressed="'+(value===filter)+'" data-action="reminders-filter" data-filter="'+value+'"'+(selected?.saving?' disabled':'')+'>'+label+'</button>').join('')+'</div>';
  const section=(date,title)=>{const items=reminderRows(visible,date,filter,contactStatus);return '<section class="panel reminders-day"><div class="panel-head"><div><h2>'+title+'</h2><p>'+esc(dateLabel(date))+' · '+items.length+' upcoming</p></div></div><div class="reminders-list">'+(items.map(r=>{
   const sent=reminderSent(r),history=sent?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',dateStyle:'short',timeStyle:'short'}).format(new Date(confirmation(r).confirmed_at)):'';
   return '<article class="reminders-row"><div class="reminders-row-main"><div class="reminders-time">'+esc(textTime(r))+'<small>'+esc(String(r.booking_end_time).slice(0,5))+'</small></div><div class="reminders-info"><strong>'+esc(capitalizeFirstName(r.customer_name)||'Reservation')+'</strong><small>'+esc((sportLabels[r.sport]||'Padel')+' · '+r.court_number+' · '+(isPrivate(r)?'Private session':'Reservation'))+'</small><small>'+esc(({review:'Check saved contact',valid:'Phone available',missing:'Phone missing',invalid:'Phone invalid'})[contactStatus(r)])+'</small></div><div class="reminders-state"><span class="reminders-status" data-sent="'+sent+'">'+(sent?'Marked as sent':confirmation(r)?.confirmed_at?'Booking changed · resend needed':'Not sent')+'</span>'+(history?'<small>'+esc(history)+'</small>':'')+'</div><button type="button" class="btn '+(sent?'btn-light':'btn-primary')+'" data-action="reminders-open" data-id="'+esc(r.id)+'"'+(selected?.saving?' disabled':'')+'>'+(sent?'Review / resend':'Send Reminder')+'</button></div>'+composer(r)+'</article>';
  }).join('')||'<div class="reminders-message">'+(filter==='all'?'No upcoming reservations.':'No upcoming reservations match this filter.')+'</div>')+'</div></section>';};
  return top+stats+filters+section(day,'Today')+section(tomorrow,'Tomorrow');
 }
 function input(target,eventType){
  if(mode!=='bookings')return active()&&accounts.input(target);
  const panel=target.closest?.('[data-reminder-composer]');
  if(!active()||!panel||!selected||selected.busy||selected.saving||!Object.hasOwn(selected.draft,target.name))return false;
  if(target.name==='name')capitalizeNameField(target);
  if(selected.draft[target.name]!==target.value){if(target.name==='arabicName')selected.editedArabic=true;if(target.name==='name')selected.editedEnglish=true;selected.opened=false;panel.querySelector('[data-action="reminders-confirm"]')?.setAttribute('disabled','');}
  const draft=selected.draft;
  if(target.name==='name'&&(!selected.editedArabic||!draft.arabicName)){
   draft.arabicName=reminderNameMemory?.arabicFor(target.value)??reminderArabicName(target.value);const ar=panel.querySelector('[name="arabicName"]');if(ar)ar.value=draft.arabicName;
  }
  draft[target.name]=target.value;
  for(const [selector,hide] of [['[data-reminders-coach]',draft.type!=='private'],['[data-reminders-language]',draft.type==='private'],['[data-reminders-first]',draft.type==='private'||draft.language==='ar'],['[data-reminders-arabic]',draft.type==='private'||draft.language==='en']]){
   const node=panel.querySelector(selector);if(node)node.hidden=hide;
  }
  const field=panel.querySelector('[name="preview"]');field.rows=draft.type==='reservation'&&draft.language==='both'?14:7;field.value=preview(selected.row,draft,selected.templates);
  if(eventType==='change'&&reminderNameMemory&&draft.type==='reservation'&&['name','phone'].includes(target.name)){
   const current=selected,snapshot=JSON.stringify(draft);
   void reminderNameMemory.load([draft]).then(()=>{
    if(selected!==current||!active()||snapshot!==JSON.stringify(draft)||current.opened||current.opening||current.saving||panel.isConnected===false)return;
    const suggestion=reminderNameMemory.resolve(draft);
    if(target.name==='phone'&&!current.editedEnglish)draft.name=suggestion.name;
    if(!current.editedArabic)draft.arabicName=current.editedEnglish?reminderNameMemory.arabicFor(draft.name):suggestion.arabicName;
    const name=panel.querySelector('[name="name"]'),ar=panel.querySelector('[name="arabicName"]');if(name)name.value=draft.name;if(ar)ar.value=draft.arabicName;
    field.value=preview(current.row,draft,current.templates);
   }).catch(()=>{});
  }
  if(target.name==='type'&&draft.type==='private'&&selected.coachStatus!=='ready')void ensureCoaches(selected);
  return true;
 }
 async function action(target){
  if(!active())throw Error('Reminders access required.');
  const a=target.dataset.action;
  if(a==='reminders-mode'){
   const next=target.dataset.mode;
   if(selected?.saving||next===mode||!MODES.some(([value,,kind])=>value===next&&(!kind||accountAllowed(kind))))return true;
   mode=next;selected=null;rerender();
   if(mode==='bookings'){if(!ready)await load();}else await accounts.load(mode);
   return true;
  }
  if(a==='reminders-refresh'&&mode!=='bookings'){await accounts.load(mode,true);return true;}
  if(a.startsWith('reminders-acct-')){if(mode==='bookings')return true;return accounts.action(target);}
  if(a==='reminders-refresh'){if(!selected?.saving)await load();return true;}
  if(!ready||loading||today()!==day)throw Error('Refresh the reminders list first.');
  if(selected?.saving)return true;
  if(a==='reminders-filter'){if(['all','unsent','sent','phone','changed'].includes(target.dataset.filter)){filter=target.dataset.filter;selected=null;rerender();}return true;}
  if(a==='reminders-close'){selected=null;rerender();return true;}
  if(a==='reminders-open'){const row=rows.find(r=>r.id===target.dataset.id);if(!row)throw Error('Reservation no longer available. Refresh.');requireUpcoming(row);await open(row);return true;}
  if(a==='reminders-copy'){
   if(!selected||selected.busy||selected.templateError)throw Error('Open a ready reminder first.');
   requireUpcoming(selected.row);
   const panel=target.closest?.('[data-reminder-composer]'),message=panel?.querySelector('[name="preview"]')?.value;
   if(!message||!globalThis.navigator?.clipboard?.writeText)throw Error('Select and copy the message preview manually.');
   const current=selected,snapshot=JSON.stringify(current.draft);
   await globalThis.navigator.clipboard.writeText(message);
   if(selected===current&&active()&&snapshot===JSON.stringify(current.draft)){current.opened=true;current.notice='Copied. Paste and send in the verified WhatsApp conversation, then mark as sent.';rerender();}
   toast('Reminder copied. Copying does not mark it sent.');return true;
  }
  if(a==='reminders-send'){
   if(!selected||selected.busy)throw Error('Open a reservation first.');
   if(selected.opening)return true;
   if(selected.templateError)throw Error('Shared templates unavailable. Reopen the reminder.');
   requireUpcoming(selected.row);
   const panel=target.closest?.('[data-reminder-composer]');if(!panel)throw Error('Open a reservation first.');
   const value=k=>panel.querySelector('[name="'+k+'"]')?.value||'';
   const draft=Object.fromEntries(Object.keys(selected.draft).map(k=>[k,value(k)]));
   requireReminderCoach(draft,selected.coaches,selected.coachStatus);
   const message=buildWhatsAppReminder({...draft,templates:selected.templates,businessDate:selected.row.business_date,start:selected.row.booking_start_time,sport:sportLabels[selected.row.sport]||'Padel'});
   if(message!==value('preview')){selected.draft=draft;selected.opened=false;rerender();throw Error('Review the updated preview before opening WhatsApp.');}
   if((reminderSent(selected.row)||selected.opened)&&!approveResend('This reservation already has a sent or opened reminder. Open another draft only if you intend to resend.'))return true;
   const current=selected,snapshot=JSON.stringify(draft);
   current.draft=draft;current.opened=false;current.opening=true;
   try{
    const opening=openDraft(draft.phone,message);rerender();const handoff=await opening;
    if(selected===current&&active()&&JSON.stringify(current.draft)===snapshot){
     current.opened=true;current.notice=[whatsappHandoffNotice(handoff),'After pressing Send in WhatsApp, click Mark as sent.'].filter(Boolean).join(' ');
    }
   }finally{current.opening=false;if(selected===current)rerender();}
   return true;
  }
  if(a==='reminders-confirm'){
   if(!selected?.opened||selected.busy)throw Error('Send the draft in WhatsApp first.');
   const current=selected;current.saving=true;rerender();
   try{const result=await (reminderNameMemory?reminderNameMemory.confirm(current.row,current.draft,current.editedArabic,confirm):confirm(api,current.row));if(selected===current&&active()){current.row.manual_whatsapp_reminder_confirmations=result;selected=null;toast('Reminder marked as sent.');}}
   finally{if(selected===current)current.saving=false;rerender();}return true;
  }
  return false;
 }
 return {page,load,reset,action,input};
}
