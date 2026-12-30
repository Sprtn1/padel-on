import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtScheduler} from '../lib/court-scheduler-ui.js';
import {courtAllocation,applyCourtPaymentPreset} from '../lib/court-payment-splits.js';
import {createReservationBenefits,teamMatchBenefit,benefitGameTypes,namedOnBooking} from '../lib/reservation-benefits.js';
import {getWeeklyStatus} from '../lib/logic.js';
import {otherBenefitStatus,benefitRuleLabel} from '../lib/other-benefits.js';

const day='2026-12-30';
const addDays=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const rules={getWeeklyStatus,otherBenefitStatus,benefitRuleLabel};
const booking={id:'r1',business_date:day,sport:'padel',court_number:'C1',booking_start_time:'18:00',booking_end_time:'19:00',duration_minutes:60,
 customer_name:'Sample One booking',notes:'',status:'confirmed',booking_type:'reservation',external_source:'matchpoint',revision:3,checkmarks:[]};
const split=cents=>({id:'s1',source_kind:'reservation',source_id:'r1',amount_cents:cents,cash_cents:cents,whish_cents:0,unpaid_cents:0,revision:2,payment_date:day});

async function save({admin,splits=[],total='0',edited=true}){
 const calls=[],original=globalThis.FormData;
 const scheduler=createCourtScheduler({api:{getSession:()=>({access_token:'x'}),rpc:async(name,args)=>{calls.push([name,args]);return 'r1';},
  listAll:async table=>table==='padel_court_reservations'?[booking]:table==='court_payment_splits'?splits:[]},
  today:()=>day,addDays,rerender(){},toast(){},onLedgerChanged:async()=>{},isAdmin:()=>admin});
 await scheduler.load(true);
 await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:'r1'}});
 await scheduler.action({dataset:{action:'cafe-schedule-details-edit'}});
 const html=scheduler.page();
 const data={booking_type:'reservation',start_time:'18:00',duration_minutes:'60',court_number:'C1',customer_name:booking.customer_name,notes:'',status:'confirmed',
  total_amount:total,cash_amount:total,whish_amount:'0',racket_rental_quantity:'0',ball_can_quantity:'0'};
 try{
  globalThis.FormData=class{entries(){return Object.entries(data)[Symbol.iterator]();}};
  await scheduler.submit({dataset:edited?{priceManuallyEdited:'true'}:{},querySelector:()=>null});
 }finally{globalThis.FormData=original;}
 return {calls,html,after:scheduler.page()};
}

test('Only an administrator can set a reservation price to 0',async()=>{
 await assert.rejects(save({admin:false}),/Only an administrator/);
 await assert.rejects(save({admin:false,splits:[split(4000)]}),/Only an administrator/);
 for(const splits of [[],[split(4000)]]){
  const {calls,html}=await save({admin:true,splits});
  assert.match(html,/data-mode="free"/);
  assert.equal(calls[0][0],'club_court_reservation_extras_save');
  assert.equal(calls[0][1].p_payment_total_cents,0);
  assert.equal(calls[0][1].p_update_payments,true);
 }
});

test('A price nobody entered stays "not recorded", and staff can still save around a free price',async()=>{
 assert.deepEqual((await save({admin:true,edited:false})).calls,[]);
 const staff=await save({admin:false,splits:[split(0)]});
 assert.deepEqual(staff.calls,[]);
 assert.doesNotMatch(staff.html,/data-mode="free"/);
 assert.match(staff.after,/ck-booking-price">Free</);
});

test('Free is accepted only where the caller allows it',()=>{
 assert.throws(()=>courtAllocation(0,0,0),/Cash \+ Whish/);
 assert.equal(courtAllocation(0,0,0,0,{free:true}).amount_cents,0);
 assert.throws(()=>courtAllocation(0,100,0,0,{free:true}),/Cash \+ Whish/);
 const inputs={total_amount:{value:'40.00'},cash_amount:{value:'10.00'},whish_amount:{value:'30.00'}};
 applyCourtPaymentPreset({dataset:{},querySelector:s=>inputs[s.match(/"(.+)"/)[1]]},'free',v=>Math.round(Number(v)*100));
 assert.deepEqual(Object.values(inputs).map(i=>i.value),['0.00','0.00','0.00']);
});

test('Team and benefit rules match the ones the database applies',()=>{
 assert.deepEqual([0,1,2,3,4,5].map(teamMatchBenefit),[null,'free','free','half','half',null]);
 const types=(status,extra={},games=[])=>{const p={id:'p',active:true,status,current_counter:0,...extra};return benefitGameTypes(p,otherBenefitStatus(p,games,'2026-12-28','2027-01-03'));};
 assert.deepEqual(types('alternating_free_paid'),['free']);
 assert.deepEqual(types('alternating_free_paid',{current_counter:1}),['paid']);
 assert.deepEqual(types('counting',{threshold:5}),['paid']);
 assert.deepEqual(types('one_free_per_week'),['free','paid']);
 assert.deepEqual(types('one_free_per_week',{},[{player_id:'p',game_type:'free',played_on:day}]),['paid']);
 assert.deepEqual(types('next_free'),['free','paid']);
 assert.equal(namedOnBooking({name:'Sámple One'},'sample one booking'),true);
 assert.equal(namedOnBooking({name:'Sample Two'},'sample one booking'),false);
});

function benefitsFixture({fail=false}={}){
 const calls=[],reads=[],recorded=[];
 const tables={team_members:[1,2,3,4,5].map(n=>({id:'m'+n,name:'Member '+n,active:true,weekly_allowance:n===5?0:2})),
  initial_balances:[],team_matches:[],team_games:[],reset_events:[],other_players:[{id:'b1',name:'Benefit One',active:true,status:'alternating_free_paid',current_counter:0}],other_games:[]};
 const state={fail};
 const box=createReservationBenefits({api:{listAll:async t=>{reads.push(t);return tables[t];},rpc:async(name,args)=>{
   calls.push([name,args]);if(state.fail)throw Error('Connection lost');
   if(name==='club_reservation_team_match'){tables.team_matches=[{id:args.p_match_id,reservation_id:'r1',benefit_type:'half',non_team_count:1}];tables.team_games=args.p_member_ids.map(id=>({match_id:args.p_match_id,member_id:id,played_on:day}));}
   else tables.other_games=[{id:args.p_game_id,reservation_id:'r1',player_id:args.p_player_id,game_type:args.p_game_type,played_on:day}];
  }},today:()=>day,addDays,toast(){},teamAllowed:()=>true,otherAllowed:()=>true,onRecorded:t=>recorded.push(t),rules});
 const tap=(act,data={})=>box.action({dataset:{action:'cafe-schedule-benefit-'+act,...data}});
 return {box,tap,calls,reads,recorded,state};
}

test('Three team players and a benefit player are recorded from the reservation, once each',async()=>{
 const {box,tap,calls,reads,recorded}=benefitsFixture();
 assert.match(box.html(booking),/Team match/);
 assert.deepEqual(reads,[],'nothing is read until a button is pressed');
 await tap('open',{kind:'team'});
 assert.match(box.html(booking),/data-id="m5" aria-pressed="false" disabled/);
 for(const id of ['m1','m2','m3'])await tap('member',{id});
 assert.match(box.html(booking),/3 team \+ 1 other · Half price/);
 await tap('save-team');
 assert.deepEqual(calls[0][1].p_member_ids,['m1','m2','m3']);
 assert.match(box.html(booking),/Team match recorded: Member 1, Member 2, Member 3 \+ 1 other · Half price/);
 await tap('open',{kind:'other'});await tap('player',{id:'b1'});
 assert.match(box.html(booking),/Record free game for Benefit One/);
 await tap('save-other');
 assert.equal(calls[1][1].p_game_type,'free');
 assert.match(box.html(booking),/✓ Recorded · Free/);
 assert.deepEqual(recorded,[['team_matches','team_games'],['other_games','other_players']]);
});

test('A failed save keeps the choice and retries under the same reference',async()=>{
 const {box,tap,calls,state}=benefitsFixture({fail:true});
 box.html(booking);await tap('open',{kind:'team'});await tap('member',{id:'m1'});await tap('save-team');
 assert.match(box.html(booking),/Connection lost/);
 state.fail=false;await tap('save-team');
 assert.equal(calls[0][1].p_match_id,calls[1][1].p_match_id);
});

test('The box is offered only for a played padel reservation',()=>{
 const {box}=benefitsFixture();
 for(const change of [{sport:'pickleball'},{booking_type:'block'},{private_client_id:'c'},{status:'cancelled'},{business_date:addDays(day,1)},{business_date:addDays(day,-31)}])
  assert.equal(box.html({...booking,...change}),'');
});
