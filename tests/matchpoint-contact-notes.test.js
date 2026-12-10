import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCourtMap,normalizeMatchPointRecord} from '../lib/matchpoint-normalize.js';
import {matchpointProtectedPatch,matchpointBookingSnapshot,matchpointContactPatch} from '../scripts/matchpoint-sync.mjs';
const map=loadCourtMap({'MAIN|Court 1':{sport:'padel',court:'C1'}});
const base={id:12,venueCode:'MAIN',resourceName:'Court 1',date:'2026-12-10',startTime:'18:00',endTime:'19:00',status:'ACTIVE'};
const normalize=record=>normalizeMatchPointRecord('bookings',{...base,...record},map);
test('imports provider notes and first participant phone separately from local notes',()=>{
 const r=normalize({Participants:[{Name:'Test Customer',Phone:'+961 70 000 000'},{Name:'Other Player',Phone:'+961 71 000 000'}],Description:'25% off - guest name'});
 assert.equal(r.external_phone,'+961 70 000 000');assert.equal(r.external_notes,'25% off - guest name');assert.equal(r.notes,'');
 assert.equal(r.customer_name,'Test Customer / Other Player');
 assert.equal('external_phone' in matchpointBookingSnapshot(r),false);
 assert.equal('external_notes' in matchpointBookingSnapshot(r),false);
});
test('explicit notes take precedence and explicit blank clears notes; absent fields preserve stored data',()=>{
 assert.equal(normalize({notes:'Guest name',description:'Generic booking'}).external_notes,'Guest name');
 assert.equal(normalize({notes:'',description:'Generic booking'}).external_notes,null);
 assert.deepEqual(matchpointContactPatch(normalize({participants:[{name:'Test Customer'}]})),{});
});
test('does not substitute another participant phone or store malformed phone',()=>{
 assert.equal('external_phone' in normalize({participants:[{name:'First'},{phone:'+961 70 000 000'}]}),false);
 assert.equal(normalize({participants:[{phone:'not a phone'}]}).external_phone,null);
});
test('local override receives updated provider metadata without touching staff notes or payments',()=>{
 const before=normalize({participants:[{name:'Test Customer',phone:'+961 70 000 000'}],description:'Old'});
 const existing={...before,notes:'Staff note',external_local_override:true,external_remote_snapshot:matchpointBookingSnapshot(before)};
 const after=normalize({participants:[{name:'Test Customer',phone:'+961 71 000 000'}],description:'25% off'});
 const patch=matchpointProtectedPatch(existing,after,new Date('2026-12-10T16:00:00Z'));
 assert.equal(patch.external_phone,'+961 71 000 000');assert.equal(patch.external_notes,'25% off');
 assert.equal('notes' in patch,false);assert.equal('amount_cents' in patch,false);
 assert.equal(patch.providerChangeDetected,false);
});
