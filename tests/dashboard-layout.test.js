import test from 'node:test';
import assert from 'node:assert/strict';
import {agendaRows,agendaTime} from '../lib/dashboard-layout.js';
const day='2026-12-06';
const row=(id,start,extra={})=>({id,business_date:day,booking_start_time:start,booking_end_time:'20:00:00',status:'confirmed',court_number:1,sport:'padel',customer_name:'Demo',...extra});
test('agenda never mistakes unavailable or historical feeds for an empty day',()=>{
 assert.equal(agendaRows({date:day,status:'loading',rows:[]},day),null);
 assert.equal(agendaRows({date:'2026-12-05',status:'ready',rows:[]},day),null);
 assert.deepEqual(agendaRows({date:day,status:'ready',rows:[]},day),[]);
});
test('agenda sorts only valid current-date non-cancelled records without modifying source',()=>{
 const rows=[row(1,'17:30:00'),row(2,'09:00:00'),row(3,'10:00:00',{status:'cancelled'}),row(4,'bad'),row(5,'10:00:00',{business_date:'2026-12-05'}),row(6,'11:00:00',{private_client_id:'x'})];
 const result=agendaRows({date:day,status:'ready',rows},day);
 assert.deepEqual(result.map(x=>x.id),[2,6,1]);assert.equal(result[1].type,'private_training');assert.equal(rows[0].id,1);
});
test('agenda displays midnight and noon accurately',()=>{
 assert.equal(agendaTime('00:30'),'12:30 AM');assert.equal(agendaTime('12:00'),'12:00 PM');
});

test('midnight reservations follow evening bookings and court IDs sort deterministically',()=>{
 const rows=[row(1,'00:15:00',{court_number:'C2'}),row(2,'23:00:00',{court_number:'C3'}),row(3,'23:00:00',{court_number:'C1'})];
 assert.deepEqual(agendaRows({date:day,status:'ready',rows},day).map(x=>x.id),[3,2,1]);
});
