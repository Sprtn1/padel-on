import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtScheduler,toggleAllMarks,syncMarkAllButton,markAllLabel} from '../lib/court-scheduler-ui.js';
const day='2026-12-31';
const addDays=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const booking=o=>({id:'r1',business_date:day,sport:'padel',court_number:'C1',booking_start_time:'16:30',booking_end_time:'18:00',duration_minutes:90,
 customer_name:'Sample One',notes:'',status:'confirmed',booking_type:'reservation',external_source:'matchpoint',revision:1,checkmarks:[],...o});
const split=cents=>({id:'s1',source_kind:'reservation',source_id:'r1',amount_cents:cents,cash_cents:cents,whish_cents:0,unpaid_cents:0,revision:1,payment_date:day});
async function open(row,splits=[]){
 const calls=[];
 const s=createCourtScheduler({api:{getSession:()=>({access_token:'x'}),rpc:async name=>{calls.push(name);},
  listAll:async t=>t==='padel_court_reservations'?[row]:t==='court_payment_splits'?splits:[]},
  today:()=>day,addDays,rerender(){},toast(){},onLedgerChanged:async()=>{},isAdmin:()=>false});
 await s.load(true);return {s,calls};
}
function fakeForm(checked,hidden=[]){
 const labels=checked.map((c,i)=>({hidden:hidden.includes(i),box:{checked:c},querySelector(){return this.box;}})),button={textContent:''};
 return {labels,button,querySelectorAll:()=>labels,querySelector:()=>button};
}

test('one tap marks every visible player, a second tap clears them',()=>{
 const form=fakeForm([true,false,false,false],[2,3]);
 toggleAllMarks(form);
 assert.deepEqual(form.labels.map(l=>l.box.checked),[true,true,false,false],'hidden players of a singles game stay unticked');
 assert.equal(form.button.textContent,'Clear all');
 toggleAllMarks(form);
 assert.deepEqual(form.labels.map(l=>l.box.checked),[false,false,false,false]);
 form.labels[0].box.checked=true;syncMarkAllButton(form);
 assert.equal(form.button.textContent,'Mark all paid');
 assert.equal(markAllLabel([]),'Mark all paid');
});

test('the edit form offers the button and pressing it sends nothing before saving',async()=>{
 const {s,calls}=await open(booking());
 await s.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:'r1'}});
 await s.action({dataset:{action:'cafe-schedule-details-edit'}});
 assert.match(s.page(),/data-action="cafe-schedule-mark-all">Mark all paid</);
 const form=fakeForm([false,false,false,false]);
 assert.equal(await s.action({dataset:{action:'cafe-schedule-mark-all'},closest:()=>form}),true);
 assert.ok(form.labels.every(l=>l.box.checked));
 assert.deepEqual(calls.filter(n=>/save|paid/.test(n)),[]);
});

test('the booking box shows court + rackets + balls as one total',async()=>{
 const extras={racket_rental_quantity:2,racket_rental_unit_price_cents:200,ball_can_quantity:1,ball_can_unit_price_cents:1200};
 const box=async(row,splits)=>(await open(row,splits)).s.page();
 let html=await box(booking(extras),[split(1200)]);
 assert.match(html,/ck-booking-total">Total \$28\.00</);
 assert.match(html,/\$12\.00 \+ \$4\.00 rental \(2\) \+ \$12\.00 balls \(1\)/,'the breakdown stays');
 html=await box(booking(extras),[split(0)]);
 assert.match(html,/ck-booking-total">Total \$16\.00</,'a free court still totals its extras');
 assert.doesNotMatch(await box(booking(),[split(1200)]),/ck-booking-total/,'court only: the price is already the total');
 assert.doesNotMatch(await box(booking(extras)),/ck-booking-total/,'no total while the court amount is not recorded');
});
