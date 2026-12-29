import test from 'node:test';
import assert from 'node:assert/strict';
import {createRemindersPage,upcomingReminder} from '../lib/reminders-page.js';
import {addDays} from '../lib/date.js';

const day='2026-12-18',tomorrow='2026-12-19';
// Beirut is UTC+2 in December: 19:00Z is 9 PM.
const at=time=>new Date(day+'T'+time+':00+02:00');
const booking={id:'nine',business_date:day,booking_start_time:'21:00:00',booking_end_time:'22:00:00',customer_name:'Jad Example',court_number:'C1',sport:'padel',booking_type:'reservation',status:'confirmed',revision:4,external_phone:'03 123 456'};

test('A reservation stops being upcoming at its Beirut start time',()=>{
 assert.equal(upcomingReminder(booking,at('20:59')),true);
 assert.equal(upcomingReminder(booking,at('21:00')),false);
 assert.equal(upcomingReminder(booking,at('21:30')),false);
 assert.equal(upcomingReminder({...booking,business_date:tomorrow,booking_start_time:'09:00'},at('23:00')),true);
});
test('Midnight to 1 AM slots belong to the following morning and stay upcoming all evening',()=>{
 for(const start of ['00:00','00:30','01:00'])assert.equal(upcomingReminder({...booking,booking_start_time:start},at('23:30')),true,start);
 assert.equal(upcomingReminder({...booking,booking_start_time:'00:30'},new Date('2026-12-19T00:30:00+02:00')),false);
});
test('Summer time is respected',()=>{
 const summer={...booking,business_date:'2026-07-10'};
 assert.equal(upcomingReminder(summer,new Date('2026-07-10T17:59:00Z')),true);
 assert.equal(upcomingReminder(summer,new Date('2026-07-10T18:00:00Z')),false);
});

function setup(rows,start){
 const f={clock:at(start),reads:0,renders:0,opened:[],timers:[]};
 f.page=createRemindersPage({api:{getSession:()=>({access_token:'x'}),listAll:async()=>{f.reads++;return rows.map(r=>({...r}));}},today:()=>day,addDays,heading:()=>'',icon:()=>'',allowed:()=>true,rerender:()=>{f.renders++;},now:()=>f.clock,
  setTimer:(run,ms)=>{const t={run,ms};f.timers.push(t);return t;},clearTimer:t=>{f.timers=f.timers.filter(x=>x!==t);},
  openDraft:(...args)=>{f.opened.push(args);},confirm:async()=>({booking_revision:4,confirmed_at:'2026-12-18T18:00:00Z'})});
 return f;
}
const stat=(html,label)=>Number(html.match(new RegExp('<span>'+label+'</span><strong>(\\d+)'))[1]);

test('The page lists and counts only upcoming reservations',async()=>{
 const f=setup([{...booking,id:'past',booking_start_time:'18:00'},booking,{...booking,id:'next',business_date:tomorrow}],'19:00');
 await f.page.load();const html=f.page.page();
 assert.doesNotMatch(html,/data-id="past"/);assert.match(html,/data-id="nine"/);assert.match(html,/data-id="next"/);
 assert.equal(stat(html,'Upcoming'),2);assert.equal(stat(html,'Not sent'),2);
});
test('A reservation leaves the open page when it starts, without another database read',async()=>{
 const f=setup([booking],'20:00');await f.page.load();
 assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,3600000);
 f.clock=at('21:00');const renders=f.renders;f.timers.shift().run();
 assert.equal(f.renders,renders+1);assert.doesNotMatch(f.page.page(),/data-id="nine"/);
 assert.equal(f.reads,1);assert.equal(f.timers.length,0);
 await f.page.load();f.page.reset();assert.equal(f.timers.length,0);
});
test('A started reservation cannot be opened or sent, but one already sent can still be marked',async()=>{
 const f=setup([booking],'20:59'),open={dataset:{action:'reminders-open',id:'nine'}};
 await f.page.load();await f.page.action(open);
 const preview=f.page.page().match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
 const data={type:'reservation',language:'both',name:'Jad',arabicName:'جاد',phone:'03 123 456',coach:'',preview};
 const send={dataset:{action:'reminders-send'},closest:()=>({querySelector:s=>({value:data[s.match(/name="([^"]+)"/)[1]]})})};
 await f.page.action(send);assert.equal(f.opened.length,1);
 f.clock=at('21:01');const renders=f.renders;f.timers.shift().run();
 assert.equal(f.renders,renders,'an open composer is not redrawn');
 await assert.rejects(f.page.action(send),/already started/);
 await assert.rejects(f.page.action({dataset:{action:'reminders-copy'}}),/already started/);
 assert.equal(f.opened.length,1);assert.match(f.page.page(),/Mark as sent/);
 await f.page.action({dataset:{action:'reminders-confirm'}});
 assert.doesNotMatch(f.page.page(),/data-id="nine"/);
 await assert.rejects(f.page.action(open),/already started/);
});
