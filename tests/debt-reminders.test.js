import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDebtReminderIndex,findDebtReminder,bookingDebtName,debtReminderHTML,createDebtReminderStore} from '../lib/debt-reminders.js';
const p=(id,name,extra={})=>({id,name,...extra});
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
 assert.equal(calls.length,2);assert.equal(calls[0][2].select,'id,name,deleted_at');
 entries.push(e('a','payment',900));await store.load();assert.equal(store.match('Example Player'),null);
 entries=[e('a','charge',200)];await store.load();allowed=false;assert.equal(store.match('Example Player'),null);
 allowed=true;id='other';assert.equal(store.match('Example Player'),null);
 store.reset();assert.equal(store.match('Example Player'),null);
});
