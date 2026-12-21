import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {debtReminderCandidates,bundleReminderCandidates,buildAccountReminder,bundleDetails,shouldSaveContact,confirmAccountReminder,reminderCooldown,createAccountReminders,DEBT_DUE_DAYS} from '../lib/account-reminders.js';
import {DEFAULT_REMINDER_TEMPLATES,validateReminderTemplates} from '../lib/reminder-templates.js';
import {createRemindersPage} from '../lib/reminders-page.js';

const today='2026-12-20';
const person=(id,name,extra={})=>({id,name,active:true,deleted_at:null,contact:'',...extra});
const charge=(person_id,amount_cents,entry_date)=>({person_id,entry_type:'charge',amount_cents,entry_date,voided_at:null});
const payment=(person_id,amount_cents,entry_date)=>({person_id,entry_type:'payment',amount_cents,entry_date,voided_at:null});

test('debt reminders list only accounts still owing 14+ days after their latest charge',()=>{
 const people=[person('a','Ali Haddad'),person('b','Bea Saad'),person('c','Carl Nader'),person('d','Dana Kik',{deleted_at:'2026-12-01'}),person('e','Eli Fares')];
 const entries=[
  charge('a',2500,'2026-11-20'),payment('a',1000,'2026-12-01'),            // owes $15, 30 days
  charge('b',2000,'2026-12-10'),                                           // owes but only 10 days
  charge('c',1500,'2026-11-01'),payment('c',1500,'2026-11-05'),            // settled
  charge('d',900,'2026-10-01'),                                            // deleted account
  charge('e',800,'2026-11-01'),{...charge('e',5000,'2026-12-15'),voided_at:'2026-12-16'} // voided recent charge ignored
 ];
 const list=debtReminderCandidates(people,entries,[],today);
 assert.deepEqual(list.map(c=>[c.id,c.cents,c.daysSince]),[['e',800,49],['a',1500,30]]);
 assert.equal(debtReminderCandidates([person('x','Exact Day')],[charge('x',100,'2026-12-06')],[],today)[0].daysSince,DEBT_DUE_DAYS);
});

test('a reminder is held back for 7 Beirut days, and a bundle cooldown applies only to the same bundle',()=>{
 assert.equal(reminderCooldown({sent_at:'2026-12-14T10:00:00Z',cycle_key:''},'',today).coolingDown,true);
 assert.equal(reminderCooldown({sent_at:'2026-12-13T10:00:00Z',cycle_key:''},'',today).coolingDown,false);
 // 23:30 UTC on 12-13 is already 12-14 in Beirut.
 assert.equal(reminderCooldown({sent_at:'2026-12-13T23:30:00Z',cycle_key:''},'',today).coolingDown,true);
 assert.equal(reminderCooldown({sent_at:'2026-12-19T10:00:00Z',cycle_key:'old-bundle'},'new-bundle',today).coolingDown,false);
 const list=debtReminderCandidates([person('a','Ali')],[charge('a',500,'2026-11-01')],[{account_id:'a',cycle_key:'',sent_at:'2026-12-18T09:00:00Z'}],today);
 assert.equal(list[0].coolingDown,true);
});

const session=(client_id,date,bundle_id,size,id)=>({id,client_id,entry_type:'session',entry_date:date,created_at:date+'T10:00:00Z',session_fee_cents:5000,paid_cents:5000,deposit_cents:0,bundle_id,bundle_size:size,voided_at:null});
test('bundle reminders cover nearly used up or expiring bundles, not frozen, closed or past-grace ones',()=>{
 const clients=[{id:'low',name:'Lina Low',active:true,opening_balance_cents:0},{id:'exp',name:'Omar Exp',active:true,opening_balance_cents:0},{id:'ok',name:'Fine Fine',active:true,opening_balance_cents:0},
  {id:'frz',name:'Fay Frozen',active:true,opening_balance_cents:0,bundle_freeze_history:[{bundle_id:'b-frz',frozen_on:'2026-12-01'}]},{id:'old',name:'Past Grace',active:true,opening_balance_cents:0}];
 const entries=[
  ...[1,2,3,4].map(i=>session('low','2026-12-0'+i,'b-low',6,'l'+i)),     // 2 left, expires Feb
  session('exp','2026-10-25','b-exp',12,'e1'),                             // expires 25 Dec, 11 left
  session('ok','2026-12-10','b-ok',12,'o1'),                               // fine
  ...[1,2,3,4,5].map(i=>session('frz','2026-11-0'+i,'b-frz',6,'f'+i)),    // 1 left but frozen
  session('old','2026-09-01','b-old',6,'p1')                               // expired Nov 1, grace over
 ];
 const list=bundleReminderCandidates(clients,entries,[],today);
 assert.deepEqual(list.map(c=>[c.id,c.remaining,c.status,c.low,c.expiring]),[['exp',11,'expiring',false,true],['low',2,'active',true,false]]);
 assert.equal(list[0].cycleKey,'b-exp');assert.equal(list[0].expires,'2026-12-25');
 assert.equal(bundleDetails(list[1]),'you have 2 sessions left out of 6.');
 assert.match(bundleDetails(list[0]),/expires on 25 December 2026, and you still have 11 of 12 sessions left\./);
 assert.match(bundleDetails(list[0],'ar'),/25 كانون الأول 2026/);
});

test('debt and bundle messages use the shared templates, both languages without a separator',()=>{
 const debt={kind:'debt',id:'a',cents:1550};
 const both=buildAccountReminder(debt,{name:'Ali',arabicName:'علي'});
 assert.match(both,/^Hi Ali,/);assert.match(both,/\$15\.50/);assert.match(both,/مرحبًا علي،/);assert.doesNotMatch(both,/\n-{3,}\n/);
 assert.equal(buildAccountReminder(debt,{language:'en',name:'Ali',templates:{...DEFAULT_REMINDER_TEMPLATES,debt_en:'{{name}} owes {{amount}}'}}),'Ali owes $15.50');
 assert.throws(()=>buildAccountReminder(debt,{language:'ar',arabicName:'Ali'}),/Arabic first name/);
 assert.throws(()=>buildAccountReminder({kind:'debt',cents:0},{language:'en',name:'Ali'}),/no longer owes/);
 const bundle=buildAccountReminder({kind:'bundle',remaining:1,size:6,status:'active',expires:'2027-02-01'},{language:'en',name:'Lina'});
 assert.match(bundle,/you have 1 session left out of 6\./);
});

test('templates saved before debt/bundle messages existed still load, and new placeholders are enforced',()=>{
 const legacy={en:DEFAULT_REMINDER_TEMPLATES.en,ar:DEFAULT_REMINDER_TEMPLATES.ar,private:DEFAULT_REMINDER_TEMPLATES.private};
 assert.deepEqual(validateReminderTemplates(legacy),DEFAULT_REMINDER_TEMPLATES);
 assert.throws(()=>validateReminderTemplates({...DEFAULT_REMINDER_TEMPLATES,debt_en:'Hi {{name}}'}),/debt_en/);
 assert.throws(()=>validateReminderTemplates({...DEFAULT_REMINDER_TEMPLATES,bundle_ar:''}),/1–2000/);
 assert.throws(()=>validateReminderTemplates({...DEFAULT_REMINDER_TEMPLATES,bundle_en:'{{name}} {{details}} {{amount}}'}),/bundle_en/);
});

test('a typed number is saved only for empty contacts or a different valid phone, never over free text',()=>{
 assert.equal(shouldSaveContact('','03 123 456'),true);
 assert.equal(shouldSaveContact('+9613123456','03123456'),false);
 assert.equal(shouldSaveContact('+9613123456','71 234 567'),true);
 assert.equal(shouldSaveContact('ali@example.com','03123456'),false);
 assert.equal(shouldSaveContact('','not a phone'),false);
});

test('confirmation sends the normalized number only when saving it',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return {sent_at:'2026-12-20T10:00:00Z',cycle_key:args.p_cycle_key};}};
 await confirmAccountReminder(api,{kind:'debt',id:'a',cycleKey:''},{phone:'03 123 456',saveContact:true});
 await confirmAccountReminder(api,{kind:'bundle',id:'c',cycleKey:'b1'},{phone:'03 123 456',saveContact:false});
 assert.deepEqual(calls,[
  ['confirm_account_whatsapp_reminder',{p_kind:'debt',p_account_id:'a',p_cycle_key:'',p_phone:'+9613123456',p_save_contact:true}],
  ['confirm_account_whatsapp_reminder',{p_kind:'bundle',p_account_id:'c',p_cycle_key:'b1',p_phone:'',p_save_contact:false}]]);
 await assert.rejects(()=>confirmAccountReminder({rpc:async()=>null},{kind:'debt',id:'a'}),/could not be verified/);
});

test('Debts tab loads the send log once, reuses shared debt data, and only marks sent after WhatsApp opens',async()=>{
 let reads=0,ensured=0,opened=0,confirmed=null,renders=0;
 const data={people:[person('a','Ali Haddad')],entries:[charge('a',2500,'2026-11-01')]};
 const api={getSession:()=>({access_token:'t'}),listAll:async(table,filter,opts)=>{reads++;assert.equal(table,'account_whatsapp_reminders');assert.equal(filter,'kind=eq.debt');assert.equal(opts.cache,false);return [];}};
 const page=createAccountReminders({api,today:()=>today,allowedKind:k=>k==='debt',source:k=>k==='debt'?data:null,ensure:async()=>{ensured++;},rerender:()=>{renders++;},openDraft:async()=>{opened++;return 'ok';},confirm:async(_api,c,opts)=>{confirmed={c,opts};return {sent_at:'2026-12-20T10:00:00Z',cycle_key:'',contact_saved:true};}});
 await page.load('debt');await page.load('debt');
 assert.equal(reads,1);assert.equal(ensured,1);
 assert.match(page.view('debt'),/Ali Haddad/);assert.match(page.view('debt'),/Owes \$25\.00/);
 await page.action({dataset:{action:'reminders-acct-open',kind:'debt',id:'a'}});
 await assert.rejects(()=>page.action({dataset:{action:'reminders-acct-confirm'}}),/Send the draft/);
 page.input({name:'phone',value:'03123456',closest:()=>({querySelector:()=>null})});
 await page.action({dataset:{action:'reminders-acct-send'}});
 assert.equal(opened,1);
 await page.action({dataset:{action:'reminders-acct-confirm'}});
 assert.equal(confirmed.c.id,'a');assert.deepEqual(confirmed.opts,{phone:'03123456',saveContact:true});
 // Now in the 7-day cooldown: no longer "due".
 assert.match(page.view('debt'),/No debts match this filter/);
 assert.equal(reads,1,'confirming does not re-read the list');
 assert.match(page.view('bundle'),/access is required/);
});

test('Reminders page only shows Debts/Bundles tabs to staff with those permissions',async()=>{
 const base={api:{getSession:()=>({access_token:'x'}),listAll:async()=>[]},today:()=>today,addDays:(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);},heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{}};
 const none=createRemindersPage(base);await none.load();
 assert.doesNotMatch(none.page(),/data-mode="debt"/);
 const debtsOnly=createRemindersPage({...base,accountAllowed:k=>k==='debt'});await debtsOnly.load();
 assert.match(debtsOnly.page(),/data-mode="debt"/);assert.doesNotMatch(debtsOnly.page(),/data-mode="bundle"/);
});

test('migration enforces permissions server-side and stores no message text',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261220231000_account_whatsapp_reminders.sql',import.meta.url),'utf8');
 assert.match(sql,/staff_has_permission\('reminders_view'\)/);
 assert.match(sql,/staff_has_permission\('debts_view'\)/);
 assert.match(sql,/staff_has_permission\('private-clients_view'\)/);
 assert.match(sql,/revoke all on function public\.confirm_account_whatsapp_reminder[^;]+from public, anon, authenticated/);
 assert.doesNotMatch(sql.replace(/--.*$/gm,''),/grant (insert|update|delete)[^;]*account_whatsapp_reminders/);
});

test('PT debt reminders list private clients owing money 14+ days after their latest session charge',async()=>{
 const {ptDebtReminderCandidates}=await import('../lib/account-reminders.js');
 const e=(client_id,entry_date,fee,paid=0,deposit=0,extra={})=>({client_id,entry_date,session_fee_cents:fee,paid_cents:paid,deposit_cents:deposit,voided_at:null,...extra});
 const clients=[{id:'a',name:'Owes Old',opening_balance_cents:0},{id:'b',name:'Owes Recent',opening_balance_cents:0},{id:'c',name:'Has Credit',opening_balance_cents:10000},
  {id:'d',name:'Opening Debt',opening_balance_cents:-3000},{id:'x',name:'Deleted',opening_balance_cents:-500,deleted_at:'2026-12-01'},{id:'v',name:'Voided Fee',opening_balance_cents:0}];
 const entries=[e('a','2026-11-25',5000,2000),e('b','2026-12-15',5000),e('c','2026-11-01',5000),e('v','2026-11-01',5000,0,0,{voided_at:'2026-11-02'})];
 const list=ptDebtReminderCandidates(clients,entries,[],today);
 assert.deepEqual(list.map(c=>[c.id,c.cents,c.daysSince]),[['d',3000,null],['a',3000,25]]);
 assert.equal(list[0].kind,'pt_debt');
 // Uses the same debt wording and amount as cafeteria reminders.
 assert.match(buildAccountReminder(list[1],{language:'en',name:'Owes'}),/outstanding balance of \$30\.00/);
});

test('Reminders page offers a PT Debts tab to staff who can view Private Sessions',async()=>{
 const page=createRemindersPage({api:{getSession:()=>({access_token:'x'}),listAll:async()=>[]},today:()=>today,addDays:(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);},heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{},
  accountAllowed:k=>k!=='debt',accountSource:()=>({clients:[{id:'d',name:'Opening Debt',opening_balance_cents:-3000}],entries:[]}),accountEnsure:async()=>{}});
 await page.load();
 assert.match(page.page(),/data-mode="pt_debt"/);assert.doesNotMatch(page.page(),/data-mode="debt"/);
 await page.action({dataset:{action:'reminders-mode',mode:'pt_debt'}});
 assert.match(page.page(),/Opening Debt/);assert.match(page.page(),/Owes \$30\.00/);
});
