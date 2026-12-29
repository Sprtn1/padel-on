import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalSearchRequests,searchIntent,matchesSearchFilters,searchDateRange} from '../lib/global-search.js';
import {DEFAULT_REMINDER_TEMPLATES,createReminderTemplateStore,validateReminderTemplates} from '../lib/reminder-templates.js';
import {buildWhatsAppReminder} from '../lib/whatsapp-reminders.js';
import {createRemindersPage,reminderRows,reminderContactStatus} from '../lib/reminders-page.js';
const day='2026-12-19', addDays=()=> '2026-12-20';
const plan=(q,k='all',extra={})=>historicalSearchRequests(q,k,day,addDays,extra);
const params=r=>new URLSearchParams(r.path.split('?')[1]);
test('Structured amount, code and phone searches target only relevant tables with a bounded projection',()=>{
 const amount=plan('$25.50');assert.ok(amount.length);assert.ok(amount.every(r=>[...params(r).values()].includes('eq.2550')&&params(r).get('limit')==='21'));
 const id=plan('ID:130');assert.deepEqual(id.map(r=>r.table),['private_clients']);assert.equal(params(id[0]).get('client_code'),'eq.130');
 const phone=plan('+961 3 123 456');assert.deepEqual(phone.map(r=>r.table),['padel_court_reservations','private_clients']);assert.match(params(phone[0]).get('or'),/external_phone\.ilike\.\*9\*6\*1/);
 assert.deepEqual(searchIntent(day),{});assert.equal(params(plan(day,'reservation')[0]).get('business_date'),'eq.'+day);
 assert.equal(matchesSearchFilters({phone:'03 123 456'},'+961 3 123 456'),true);
 assert.equal(matchesSearchFilters({amountCents:2550},'$25.50'),true);
});
test('Date range, access and category restrict server reads without loading entire datasets',()=>{
 assert.throws(()=>searchDateRange('2026-12-20','2026-12-19'),/valid date/);
 const rows=plan('internet','all',{allowedKinds:['transaction'],range:{from:'2026-12-01',to:day},role:'admin'});
 assert.deepEqual(rows.map(r=>r.table),['cafeteria_finance_entries','whish_ledger_entries']);
 assert.deepEqual(params(rows[0]).getAll('entry_date'),['gte.2026-12-01','lte.'+day]);
 assert.deepEqual(plan('Ahmad','all',{allowedKinds:[]}),[]);
 assert.equal(matchesSearchFilters({date:'2026-11-30'},'internet',{from:'2026-12-01'}),false);
 assert.match(params(plan('Ghida Sayes','private')[0]).get('and'),/name\.ilike\.\*Saye\*/i);
});
test('Template validation preserves required dynamic values; custom bilingual draft renders actual schedule',()=>{
 assert.deepEqual(validateReminderTemplates(DEFAULT_REMINDER_TEMPLATES),DEFAULT_REMINDER_TEMPLATES);
 assert.throws(()=>validateReminderTemplates({...DEFAULT_REMINDER_TEMPLATES,en:'Hello {{name}}'}),/placeholders/);
 const templates={...DEFAULT_REMINDER_TEMPLATES,en:'Hello {{name}}: {{date}} at {{time}}'};
 const text=buildWhatsAppReminder({name:'Jad',businessDate:day,start:'18:00',today:day,templates});
 assert.match(text,/Hello Jad: today, 19 December 2026, at 6:00 PM/);
 assert.match(text,/مرحبًا جاد/);
});
test('Template store is lazy, coalesces reads, expires, saves with revision guard and resets by session',async()=>{
 let now=0,id='one',reads=0,writes=0,revision=1;
 const api={getSession:()=>({user:{id}}),listAll:async(table,filter,opt)=>{reads++;assert.equal(table,'manual_whatsapp_templates');assert.equal(opt.cache,false);return [{templates:null,revision}];},request:async(method,path,data)=>{writes++;assert.match(path,/revision=eq\.1/);revision=data.revision;return [{revision}];}};
 const store=createReminderTemplateStore(api,{now:()=>now,ttl:100});assert.equal(reads,0);
 await Promise.all([store.load(),store.load()]);assert.equal(reads,1);
 await store.load();assert.equal(reads,1);
 await store.save(DEFAULT_REMINDER_TEMPLATES,1);assert.equal(writes,1);assert.equal((await store.load()).revision,2);
 now=101;await store.load();assert.equal(reads,2);
 id='two';await store.load();assert.equal(reads,3);
});
test('Phone review distinguishes missing, invalid, available and unresolved client contacts; revision changes need resend',()=>{
 const row={id:'x',business_date:day,booking_type:'reservation',booking_start_time:'18:00',booking_end_time:'19:00',status:'confirmed',revision:2};
 assert.equal(reminderContactStatus(row),'missing');assert.equal(reminderContactStatus({...row,external_phone:'123'}),'invalid');
 assert.equal(reminderContactStatus({...row,external_phone:'03 123 456'}),'valid');
 assert.equal(reminderContactStatus({...row,private_client_id:'c'}),'review');
 assert.equal(reminderContactStatus({...row,private_client_id:'c'},{clients:[{id:'c',contact:'03 123 456'}]}),'valid');
 assert.equal(reminderRows([{...row,manual_whatsapp_reminder_confirmations:{confirmed_at:'2026-12-19T10:00:00Z',booking_revision:1}}],day,'changed').length,1);
});
test('Confirmed reminder prompts before opening a duplicate, and does not fetch templates until compose',async()=>{
 let reads=0,configReads=0,opened=0;
 const row={id:'x',business_date:day,booking_type:'reservation',booking_start_time:'18:00',booking_end_time:'19:00',customer_name:'Jad',court_number:'C1',status:'confirmed',revision:2,external_phone:'03 123 456',manual_whatsapp_reminder_confirmations:{booking_revision:2,confirmed_at:day+'T10:00:00Z'}};
 const page=createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'x'}),listAll:async()=>{reads++;return [row]}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{},loadTemplates:async()=>{configReads++;return {templates:DEFAULT_REMINDER_TEMPLATES}},approveResend:()=>false,openDraft:()=>{opened++}});
 await page.load();assert.equal(reads,1);assert.equal(configReads,0);
 await page.action({dataset:{action:'reminders-open',id:'x'}});assert.equal(configReads,1);
 const data={type:'reservation',language:'both',name:'Jad',arabicName:'جاد',phone:'03 123 456',coach:'',preview:buildWhatsAppReminder({name:'Jad',businessDate:day,start:'18:00'})};
 await page.action({dataset:{action:'reminders-send'},closest:()=>({querySelector:q=>({value:data[q.match(/name="([^"]+)"/)[1]]})})});
 assert.equal(opened,0);assert.equal(reads,1);
});
