import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos,PAYMENT_KEYS,NEXT_CUSTOMER_MS} from '../lib/cafeteria-pos.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const products=[{id:'w',name:'Water',category:'Drinks',price_cents:100,pinned:false,quick_tap:true,archived:false,barcodes:['5280000000017']}];
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};
const day={date:'2026-12-30',locked:false};
async function harness({sell}={}){
 let n=0,ids=0;const waiting=new Map(),sales=[],next=[];
 const timers={setTimeout:(fn,ms)=>{waiting.set(++n,{fn,ms});return n;},clearTimeout:id=>waiting.delete(id)};
 const pos=createCafeteriaPos({api:{listAll:async()=>[],rpc:async(name,a)=>{
   if(name==='cafeteria_pos_catalog')return {revision:1,lbp_rate:90000,lbp_round_to:5000,products:structuredClone(products)};
   if(name==='cafeteria_pos_record_sale'){sales.push(a);if(sell)await sell(a);return {invoice_no:sales.length,total_cents:a.p_expected_total_cents,total_lbp:90000,revision:1};}
   return {};
  }},toast:()=>{},rerender:()=>{},onNextCustomer:()=>next.push(pos.getState().lastSale),owner:()=>'u',canSell:()=>true,canDebt:()=>true,camera:()=>false,storage:memoryStorage(),uuid:()=>'id-'+(++ids),timers});
 await pos.load();await new Promise(r=>setTimeout(r,0));waiting.clear();
 const press=(key,d=day)=>pos.action({dataset:{posAction:'quick-pay',kind:PAYMENT_KEYS[key]}},d);
 const advance=()=>{const due=[...waiting].filter(([,t])=>t.ms===NEXT_CUSTOMER_MS);for(const [id,t] of due){waiting.delete(id);t.fn();}return due.length;};
 const html=()=>pos.page({date:day.date,locked:false,today:day.date});
 return {pos,sales,press,advance,html,next};
}

test('F9, F8 and F7 save the sale at once as cash, Whish and family debt',async()=>{
 const h=await harness();
 for(const [key,payment] of [['F9','cash'],['F8','whish'],['F7','family']]){
  h.pos.scan('5280000000017');await h.press(key);
  assert.equal(h.sales.at(-1).p_payment,payment);
  assert.equal(h.sales.at(-1).p_whish_cents,0);
 }
 assert.equal(new Set(h.sales.map(s=>s.p_sale_id)).size,3);
});

test('a payment key replaces a payment already chosen, and never sells an empty or closed basket',async()=>{
 const h=await harness();
 await assert.rejects(h.press('F9'),/at least one item/);
 assert.equal(h.pos.getState().payment,'');
 h.pos.scan('5280000000017');
 await assert.rejects(h.press('F9',{...day,locked:true}),/closed/);
 await h.pos.action({dataset:{posAction:'pay',kind:'split'}},day);
 await h.press('F8');
 assert.deepEqual(h.sales.map(s=>s.p_payment),['whish']);
});

test('pressing again while saving or on the saved invoice does not sell twice',async()=>{
 let done;const h=await harness({sell:()=>new Promise(r=>{done=r;})});
 h.pos.scan('5280000000017');
 const first=h.press('F9');await h.press('F9');await h.press('F8');
 done();await first;
 // Even with items waiting in the basket, the invoice screen ignores the key.
 h.pos.getState().basket=[{id:'w',qty:1}];
 await h.press('F9');
 assert.equal(h.sales.length,1);
});

test('the next customer starts by itself, for Complete sale too',async()=>{
 const h=await harness();
 assert.equal(NEXT_CUSTOMER_MS,2000);
 h.pos.scan('5280000000017');
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}},day);
 await h.pos.action({dataset:{posAction:'complete'}},day);
 assert.match(h.html(),/Invoice #1 saved/);
 assert.equal(h.advance(),1);
 assert.deepEqual(h.next,[null]);
 assert.match(h.html(),/pos-layout/);assert.doesNotMatch(h.html(),/pos-receipt/);
});

test('moving on first leaves the timer nothing to do, and a new sale restarts it',async()=>{
 const h=await harness();
 h.pos.scan('5280000000017');await h.press('F9');
 await h.pos.action({dataset:{posAction:'next'}},day);
 h.pos.scan('5280000000017');
 h.advance();
 assert.equal(h.next.length,0);assert.equal(h.pos.getState().basket.length,1);
 await h.press('F9');h.pos.scan('5280000000017');await h.press('F8');
 assert.equal(h.advance(),1,'only the latest sale has a timer');
});

test('change to give stays visible for the next customer until a payment is chosen',async()=>{
 const h=await harness();
 h.pos.scan('5280000000017');h.pos.setField('received-usd','5');
 await h.press('F9');h.advance();
 assert.match(h.html(),/pos-change-note[^>]*>Invoice #1 · Change to give: <strong>\$4\.00/);
 h.pos.scan('5280000000017');
 assert.match(h.html(),/pos-change-note/);
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}},day);
 assert.doesNotMatch(h.html(),/pos-change-note/);
 await h.press('F9');h.advance();
 assert.doesNotMatch(h.html(),/pos-change-note/,'no note when there is no change');
});

test('the app listens for the same keys and commits a quantity still being typed',()=>{
 const app=read('app.js');
 const keys=app.match(/const POS_PAYMENT_KEYS=Object\.freeze\((\{[^)]*\})\)/)[1];
 assert.deepEqual(Function('return '+keys)(),{...PAYMENT_KEYS});
 assert.match(app,/e\.preventDefault\(\);\n if\(e\.repeat\)return;[\s\S]{0,300}posQty\)cafeteriaPos\.setQty/);
});

test('the Sell tab is drawn during a background refresh, so the basket shows what is charged',()=>{
 const app=read('app.js'),start=app.indexOf('const cafeteriaPos=lazyWorkspace');
 const setup=app.slice(start,app.indexOf('\n}));',start));
 assert.match(setup,/rerender:\(\)=>drawSell\(\)/);
 assert.doesNotMatch(setup,/autoRefreshRunning/);
 const source=app.match(/function drawSell\(\)\{[\s\S]*?\n\}/)[0];
 const run=Function('running','fail',`let autoRefreshRunning=running,seen=[];
  const state={tab:'cafeteria-finances'},api={getSession:()=>({access_token:'x'})},document={activeElement:null},focusPosField=()=>{};
  const render=()=>{seen.push(autoRefreshRunning);if(fail)throw Error('x');};
  ${source}
  try{drawSell();}catch{}
  return {seen,after:autoRefreshRunning};`);
 assert.deepEqual(run(true,false),{seen:[false],after:true});
 assert.deepEqual(run(true,true),{seen:[false],after:true});
 assert.deepEqual(run(false,false),{seen:[false],after:false});
});

test('full screen button: works on phones without browser full screen, and Esc restores the page',()=>{
 const app=read('app.js'),css=read('styles/consignment.css');
 const source=app.match(/let sellFullscreen=false;\nfunction setSellFullscreen\(on\)\{[\s\S]*?\n\}/)[0];
 const listener=app.match(/document\.addEventListener\('fullscreenchange',[^\n]*/)[0];
 const run=supported=>Function('supported',`const classes=new Set(),log=[];let onChange;
  const document={fullscreenElement:null,addEventListener:(_,f)=>{onChange=f;},exitFullscreen:()=>{log.push('exit');document.fullscreenElement=null;},
   documentElement:{classList:{toggle:(c,on)=>on?classes.add(c):classes.delete(c)}}};
  if(supported)document.documentElement.requestFullscreen=()=>{log.push('enter');document.fullscreenElement=document.documentElement;};
  const window={scrollTo(){}},drawSell=()=>true,schedulePosBasketFit=()=>{};
  ${source}
  ${listener}
  setSellFullscreen(true);const on=classes.has('po-sell-full');
  if(supported){document.fullscreenElement=null;onChange();}else setSellFullscreen(false);
  return {on,after:classes.has('po-sell-full'),sellFullscreen,log};`)(supported);
 assert.deepEqual(run(true),{on:true,after:false,sellFullscreen:false,log:['enter']});
 assert.deepEqual(run(false),{on:true,after:false,sellFullscreen:false,log:[]});
 // The page is only cleared while the Sell tab itself is showing.
 for(const rule of css.match(/^html\.po-sell-full (?:\.app-layout|\.workspace)[^\n]*/gm))assert.match(rule,/data-ledger-view="sell"\]:not\(\[hidden\]\)/);
});
test('the Sell tab offers full screen on the basket and on a saved invoice',async()=>{
 const h=await harness();
 assert.match(h.html(),/data-action="pos-fullscreen" aria-pressed="false">Full screen</);
 h.pos.scan('5280000000017');await h.press('F9');
 assert.match(h.html(),/data-action="pos-fullscreen"/);
});
