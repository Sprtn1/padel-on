import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groupedCoachOptions} from '../lib/coach-options.js';
import {createCourtScheduler} from '../lib/court-scheduler-ui.js';
const coaches=[{id:'b1',name:'Zed B',category:'B',active:true},{id:'c1',name:'Cara C',category:'C',active:true},{id:'a1',name:'Amir A',category:'A',active:true},{id:'b2',name:'Bea B',category:'B',active:true}];

test('Coach choices are grouped by category, sorted by name, escaped and keep the selection',()=>{
 assert.equal(groupedCoachOptions(coaches,'b2'),
  '<optgroup label="Category A"><option value="a1">Amir A</option></optgroup>'+
  '<optgroup label="Category B"><option value="b2" selected>Bea B</option><option value="b1">Zed B</option></optgroup>'+
  '<optgroup label="Category C"><option value="c1">Cara C</option></optgroup>');
 assert.equal(groupedCoachOptions(undefined),'');
 assert.match(groupedCoachOptions([{id:'"x',name:'<b>',category:'A'}]),/value="&quot;x">&lt;b&gt;</);
 assert.match(groupedCoachOptions([{id:'n',name:'New',category:null}]),/No category/);
 assert.match(groupedCoachOptions([{...coaches[0],active:false}],'b1',c=>c.name+(c.active?'':' (inactive)')),/selected>Zed B \(inactive\)</);
});

test('The timetable private training form groups coaches and still allows assigning later',async()=>{
 const day='2026-12-29',reads=[];
 const api={getSession:()=>({access_token:'session'}),listAll:async table=>{reads.push(table);
  return table==='padel_court_reservations'?[{id:'r1',business_date:day,sport:'padel',court_number:'C1',booking_start_time:'18:00',booking_end_time:'19:00',duration_minutes:60,customer_name:'Sample client',status:'confirmed',booking_type:'reservation',private_client_id:'p1',private_coach_id:'b1',private_session_fee_cents:4500,revision:1}]:
   table==='private_clients'?[{id:'p1',name:'Sample client',active:true}]:table==='private_coaches'?coaches:[];}};
 const calendar=createCourtScheduler({api,today:()=>day,addDays:()=>'2027-12-29',rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{}});
 await calendar.load(true);
 const open=()=>calendar.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:'r1'}});
 await open();await calendar.action({dataset:{action:'cafe-schedule-details-edit'}});await new Promise(r=>setImmediate(r));
 const html=calendar.dialog();
 const select=html.match(/<select name="private_coach_id">([\s\S]*?)<\/select>/)[1];
 assert.equal(select,'<option value="">Assign coach later</option>'+groupedCoachOptions(coaches));
 assert.equal(reads.filter(t=>t==='private_coaches').length,1);
});

test('Every private session coach field uses the shared grouped choices',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.equal((app.match(/groupedCoachOptions\(/g)||[]).length,3);
 assert.doesNotMatch(app,/c\.name\+' · '\+c\.category/);
});
