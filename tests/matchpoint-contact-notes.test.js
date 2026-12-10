import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadCourtMap,normalizeMatchPointRecord} from '../lib/matchpoint-normalize.js';
import {matchpointProtectedPatch,matchpointBookingSnapshot,matchpointContactPatch} from '../scripts/matchpoint-sync.mjs';
const map=loadCourtMap({'MAIN|Court 1':{sport:'padel',court:'C1'}});
const base={id:12,venueCode:'MAIN',resourceName:'Court 1',date:'2026-12-10',startTime:'18:00',endTime:'19:00',status:'ACTIVE'};
const normalize=record=>normalizeMatchPointRecord('bookings',{...base,...record},map);
test('imports first participant phone but not provider notes or descriptions as notes',()=>{
 const r=normalize({Participants:[{Name:'Test Customer',Phone:'+961 70 000 000'},{Name:'Other Player',Phone:'+961 71 000 000'}],Description:'25% off - guest name',Notes:'Guest note'});
 assert.equal(r.external_phone,'+961 70 000 000');
 assert.equal('external_notes' in r,false);assert.equal(r.notes,'');
 assert.equal(r.customer_name,'Test Customer / Other Player');
 assert.equal('external_phone' in matchpointBookingSnapshot(r),false);
 assert.equal('external_notes' in matchpointBookingSnapshot(r),false);
});
test('absent phone preserves stored data; explicit blank clears imported phone',()=>{
 assert.deepEqual(matchpointContactPatch(normalize({participants:[{name:'Test Customer'}]})),{});
 assert.deepEqual(matchpointContactPatch(normalize({participants:[{name:'Test Customer',phone:''}]})),{external_phone:null});
 assert.deepEqual(matchpointContactPatch({external_phone:'03 000 000',external_notes:'Legacy'}),{external_phone:'03 000 000'});
});
test('does not substitute another participant phone or store malformed phone',()=>{
 assert.equal('external_phone' in normalize({participants:[{name:'First'},{phone:'+961 70 000 000'}]}),false);
 assert.equal(normalize({participants:[{phone:'not a phone'}]}).external_phone,null);
});
test('local override receives updated phone without touching staff notes, legacy provider notes or payments',()=>{
 const before=normalize({participants:[{name:'Test Customer',phone:'+961 70 000 000'}],description:'Old'});
 const existing={...before,notes:'Staff note',external_notes:'Legacy provider description',external_local_override:true,external_remote_snapshot:matchpointBookingSnapshot(before)};
 const after=normalize({participants:[{name:'Test Customer',phone:'+961 71 000 000'}],description:'25% off'});
 const patch=matchpointProtectedPatch(existing,after,new Date('2026-12-10T16:00:00Z'));
 assert.equal(patch.external_phone,'+961 71 000 000');
 assert.equal('external_notes' in patch,false);
 assert.equal('notes' in patch,false);assert.equal('amount_cents' in patch,false);
 assert.equal(patch.providerChangeDetected,false);
});
test('fixed bookings retain original title for name-based staff contact matching and explicit contact fallback',()=>{
 const fixed={description:'Test Customer, season booking from 01/01/2026 to 31/12/2026, 19:00-20:30'};
 const r=normalize({...fixed,owner:{mobile:'+961 70 000 000'}});
 assert.equal(r.external_phone,'+961 70 000 000');
 assert.equal(r.customer_name,fixed.description);
 assert.equal(matchpointBookingSnapshot(r).customer_name,fixed.description);
 assert.equal('external_notes' in r,false);
 assert.equal(normalize({...fixed,phone:'03 000 000',participants:[{name:'Test Customer',phone:''}]}).external_phone,'03 000 000');
});
test('guest note aliases, numeric notes and locator do not create imported notes or guest phones',()=>{
 const guest={participants:[{name:'Padel On'}]};
 for(const record of [{notes:'03000000'},{comments:'03000000'},{description:'Guest name'},{locator:'03000000',accessCode:'1234'}]){
  const r=normalize({...guest,...record});
  assert.equal('external_notes' in r,false);
  assert.equal('external_phone' in r,false);
  assert.equal(r.customer_name,'Padel On');
 }
});
test('provider notes removed from reservation UI and sync diagnostics; local notes and phone UI remain',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const ui=read('lib/court-scheduler-ui.js'),finance=read('lib/cafeteria-finances.js'),sync=read('scripts/matchpoint-sync.mjs');
 for(const source of [ui,finance,sync])assert.doesNotMatch(source,/external_notes|matchpointNoteFieldDiagnostic|guestNoteDiagnostics/);
 assert.match(ui,/Padel On notes/);
 assert.match(ui,/MatchPoint phone/);
 assert.match(ui,/fixedBookingPhoneCard/);
 assert.match(finance,/Edit notes/);
 assert.match(finance,/MatchPoint phone/);
});
