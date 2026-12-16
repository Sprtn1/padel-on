import test from 'node:test';
import assert from 'node:assert/strict';
import {reminderRows,createRemindersPage} from '../lib/reminders-page.js';
import {summarizeReminderHistory} from '../lib/whatsapp-reminders.js';
const today='2026-12-16',tomorrow='2026-12-17';
const row=(id,day,time,status='not_sent')=>({id,business_date:day,booking_start_time:time,booking_end_time:'19:00',court_number:'C1',sport:'padel',customer_name:'Test '+id,booking_type:'reservation',reminder:{status,accepted:status==='accepted'}});
test('Groups days, sorts overnight last and supports independent status filters',()=>{
 const rows=[row('a',today,'00:30'),row('b',today,'10:00','accepted'),row('c',tomorrow,'11:00'),row('d',today,'12:00','unknown')];
 assert.deepEqual(reminderRows(rows,today).map(r=>r.id),['b','d','a']);
 assert.deepEqual(reminderRows(rows,today,'unsent').map(r=>r.id),['a']);
 assert.deepEqual(reminderRows(rows,today,'sent').map(r=>r.id),['b']);
 assert.deepEqual(reminderRows(rows,today,'review').map(r=>r.id),['d']);
 assert.deepEqual(reminderRows(rows,tomorrow).map(r=>r.id),['c']);
});
test('Persistent accepted status survives a failed resend and uncertain sends require review',()=>{
 assert.equal(summarizeReminderHistory([]).status,'not_sent');
 assert.equal(summarizeReminderHistory([{status:'failed'},{status:'accepted'}]).status,'accepted');
 assert.equal(summarizeReminderHistory([{status:'pending'},{status:'accepted'}]).status,'pending');
 assert.equal(summarizeReminderHistory([{status:'unknown'},{status:'accepted'}]).accepted,true);
 assert.equal(summarizeReminderHistory([{status:'failed'}]).status,'failed');
});
test('Workspace reads on entry and opening a booking never sends a message',async()=>{
 const calls=[],opened=[];let allowed=true;
 const w=createRemindersPage({api:{getSession:()=>({access_token:'test'}),reminderCall:async input=>{calls.push(input);return {today,tomorrow,configured:false,rows:[row('a',today,'10:00'),row('b',tomorrow,'11:00','accepted')]};}},today:()=>today,addDays:()=>tomorrow,heading:()=>'',icon:()=>'',rerender:()=>{},allowed:()=>allowed,openReminder:async r=>opened.push(r.id),dialog:()=>'',closeReminder:()=>{}});
 assert.equal(calls.length,0);await w.load();
 assert.match(w.page(),/Today/);assert.match(w.page(),/Tomorrow/);assert.match(w.page(),/Sent · accepted/);assert.match(w.page(),/WhatsApp is not configured/);
 await w.action({dataset:{action:'reminders-open',id:'a'}});assert.deepEqual(opened,['a']);assert.deepEqual(calls,[{action:'list'}]);
 await w.action({dataset:{action:'reminders-filter',filter:'unsent'}});assert.doesNotMatch(w.page(),/Test b/);
 allowed=false;await assert.rejects(w.action({dataset:{action:'reminders-open',id:'a'}}),/access required/);
});
test('Unavailable history fails closed instead of treating every reservation as unsent',async()=>{
 const w=createRemindersPage({api:{getSession:()=>({access_token:'test'}),reminderCall:async()=>{throw Error('Reminder history unavailable');}},today:()=>today,addDays:()=>tomorrow,heading:()=>'',icon:()=>'',rerender:()=>{},allowed:()=>true,openReminder:async()=>{throw Error('Unexpected open');},dialog:()=>'',closeReminder:()=>{}});
 await w.load();assert.match(w.page(),/Reminder history unavailable/);assert.doesNotMatch(w.page(),/reminders-open/);await assert.rejects(w.action({dataset:{action:'reminders-open',id:'a'}}),/Refresh/);
});

test('Successful send updates one saved status without a two-day reload',async()=>{
 const calls=[];const w=createRemindersPage({api:{getSession:()=>({access_token:'test'}),reminderCall:async input=>{calls.push(input);return {today,tomorrow,configured:true,rows:[row('a',today,'10:00'),row('b',tomorrow,'11:00')]};}},today:()=>today,addDays:()=>tomorrow,heading:()=>'',icon:()=>'',rerender:()=>{},allowed:()=>true,openReminder:async()=>{},dialog:()=>'',closeReminder:()=>{}});
 await w.load();await w.recordOutcome('a',{accepted:true,reminder:{status:'accepted',accepted:true,at:'2026-12-16T12:00:00Z',actor:'Test Staff'}});assert.equal(calls.length,1);await w.action({dataset:{action:'reminders-filter',filter:'sent'}});assert.match(w.page(),/Test a/);assert.match(w.page(),/Test Staff/);assert.doesNotMatch(w.page(),/Test b/);
 await w.recordOutcome('a',null);assert.equal(calls.length,2);
});

test('Each reservation row shows its exact calendar date, including overnight bookings',async()=>{
 const w=createRemindersPage({api:{getSession:()=>({access_token:'test'}),reminderCall:async()=>({today,tomorrow,configured:true,rows:[row('a',today,'00:30'),row('b',tomorrow,'13:00')]})},today:()=>today,addDays:()=>tomorrow,heading:()=>'',icon:()=>'',rerender:()=>{},allowed:()=>true,openReminder:async()=>{},dialog:()=>'',closeReminder:()=>{}});
 await w.load();assert.match(w.page(),/17 December 2026 · Phone needed/);
});
