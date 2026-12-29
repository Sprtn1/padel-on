import test from 'node:test';
import assert from 'node:assert/strict';
import {createReminderNameMemory,nameKey,phoneKey} from '../lib/reminder-name-memory.js';
const draft=(name,phone,arabicName='')=>({type:'reservation',language:'both',name,phone,arabicName});
const row={id:'synthetic',revision:3};
function fixture(){
 let id='staff',time=0;const calls=[];
 const contacts=[{phone:'9613123456',english_name:'Jad',arabic_name:'جـاد'}];
 const dictionary=[{english_key:'jad',arabic_name:'جاد'}];
 const api={getSession:()=>({user:{id}}),rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='reminder_names_lookup')return {contacts:contacts.filter(c=>args.p_phones.includes(c.phone)),dictionary:dictionary.filter(c=>args.p_names.includes(c.english_key)||args.p_phones.includes('9613123456'))};
  return {confirmed_at:'now',booking_revision:3};
 }};
 return {memory:createReminderNameMemory(api,{now:()=>time,ttl:100}),calls,session:x=>id=x,advance:x=>time=x};
}
test('match normalized number before learned English first name, and use fallback for unknown names',async()=>{
 const f=fixture();
 const same=draft('Jack','+961 3 123 456'),other=draft('JAD','70 111 222'),unknown=draft('Naya','');
 assert.equal(phoneKey('00961 3 123 456'),phoneKey('03 123 456'));
 assert.equal(nameKey('JAD Hankir'),'jad');
 await f.memory.load([same,other,unknown,same]);
 assert.equal(f.calls.length,1);
 assert.deepEqual(f.memory.resolve(same),draft('Jad',same.phone,'جـاد'));
 assert.equal(f.memory.resolve(other).arabicName,'جاد');
 assert.ok(f.memory.resolve(unknown).arabicName);
 await f.memory.load([same,other,unknown]);assert.equal(f.calls.length,1);
 f.advance(101);await f.memory.load([same]);assert.equal(f.calls.length,2);
 f.session('different');await f.memory.load([same]);assert.equal(f.calls.length,3);
});
test('manual Arabic correction combines the existing sent confirmation and learning in one RPC',async()=>{
 const f=fixture(),d=draft('Jad','70 111 222','جواد');
 await f.memory.load([d]);await f.memory.confirm(row,d,true);
 assert.equal(f.calls.length,2);
 assert.equal(f.calls[1].name,'confirm_manual_reminder_with_names');
 assert.equal(f.calls[1].args.p_learn,true);
 assert.equal(f.memory.resolve(draft('JAD','')).arabicName,'جواد');
 assert.equal(f.memory.resolve(d).arabicName,'جواد');
 await f.memory.confirm(row,d,true);
 assert.equal(f.calls[2].name,'confirm_manual_whatsapp_reminder');
});
test('unreviewed transliteration is not taught; private and unchanged drafts use ordinary confirmation',async()=>{
 const f=fixture(),d=draft('Naya','70 222 333','نايا');
 await f.memory.load([d]);await f.memory.confirm(row,d,false);
 assert.equal(f.calls[1].args.p_arabic_name,null);assert.equal(f.calls[1].args.p_learn,false);
 await f.memory.confirm(row,d,false);assert.equal(f.calls[2].name,'confirm_manual_whatsapp_reminder');
 await f.memory.confirm(row,{...d,type:'private'},true);assert.equal(f.calls[3].name,'confirm_manual_whatsapp_reminder');
});

test('Reminders page and court composer both reuse one shared store and batch',async()=>{
 const {createRemindersPage}=await import('../lib/reminders-page.js');
 const {createCourtScheduler}=await import('../lib/court-scheduler-ui.js');
 const {addDays}=await import('../lib/date.js');
 const date='2026-12-19',row={id:'r',business_date:date,booking_start_time:'18:00',booking_end_time:'19:00',customer_name:'Jad Example',court_number:'C1',sport:'padel',booking_type:'reservation',status:'confirmed',revision:3,external_phone:'03 123 456'};
 const f=fixture();
 const api={getSession:()=>({access_token:'x',user:{id:'staff'}}),listAll:async table=>table==='padel_court_reservations'?[row]:[]};
 const page=createRemindersPage({now:()=>new Date(date+'T06:00:00Z'),api,today:()=>date,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{},reminderNameMemory:f.memory});
 const scheduler=createCourtScheduler({api,today:()=>date,addDays,isAdmin:()=>true,rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{},reminderNameMemory:f.memory});
 await page.load();await scheduler.load();assert.equal(f.calls.length,0);
 await page.action({dataset:{action:'reminders-open',id:'r'}});
 assert.match(page.page(),/مرحبًا جـاد/);assert.equal(f.calls.length,1);
 await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:'r'}});
 await scheduler.action({dataset:{action:'cafe-schedule-reminder-open'}});
 assert.match(scheduler.dialog(),/مرحبًا جـاد/);assert.equal(f.calls.length,1);
});
