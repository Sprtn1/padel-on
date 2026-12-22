import {DEFAULT_REMINDER_TEMPLATES,renderReminderTemplate} from './reminder-templates.js';
import {openWithWhatsAppExtension,whatsappHandoffNotice} from './whatsapp-extension.js';
import {arabicClientName} from './arabic-client-names.js';
// Official Click to Chat: this prepares a URL only. WhatsApp itself sends the message.
export function normalizeWhatsAppPhone(value){
 const input=String(value??'').trim();
 if(!input||!/^\+?[\d ().-]+$/.test(input))throw Error('Enter a valid WhatsApp phone number.');
 let digits=input.replace(/\D/g,'');
 const international=input.startsWith('+')||digits.startsWith('00');
 if(!input.startsWith('+')&&digits.startsWith('00'))digits=digits.slice(2);
 if(!international&&!digits.startsWith('961')){
  // Padel On operates in Lebanon. Accept local landline/mobile numbers;
  // other countries must be entered with + or 00 and their country code.
  if(/^0[1-9]\d{6}$/.test(digits))digits='961'+digits.slice(1);
  else if(/^[1-9]\d{6}$/.test(digits)||/^[1-9]\d{7}$/.test(digits))digits='961'+digits;
  else throw Error('Enter a Lebanese local number or include the international country code with +.');
 }
 if(!/^[1-9]\d{6,14}$/.test(digits))throw Error('Enter a valid international WhatsApp number.');
 if(digits.startsWith('961')&&!/^961[1-9]\d{6,7}$/.test(digits))throw Error('Check the Lebanese phone number (omit the local 0 after +961).');
 return digits;
}

export function reminderBookingTime(businessDate,start){
 const day=String(businessDate??'');
 const match=/^([01]\d|2[0-3]):([0-5]\d)/.exec(String(start??''));
 const date=new Date(day+'T12:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==day||!match)
  throw Error('This booking does not have a valid date and time.');
 const hour=Number(match[1]),minute=match[2];
 // The timetable's 00:00–01:00 slots belong to the preceding business date.
 if(hour===0)date.setUTCDate(date.getUTCDate()+1);
 return {date:date.toISOString().slice(0,10),clock:(hour%12||12)+':'+minute+(hour<12?' AM':' PM')};
}

// Display and message text only: saved customer names are never rewritten.
export const capitalizeFirstName=value=>String(value??'').replace(/^\s*\p{Ll}/u,start=>start.toUpperCase());
// Correct a name field while staff type, without moving their caret.
export function capitalizeNameField(field){
 const value=capitalizeFirstName(field.value);if(value===field.value)return;
 const caret=field.selectionStart;field.value=value;
 if(Number.isInteger(caret))field.setSelectionRange?.(caret,caret);
}
export function reminderFirstName(value){
 const name=String(value??'').trim();
 if(!name||/^(?:padel\s*(?:one|on)(?:\b|$)|guest(?:\b|$)|reservation$|private client training$)/i.test(name))return '';
 return capitalizeFirstName(name.split(/\s+/)[0]);
}

export function beirutDay(now=new Date()){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');}
export function reminderSchedule(date,start,today=beirutDay()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start))throw Error('Reservation date/time is unavailable.');
 const d=new Date(date+'T12:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)throw Error('Invalid reservation date.');
 const [h,m]=start.split(':').map(Number);if(h*60+m<=60)d.setUTCDate(d.getUTCDate()+1);
 const calendarDate=d.toISOString().slice(0,10),tomorrow=new Date(today+'T12:00:00Z');tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
 // Explicit dates are part of the existing day parameter, so Meta variable counts stay unchanged.
 // Use deterministic Lebanese month names in both browser and Edge runtimes.
 const monthsEn=['January','February','March','April','May','June','July','August','September','October','November','December'];
 const monthsAr=['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];
 const dateEn=d.getUTCDate()+' '+monthsEn[d.getUTCMonth()]+' '+d.getUTCFullYear();
 const dateAr=d.getUTCDate()+' '+monthsAr[d.getUTCMonth()]+' '+d.getUTCFullYear();
 const isToday=calendarDate===today,isTomorrow=calendarDate===tomorrow.toISOString().slice(0,10);
 const dayEn=isToday?'today ('+dateEn+')':isTomorrow?'tomorrow ('+dateEn+')':'on '+dateEn;
 const dayAr=isToday?'اليوم ('+dateAr+')':isTomorrow?'غدًا ('+dateAr+')':'في '+dateAr;
 const time=(h%12||12)+':'+String(m).padStart(2,'0');
 return {calendarDate,dateEn,dateAr,dayEn,dayAr,timeEn:time+(h<12?' AM':' PM'),timeAr:time+(h<12?' صباحًا':' مساءً')};
}
function cleanName(value,label,ar=false){const s=String(value??'').trim();if(!s||s.length>60||/[\r\n\t]/.test(s)||!/\p{L}/u.test(s)||(ar&&!/[\u0600-\u06ff]/.test(s)))throw Error('Enter '+label+'.');return s;}
export function buildReminder(input,schedule,templates=DEFAULT_REMINDER_TEMPLATES){
 const {kind,lang}=input,{dayEn,dayAr,timeEn,timeAr}=schedule;
 if(kind==='private'){const coach=cleanName(input.coach,'a coach');return {key:'private',language:'en_US',params:[coach,dayEn,timeEn],text:renderReminderTemplate(templates.private,{coach,date:dayEn,time:timeEn})};}
 if(kind!=='reservation'||!['en','ar','both'].includes(lang))throw Error('Select a reminder type and language.');
 const en=lang!=='ar'?capitalizeFirstName(cleanName(input.first,'the customer’s English first name')):'',ar=lang!=='en'?cleanName(input.arabic,'the customer’s Arabic first name',true):'';
 const reservationDayEn=dayEn.replace(/^(today|tomorrow) \((.+)\)$/, '$1, $2,');
 const reservationDayAr=dayAr.replace(/^(اليوم|غدًا) \((.+)\)$/, '$1، $2،').replace(/^في /,'بتاريخ ');
 const english=renderReminderTemplate(templates.en,{name:en,date:reservationDayEn,time:timeEn});
 const arabic=renderReminderTemplate(templates.ar,{name:ar,date:reservationDayAr,time:timeAr});
 const ep=[en,dayEn,timeEn],ap=[ar,dayAr,timeAr];return {key:lang,language:lang==='ar'?'ar':'en_US',params:lang==='en'?ep:lang==='ar'?ap:[...ep,...ap],text:lang==='en'?english:lang==='ar'?arabic:english+'\n\n'+arabic};
}
export const reminderArabicName=name=>String(name??'').trim()?arabicClientName(name):'';
export function buildWhatsAppReminder({type='reservation',language='both',name='',arabicName=reminderArabicName(name),coach='',businessDate,start,today=beirutDay(),templates=DEFAULT_REMINDER_TEMPLATES}){
 return buildReminder({kind:type,lang:language,first:name,arabic:arabicName,coach},reminderSchedule(businessDate,String(start??'').slice(0,5),today),templates).text;
}

// Use the already-loaded coach directory first. The fallback is a tiny, exact
// query covered by the API's session-scoped read cache and realtime invalidation.
export function activeReminderCoaches(rows){
 return (rows||[]).filter(c=>c.active!==false&&typeof c.name==='string'&&c.name.trim()).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function loadReminderCoaches(api,cached,allowed){
 if(Array.isArray(cached))return activeReminderCoaches(cached);
 if(!allowed)throw Error('Coach directory access is required.');
 return activeReminderCoaches(await api.listAll('private_coaches','active=eq.true&order=name.asc',{select:'id,name,active,category'}));
}
const escapeCoach=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function reminderCoachOptions(coaches,selected,status){
 const prompt=status==='loading'?'Loading coaches…':status==='error'?'Coach directory unavailable':status==='ready'&&!coaches.length?'No active coaches':'Select a coach';
 return '<option value=""'+(!coaches.some(c=>c.name===selected)?' selected':'')+'>'+prompt+'</option>'+
  coaches.map(c=>'<option value="'+escapeCoach(c.name)+'"'+(c.name===selected?' selected':'')+'>'+escapeCoach(c.name)+(c.category?' · '+escapeCoach(c.category):'')+'</option>').join('');
}
export function requireReminderCoach(draft,coaches,status){
 if(draft.type==='private'&&(status!=='ready'||!coaches.some(c=>c.name===draft.coach)))throw Error('Select an active coach from the list.');
}

export const WHATSAPP_WEB='https://web.whatsapp.com/';
export function prefersWhatsAppWeb(nav=globalThis.navigator){
 const ua=nav?.userAgent||'';
 return !(nav?.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(nav?.platform==='MacIntel'&&nav.maxTouchPoints>1));
}
export const whatsappOpenLabel=()=>prefersWhatsAppWeb()?'Open WhatsApp Web':'Open WhatsApp';
export function whatsappClickToChatUrl(phone,message,{web=false}={}){
 const text=String(message??'').trim();
 if(!text)throw Error('Prepare the reminder before opening WhatsApp.');
 const number=normalizeWhatsAppPhone(phone);
 return web?WHATSAPP_WEB+'send?phone='+number+'&text='+encodeURIComponent(text):'https://wa.me/'+number+'?text='+encodeURIComponent(text);
}

// Reserve a new tab during the staff click, not after an asynchronous request.
// No delivery claim: opening a WhatsApp draft is not the same as sending it.
// Reuse a desktop window opened by this app while browser isolation permits it.
export {whatsappHandoffNotice};
const webTabs=new WeakMap();
export function openWhatsAppDraft(phone,message,open=globalThis.open,{web=prefersWhatsAppWeb()}={}){
 return openWhatsAppUrl(whatsappClickToChatUrl(phone,message,{web}),open,web);
}
export function openWhatsAppWeb(open=globalThis.open){return openWhatsAppUrl(WHATSAPP_WEB,open,true);}
function openWhatsAppUrl(url,open,reuse=false){
 if(reuse){const handoff=openWithWhatsAppExtension(url);if(handoff)return handoff;}
 const existing=reuse&&typeof open==='function'?webTabs.get(open):null;
 if(existing){
  try{
   if(!existing.closed){
    if(url!==WHATSAPP_WEB)existing.location.href=url;
    try{existing.focus?.()}catch{}
    return url;
   }
  }catch{}
  webTabs.delete(open);
 }
 const tab=open?.call(globalThis,'about:blank',reuse?'padel-on-whatsapp-web':'_blank');
 if(!tab)throw Error('Allow pop-ups for Padel On, then try again.');
 try{tab.opener=null;tab.location.href=url;}
 catch(error){try{tab.close()}catch{}throw error;}
 if(reuse&&typeof open==='function')webTabs.set(open,tab);
 try{tab.focus?.()}catch{}
 return url;
}

// A confirmation stays valid while the facts the message states are unchanged: date, start time,
// sport and customer name (a different name is a different reservation). Payments, notes, price,
// court and other local edits bump `revision` but do not invalidate a sent reminder.
// Confirmations saved before snapshots existed (no confirmed_business_date) fall back to revision.
const sameName=(a,b)=>String(a??'').trim().replace(/\s+/g,' ').toLowerCase()===String(b??'').trim().replace(/\s+/g,' ').toLowerCase();
export function reminderConfirmationCurrent(confirmation,row){
 if(!confirmation?.confirmed_at||!row)return false;
 if(confirmation.confirmed_business_date==null)return confirmation.booking_revision===row.revision;
 return confirmation.confirmed_business_date===row.business_date
  &&String(confirmation.confirmed_start_time??'').slice(0,5)===String(row.booking_start_time??'').slice(0,5)
  &&(confirmation.confirmed_sport||'padel')===(row.sport||'padel')
  &&sameName(confirmation.confirmed_customer_name,row.customer_name);
}

// Confirm only after staff explicitly press Send in WhatsApp. No message or number is stored.
export async function confirmManualReminder(api,row){
 if(!row?.id||!Number.isInteger(row.revision))throw Error('Refresh the reservation before confirming.');
 const result=await api.rpc('confirm_manual_whatsapp_reminder',{p_reservation_id:row.id,p_booking_revision:row.revision});
 if(!result?.confirmed_at||result.booking_revision!==row.revision)throw Error('Confirmation could not be verified. Refresh the reminders page.');
 return result;
}

