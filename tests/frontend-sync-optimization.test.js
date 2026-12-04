import test from 'node:test';
import assert from 'node:assert/strict';
import {createNetworkMetrics} from '../lib/network-metrics.js';
import {shouldReadDataset,ALL,needsMatchmakingHistory,affectsMatchmakingHistory} from '../lib/refresh-policy.js';
test('known table events read only the affected dataset and dependencies',()=>{
 const options={background:true,loaded:true,tables:['private_ledger_entries'],knownTables:ALL};
 assert.equal(shouldReadDataset({...options,table:'private_clients'}),false);
 assert.equal(shouldReadDataset({...options,table:'private_ledger_entries'}),true);
 assert.equal(shouldReadDataset({...options,table:'private_clients',loaded:false}),true);
 assert.equal(shouldReadDataset({...options,table:'private_clients',tables:null}),true);
 assert.equal(shouldReadDataset({...options,table:'private_clients',tables:['unknown']}),true);
 assert.equal(shouldReadDataset({...options,table:'nazih_games',tables:['padel_court_reservations'],dependencies:['padel_court_reservations']}),true);
});
test('local diagnostics count response bytes and cache hits without query parameters or contents',()=>{
 let now=1;const m=createNetworkMetrics({now:()=>now});m.record('https://example.com/rest/v1/private_clients?client_id=private-id','GET','é',true);m.record('https://example.com/rest/v1/staff_sync_events?secret=value','GET','[]',true);m.cacheHit();m.invalidate();m.realtime('SUBSCRIBED');m.realtime('SUBSCRIBED');now=60001;
 const d=m.snapshot();assert.equal(d.bytes,4);assert.equal(d.calls,2);assert.equal(d.reads,2);assert.equal(d.checks,1);assert.equal(d.hits,1);assert.equal(d.reconnects,1);assert.equal(d.elapsedMs,60000);assert.ok(!JSON.stringify(d).includes('private-id'));assert.ok(!JSON.stringify(d).includes('secret'));
 m.reset();assert.equal(m.snapshot().calls,0);
});

test('commission history is deferred on unrelated pages without truncating history on financial pages',()=>{
 for(const tab of ['court-timetable','private-clients','debts','settings','order-counter','reem-items','team','other','tournament','consignment','cafeteria-finances','cafeteria-payments'])assert.equal(needsMatchmakingHistory(tab),false,tab);
 for(const tab of ['dashboard','finance','reports','activity'])assert.equal(needsMatchmakingHistory(tab),true,tab);
 assert.equal(affectsMatchmakingHistory('nazih_settlements'),true);
 assert.equal(affectsMatchmakingHistory('padel_court_reservations'),true);
 assert.equal(affectsMatchmakingHistory('private_clients'),false);
 assert.equal(affectsMatchmakingHistory(null),true);
});
