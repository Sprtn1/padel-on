import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeWhatsAppPhone,reminderBookingTime,reminderFirstName,buildWhatsAppReminder,whatsappClickToChatUrl,openWhatsAppDraft,openWhatsAppWeb} from '../lib/whatsapp-reminders.js';
import {createCourtScheduler} from '../lib/court-scheduler-ui.js';

test('Lebanese local, international and formatted numbers resolve to WhatsApp digits',()=>{
 for(const value of ['03 123 456','3 123 456','+961 3 123 456','00961-3-123-456','9613123456'])
  assert.equal(normalizeWhatsAppPhone(value),'9613123456');
 assert.equal(normalizeWhatsAppPhone('71 123 456'),'96171123456');
 assert.equal(normalizeWhatsAppPhone('+971 50 123 4567'),'971501234567');
 for(const value of ['','abc','+96103123456','012','+00000000','71 123 456 ext 2','961123'])
  assert.throws(()=>normalizeWhatsAppPhone(value));
});

test('Messages use first name, actual start date/time, and English or Arabic templates',()=>{
 assert.equal(reminderFirstName('Jad Example'),'Jad');
 assert.equal(reminderFirstName('Padel One'),'');
 assert.equal(reminderFirstName('Padel On / Guest booking'),'');
 assert.deepEqual(reminderBookingTime('2026-12-31','00:30:00'),{date:'2027-01-01',clock:'12:30 AM'});
 const data={businessDate:'2026-12-19',start:'18:30',name:'Jad',sport:'Padel'};
 assert.match(buildWhatsAppReminder({...data,today:'2026-12-18'}),/Hi Jad,[\s\S]*reservation tomorrow, 19 December 2026, at 6:30 PM[\s\S]*مرحبًا جاد/);
 assert.equal(buildWhatsAppReminder({...data,today:'2026-12-18',type:'private',coach:'Nazih Sonbol',language:'ar'}),'⏰ Reminder ⏰\n\nYou have a session with Coach Nazih Sonbol tomorrow (19 December 2026) at 6:30 PM.\nSee you on court! 🎾\n\n— The Padel On Team');
 assert.throws(()=>buildWhatsAppReminder({...data,type:'private'}),/coach/);
 assert.throws(()=>reminderBookingTime('2026-02-31','12:00'));
});

test('Official wa.me URL encodes the complete Arabic preview; opening does not send',()=>{
 const message='مرحبا Jad،\nYour reservation is at 6:30 PM & see you!';
 const url=new URL(whatsappClickToChatUrl('71 123 456',message));
 assert.equal(url.origin,'https://wa.me');
 assert.equal(url.pathname,'/96171123456');
 assert.equal(url.searchParams.get('text'),message);
 const tab={opener:{},location:{}},calls=[];
 const opened=openWhatsAppDraft('71 123 456',message,(...args)=>{calls.push(args);return tab;},{web:false});
 assert.deepEqual(calls,[['about:blank','_blank']]);
 assert.equal(tab.opener,null);
 assert.equal(tab.location.href,opened);
 assert.throws(()=>openWhatsAppDraft('71 123 456',message,()=>null),/pop-ups/);
});

test('Saved reservation drawer opens and sends a reviewed draft without any API calls',async()=>{
 const calls=[],toasts=[],row={id:'booking',sport:'padel',court_number:'C1',booking_type:'reservation',status:'confirmed',customer_name:'Jad Example',external_phone:'03 123 456',booking_start_time:'18:30',booking_end_time:'19:30',duration_minutes:60};
 const api={getSession:()=>({access_token:'fake'}),listAll:async(table)=>{calls.push(table);return table==='padel_court_reservations'?[row]:[];},rpc:async()=>{throw Error('Unexpected RPC');}};
 const scheduler=createCourtScheduler({isAdmin:()=>true,api,today:()=> '2026-12-18',addDays:(date,days)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);},rerender:()=>{},toast:message=>toasts.push(message),onLedgerChanged:async()=>{}});
 await scheduler.load();
 const baseline=calls.slice();
 await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:row.id}});
 assert.match(scheduler.dialog(),/Send Reminder/);
 await scheduler.action({dataset:{action:'cafe-schedule-reminder-open'}});
 assert.match(scheduler.dialog(),/name="wa_phone"[^>]*value="03 123 456"/);
 assert.match(scheduler.dialog(),/name="wa_name"[^>]*value="Jad"/);
 assert.match(scheduler.dialog(),/Open WhatsApp/);
 assert.match(scheduler.dialog(),/<option value="both" selected>/);
 assert.match(scheduler.dialog(),/name="wa_arabic"[^>]*value="جاد"/);
 const data={wa_type:'reservation',wa_language:'both',wa_name:'Jad',wa_arabic:'جاد',wa_phone:'03 123 456',wa_coach:'',wa_preview:buildWhatsAppReminder({type:'reservation',name:'Jad',sport:'Padel',businessDate:'2026-12-18',start:'18:30'})};
 const panel={querySelector:selector=>({value:data[selector.match(/name="([^"]+)"/)[1]]})};
 const target={dataset:{action:'cafe-schedule-reminder-send'},closest:()=>panel};
 const original=globalThis.open,tab={location:{}};
 try{
  globalThis.open=()=>tab;
  await scheduler.action(target);
  assert.equal(new URL(tab.location.href).searchParams.get('text'),data.wa_preview);
  assert.match(toasts.at(-1),/Press Send in WhatsApp/);
  data.wa_preview='Stale preview';
  await assert.rejects(scheduler.action(target),/Review the updated preview/);
 }finally{if(original===undefined)delete globalThis.open;else globalThis.open=original;}
 assert.deepEqual(calls,baseline);
 await scheduler.action({dataset:{action:'cafe-schedule-reminder-cancel'}});
 assert.doesNotMatch(scheduler.dialog(),/data-whatsapp-reminder/);
});

test('Blocked and completed bookings do not have a reminder action; manual sending uses no paid upload',()=>{
 const source=readFileSync(new URL('../lib/court-scheduler-ui.js',import.meta.url),'utf8');
 assert.match(source,/row\.booking_type!=='block'&&row\.status!=='cancelled'&&!row\.private_session_entry_id/);
 assert.doesNotMatch(source,/functionUpload|send-arabic-pdf-whatsapp/);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/send-arabic-pdf-whatsapp/);
});

test('Private reminders use already-loaded account and coach data without fetching training options',async()=>{
 const row={id:'private',sport:'padel',court_number:'C1',booking_type:'private_training',status:'confirmed',customer_name:'Customer Example',private_client_id:'c',private_coach_id:'coach',booking_start_time:'20:00',booking_end_time:'21:00',duration_minutes:60};
 const calls=[];
 const scheduler=createCourtScheduler({isAdmin:()=>true,api:{getSession:()=>({access_token:'fake'}),listAll:async table=>{calls.push(table);return table==='padel_court_reservations'?[row]:[];}},today:()=> '2026-12-18',addDays:(date,days)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);},rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{},reminderContacts:()=>({clients:[{id:'c',name:'Customer Example',contact:'71 123 456'}],coaches:[{id:'coach',active:true,name:'Nazih Sonbol',category:'B'},{id:'other',active:true,name:'Rami Alayli'},{id:'old',active:false,name:'Inactive Coach'}]})});
 await scheduler.load();
 const before=calls.slice();
 await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:row.id}});
 await scheduler.action({dataset:{action:'cafe-schedule-reminder-open'}});
 const html=scheduler.dialog();
 assert.match(html,/<option value="private" selected>/);
 assert.match(html,/<select name="wa_coach">[\s\S]*<option value="Nazih Sonbol" selected>/);
 assert.match(html,/<option value="Rami Alayli">/);
 assert.doesNotMatch(html,/Inactive Coach|<input name="wa_coach"/);
 assert.match(html,/name="wa_phone"[^>]+value="71 123 456"/);
 assert.match(html,/You have a session with Coach Nazih Sonbol/);
 assert.deepEqual(calls,before);
});

test('PC opens WhatsApp Web directly; mobile still uses click-to-chat',()=>{
 const message='مرحبا & hello';
 for(const web of [true,false]){
  const tab={location:{}};openWhatsAppDraft('71 123 456',message,()=>tab,{web});
  const url=new URL(tab.location.href);
  assert.equal(url.origin,web?'https://web.whatsapp.com':'https://wa.me');
  assert.equal(web?url.searchParams.get('phone'):url.pathname.slice(1),'96171123456');
  assert.equal(url.searchParams.get('text'),message);
 }
});

test('Desktop PDF and reminders reuse a tab until closed',()=>{
 const tabs=[];const open=()=>{const t={location:{},closed:false,focus(){}};tabs.push(t);return t;};
 openWhatsAppDraft('71 123 456','First',open,{web:true});
 openWhatsAppDraft('03 123 456','Second',open,{web:true});
 assert.equal(tabs.length,1);assert.equal(new URL(tabs[0].location.href).searchParams.get('text'),'Second');
 const before=tabs[0].location.href;openWhatsAppWeb(open);assert.equal(tabs.length,1);assert.equal(tabs[0].location.href,before);
 tabs[0].closed=true;openWhatsAppWeb(open);assert.equal(tabs.length,2);
});

test('Updated six-hour reservation policy is preserved exactly in both languages',()=>{
 const data={name:'Abeer',arabicName:'عبير',businessDate:'2026-12-19',start:'18:30',today:'2026-12-18'};
 const en="Hi Abeer,\n\nJust a friendly reminder of your reservation tomorrow, 19 December 2026, at 6:30 PM.\n\nPlease make sure to confirm your booking at least 6 hours before the scheduled session.\n\nKindly note that once confirmed, the full court fee will be charged if you fail to show up or cancel your reservation less than 6 hours before the session.\n\nThank you for your understanding and cooperation!\n\n— The Padel On Team 🎾";
 const ar="مرحبًا عبير،\n\nنود تذكيرك بموعد حجزك غدًا، 19 كانون الأول 2026، الساعة 6:30 مساءً.\n\nيرجى التأكد من تأكيد الحجز قبل 6 ساعات على الأقل من موعد الجلسة.\n\nيرجى العلم أنه بعد تأكيد الحجز، سيتم استيفاء رسوم الملعب كاملةً في حال عدم الحضور أو إلغاء الحجز قبل أقل من 6 ساعات من موعد الحجز.\n\nشكرًا لتفهمك وتعاونك!\n\n— فريق Padel On 🎾";
 assert.equal(buildWhatsAppReminder(data),en+'\n\n'+ar);
 assert.equal(buildWhatsAppReminder({...data,language:'en'}),en);
 assert.equal(buildWhatsAppReminder({...data,language:'ar'}),ar);
 assert.equal(buildWhatsAppReminder({...data,arabicName:'أبير'}),en+'\n\n'+ar.replace('عبير','أبير'));
 assert.equal(buildWhatsAppReminder({...data,today:'2026-12-19',language:'en'}),en.replace('tomorrow','today'));
 assert.equal(buildWhatsAppReminder({...data,today:'2026-12-19',language:'ar'}),ar.replace('غدًا','اليوم'));
});
test('Mobile PDF split spans the full ledger grid',()=>{
 const css=readFileSync(new URL('../styles/operational-workspaces.css',import.meta.url),'utf8');
 assert.match(css,/cafe-date-actions>\.cafe-pdf-split\{grid-column:1\/-1;display:grid;grid-template-columns:minmax\(0,1fr\) 44px/);
});

test('Desktop opens a stable named WhatsApp target',()=>{const calls=[];const open=(...args)=>{calls.push(args);return {location:{},closed:false};};openWhatsAppDraft('71123456','Test',open,{web:true});assert.deepEqual(calls,[['about:blank','padel-on-whatsapp-web']]);});

test('Court reminder lazily loads coaches on switching to private, with no duplicate read and live preview',async()=>{
 const row={id:'booking',sport:'padel',court_number:'C1',booking_type:'reservation',status:'confirmed',customer_name:'Jad Example',external_phone:'03 123 456',booking_start_time:'18:30',booking_end_time:'19:30',duration_minutes:60};
 const calls=[],directory=[{id:'z',name:'Nazih Sonbol',active:true,category:'B'},{id:'r',name:'Rami Alayli',active:true,category:'A'},{id:'inactive',name:'Inactive Coach',active:false}];
 const api={getSession:()=>({access_token:'fake'}),listAll:async(...args)=>{calls.push(args);return args[0]==='padel_court_reservations'?[row]:args[0]==='private_coaches'?directory:[];}};
 const scheduler=createCourtScheduler({isAdmin:()=>true,api,today:()=> '2026-12-18',addDays:(date,days)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);},rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{},privateBalanceAllowed:()=>true});
 await scheduler.load();const baseline=calls.length;
 await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:row.id}});
 await scheduler.action({dataset:{action:'cafe-schedule-reminder-open'}});
 assert.equal(calls.length,baseline);
 const fields=new Map(),panel={querySelector:s=>{if(!fields.has(s))fields.set(s,{setAttribute(){}});return fields.get(s);}};
 const change={name:'wa_type',value:'private',closest:()=>panel};
 scheduler.previewEnd(change);scheduler.previewEnd(change);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,baseline+1);
 assert.deepEqual(calls.at(-1),['private_coaches','active=eq.true&order=name.asc',{select:'id,name,active,category'}]);
 assert.match(scheduler.dialog(),/<select name="wa_coach"><option value="" selected>Select a coach/);
 assert.match(scheduler.dialog(),/<option value="Nazih Sonbol">Nazih Sonbol · B/);
 assert.doesNotMatch(scheduler.dialog(),/Inactive Coach|<datalist id="wa-reminder-coaches"/);
 scheduler.previewEnd({name:'wa_coach',value:'Rami Alayli',closest:()=>panel});
 assert.match(panel.querySelector('[name="wa_preview"]').value,/Coach Rami Alayli/);
 scheduler.previewEnd({name:'wa_type',value:'reservation',closest:()=>panel});scheduler.previewEnd(change);
 assert.equal(calls.length,baseline+1);
 const data={wa_type:'private',wa_coach:'Unknown Coach'};
 await assert.rejects(scheduler.action({dataset:{action:'cafe-schedule-reminder-send'},closest:()=>({querySelector:s=>({value:data[s.match(/name="([^"]+)"/)[1]]})})}),/Select an active coach/);
});

test('Staff without a grant cannot see or invoke reservation reminders, including after revocation',async()=>{
 const row={id:'booking',sport:'padel',court_number:'C1',booking_type:'reservation',status:'confirmed',customer_name:'Customer Example',external_phone:'03 123 456',booking_start_time:'18:00',booking_end_time:'19:00',duration_minutes:60};
 let granted=false;const calls=[];
 const scheduler=createCourtScheduler({isAdmin:()=>false,reminderAllowed:()=>granted,api:{getSession:()=>({access_token:'fake'}),listAll:async table=>{calls.push(table);return table==='padel_court_reservations'?[row]:[];}},today:()=> '2026-12-18',addDays:(date,days)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);},rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{}});
 await scheduler.load();
 await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:row.id}});
 const baseline=calls.slice();
 assert.doesNotMatch(scheduler.dialog(),/Send Reminder|data-whatsapp-reminder/);
 for(const action of ['open','send','confirm','cancel'])await assert.rejects(scheduler.action({dataset:{action:'cafe-schedule-reminder-'+action}}),/Reminders access required/);
 granted=true;assert.match(scheduler.dialog(),/Send Reminder/);
 await scheduler.action({dataset:{action:'cafe-schedule-reminder-open'}});
 assert.match(scheduler.dialog(),/data-whatsapp-reminder/);
 granted=false;assert.doesNotMatch(scheduler.dialog(),/Send Reminder|data-whatsapp-reminder/);
 assert.equal(scheduler.previewEnd({name:'wa_type',value:'private',closest:selector=>selector==='[data-whatsapp-reminder]'?{}:null}),false);
 await assert.rejects(scheduler.action({dataset:{action:'cafe-schedule-reminder-send'}}),/Reminders access required/);
 assert.deepEqual(calls,baseline);
});


test('reservation bilingual reminder matches the 18 December example exactly',()=>{
 const data={type:'reservation',language:'both',name:'Ahmad',arabicName:'أحمد',businessDate:'2026-12-18',start:'18:00',today:'2026-12-18'};
 const expected="Hi Ahmad,\n\nJust a friendly reminder of your reservation today, 18 December 2026, at 6:00 PM.\n\nPlease make sure to confirm your booking at least 6 hours before the scheduled session.\n\nKindly note that once confirmed, the full court fee will be charged if you fail to show up or cancel your reservation less than 6 hours before the session.\n\nThank you for your understanding and cooperation!\n\n— The Padel On Team 🎾\n\nمرحبًا أحمد،\n\nنود تذكيرك بموعد حجزك اليوم، 18 كانون الأول 2026، الساعة 6:00 مساءً.\n\nيرجى التأكد من تأكيد الحجز قبل 6 ساعات على الأقل من موعد الجلسة.\n\nيرجى العلم أنه بعد تأكيد الحجز، سيتم استيفاء رسوم الملعب كاملةً في حال عدم الحضور أو إلغاء الحجز قبل أقل من 6 ساعات من موعد الحجز.\n\nشكرًا لتفهمك وتعاونك!\n\n— فريق Padel On 🎾";
 assert.equal(buildWhatsAppReminder(data),expected);
});
