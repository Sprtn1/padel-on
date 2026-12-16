// Pure browser/Edge message contract.
export const TEMPLATE_NAMES={private:'padel_on_private_reminder',en:'padel_on_reservation_reminder_en',ar:'padel_on_reservation_reminder_ar',both:'padel_on_reservation_reminder_bilingual'};
export function normalizeReminderPhone(value){
 const raw=String(value??'').trim();if(!/^\+?[\d ().-]+$/.test(raw))throw Error('Enter a valid WhatsApp phone number.');
 let n=raw.replace(/\D/g,'');
 if(n.startsWith('00'))n=n.slice(2);
 else if(!raw.startsWith('+')&&n.length===8&&/^(03|70|71|76|78|79|81)/.test(n))n='961'+n.replace(/^0/,'');
 else if(!raw.startsWith('+')&&n.length===7&&n.startsWith('3'))n='961'+n;
 if(!/^[1-9]\d{7,14}$/.test(n)||(!raw.startsWith('+')&&!raw.startsWith('00')&&!n.startsWith('961')&&n.length<10))throw Error('Use a full international WhatsApp number.');
 return n;
}
export function reminderFirstName(name){const s=String(name??'').trim();return !s||/^(padel\s*(on|one)|guest|reservation|walk[\s-]*in|unknown|ضيف|حجز)(?:\s|$)/i.test(s)?'':s.split(/\s+/u)[0];}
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
export function buildReminder(input,schedule){
 const {kind,lang}=input,{dayEn,dayAr,timeEn,timeAr}=schedule;
 if(kind==='private'){const coach=cleanName(input.coach,'a coach');return {key:'private',language:'en_US',params:[coach,dayEn,timeEn],text:'⏰ Reminder ⏰\n\nYou have a session with Coach '+coach+' '+dayEn+' at '+timeEn+'.\nSee you on court! 🎾\n\n— The Padel On Team'};}
 if(kind!=='reservation'||!['en','ar','both'].includes(lang))throw Error('Select a reminder type and language.');
 const en=lang!=='ar'?cleanName(input.first,'the customer’s English first name'):'',ar=lang!=='en'?cleanName(input.arabic,'the customer’s Arabic first name',true):'';
 const english='Hi '+en+',\nJust a quick reminder about your reservation '+dayEn+' at '+timeEn+'.\nPlease make sure to confirm at least 6 hours before the session.\n\nKindly note that the full court fee will apply if you confirm but don’t show up.\n\nThanks for your understanding!\n— The Padel On Team 🎾';
 const arabic='مرحبًا '+ar+'،\nتذكير سريع بموعد حجزك '+dayAr+' في الساعة '+timeAr+'.\nيرجى تأكيد الحجز قبل ٦ ساعات على الأقل من الموعد.\n\nيرجى ملاحظة أنه سيتم تطبيق رسوم الملعب كاملة في حال تم التأكيد دون الحضور.\n\nشكرًا لتفهمك!\n— فريق Padel On 🎾';
 const ep=[en,dayEn,timeEn],ap=[ar,dayAr,timeAr];return {key:lang,language:lang==='ar'?'ar':'en_US',params:lang==='en'?ep:lang==='ar'?ap:[...ep,...ap],text:lang==='en'?english:lang==='ar'?arabic:english+'\n\n'+arabic};
}

// Preserve accepted history even after a failed intentional resend; pending/unknown require review.
export function summarizeReminderHistory(history){
 const rows=Array.isArray(history)?history:[];
 const status=h=>h.after_data?.status||h.status||'unknown';
 const chosen=rows.find(h=>status(h)==='pending')||rows.find(h=>status(h)==='unknown')||rows.find(h=>status(h)==='accepted')||rows.find(h=>status(h)==='failed');
 return {status:chosen?status(chosen):'not_sent',accepted:rows.some(h=>status(h)==='accepted'),at:chosen?.happened_at||chosen?.at||null,actor:chosen?.actor_name||chosen?.actor||null};
}
