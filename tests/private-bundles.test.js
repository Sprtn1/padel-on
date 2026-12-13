import test from 'node:test';
import assert from 'node:assert/strict';
import {privateBundleGroups,privateBundleOptions,privateBundlePayload} from '../lib/private-history.js';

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
 assert.deepEqual(privateBundleOptions(groups,{kind:'session'}).map(o=>o.value),['start:6','start:12']);
 assert.deepEqual(privateBundleOptions(groups,{kind:'payment'}).map(o=>o.value),['continue','start:6','start:12']);
 const payload=privateBundlePayload(privateBundleOptions(groups), 'start:12','new');
 assert.deepEqual(payload,{p_bundle_id:'new',p_bundle_size:12,p_bundle_new:true,p_prior_session_ids:[]});
 assert.equal(privateBundleGroups([...rows,entry(7,'session',6000,0,'new',12)]).length,2);
});
test('Historical unclassified periods use actual payments and require explicit classification',()=>{
 const rows=[entry(1,'session',4000),entry(2,'deposit',0,3000),entry(3,'session',5500),entry(4,'session',6000)];
 const groups=privateBundleGroups(rows,1000);
 assert.equal(groups.length,2);assert.equal(groups[0].sessions,2);assert.equal(groups[1].sessions,1);
 assert.equal(groups[0].rows[0].remaining,-11500);
 const options=privateBundleOptions(groups,{kind:'payment',balance:-11500});
 const classified=privateBundlePayload(options,'classify:6','new');
 assert.deepEqual(classified.p_prior_session_ids,['4','3']);
 assert.equal(classified.p_bundle_size,6);
 assert.equal(privateBundlePayload(options,'unclassified','unused').p_bundle_id,null);
 assert.throws(()=>privateBundlePayload(options,'start:8','new'),/Choose/);
});
test('Separate bundle identity remains stable after a void or backdated session',()=>{
 const rows=[entry(1,'deposit',0,12000,'b',12,{voided_at:'2026-12-10'}),entry(3,'session',5000,0,'b',12),
 entry(2,'session',4000,0,'b',12),entry(4,'balance_close',1000)];
 const groups=privateBundleGroups(rows);
 assert.equal(groups.find(g=>g.id==='b').sessions,2);
 assert.equal(privateBundleOptions(groups,{kind:'session'})[0].id,'b');
});
