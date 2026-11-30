import test from 'node:test';
import assert from 'node:assert/strict';
import {privateHistoryEntries,privateHistoryMonths} from '../lib/private-history.js';
const entries=[
 {id:'1',client_id:'a',entry_type:'session',entry_date:'2025-10-01'},
 {id:'2',client_id:'a',entry_type:'session',entry_date:'2026-10-20'},
 {id:'3',client_id:'b',entry_type:'session',entry_date:'2026-11-02'},
 {id:'4',client_id:'a',entry_type:'session',entry_date:'2026-11-30',voided_at:'2026-11-30'},
 {id:'5',client_id:'a',entry_type:'deposit',entry_date:'2026-11-30'}
];
test('All-time history includes older years and excludes voided sessions and deposits',()=>{
 assert.deepEqual(privateHistoryEntries(entries).map(e=>e.id),['3','2','1']);
 assert.deepEqual(privateHistoryEntries(entries,{clientId:'a'}).map(e=>e.id),['2','1']);
});
test('Monthly and daily history are independent of all-time history',()=>{
 assert.deepEqual(privateHistoryEntries(entries,{mode:'month',day:'2026-10-01'}).map(e=>e.id),['2']);
 assert.deepEqual(privateHistoryEntries(entries,{mode:'day',day:'2026-11-30'}),[]);
 assert.deepEqual(privateHistoryEntries(entries,{mode:'day',day:'2026-11-30',type:'deposit'}).map(e=>e.id),['5']);
});
test('Month selector includes historical records and selected/current month',()=>{
 assert.deepEqual(privateHistoryMonths(entries,'a','2026-09','2026-11'),['2026-11','2026-10','2026-09','2025-10']);
});
