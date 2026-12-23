import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {basketLbp,basketLines,changeDue,splitParts,createCafeteriaPos} from '../lib/cafeteria-pos.js';

const products=[
 {id:'w',name:'Water',category:'Drinks',price_cents:50,cost_cents:20,quick_tap:true,archived:false,barcodes:[]},
 {id:'c',name:'Cola',category:'Drinks',price_cents:110,cost_cents:60,quick_tap:true,archived:false,barcodes:[]},
 {id:'t',name:'Mint',category:'Snacks',price_cents:20,cost_cents:10,quick_tap:true,archived:false,barcodes:[]}];
const catalog={lbpRate:90000,lbpRoundTo:50000,memberPct:80};
const lira=(list,...basket)=>basketLbp(basketLines(basket.map(([id,qty])=>({id,qty})),products,list,80),list,catalog).total;

test('80% of a 100,000 L.L. product is 80,000 L.L., not rounded back to 100,000',()=>{
 assert.equal(lira('regular',['c',1]),100000);
 assert.equal(lira('club_a',['c',1]),80000);
 assert.equal(lira('pro_swim',['c',1]),80000);
 assert.equal(lira('club_a',['w',1]),40000);
 assert.equal(lira('club_a',['c',2],['w',1]),200000);
 assert.equal(lira('regular',['c',2],['w',1]),250000);
 assert.equal(lira('staff',['c',1]),50000);     // cost price: total rounded, as before
 assert.equal(lira('regular',['t',1]),18000);   // too small to round: never 0
});
test('paying a member price in lira gives the right change',()=>{
 assert.deepEqual(changeDue(88,'','80000',90000,1000,80000),{short:false,lbp:0,usdCents:0});
 assert.deepEqual(changeDue(88,'','100000',90000,1000,80000),{short:false,lbp:20000,usdCents:22});
 assert.equal(changeDue(88,'','50000',90000,1000,80000).lbp,30000);
 const split={rate:90000,roundTo:1000,totalLbp:80000};
 assert.equal(splitParts(88,'0.44',split).cashLbp,40000);
 assert.equal(splitParts(88,'0.44',{...split,lbp:'40000'}).need,'');
});
test('Sell tab shows the member lira total and the change',async()=>{
 const pos=createCafeteriaPos({api:{rpc:async()=>({revision:1,lbp_rate:90000,lbp_round_to:50000,member_pct:80,products}),listAll:async()=>[]},
  toast(){},rerender(){},owner:()=>'u',canSell:()=>true,canDebt:()=>true,camera:()=>false,storage:null,uuid:()=>'s'});
 await pos.load();pos.setQty('c',1);pos.scan('Cola');pos.setQty('c',1);
 const ctx={date:'2026-12-23',today:'2026-12-23',locked:false},total=()=>pos.page(ctx).match(/pos-total-big"><strong>([^<]*)<\/strong><span>([^<]*)/).slice(1);
 assert.deepEqual(total(),['$1.10','100,000 L.L.']);
 const s=pos.getState();s.priceList='club_a';s.payment='cash';s.receivedLbp='100000';
 assert.deepEqual(total(),['$0.88','80,000 L.L.']);
 assert.match(pos.page(ctx),/Change to give: <strong>\$0\.22<\/strong> or <strong>20,000 L\.L\./);
});
test('the server saves the same lira total and the helper is not callable from the browser',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261223100000_cafeteria_pos_member_lira_price.sql',import.meta.url),'utf8');
 assert.match(sql,/cafeteria_pos_unit_lbp\(p\.price_cents,v_list,v_settings\.member_pct/);
 assert.match(sql,/revoke all on function public\.cafeteria_pos_unit_lbp\([^)]*\) from public,anon,authenticated/);
});
