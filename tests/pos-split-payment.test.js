import test from 'node:test';
import assert from 'node:assert/strict';
import {createCafeteriaPos,splitParts} from '../lib/cafeteria-pos.js';
const cash=(usd='',lbp='',roundTo=50000)=>({usd,lbp,rate:90000,roundTo});
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};
async function harness(){
 const calls=[];
 const pos=createCafeteriaPos({api:{rpc:async(name,args)=>{calls.push([name,args]);
   if(name==='cafeteria_pos_record_sale')return {invoice_no:1,total_cents:args.p_expected_total_cents,revision:1};
   return {revision:1,lbp_rate:90000,lbp_round_to:50000,products:[{id:'m',name:'Meal',category:'Food',price_cents:1200,quick_tap:true,archived:false,barcodes:[]}]};},listAll:async()=>[]},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,camera:()=>false,storage:memoryStorage(),uuid:()=>'id'});
 await pos.load();await new Promise(r=>setTimeout(r,0));
 const act=(posAction,data={})=>pos.action({dataset:{posAction,...data}},{date:'d',locked:false});
 const html=()=>pos.page({date:'d',locked:false,today:'d'}).replace(/<\/?strong>/g,'');
 await act('add',{id:'m'});await act('pay',{kind:'split'});
 return {pos,act,html,sales:()=>calls.filter(([n])=>n==='cafeteria_pos_record_sale').map(([,a])=>a)};
}

test('cash entered alone shows what must be sent by Whish',()=>{
 assert.deepEqual(splitParts(1200,'',cash('5')),{whish:700,cash:500,need:'whish'});
 assert.deepEqual(splitParts(1200,'',cash('','450,000')),{whish:700,cash:500,need:'whish'});
 assert.deepEqual(splitParts(1200,'',cash('2','270000')),{whish:700,cash:500,need:'whish'});
 assert.match(splitParts(1200,'',cash('20')).error,/covers the total/);
 assert.match(splitParts(1200,'',cash('12')).error,/covers the total/);
 assert.equal(splitParts(1200,'',cash('0')).empty,true);
 assert.match(splitParts(1200,'',cash('abc')).error,/dollars received/);
});

test('with both entered the cash is compared with what Whish leaves to pay',()=>{
 const over=splitParts(1200,'7',cash('20'));
 assert.deepEqual([over.whish,over.cash,over.need,over.change.usdCents],[700,500,'',1500]);
 const short=splitParts(1200,'7',cash('3'));
 assert.deepEqual([short.need,short.left.usdCents],['more',200]);
 assert.equal(splitParts(1200,'7',cash('5')).change.usdCents,0);
 // $1.70 left = 153,000 L.L., asked for as 150,000: a rounded lira payment is complete.
 assert.equal(splitParts(870,'7',cash('','150000')).need,'');
 // A dollar gap is never hidden by the lira rounding.
 assert.equal(splitParts(1200,'7',cash('4.80')).need,'more');
 assert.match(splitParts(1200,'15',cash()).error,/less than the total/);
});

test('the Sell tab shows the missing side and records the sale amount, not the cash handed over',async()=>{
 const h=await harness();
 h.pos.setField('received-usd','5');
 assert.match(h.html(),/Customer must send by Whish: \$7\.00/);
 h.pos.setField('received-usd','');h.pos.setField('whish','7');
 assert.match(h.html(),/Take in cash: \$5\.00 or 450,000/);
 h.pos.setField('received-usd','3');
 assert.match(h.html(),/Still to pay: \$2\.00/);
 await assert.rejects(h.act('complete'),/Still to pay: \$2\.00/);
 assert.equal(h.sales().length,0);
 h.pos.setField('received-usd','20');
 assert.match(h.html(),/Change to give: \$15\.00/);
 await h.act('complete');
 assert.deepEqual([h.sales()[0].p_whish_cents,h.sales()[0].p_expected_total_cents],[700,1200]);
 assert.match(h.html(),/Cash \$5\.00 \+ Whish \$7\.00/);
 assert.match(h.html(),/Change to give: \$15\.00/);
});

test('cash entered alone records the rest as Whish',async()=>{
 const h=await harness();
 h.pos.setField('received-usd','5');
 await h.act('complete');
 assert.equal(h.sales()[0].p_whish_cents,700);
 assert.doesNotMatch(h.html(),/Change to give/);
});
