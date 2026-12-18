import test from 'node:test';
import assert from 'node:assert/strict';
import {createRemindersPage,reminderRows,reminderSent,REMINDER_PROJECTION} from '../lib/reminders-page.js';
import {buildWhatsAppReminder,confirmManualReminder,prefersWhatsAppWeb,openWhatsAppWeb} from '../lib/whatsapp-reminders.js';
import {addDays} from '../lib/date.js';
import {tabFromHash,canAccessTab} from '../lib/hash-routing.js';
const day='2026-12-18',tomorrow='2026-12-19';
const booking={id:'abc',business_date:day,booking_start_time:'18:00',booking_end_time:'19:00',customer_name:'Jad Example',court_number:'C1',sport:'padel',booking_type:'reservation',status:'confirmed',revision:4,external_phone:'03 123 456'};
const sent={booking_revision:4,confirmed_at:'2026-12-18T10:00:00Z'};
test('Reminders route is staff-only, two days are sorted, blocked/cancelled/recorded sessions excluded',()=>{
 assert.equal(tabFromHash('#reminders'),'reminders');
 assert.equal(canAccessTab('reminders','staff'),true);
 assert.equal(canAccessTab('reminders','anonymous'),false);
 const rows=[booking,{...booking,id:'late',booking_start_time:'00:30'},{...booking,id:'block',booking_type:'block'},{...booking,id:'cancel',status:'cancelled'},{...booking,id:'done',private_session_entry_id:'done'},{...booking,id:'next',business_date:tomorrow}];
 assert.deepEqual(reminderRows(rows,day).map(r=>r.id),['abc','late']);
 assert.equal(reminderSent({...booking,manual_whatsapp_reminder_confirmations:sent}),true);
 assert.equal(reminderSent({...booking,revision:5,manual_whatsapp_reminder_confirmations:sent}),false);
});
test('Only a two-day projected read; opening a draft never writes; explicit confirmation updates shared status',async()=>{
 const calls=[],opened=[],saved=[];
 const page=createRemindersPage({api:{getSession:()=>({access_token:'test'}),listAll:async(...args)=>{calls.push(args);return [{...booking},{...booking,id:'tomorrow',business_date:tomorrow}]}},today:()=>day,addDays,heading:(a,b,c,d)=>b+d,icon:()=>'',allowed:()=>true,rerender:()=>{},openDraft:(...args)=>opened.push(args),confirm:async(api,row)=>{saved.push(row.id);return sent;}});
 assert.equal(calls.length,0);await page.load();
 assert.equal(calls.length,1);assert.match(calls[0][1],/2026-12-18,2026-12-19/);assert.equal(calls[0][2].select,REMINDER_PROJECTION);
 assert.match(page.page(),/Today/);assert.match(page.page(),/Tomorrow/);
 await page.action({dataset:{action:'reminders-open',id:'abc'}});
 assert.equal(calls.length,1);
 assert.match(page.page(),/03 123 456/);assert.match(page.page(),/<option value="both" selected>/);assert.match(page.page(),/مرحبًا جاد/);
 await assert.rejects(page.action({dataset:{action:'reminders-confirm'}}),/Send the draft/);
 const data={type:'reservation',language:'both',name:'Jad',arabicName:'جاد',phone:'03 123 456',coach:'',preview:buildWhatsAppReminder({name:'Jad',businessDate:day,start:'18:00',sport:'Padel'})};
 await page.action({dataset:{action:'reminders-send'},closest:()=>({querySelector:s=>({value:data[s.match(/name="([^"]+)"/)[1]]})})});
 assert.equal(opened.length,1);assert.equal(saved.length,0);assert.match(page.page(),/Mark as sent/);
 await page.action({dataset:{action:'reminders-confirm'}});
 assert.deepEqual(saved,['abc']);assert.equal(calls.length,1);
 await page.action({dataset:{action:'reminders-filter',filter:'sent'}});
 assert.match(page.page(),/Review \/ resend/);assert.doesNotMatch(page.page(),/data-id="tomorrow"/);
});
test('Permission and stale dates guard all actions; no initial data fetch when denied',async()=>{
 let reads=0;const page=createRemindersPage({api:{getSession:()=>({access_token:'x'}),listAll:async()=>{reads++;return []}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>false,rerender:()=>{}});
 await page.load();assert.equal(reads,0);await assert.rejects(page.action({dataset:{action:'reminders-refresh'}}),/access required/);
});
test('Confirmation only writes booking id and revision, not message or phone',async()=>{
 const api={rpc:async(name,args)=>{assert.equal(name,'confirm_manual_whatsapp_reminder');assert.deepEqual(args,{p_reservation_id:'abc',p_booking_revision:4});return sent;}};
 assert.deepEqual(await confirmManualReminder(api,booking),sent);
 await assert.rejects(confirmManualReminder(api,{...booking,revision:undefined}),/Refresh/);
});
test('Desktop preference and explicit Web landing page',()=>{
 assert.equal(prefersWhatsAppWeb({userAgent:'Windows Firefox'}),true);
 assert.equal(prefersWhatsAppWeb({userAgent:'iPhone Safari'}),false);
 assert.equal(prefersWhatsAppWeb({userAgent:'Safari',platform:'MacIntel',maxTouchPoints:5}),false);
 const tab={location:{}};assert.equal(openWhatsAppWeb(()=>tab),'https://web.whatsapp.com/');assert.equal(tab.location.href,'https://web.whatsapp.com/');
});
