import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCourtMap,normalizeMatchPointRecord,matchpointNoteFieldDiagnostic} from '../lib/matchpoint-normalize.js';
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

test('fixed booking uses explicit booking or owner contact without borrowing another player',()=>{
 const fixed={description:'Test Customer, season booking from 01/01/2026 to 31/12/2026, 19:00-20:30'};
 const r=normalize({...fixed,owner:{mobile:'+961 70 000 000'}});
 assert.equal(r.external_phone,'+961 70 000 000');assert.equal(r.external_notes,null);
 assert.equal(normalize({...fixed,phone:'03 000 000',participants:[{name:'Test Customer',phone:''}]}).external_phone,'03 000 000');
 assert.equal(normalize({...fixed,participants:[{name:'Test Customer'}]}).external_notes,null);
});
test('duplicate titles and punctuation disappear; actual discounts and guests remain',()=>{
 assert.equal(normalize({participants:[{name:'Test Customer'}],description:'-Test Customer.'}).external_notes,null);
 assert.equal(normalize({description:'Test Customer, fix booking from 16/10/2026 to 31/12/2026 of 19:30-21:00'}).external_notes,null);
 assert.equal(normalize({participants:[{name:'Test Customer'}],description:'Test Customer, 25% off'}).external_notes,'Test Customer, 25% off');
 assert.equal(normalize({participants:[{name:'Padel On'}],description:'Guest: Test Customer'}).external_notes,'Guest: Test Customer');
 assert.equal(normalize({participants:[{name:'Test Customer'}],notes:'—'}).external_notes,null);
});

test('guest account notes preserve number strings, including a leading zero',()=>{
 const guest={participants:[{name:'Padel On'}]};
 assert.equal(normalize({...guest,notes:'',description:'03000000'}).external_notes,'03000000');
 assert.equal(normalize({...guest,notes:'Padel On',comment:'03000000'}).external_notes,'03000000');
 assert.equal(normalize({...guest,description:3000000}).external_notes,'3000000');
 assert.equal(normalize({...guest,description:'Padel On, booking 11/12/2026 of 10:00 AM-11:00 AM'}).external_notes,null);
 assert.equal(normalize({...guest,description:'Padel On, booking 11/12/2026 of 10:00 AM-11:00 AM, 25% off'}).external_notes,'Padel On, booking 11/12/2026 of 10:00 AM-11:00 AM, 25% off');
 assert.equal(normalize({...guest,description:'Padel On',locator:'03000000',accessCode:'1234'}).external_notes,null);
});
test('guest note diagnostic records field categories only',()=>{
 const record={participants:[{name:'Padel On'}],notes:'',description:'Padel On',locator:'03000000',accessCode:'1234',comment:'03000000'};
 const row=normalize(record);
 const d=matchpointNoteFieldDiagnostic(record,row);
 assert.deepEqual(d,{notes:'blank',comment:'numeric_text',description:'filtered_duplicate_or_generated',locator:'numeric_locator'});
 assert.equal(JSON.stringify(d).includes('03000000'),false);
 assert.equal(JSON.stringify(d).includes('1234'),false);
});
