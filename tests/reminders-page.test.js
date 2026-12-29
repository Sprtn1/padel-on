import test from 'node:test';
import assert from 'node:assert/strict';
import {createRemindersPage,reminderRows,reminderSent,REMINDER_PROJECTION} from '../lib/reminders-page.js';
import {buildWhatsAppReminder,confirmManualReminder,prefersWhatsAppWeb,openWhatsAppWeb} from '../lib/whatsapp-reminders.js';
import {addDays} from '../lib/date.js';
import {tabFromHash,canAccessTab,resolveTabFromHash} from '../lib/hash-routing.js';
const day='2026-12-18',tomorrow='2026-12-19';
const booking={id:'abc',business_date:day,booking_start_time:'18:00',booking_end_time:'19:00',customer_name:'Jad Example',court_number:'C1',sport:'padel',booking_type:'reservation',status:'confirmed',revision:4,external_phone:'03 123 456'};
const sent={booking_revision:4,confirmed_at:'2026-12-18T10:00:00Z'};
test('Reminders route is opt-in for staff, two days are sorted, blocked/cancelled/recorded sessions excluded',()=>{
 assert.equal(tabFromHash('#reminders'),'reminders');
 assert.equal(canAccessTab('reminders','staff'),false);
 assert.equal(canAccessTab('reminders','staff',true),true);
 assert.equal(resolveTabFromHash('#reminders','staff',true),'reminders');
 assert.equal(canAccessTab('reminders','admin'),true);
 assert.equal(resolveTabFromHash('#reminders','staff'),'dashboard');
 assert.equal(resolveTabFromHash('#reminders','admin'),'reminders');
 assert.equal(canAccessTab('reminders','anonymous'),false);
 const rows=[booking,{...booking,id:'late',booking_start_time:'00:30'},{...booking,id:'block',booking_type:'block'},{...booking,id:'cancel',status:'cancelled'},{...booking,id:'done',private_session_entry_id:'done'},{...booking,id:'next',business_date:tomorrow}];
 assert.deepEqual(reminderRows(rows,day).map(r=>r.id),['abc','late']);
 assert.equal(reminderSent({...booking,manual_whatsapp_reminder_confirmations:sent}),true);
 assert.equal(reminderSent({...booking,revision:5,manual_whatsapp_reminder_confirmations:sent}),false);
});
test('Only a two-day projected read; opening a draft never writes; explicit confirmation updates shared status',async()=>{
 const calls=[],opened=[],saved=[];
 const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'test'}),invalidateReadCache:()=>assert.fail('Reminder load must not evict shared caches'),listAll:async(...args)=>{calls.push(args);return [{...booking},{...booking,id:'tomorrow',business_date:tomorrow}]}},today:()=>day,addDays,heading:(a,b,c,d)=>b+d,icon:()=>'',allowed:()=>true,rerender:()=>{},openDraft:(...args)=>opened.push(args),confirm:async(api,row)=>{saved.push(row.id);return sent;}});
 assert.equal(calls.length,0);await page.load();
 assert.equal(calls.length,1);assert.match(calls[0][1],/2026-12-18,2026-12-19/);assert.equal(calls[0][2].select,REMINDER_PROJECTION);assert.equal(calls[0][2].cache,false);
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
 let reads=0;const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'x'}),listAll:async()=>{reads++;return []}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>false,rerender:()=>{}});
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

const activeCoaches=[{id:'z',name:'Nazih Sonbol',active:true,category:'B'},{id:'a',name:'Rami Alayli',active:true,category:'A'},{id:'old',name:'Inactive Coach',active:false}];
const coachPanel=()=>{const fields=new Map();return {querySelector:s=>{if(!fields.has(s))fields.set(s,{setAttribute(){}});return fields.get(s);}};};
test('Reminders page uses full cached active coach directory and preselects the linked coach',async()=>{
 const calls=[],row={...booking,booking_type:'private_training',private_coach_id:'z',private_client_id:'c'};
 const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'test'}),listAll:async(table)=>{calls.push(table);return [row];}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,privateAllowed:()=>true,cachedContacts:()=>({coaches:activeCoaches,clients:[{id:'c',name:'Jad Example',contact:'03 123 456'}]}),rerender:()=>{}});
 await page.load();await page.action({dataset:{action:'reminders-open',id:row.id}});
 assert.deepEqual(calls,['padel_court_reservations']);
 assert.match(page.page(),/<select name="coach">[\s\S]*<option value="Nazih Sonbol" selected>Nazih Sonbol · B/);
 assert.match(page.page(),/<option value="Rami Alayli">/);
 assert.doesNotMatch(page.page(),/Inactive Coach|<input name="coach"/);
 assert.match(page.page(),/You have a session with Coach Nazih Sonbol/);
 const panel=coachPanel();
 page.input({name:'coach',value:'Rami Alayli',closest:()=>panel});
 assert.match(panel.querySelector('[name="preview"]').value,/Coach Rami Alayli/);
 assert.doesNotMatch(panel.querySelector('[name="preview"]').value,/Coach Nazih Sonbol/);
});
test('Changing a reservation to private fetches only active coach projection; rejects non-directory names',async()=>{
 const calls=[],opened=[],row={...booking};
 const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'test'}),listAll:async(...args)=>{calls.push(args);return args[0]==='private_coaches'?activeCoaches:[row];}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,privateAllowed:()=>true,rerender:()=>{},openDraft:(...args)=>opened.push(args)});
 await page.load();await page.action({dataset:{action:'reminders-open',id:row.id}});
 assert.equal(calls.length,1);
 const panel=coachPanel(),change={name:'type',value:'private',closest:()=>panel};
 page.input(change);page.input(change);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls[1],['private_coaches','active=eq.true&order=name.asc',{select:'id,name,active,category'}]);
 assert.equal(calls.length,2);
 assert.match(page.page(),/<select name="coach"><option value="" selected>Select a coach/);
 assert.match(page.page(),/<option value="Nazih Sonbol">/);
 page.input({name:'type',value:'reservation',closest:()=>panel});page.input(change);
 assert.equal(calls.length,2);
 const data={type:'private',language:'both',name:'Jad',arabicName:'جاد',phone:'03 123 456',coach:'Unknown Coach',preview:'Fake'};
 const send={dataset:{action:'reminders-send'},closest:()=>({querySelector:s=>({value:data[s.match(/name="([^"]+)"/)[1]]})})};
 await assert.rejects(page.action(send),/Select an active coach/);assert.equal(opened.length,0);
 data.coach='Nazih Sonbol';data.preview=buildWhatsAppReminder({...data,businessDate:day,start:'18:00'});
 await page.action(send);assert.equal(opened.length,1);assert.match(opened[0][1],/Coach Nazih Sonbol/);
});
test('Restricted coach directory is not fetched, and private draft cannot send',async()=>{
 const calls=[],row={...booking,booking_type:'private_training',private_coach_id:'z'};
 const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'test'}),listAll:async table=>{calls.push(table);return [row];}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,privateAllowed:()=>false,rerender:()=>{}});
 await page.load();await page.action({dataset:{action:'reminders-open',id:row.id}});
 assert.deepEqual(calls,['padel_court_reservations']);
 assert.match(page.page(),/<select name="coach" disabled><option value="" selected>Coach directory unavailable/);
 const data={type:'private',coach:'Nazih Sonbol'};
 await assert.rejects(page.action({dataset:{action:'reminders-send'},closest:()=>({querySelector:s=>({value:data[s.match(/name="([^"]+)"/)[1]]})})}),/Select an active coach/);
});

test('A failed extension handoff never enables Mark as sent',async()=>{
 const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'test'}),listAll:async()=>[booking]},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{},openDraft:()=>Promise.reject(Error('Extension unavailable'))});
 await page.load();await page.action({dataset:{action:'reminders-open',id:booking.id}});
 const data={type:'reservation',language:'both',name:'Jad',arabicName:'جاد',phone:'03 123 456',coach:'',preview:buildWhatsAppReminder({name:'Jad',businessDate:day,start:'18:00',sport:'Padel'})};
 await assert.rejects(page.action({dataset:{action:'reminders-send'},closest:()=>({querySelector:s=>({value:data[s.match(/name="([^"]+)"/)[1]]})})}),/Extension unavailable/);
 assert.doesNotMatch(page.page(),/data-action="reminders-confirm"/);
 await assert.rejects(page.action({dataset:{action:'reminders-confirm'}}),/Send the draft/);
});

test('Losing delegated access hides cached reminders and denies every action',async()=>{
 let allowed=true,reads=0,opens=0;const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'x'}),listAll:async()=>{reads++;return [booking]}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>allowed,rerender:()=>{},openDraft:()=>{opens++}});
 await page.load();await page.action({dataset:{action:'reminders-open',id:'abc'}});
 allowed=false;assert.equal(page.page(),'');assert.equal(page.input({}),false);
 for(const action of ['refresh','open','send','confirm','filter','close'])await assert.rejects(page.action({dataset:{action:'reminders-'+action}}),/Reminders access required/);
 await page.load();assert.equal(reads,1);assert.equal(opens,0);
});

import {reminderConfirmationCurrent} from '../lib/whatsapp-reminders.js';
test('local edits that do not change the message keep a reminder marked as sent',()=>{
 const snap={confirmed_at:'2026-12-18T10:00:00Z',booking_revision:4,confirmed_business_date:day,confirmed_start_time:'18:00:00',confirmed_sport:'padel',confirmed_customer_name:'Jad Example'};
 const edited={...booking,revision:9,court_number:'C3',booking_end_time:'20:00'};
 assert.equal(reminderSent({...edited,manual_whatsapp_reminder_confirmations:snap}),true);
 assert.equal(reminderSent({...edited,customer_name:'  jad   EXAMPLE ',manual_whatsapp_reminder_confirmations:snap}),true);
 assert.equal(reminderSent({...edited,manual_whatsapp_reminder_confirmations:[snap]}),true);
});
test('date, time, sport or name changes mark a sent reminder as changed',()=>{
 const snap={confirmed_at:'2026-12-18T10:00:00Z',booking_revision:4,confirmed_business_date:day,confirmed_start_time:'18:00:00',confirmed_sport:'padel',confirmed_customer_name:'Jad Example'};
 for(const change of [{business_date:tomorrow},{booking_start_time:'19:00'},{sport:'pickleball'},{customer_name:'Someone Else'}])
  assert.equal(reminderSent({...booking,...change,manual_whatsapp_reminder_confirmations:snap}),false,JSON.stringify(change));
 assert.equal(reminderRows([{...booking,customer_name:'Someone Else',manual_whatsapp_reminder_confirmations:snap}],day,'changed').length,1);
});
test('confirmations without a snapshot keep the revision comparison',()=>{
 assert.equal(reminderConfirmationCurrent({confirmed_at:'x',booking_revision:4},{...booking,revision:4}),true);
 assert.equal(reminderConfirmationCurrent({confirmed_at:'x',booking_revision:4},{...booking,revision:5}),false);
 assert.equal(reminderConfirmationCurrent(null,booking),false);
});
