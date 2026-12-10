import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isFixedMatchpointReservation,validateFixedBookingPhone,fixedBookingPhoneCard} from '../lib/court-scheduler-ui.js';
const fixed={id:'fixture',external_source:'matchpoint',external_kind:'bookings',status:'confirmed',booking_type:'reservation',external_remote_snapshot:{customer_name:'Example Player, fix booking from 16/10/2026 to 31/12/2026 of 19:30-21:00'}};
test('fixed booking recognition uses original provider title, not local name',()=>{
 assert.equal(isFixedMatchpointReservation(fixed),true);
 assert.equal(isFixedMatchpointReservation({...fixed,customer_name:'Locally edited'}),true);
 assert.equal(isFixedMatchpointReservation({...fixed,external_remote_snapshot:{customer_name:'Example Player'}}),false);
 assert.equal(isFixedMatchpointReservation({...fixed,external_source:null}),false);
 assert.equal(isFixedMatchpointReservation({...fixed,status:'cancelled'}),false);
 assert.equal(isFixedMatchpointReservation({...fixed,external_alert:'Review required'}),false);
});
test('manual contact validation accepts local and international phone formats and blank clears',()=>{
 assert.equal(validateFixedBookingPhone(' 03 000 000 '),'03 000 000');
 assert.equal(validateFixedBookingPhone('+961 70 000 000'),'+961 70 000 000');
 assert.equal(validateFixedBookingPhone(''),null);
 for(const value of ['123','abc','<script>','1234567890123456'])assert.throws(()=>validateFixedBookingPhone(value),/valid phone/);
});
test('staff contact card distinguishes manual from provider numbers and honors permission',()=>{
 const row={...fixed,external_phone:'+961 71 000 000'};
 const allowed={eligible:true,can_edit:true,phone:'+961 70 000 000'};
 const html=fixedBookingPhoneCard(row,allowed);
 assert.match(html,/Saved by staff/);
 assert.match(html,/Edit saved phone/);
 assert.doesNotMatch(html,/71 000 000/);
 assert.match(fixedBookingPhoneCard(row,{eligible:true,can_edit:false}),/Imported from MatchPoint/);
 assert.doesNotMatch(fixedBookingPhoneCard(row,{eligible:true,can_edit:false}),/data-action=/);
 assert.match(fixedBookingPhoneCard(fixed,{eligible:true,can_edit:true}),/Add phone number/);
 assert.match(fixedBookingPhoneCard(fixed,null,true),/Loading saved contact/);
 assert.match(fixedBookingPhoneCard(fixed,null,false,true),/Unable to load contact/);
 assert.equal(fixedBookingPhoneCard({...fixed,status:'cancelled'},allowed),'');
});
test('contact migration limits access, uses snapshot schedule, and protects concurrent edits',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261210190000_fixed_booking_manual_contacts.sql',import.meta.url),'utf8');
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all on club_internal.fixed_booking_contacts from public,anon,authenticated/i);
 assert.match(sql,/staff_has_permission\('court-timetable_view'\)/);
 assert.match(sql,/staff_has_permission\('court-timetable_manage'\)/);
 assert.match(sql,/extract\(isodow from/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/p_expected_revision/);
 assert.doesNotMatch(sql,/update public\.padel_court_reservations/i);
});

test('name-scoped contact card explains cross-season reuse and unresolved conflicts',()=>{
 const shared={eligible:true,can_edit:true,scope:'name',phone:'+961 70 000 000'};
 assert.match(fixedBookingPhoneCard(fixed,shared),/all fixed bookings with this exact customer name, including future seasons/);
 assert.match(fixedBookingPhoneCard(fixed,shared),/Saved by staff for this fixed-booking name/);
 const disputed=fixedBookingPhoneCard({...fixed,external_phone:'+961 71 000 000'},{...shared,phone:null,review_required:true});
 assert.match(disputed,/Confirm phone number/);
 assert.doesNotMatch(disputed,/71 000 000/);
 assert.match(fixedBookingPhoneCard(fixed,{...shared,scope:'series'}),/this recurring booking only/);
});
test('name migration retains old records and requires confirmation on conflicts',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261210200000_fixed_booking_name_contacts.sql',import.meta.url),'utf8');
 assert.match(sql,/'name:'\|\|n/);
 assert.match(sql,/g\.numbers>1 or \(g\.numbers>0 and g\.removed>0\)/);
 assert.match(sql,/review_required=false/);
 assert.match(sql,/staff_has_permission\('court-timetable_manage'\)/);
 assert.match(sql,/p_expected_revision/);
 assert.doesNotMatch(sql,/delete from club_internal\.fixed_booking_contacts/i);
});
