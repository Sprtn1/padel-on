import test from 'node:test';
import assert from 'node:assert/strict';
import {cafePrivatePayments,cafePrivateSessions} from '../lib/cafeteria-finances.js';
import {privateLedgerDelta} from '../lib/debt-reminders.js';
import {privateBundleGroups,privateBundleOptions,privateBundlePayload,activePrivateBundle,privateBundleExpiry} from '../lib/private-history.js';

const entry=(id,type,fee=0,paid=0,bundle=null,size=null,extra={})=>({
 id:String(id),entry_date:'2026-12-'+String(id).padStart(2,'0'),created_at:'2026-12-'+String(id).padStart(2,'0')+'T10:00:00Z',
 entry_type:type,session_fee_cents:fee,paid_cents:type==='session'?paid:0,deposit_cents:type==='deposit'?paid:0,bundle_id:bundle,bundle_size:size,...extra
});
test('Mixed coach fees and partial payments do not reset session count or change balance',()=>{
 const rows=[entry(1,'session',4000,0,'b',6),entry(2,'session',6500,1000,'b',6),
  entry(3,'deposit',0,5000,'b',6),entry(4,'session',5500,0,'b',6)];
 const [g]=privateBundleGroups(rows);
 assert.equal(g.sessions,3);assert.equal(g.size,6);assert.equal(g.charges,16000);
 assert.equal(g.payments,6000);assert.equal(g.rows[0].remaining,-10000);
 assert.deepEqual(privateBundleOptions([g],{kind:'session',balance:-10000}).map(o=>o.value),['continue']);
 assert.deepEqual(privateBundleOptions([g],{kind:'payment',balance:-10000}).map(o=>o.value),['continue']);
});
test('Prepaid or fully settled but unfinished bundle continues; future sessions are not counted',()=>{
 const rows=[entry(1,'deposit',0,5000,'b',12),entry(2,'session',5000,0,'b',12),
 entry(3,'session',3000,0,'b',12,{voided_at:'2026-12-04'})];
 const [g]=privateBundleGroups(rows);
 assert.equal(g.sessions,1);assert.equal(g.rows[0].remaining,0);
 assert.equal(privateBundleOptions([g],{kind:'session'}).length,1);
});
test('Completed bundle starts a new bundle for subsequent training; payment may settle completed one',()=>{
 const rows=Array.from({length:6},(_,i)=>entry(i+1,'session',5000,0,'a',6));
 const groups=privateBundleGroups(rows);
 assert.deepEqual(privateBundleOptions(groups,{kind:'session'}).map(o=>o.value),['start:6','start:12','other']);
 assert.deepEqual(privateBundleOptions(groups,{kind:'payment',balance:-30000}).map(o=>o.value),['continue']);
 assert.deepEqual(privateBundleOptions(groups,{kind:'payment',balance:0}).map(o=>o.value),['start:6','start:12','other']);
 const payload=privateBundlePayload(privateBundleOptions(groups), 'start:12','new');
 assert.deepEqual(payload,{p_bundle_id:'new',p_bundle_size:12,p_bundle_new:true,p_prior_session_ids:[]});
 assert.equal(privateBundleGroups([...rows,entry(7,'session',6000,0,'new',12)]).length,2);
});
test('Historical unclassified periods never rewrite closed days',()=>{
 const rows=[entry(1,'session',4000),entry(2,'deposit',0,3000),entry(3,'session',5500),entry(4,'session',6000)];
 const groups=privateBundleGroups(rows,1000);
 assert.equal(groups.length,2);assert.equal(groups[0].sessions,2);assert.equal(groups[1].sessions,1);
 assert.equal(groups[0].rows[0].remaining,-11500);
 const options=privateBundleOptions(groups,{kind:'payment',balance:-11500});
 assert.deepEqual(options.map(o=>o.value),['other']);
 assert.deepEqual(privateBundlePayload(options,undefined,'unused'),{p_bundle_id:null,p_bundle_size:null,p_bundle_new:false,p_prior_session_ids:[]});
 assert.throws(()=>privateBundlePayload(options,'classify:6','new'),/Choose/);
 assert.throws(()=>privateBundlePayload(options,'start:8','new'),/Choose/);
});
test('Separate bundle identity remains stable after a void or backdated session',()=>{
 const rows=[entry(1,'deposit',0,12000,'b',12,{voided_at:'2026-12-10'}),entry(3,'session',5000,0,'b',12),
 entry(2,'session',4000,0,'b',12),entry(4,'balance_close',1000)];
 const groups=privateBundleGroups(rows);
 assert.equal(groups.find(g=>g.id==='b').sessions,2);
 assert.equal(activePrivateBundle(groups),null);
 assert.deepEqual(privateBundleOptions(groups,{kind:'session',balance:0}).map(o=>o.value),['start:6','start:12','other']);
});

test('First transaction at zero asks once; Other continues through nonzero credit or debt',()=>{
 const choices=privateBundleOptions([],{balance:0});
 assert.deepEqual(choices.map(o=>o.value),['start:6','start:12','other']);
 assert.throws(()=>privateBundlePayload(choices,undefined,'new'),/Choose/);
 const other=privateBundlePayload(choices,'other','unused');assert.equal(other.p_bundle_id,null);
 const rows=[entry(1,'deposit',0,20000)];
 assert.deepEqual(privateBundleOptions(privateBundleGroups(rows),{balance:20000}).map(o=>o.value),['other']);
 assert.deepEqual(privateBundleOptions(privateBundleGroups(rows),{balance:-100}).map(o=>o.value),['other']);
});
test('Expiry follows first installment, calendar month clamp and inclusive ten grace days',()=>{
 const rows=[entry(1,'deposit',0,30000,'a',6,{entry_date:'2026-12-31'}),entry(2,'session',2500,0,'a',6,{entry_date:'2027-01-07'}),entry(3,'deposit',0,500,'a',6,{entry_date:'2027-02-01'})];
 const g=activePrivateBundle(privateBundleGroups(rows));
 assert.deepEqual(privateBundleExpiry(g,'2027-02-17'),{start:'2026-12-31',expires:'2027-02-28',graceEnds:'2027-03-10',daysLeft:11,graceDaysLeft:21,status:'active'});
 assert.equal(privateBundleExpiry(g,'2027-02-18').status,'expiring');
 assert.equal(privateBundleExpiry(g,'2027-02-28').status,'grace');
 assert.equal(privateBundleExpiry(g,'2027-03-10').status,'grace');
 assert.equal(privateBundleExpiry(g,'2027-03-11').status,'review');
});
test('Expired balance adjustment closes the bundle without creating a session or payment',()=>{
 const rows=[entry(1,'deposit',0,15000,'a',6),entry(2,'session',2500,0,'a',6),entry(3,'bundle_expire',12500,0,'a',6,{entry_date:'2027-03-01',payment_channel:'noncash'})];
 const [g]=privateBundleGroups(rows);
 assert.equal(g.sessions,1);assert.equal(g.payments,15000);assert.equal(g.rows[0].remaining,0);
 assert.equal(g.closed,true);assert.equal(activePrivateBundle([g]),null);assert.equal(privateBundleExpiry(g,'2027-03-02'),null);
 assert.deepEqual(privateBundleOptions([g],{balance:0}).map(o=>o.value),['start:6','start:12','other']);
});
test('Completed bundles do not appear in expiration queue',()=>{
 const rows=Array.from({length:12},(_,i)=>entry(i+1,'session',2500,0,'a',12));
 const [g]=privateBundleGroups(rows);
 assert.equal(activePrivateBundle([g]),null);assert.equal(privateBundleExpiry(g,'2027-05-01'),null);
});

test('Noncash forfeiture changes client credit but never the daily payment or session export',()=>{
 const row=entry(1,'bundle_expire',2500,0,'a',6,{client_id:'client',payment_channel:'noncash'});
 const clients=[{id:'client',name:'Test client'}];
 assert.equal(privateLedgerDelta(row),-2500);
 assert.deepEqual(cafePrivatePayments([row],clients,row.entry_date),[]);
 assert.deepEqual(cafePrivateSessions([row],clients,row.entry_date),[]);
});
