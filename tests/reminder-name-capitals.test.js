import test from 'node:test';
import assert from 'node:assert/strict';
import {reminderFirstName,buildWhatsAppReminder,capitalizeFirstName} from '../lib/whatsapp-reminders.js';
import {createReminderNameMemory} from '../lib/reminder-name-memory.js';
import {createRemindersPage} from '../lib/reminders-page.js';
import {createAccountReminders,buildAccountReminder} from '../lib/account-reminders.js';
import {addDays} from '../lib/date.js';
const day='2026-12-22';
const booking={id:'r',business_date:day,booking_start_time:'18:00',booking_end_time:'19:00',customer_name:'jad example',court_number:'C1',sport:'padel',booking_type:'reservation',status:'confirmed',revision:3,external_phone:'03 123 456'};
const makePage=(row=booking,extra={})=>createRemindersPage({now:()=>new Date(day+'T06:00:00Z'),api:{getSession:()=>({access_token:'x',user:{id:'staff'}}),listAll:async()=>[row]},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{},...extra});
const makePanel=()=>{const fields=new Map();return {querySelector:s=>{if(!fields.has(s))fields.set(s,{setAttribute(){}});return fields.get(s);}};};

test('capitalizes only the first letter and leaves other names as they are',()=>{
 assert.equal(capitalizeFirstName('jad hankir'),'Jad hankir');
 assert.equal(capitalizeFirstName(' élie'),' Élie');
 for(const same of ['Jad','JAD','McAdam','جاد','',"3abd"])assert.equal(capitalizeFirstName(same),same);
 assert.equal(capitalizeFirstName(null),'');
 assert.equal(reminderFirstName('jad example'),'Jad');
 assert.equal(reminderFirstName('guest booking'),'');
});
test('WhatsApp messages greet with a capitalized name even when typed in lowercase',()=>{
 assert.match(buildWhatsAppReminder({language:'en',name:'jad',businessDate:day,start:'18:00',today:day}),/^Hi Jad,/);
 assert.match(buildAccountReminder({kind:'debt',cents:500},{language:'en',name:'jad'}),/Jad/);
});
test('Reservations tab lists, prefills and previews the capitalized name without changing the booking',async()=>{
 const row={...booking},page=makePage(row);
 await page.load();assert.match(page.page(),/<strong>Jad example<\/strong>/);
 await page.action({dataset:{action:'reminders-open',id:'r'}});
 assert.match(page.page(),/name="name"[^>]* value="Jad"/);assert.match(page.page(),/Hi Jad,/);
 assert.equal(row.customer_name,'jad example');
});
test('typing a lowercase name fixes the field in place and keeps the caret',async()=>{
 const page=makePage();await page.load();await page.action({dataset:{action:'reminders-open',id:'r'}});
 const panel=makePanel(),carets=[],field={name:'name',value:'rami',selectionStart:2,setSelectionRange:(...a)=>carets.push(a),closest:()=>panel};
 page.input(field,'input');
 assert.equal(field.value,'Rami');assert.deepEqual(carets,[[2,2]]);
 assert.match(panel.querySelector('[name="preview"]').value,/Hi Rami,/);
});
test('debt and bundle tabs capitalize the listed, prefilled and typed name',async()=>{
 const data={people:[{id:'p',name:'jad example',contact:''}],entries:[{person_id:'p',entry_type:'charge',amount_cents:500,entry_date:'2026-11-01'}]};
 const accounts=createAccountReminders({api:{getSession:()=>({access_token:'x'}),listAll:async()=>[]},today:()=>day,allowedKind:()=>true,source:()=>data,ensure:async()=>{},rerender:()=>{}});
 await accounts.load('debt');
 assert.match(accounts.view('debt'),/<strong>Jad example<\/strong>/);
 await accounts.action({dataset:{action:'reminders-acct-open',kind:'debt',id:'p'}});
 assert.match(accounts.view('debt'),/name="name"[^>]* value="Jad"/);
 const panel=makePanel(),field={name:'name',value:'rami',closest:()=>panel};
 accounts.input(field);assert.equal(field.value,'Rami');
});
test('a remembered lowercase name is shown capitalized and is not rewritten for its case alone',async()=>{
 const calls=[],api={getSession:()=>({user:{id:'staff'}}),rpc:async name=>{calls.push(name);return name==='reminder_names_lookup'?{contacts:[{phone:'9613123456',english_name:'jad',arabic_name:'جاد'}],dictionary:[]}:{confirmed_at:'now',booking_revision:3};}};
 const memory=createReminderNameMemory(api),draft={type:'reservation',language:'both',name:'Jad',phone:'03 123 456',arabicName:''};
 await memory.load([draft]);const resolved=memory.resolve(draft);
 assert.equal(resolved.name,'Jad');
 await memory.confirm(booking,resolved,false);
 assert.deepEqual(calls,['reminder_names_lookup','confirm_manual_whatsapp_reminder']);
});
