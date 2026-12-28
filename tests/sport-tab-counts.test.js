import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtScheduler,patchSportCounts} from '../lib/court-scheduler-ui.js';

const DAY='2026-12-28';
const reservation=(id,sport,start,end,extra={})=>({id,sport,business_date:DAY,customer_name:id,status:'confirmed',
 booking_type:'reservation',court_number:sport==='pickleball'?'P1':sport==='basketball'?'B1':'C1',
 booking_start_time:start,booking_end_time:end,revision:1,...extra});
const scheduler=(tables,calls=[])=>createCourtScheduler({
 api:{getSession:()=>({access_token:'token'}),listAll:async table=>{calls.push(table);return tables[table]||[];}},
 today:()=>DAY,addDays:(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10),
 rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{}});
const counts=html=>Object.fromEntries([...html.matchAll(/data-sport-count="(\w+)"[^>]*>([^<]*)</g)].map(m=>[m[1],m[2]]));

test('Every sport tab shows its own reservations for the displayed day, whichever tab is open',async()=>{
 const ui=scheduler({padel_court_reservations:[
  reservation('a','padel','18:00','19:00'),
  reservation('b','padel','19:00','20:00',{private_client_id:'client'}),
  reservation('c','pickleball','18:00','19:00'),
  reservation('late','pickleball','00:00','01:00')]});
 await ui.load();
 assert.deepEqual(counts(ui.page()),{padel:'2',pickleball:'2',basketball:'0'});
 assert.match(ui.page(),/aria-label="Pickleball, 2 reservations"/);
 assert.doesNotMatch(ui.page(),/1 Court<|C1, C2, C3/);
});

test('Cancelled bookings, voided entries and blocked courts are not counted as reservations',async()=>{
 const ui=scheduler({
  padel_court_reservations:[
   reservation('gone','pickleball','18:00','19:00',{status:'cancelled'}),
   reservation('closed','basketball','10:00','12:00',{booking_type:'block'})],
  cafeteria_finance_entries:[
   {id:'l1',category:'basketball_courts',name:'Recorded',booking_start_time:'15:00',booking_end_time:'16:00',amount_cents:100},
   {id:'l2',category:'pickleball_courts',name:'Void',booking_start_time:'15:00',booking_end_time:'16:00',amount_cents:100,voided_at:'x'}]});
 await ui.load();
 assert.deepEqual(counts(ui.page()),{padel:'0',pickleball:'0',basketball:'1'});
 assert.match(ui.page(),/aria-label="Basketball, 1 reservation"/);
});

test('A day that is not loaded shows a dash instead of a false zero',()=>{
 assert.deepEqual(counts(scheduler({}).page()),{padel:'–',pickleball:'–',basketball:'–'});
});

test('Counts reuse the rows already loaded for the day, with one reservations read',async()=>{
 const calls=[],ui=scheduler({},calls);
 await ui.load();ui.page();
 assert.equal(calls.filter(name=>name==='padel_court_reservations').length,1);
});

test('A background sync updates the mounted tab counts',()=>{
 const tab=(sport,html,label)=>({dataset:{sport},outerHTML:html+label,innerHTML:html,label,
  getAttribute(){return this.label},setAttribute(_,value){this.label=value;}});
 const root=tabs=>({querySelectorAll:()=>tabs});
 const mounted=[tab('padel','11','Padel, 11 reservations'),tab('pickleball','0','Pickleball, 0 reservations')];
 patchSportCounts(root(mounted),root([tab('padel','11','Padel, 11 reservations'),tab('pickleball','2','Pickleball, 2 reservations')]));
 assert.deepEqual(mounted.map(node=>[node.innerHTML,node.label]),
  [['11','Padel, 11 reservations'],['2','Pickleball, 2 reservations']]);
});
