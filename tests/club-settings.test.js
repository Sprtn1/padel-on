import test from 'node:test';
import assert from 'node:assert/strict';
import {createClubSettings,pricesPayload,pricesHTML} from '../lib/club-settings.js';
import {DEFAULT_PRICES,courtPriceCents,rentalPriceCents,reservationRentalPriceCents,setClubPrices} from '../lib/court-bookings.js';
import {cafeEntryFromForm} from '../lib/cafeteria-finances.js';

const form=(over={})=>{
 const data={racket_rental:'2'};
 for(const key of ['padel','basketball','pickleball2','pickleball4'])for(const m of [60,90,120])data[key+'_'+m]=(DEFAULT_PRICES[key][m]/100).toFixed(2);
 return {...data,...over};
};
const memory=(seed={})=>({data:seed,getItem(k){return this.data[k]??null;},setItem(k,v){this.data[k]=v;}});
const newer=structuredClone(DEFAULT_PRICES);newer.padel[90]=3500;newer.pickleball2[60]=1000;newer.racket_rental=300;
test.afterEach(()=>setClubPrices(null));

test('prices are read as whole cents and refuse bad amounts',()=>{
 assert.deepEqual(pricesPayload(form()),structuredClone(DEFAULT_PRICES));
 assert.equal(pricesPayload(form({padel_60:'25,50'})).padel[60],2550);
 for(const bad of ['','0','-1','1.234','abc','10000.01','1e3'])assert.throws(()=>pricesPayload(form({padel_60:bad})),/Padel court, 60 minutes/);
});
test('saved prices drive court, pickleball and racket prices, and stay on the device',async()=>{
 const storage=memory(),calls=[];
 const api={list:async t=>{calls.push(t);return [{id:'prices',value:newer,revision:4}];},rpc:async(name,args)=>{calls.push([name,args]);return {value:args.p_prices,revision:5};}};
 const settings=createClubSettings({api,storage});
 assert.equal(settings.prices().revision,null);
 await assert.rejects(settings.savePrices(form()),/not loaded/);
 await settings.load();
 assert.equal(courtPriceCents('padel_courts','10:00','11:30'),3500);
 assert.equal(courtPriceCents('pickleball_courts','10:00','11:00',2),2000);
 assert.equal(cafeEntryFromForm('racket_rental',{quantity:'2'}).amount_cents,600);
 setClubPrices(null);createClubSettings({api,storage});
 assert.equal(rentalPriceCents(),300,'the last prices are used before the network answers');
 await settings.savePrices(form({racket_rental:'4'}));
 assert.equal(rentalPriceCents(),400);
 assert.equal(calls.at(-1)[1].p_expected_revision,4);
 await settings.load();
 assert.equal(rentalPriceCents(),400,'an older answer does not undo a save');
});
test('damaged saved prices fall back to the starting prices',()=>{
 for(const text of ['{','null','{"prices":{"value":{"padel":{}},"revision":1}}']){
  createClubSettings({api:{},storage:memory({padelon_club_settings_v1:text})});
  assert.equal(courtPriceCents('padel_courts','10:00','11:00'),2500);
 }
});
test('a recorded racket rental keeps its own price',()=>{
 setClubPrices(newer);
 assert.equal(reservationRentalPriceCents({racket_rental_quantity:2}),200);
 assert.equal(reservationRentalPriceCents({racket_rental_quantity:2,racket_rental_unit_price_cents:250}),250);
 assert.equal(reservationRentalPriceCents({racket_rental_quantity:0}),300);
 assert.equal(reservationRentalPriceCents(null),300);
});
test('saving is blocked until the saved prices arrive',()=>{
 const esc=String;
 assert.match(pricesHTML({value:DEFAULT_PRICES,revision:null},{esc}),/btn-primary" disabled/);
 assert.doesNotMatch(pricesHTML({value:DEFAULT_PRICES,revision:1},{esc}),/ disabled/);
});
