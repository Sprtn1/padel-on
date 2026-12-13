import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildDebtReminderIndex,findDebtReminder,bookingDebtName,debtReminderHTML,createDebtReminderStore,findDebtSettlementAccount,quickDebtPaymentPayload} from '../lib/debt-reminders.js';
const p=(id,name,extra={})=>({id,name,active:true,...extra});
const e=(person_id,entry_type,amount_cents,extra={})=>({person_id,entry_type,amount_cents,...extra});
test('matches complete names, ignores case and extra whitespace, and uses net non-void balance',()=>{
 const index=buildDebtReminderIndex([p('a','Example Player'),p('b','Credit Client'),p('c','Paid Client'),p('d','Deleted Client',{deleted_at:'x'}),p('e','Padel On')],[e('a','charge',2000),e('a','payment',500),e('a','charge',999,{voided_at:'x'}),e('b','payment',200),e('c','charge',100),e('c','payment',100),e('d','charge',100),e('e','charge',100)]);
 assert.deepEqual(findDebtReminder(index,' EXAMPLE  player '),{cents:1500,ambiguous:false});
 for(const name of ['Example','Credit Client','Paid Client','Deleted Client','Padel On','Guest'])assert.equal(findDebtReminder(index,name),null,name);
});
test('duplicate names are not combined or identified as a specific debtor',()=>{
 const index=buildDebtReminderIndex([p('a','Same Name'),p('b','Same Name')],[e('a','charge',900)]);
 const match=findDebtReminder(index,'Same Name');
 assert.deepEqual(match,{cents:null,ambiguous:true});
 assert.match(debtReminderHTML(match),/Multiple debt accounts/);
 assert.doesNotMatch(debtReminderHTML(match),/\$9/);
});
test('fixed booking suffix removed only for MatchPoint rows',()=>{
 const name='Example Player, fix booking from 16/10/2026 to 31/12/2026 of 19:30-21:00';
 assert.equal(bookingDebtName({customer_name:name,external_source:'matchpoint'}),'Example Player');
 assert.equal(bookingDebtName({customer_name:name}),name);
});
test('reads only selected fields and clears the reminder after a payment or signout',async()=>{
 let id='staff',allowed=true,entries=[e('a','charge',900)],calls=[];
 const store=createDebtReminderStore({allowed:()=>allowed,api:{getSession:()=>({user:{id}}),listAll:async(table,filter,opts)=>{calls.push([table,filter,opts]);return table.endsWith('people')?[p('a','Example Player')]:entries;}}});
 await store.load();assert.equal(store.match('Example Player').cents,900);
 assert.equal(calls.length,2);assert.equal(calls[0][2].select,'id,name,active,deleted_at');
 entries.push(e('a','payment',900));await store.load();assert.equal(store.match('Example Player'),null);
 entries=[e('a','charge',200)];await store.load();allowed=false;assert.equal(store.match('Example Player'),null);
 allowed=true;id='other';assert.equal(store.match('Example Player'),null);
 store.reset();assert.equal(store.match('Example Player'),null);
});

test('quick settlement is offered only for a unique active account and renders a bright labelled warning',()=>{
 const index=buildDebtReminderIndex([p('a','Example Player'),p('b','Inactive',{active:false}),p('c','Same'),p('d','Same')],[e('a','charge',1500),e('b','charge',200),e('c','charge',300)]);
 const account=findDebtSettlementAccount(index,'example player');
 assert.equal(account.id,'a');assert.equal(account.cents,1500);
 for(const name of ['Inactive','Same','Guest','Missing'])assert.equal(findDebtSettlementAccount(index,name),null);
 const match=findDebtReminder(index,'Example Player');
 assert.match(debtReminderHTML(match,true),/po-debt-chip.*DEBT/);
 assert.match(debtReminderHTML(match,false,{name:'Example Player',canSettle:true}),/data-action="quick-debt-settle"/);
 assert.doesNotMatch(debtReminderHTML(match),/Quick Settle/);
 assert.doesNotMatch(debtReminderHTML(findDebtReminder(index,'Same'),false,{name:'Same',canSettle:true}),/Quick Settle/);
 assert.match(debtReminderHTML(match,false,{name:'"<script>',canSettle:true}),/&quot;&lt;script&gt;/);
});
test('quick settlement payload is a separate existing cafeteria payment, with explicit verification, method and amount cap',()=>{
 const account={id:'person',active:true,cents:1550};
 const options={amount:'5.25',channel:'whish',verified:true,requestId:'request',date:'2026-12-12'};
 const payload=quickDebtPaymentPayload(account,options);
 assert.deepEqual(payload,{p_entry_id:'request',p_person_id:'person',p_entry_type:'payment',p_amount_cents:525,p_entry_date:'2026-12-12',p_notes:'Quick settlement from booking or client account',p_payment_channel:'whish'});
 for(const bad of [{amount:'0'},{amount:'15.51'},{amount:'1.001'},{channel:''},{verified:false}])assert.throws(()=>quickDebtPaymentPayload(account,{...options,...bad}));
 assert.throws(()=>quickDebtPaymentPayload({...account,active:false},options));
});

test('quick settlement action uses existing permission-protected debt RPC and never writes court payments',async()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=app.indexOf('async function runQuickDebtSettlement(form){');
 const end=app.indexOf('function mutationSuccessMessage',start);
 const account={id:'person',name:'Example Player',active:true,cents:1500};
 const state={modal:{type:'quick-debt-payment',account,requestId:'request'},tab:'court-timetable',debtLoaded:false};
 let balance=1500;const calls=[],messages=[];
 const debtReminder={reset(){},load:async()=>true,account:()=>({...account,cents:balance})};
 const api={getSession:()=>({user:{id:'staff'}}),invalidateReadCache(){},rpc:async(name,payload)=>{calls.push([name,payload]);balance-=payload.p_amount_cents;}};
 const controls={amount:'5.00',payment_channel:'cash',verified:'on'};
 const FakeFormData=class{entries(){return Object.entries(controls);}};
 const make=new Function('state','api','staffPermission','debtReminderPage','toast','debtReminderModule','debtReminder','FormData','today','closeModal','render',
 'let working=false;'+app.slice(start,end)+';return runQuickDebtSettlement;');
 const run=make(state,api,()=>true,()=>true,(message)=>messages.push(message),{quickDebtPaymentPayload},debtReminder,FakeFormData,()=> '2026-12-12',()=>{state.modal=null;},()=>{});
 const form={querySelector:()=>null};
 await run(form);
 assert.equal(calls.length,1);assert.equal(calls[0][0],'cafeteria_record_entry_with_channel');
 assert.equal(calls[0][1].p_amount_cents,500);assert.equal(balance,1000);
 assert.equal(state.modal,null);assert.ok(messages.includes('Cafeteria payment recorded.'));
 state.modal={type:'quick-debt-payment',account,requestId:'second'};
 controls.amount='12.00';await run(form);assert.equal(calls.length,1);assert.ok(messages.some(m=>m.includes('balance changed')));
 const denied=make(state,api,()=>false,()=>true,(message)=>messages.push(message),{quickDebtPaymentPayload},debtReminder,FakeFormData,()=> '2026-12-12',()=>{},()=>{});
 await denied(form);assert.equal(calls.length,1);assert.ok(messages.includes('Cafeteria payment permission required.'));
});

test('minor spelling variations catch doubled letters in either direction without automatic settlement',()=>{
 const index=buildDebtReminderIndex([p('a','Ghida Sayes')],[e('a','charge',1250)]);
 const match=findDebtReminder(index,'Ghida Sayess');
 assert.deepEqual(match,{cents:1250,ambiguous:false,fuzzy:true,matchedName:'Ghida Sayes',accountId:'a'});
 assert.match(debtReminderHTML(match,false,{name:'Ghida Sayess',canOpen:true,canSettle:true}),/Possible spelling match: <b>Ghida Sayes<\/b>/);
 assert.match(debtReminderHTML(match,false,{name:'Ghida Sayess',canOpen:true}),/open-similar-debt-account/);
 assert.doesNotMatch(debtReminderHTML(match,false,{name:'Ghida Sayess',canSettle:true}),/quick-debt-settle/);
 assert.equal(findDebtSettlementAccount(index,'Ghida Sayess'),null);
 const reverse=buildDebtReminderIndex([p('a','Ghida Sayess')],[e('a','charge',1250)]);
 assert.equal(findDebtReminder(reverse,'Ghida Sayes').cents,1250);
});
test('similar names allow a single typo, transposition, shortened surname or omitted middle name but not a lone name',()=>{
 const index=buildDebtReminderIndex([p('a','Ghida Sayes'),p('b','Karim Ahmad Hassan')],[e('a','charge',100),e('b','charge',200)]);
 for(const name of ['Ghida Sayse','Gh ida Sayes','Ghida Saye','Sayes Ghida','Ghida Sayez','Ghida Sayess']) {
  if(name==='Gh ida Sayes'){assert.equal(findDebtReminder(index,name),null);continue;}
  assert.equal(findDebtReminder(index,name).cents,100,name);
 }
 assert.equal(findDebtReminder(index,'Karim Hassan').cents,200);
 for(const name of ['Ghida','Sayes','Ghida Khalil','Mira Sayes','Padel On','Guest','Ghida Say','Ghida Sayes 2'])assert.equal(findDebtReminder(index,name),null,name);
});
test('exact names take priority and similar names including paid accounts make matches ambiguous',()=>{
 const people=[p('a','Ghida Sayes'),p('b','Ghida Sayess')];
 const index=buildDebtReminderIndex(people,[e('a','charge',100)]);
 assert.equal(findDebtReminder(index,'Ghida Sayess'),null);
 const ambiguous=findDebtReminder(index,'Ghida Saye');
 assert.deepEqual(ambiguous,{cents:null,ambiguous:true,fuzzy:true});
 assert.doesNotMatch(debtReminderHTML(ambiguous,false,{canOpen:true,canSettle:true}),/Quick Settle|open-similar-debt-account|\$1\.00/);
});
