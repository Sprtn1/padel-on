import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadCache} from '../lib/read-cache.js';
import {createRevisionTracker} from '../lib/sync-revisions.js';
test('cache is opt-in, exact-query, cloned, bounded and invalidated by source table',()=>{
 let now=0;const c=createReadCache({now:()=>now,ttl:100,maxEntries:2});
 c.put('u:a','team_members',[{id:1}],c.generation());assert.equal(c.get('u:a','team_members'),undefined);
 c.enable(true);c.put('u:a','team_members',[{id:1}],c.generation());c.put('u:b','private_clients',[{id:2}],c.generation());
 const row=c.get('u:a','team_members');row[0].id=99;assert.equal(c.get('u:a','team_members')[0].id,1);
 const old=c.generation();c.invalidate('team_members');assert.equal(c.get('u:a','team_members'),undefined);assert.ok(c.get('u:b','private_clients'));
 c.put('u:a','team_members',[{id:1}],old);assert.equal(c.get('u:a','team_members'),undefined);
 c.enable(false);assert.equal(c.get('u:b','private_clients'),undefined);c.enable(true);now=101;assert.equal(c.get('u:b','private_clients'),undefined);
 c.put('profile','staff_profiles',[],c.generation());assert.equal(c.get('profile','staff_profiles'),undefined);
});
test('version snapshots deduplicate socket events and reconnects, recover missed or pruned events',()=>{
 const r=createRevisionTracker();const one={id:1,source_table:'team_members'},two={id:2,source_table:'private_clients'};
 assert.deepEqual(r.reconcile([one]),{changed:true,tables:null});
 assert.equal(r.reconcile([one]).changed,false);
 assert.deepEqual(r.event(two.source_table,2),{changed:true,tables:['private_clients']});
 assert.equal(r.reconcile([two,one]).changed,false);
 assert.deepEqual(r.reconcile([{id:3,source_table:'padel_court_reservations'},two,one]),{changed:true,tables:['padel_court_reservations']});
 assert.equal(r.reconcile([{id:1000,source_table:'team_games'}]).tables,null);
 assert.equal(r.reconcile([{id:1000,source_table:'team_games'}]).changed,false);
});
