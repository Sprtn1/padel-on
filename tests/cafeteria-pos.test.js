import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clampQty,basketAdd,basketSetQty,basketLines,basketTotal,basketCount,changeDue,splitParts,saleRequest,createCafeteriaPos,unitPrice} from '../lib/cafeteria-pos.js';
import {workspaceOptions} from '../lib/operational-layout.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
globalThis.FormData=class{constructor(form){this.map=new Map(Object.entries(form._fields||{}));}get(k){return this.map.has(k)?this.map.get(k):null;}entries(){return this.map.entries();}[Symbol.iterator](){return this.map.entries();}};
const sql=read('supabase/migrations/20261221170000_cafeteria_pos_sales.sql');
const products=[
 {id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,barcodes:[]},
 {id:'k',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:false,archived:false,barcodes:['8000500037560']},
 {id:'x',name:'Old chips',category:'Snacks',price_cents:50,quick_tap:false,archived:true,barcodes:['111222333']}
];
const catalog={revision:3,lbp_rate:90000,lbp_round_to:5000,products};

test('basket quantities: add, rescan, type a number, zero removes',()=>{
 let b=basketAdd([],'k');b=basketAdd(b,'w');b=basketAdd(b,'k');
 assert.deepEqual(b,[{id:'k',qty:2},{id:'w',qty:1}]);
 b=basketSetQty(b,'w','10');assert.equal(b[1].qty,10);
 b=basketSetQty(b,'w',0);assert.deepEqual(b,[{id:'k',qty:2}]);
 assert.equal(clampQty('5000'),999);assert.equal(clampQty('-3'),0);assert.equal(clampQty('2.7'),2);
 const lines=basketLines(basketAdd(b,'w',3),products);
 assert.equal(basketTotal(lines),650);assert.equal(basketCount(basketAdd(b,'w',3)),5);
});

test('change is shown in dollars and lira, and short payments are flagged',()=>{
 assert.deepEqual(changeDue(1475,'20','',90000,5000),{short:false,usdCents:525,lbp:475000});
 assert.deepEqual(changeDue(350,'','500000',90000,5000),{short:false,lbp:185000,usdCents:206}); // 500,000 − 315,000
 assert.deepEqual(changeDue(350,'2','135000',90000,5000),{short:false,lbp:0,usdCents:0});      // $2 + 135,000 = 315,000
 assert.equal(changeDue(350,'3','',90000,5000).short,true);
 assert.equal(changeDue(350,'','',90000,5000),null);
 assert.ok(changeDue(350,'abc','',90000,5000).error);
});

test('split payments need a Whish part below the total',()=>{
 assert.deepEqual(splitParts(300,'1'),{whish:100,cash:200,cashLbp:0,need:'cash'});
 assert.match(splitParts(300,'3').error,/less than the total/);
 assert.match(splitParts(300,'').error,/cash given or the Whish/);
});

test('the sale request carries quantities, the shown total and payment details only',()=>{
 const lines=basketLines([{id:'k',qty:2}],products);
 const req=saleRequest({saleId:'s1',date:'2026-12-21',lines,total:350,payment:'split',whishText:'1.50',debtPersonId:'p'});
 assert.deepEqual(req,{p_sale_id:'s1',p_entry_date:'2026-12-21',p_lines:[{product_id:'k',quantity:2}],p_expected_total_cents:350,p_payment:'split',p_whish_cents:150,p_debt_person_id:null,p_price_list:'regular'});
 assert.throws(()=>saleRequest({saleId:'s',date:'d',lines:[],total:0,payment:'cash'}),/at least one item/);
 assert.throws(()=>saleRequest({saleId:'s',date:'d',lines,total:350,payment:''}),/how the customer/);
 assert.throws(()=>saleRequest({saleId:'s',date:'d',lines,total:350,payment:'debt'}),/account/);
 assert.throws(()=>saleRequest({saleId:'s',date:'d',lines:basketLines([{id:'x',qty:1}],products),total:50,payment:'cash'}),/no longer for sale/);
 assert.equal(saleRequest({saleId:'s',date:'d',lines,total:350,payment:'family'}).p_payment,'family');
});

function memoryStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),m};}
function harness({canSell=true,canDebt=true,rpc,storage=memoryStorage()}={}){
 const calls=[],toasts=[];let n=0;
 const api={rpc:async(name,args)=>{calls.push([name,args]);return rpc?rpc(name,args):catalog;},listAll:async(t)=>{if(['cafeteria_pos_open_tabs','cafeteria_pos_refunds'].includes(t))return [];calls.push(['list',t]);return [{id:'p1',name:'Example account'}];}};
 const pos=createCafeteriaPos({api,toast:m=>toasts.push(m),rerender:()=>{},owner:()=>'u1',canSell:()=>canSell,canDebt:()=>canDebt,storage,uuid:()=>'sale-'+(++n)});
 return {pos,calls,toasts,storage};
}

test('the product list is kept on the device and only re-checked by revision',async()=>{
 const storage=memoryStorage();
 const first=harness({storage});
 await first.pos.load();
 assert.deepEqual(first.calls[0],['cafeteria_pos_catalog',{p_known_revision:null,p_include_archived:false}]);
 // A new session on the same device sends the saved revision and gets a tiny answer.
 const second=harness({storage,rpc:(name,args)=>args.p_known_revision===3?{revision:3,unchanged:true}:catalog});
 await second.pos.load();
 assert.deepEqual(second.calls[0][1],{p_known_revision:3,p_include_archived:false});
 assert.equal(second.pos.getState().catalog.products.length,3);
 await second.pos.load(); // checked less than a minute ago: no request
 assert.equal(second.calls.length,1);
});

test('scanning adds by barcode, a name with one match adds it, unknown codes explain what to do',async()=>{
 const h=harness();await h.pos.load();
 h.pos.scan('8000500037560');h.pos.scan('8000500037560');
 h.pos.scan('water');
 assert.deepEqual(h.pos.getState().basket,[{id:'k',qty:2},{id:'w',qty:1}]);
 assert.throws(()=>h.pos.scan('111222333'),/Unknown barcode 111222333/); // archived product
 assert.throws(()=>h.pos.scan('9999999999'),/Cafeteria Products/);
});

test('a finished sale is one RPC, then the receipt shows the invoice and Next customer clears it',async()=>{
 const h=harness({rpc:(name,args)=>name==='cafeteria_pos_catalog'?catalog:{sale_id:args.p_sale_id,invoice_no:7,total_cents:args.p_expected_total_cents,total_lbp:315000,revision:3}});
 await h.pos.load();
 h.pos.scan('8000500037560');h.pos.setQty('k',2);
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}});
 h.pos.setField('received-usd','5');
 await h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-21',locked:false});
 const sale=h.calls.filter(c=>c[0]==='cafeteria_pos_record_sale');
 assert.equal(sale.length,1);
 assert.equal(sale[0][1].p_expected_total_cents,350);
 const html=h.pos.page({date:'2026-12-21',locked:false,today:'2026-12-21'});
 assert.match(html,/Invoice #7 saved/);assert.match(html,/315,000 L\.L\./);assert.match(html,/Change to give: <strong>\$1\.50/);
 assert.deepEqual(h.pos.getState().basket,[]);
 await h.pos.action({dataset:{posAction:'next'}});
 assert.match(h.pos.page({date:'2026-12-21',locked:false,today:'2026-12-21'}),/Scan an item or tap a button/);
 assert.notEqual(h.pos.getState().saleId,sale[0][1].p_sale_id); // the next customer gets a new sale reference
});

test('a lost answer keeps the same sale reference so pressing again cannot double-record',async()=>{
 let attempts=0;
 const h=harness({rpc:(name,args)=>{if(name==='cafeteria_pos_catalog')return catalog;attempts++;if(attempts===1)throw Object.assign(Error('Network error'),{status:0});return {invoice_no:1,total_cents:100,total_lbp:90000,revision:3};}});
 await h.pos.load();h.pos.scan('water');
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}});
 await assert.rejects(()=>h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-21',locked:false}),/cannot be saved twice/);
 await h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-21',locked:false});
 const ids=h.calls.filter(c=>c[0]==='cafeteria_pos_record_sale').map(c=>c[1].p_sale_id);
 assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);
});

test('a price change on the server refreshes the list and keeps the basket',async()=>{
 let rev=3;
 const h=harness({rpc:(name,args)=>{
  if(name==='cafeteria_pos_catalog')return {...catalog,revision:rev,products:products.map(p=>p.id==='w'?{...p,price_cents:rev===4?125:100}:p)};
  rev=4;throw Object.assign(Error('PRICES_CHANGED: a price changed. Check the new total before taking payment'),{status:400});}});
 await h.pos.load();h.pos.scan('water');
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}});
 await assert.rejects(()=>h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-21',locked:false}),/^Error: a price changed/);
 assert.deepEqual(h.pos.getState().basket,[{id:'w',qty:1}]);
 assert.match(h.pos.page({date:'2026-12-21',locked:false,today:'2026-12-21'}),/\$1\.25/);
});

test('closed days, missing permissions and debt permission are respected',async()=>{
 const h=harness();await h.pos.load();h.pos.scan('water');
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}});
 await assert.rejects(()=>h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-20',locked:true}),/closed/);
 assert.match(h.pos.page({date:'2026-12-20',locked:true,today:'2026-12-21'}),/This day is closed[\s\S]*not today/);
 const noDebt=harness({canDebt:false});await noDebt.pos.load();noDebt.pos.scan('water');
 assert.doesNotMatch(noDebt.pos.page({date:'d',locked:false,today:'d'}),/data-kind="debt"/);
 await assert.rejects(()=>noDebt.pos.action({dataset:{posAction:'pay',kind:'debt'}}),/permission/);
 const none=harness({canSell:false});await none.pos.load();
 assert.equal(none.calls.length,0);
 assert.match(none.pos.page({date:'d',locked:false,today:'d'}),/cannot record sales/);
});

test('debt sales load the account list once, only when Debt is chosen',async()=>{
 const h=harness();await h.pos.load();h.pos.scan('water');
 assert.equal(h.calls.filter(c=>c[0]==='list').length,0);
 await h.pos.action({dataset:{posAction:'pay',kind:'debt'}});
 await new Promise(r=>setTimeout(r,0));
 assert.deepEqual(h.calls.filter(c=>c[0]==='list'),[['list','cafeteria_debt_people']]);
 assert.match(h.pos.page({date:'d',locked:false,today:'d'}),/Example account/);
});

test('Sell is the first Cafeteria Finances tab only for staff who can record sales',()=>{
 assert.deepEqual(workspaceOptions('cafeteria-finances',{sell:true}).map(([id])=>id),['sell','summary','reservations','transactions','whish']);
 assert.deepEqual(workspaceOptions('cafeteria-finances').map(([id])=>id),['summary','reservations','transactions','whish']);
});

test('sale migration: server prices, permissions, closed days, linked Whish/debt/family records',()=>{
 assert.match(sql,/staff_has_permission\('cafeteria-finances_add'\)/);
 assert.match(sql,/PRICES_CHANGED/);
 assert.match(sql,/p\.archived_at is null/);
 assert.match(sql,/execute function public\.cafeteria_guard_closed_day\(\)/);
 assert.match(sql,/'deposit','Goods Sold'/);
 assert.match(sql,/cafeteria_record_entry_with_channel\(gen_random_uuid\(\),p_debt_person_id,'charge'/);
 assert.match(sql,/cafeteria_finance_record_entry\(gen_random_uuid\(\),p_entry_date,'family_debt'/);
 assert.doesNotMatch(sql,/notify_staff_data_change/); // no realtime signal per sale
 assert.doesNotMatch(sql,/grant (insert|update|delete)/i);
});

import {goodsSoldBreakdown} from '../lib/cafeteria-pos.js';
const sale=(over={})=>({id:'s',invoice_no:1,payment:'cash',total_cents:500,cash_cents:500,whish_cents:0,debt_cents:0,family_cents:0,voided_at:null,cafeteria_pos_sale_lines:[{line_no:1,product_name:'Water',quantity:5,unit_price_cents:100,amount_cents:500}],created_at:'2026-12-21T10:00:00Z',...over});

test('Goods Sold splits into scanned cash and extra cash; missing cash is shown as short',()=>{
 const sales=[sale(),sale({id:'t',payment:'split',cash_cents:200,whish_cents:100,total_cents:300}),sale({id:'v',voided_at:'x',cash_cents:900,total_cents:900})];
 assert.deepEqual(goodsSoldBreakdown(1000,sales),{scanned:700,unscanned:300,short:0});
 assert.deepEqual(goodsSoldBreakdown(600,sales),{scanned:700,unscanned:0,short:100});
 assert.equal(goodsSoldBreakdown(null,sales),null);
});

test('the day sales list is one read, updated locally after this device sells',async()=>{
 const h=harness({rpc:(name,args)=>name==='cafeteria_pos_catalog'?catalog:{sale_id:args.p_sale_id,invoice_no:2,total_cents:args.p_expected_total_cents,total_lbp:90000,revision:3}});
 h.calls.length=0;
 const api=h.pos;
 await api.load();
 await api.loadDay('2026-12-21');
 const reads=()=>h.calls.filter(c=>c[0]==='list');
 assert.equal(reads().length,1);
 api.salesCard('2026-12-21');api.goodsBreakdownHTML('2026-12-21',1000); // no extra reads for the same day
 assert.equal(reads().length,1);
 api.scan('water');
 await api.action({dataset:{posAction:'pay',kind:'cash'}});
 await api.action({dataset:{posAction:'complete'}},{date:'2026-12-21',locked:false});
 assert.equal(reads().length,1);
 assert.match(api.salesCard('2026-12-21'),/#2[\s\S]*1× Water/);
});

test('voiding needs a reason and permission and re-reads the day',async()=>{
 const rows=[sale({id:'s1',invoice_no:4})];
 const calls=[];
 const pos=createCafeteriaPos({api:{rpc:async(n,a)=>{calls.push([n,a]);return n==='cafeteria_pos_catalog'?catalog:{};},listAll:async t=>{if(['cafeteria_pos_open_tabs','cafeteria_pos_refunds'].includes(t))return [];calls.push(['list']);return rows;}},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,canVoid:()=>true,storage:memoryStorage()});
 await pos.loadDay('2026-12-21');
 assert.match(pos.salesCard('2026-12-21'),/data-action="pos-void-open"/);
 await pos.action({dataset:{posAction:'void-open',id:'s1'}});
 const form=r=>({dataset:{posVoid:'s1'},_fields:{reason:r}});
 await assert.rejects(()=>pos.submitVoid(form('no'),'2026-12-21'),/reason/);
 await pos.submitVoid(form('Customer returned it'),'2026-12-21');
 assert.deepEqual(calls.find(c=>c[0]==='cafeteria_pos_void_sale')[1],{p_sale_id:'s1',p_reason:'Customer returned it'});
 assert.equal(calls.filter(c=>c[0]==='list').length,2);
 const viewer=createCafeteriaPos({api:{rpc:async()=>catalog,listAll:async()=>rows},toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>false,canView:()=>true,canDebt:()=>false,storage:memoryStorage()});
 await viewer.loadDay('2026-12-21');
 assert.doesNotMatch(viewer.salesCard('2026-12-21'),/pos-void-open/);
 await assert.rejects(()=>viewer.submitVoid(form('Customer returned it'),'2026-12-21'),/permission/);
});

test('void migration marks the sale and its linked records void, never deletes',()=>{
 const body=sql.slice(sql.indexOf('create function public.cafeteria_pos_void_sale'));
 assert.match(body,/staff_has_permission\('cafeteria-finances_delete'\)/);
 for(const t of ['whish_ledger_entries','cafeteria_debt_entries','cafeteria_finance_entries'])assert.match(body,new RegExp('update public\\.'+t+' set voided_at'));
 assert.doesNotMatch(body,/delete from/i);
});

test('staff can go back and forward through the day’s sales without losing the basket',async()=>{
 const rows=[sale({id:'s1',invoice_no:1}),sale({id:'s2',invoice_no:2}),sale({id:'s3',invoice_no:3,voided_at:'2026-12-21T10:00:00Z',void_reason:'returned'})];
 const calls=[];
 const pos=createCafeteriaPos({api:{rpc:async(n,a)=>{calls.push([n,a]);return n==='cafeteria_pos_catalog'?catalog:{};},listAll:async t=>{if(['cafeteria_pos_open_tabs','cafeteria_pos_refunds'].includes(t))return [];calls.push(['list']);return rows;}},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,canVoid:()=>true,storage:memoryStorage()});
 await pos.load();
 const d='2026-12-21',ctx={date:d,locked:false},page=()=>pos.page({date:d,locked:false,today:d});
 pos.scan('water');pos.scan('water');
 assert.equal(calls.filter(c=>c[0]==='list').length,0,'opening Sell does not read sales');
 assert.match(page(),/Previous sale/);
 await pos.action({dataset:{posAction:'prev-sale'}},ctx);
 assert.match(page(),/Invoice #3 · Voided[\s\S]*3 of 3[\s\S]*Voided: returned/);
 assert.match(page(),/Back to basket \(2\)/);
 await pos.action({dataset:{posAction:'prev-sale'}},ctx);
 await pos.action({dataset:{posAction:'prev-sale'}},ctx);
 assert.match(page(),/Invoice #1[\s\S]*1 of 3/);
 assert.match(page(),/data-action="pos-prev-sale" disabled/);
 await assert.rejects(pos.action({dataset:{posAction:'prev-sale'}},ctx),/first sale/);
 await pos.action({dataset:{posAction:'next-sale'}},ctx);
 assert.match(page(),/Invoice #2[\s\S]*data-action="pos-void-open"/);
 await pos.action({dataset:{posAction:'next-sale'}},ctx);
 await pos.action({dataset:{posAction:'next-sale'}},ctx); // past the last sale: back to the basket
 assert.match(page(),/Basket[\s\S]*2 items/);
 assert.equal(calls.filter(c=>c[0]==='list').length,1,'stepping reads the day once');
 await pos.action({dataset:{posAction:'prev-sale'}},ctx);
 await pos.action({dataset:{posAction:'new-sale'}},ctx);
 assert.equal(pos.getState().viewId,null);
 assert.equal(pos.getState().basket[0].qty,2);
});

test('price options: Club A and Pro Swim pay the set %, staff pay the cost, and the server gets the option',async()=>{
 const p={id:'w',name:'Water',category:'Drinks',price_cents:100,cost_cents:60,archived:false};
 assert.equal(unitPrice(p,'regular',80),100);
 assert.equal(unitPrice(p,'club_a',80),80);
 assert.equal(unitPrice(p,'pro_swim',80),80);
 assert.equal(unitPrice({...p,price_cents:175},'club_a',80),140);
 assert.equal(unitPrice(p,'staff'),60);
 assert.equal(unitPrice({...p,cost_cents:null},'staff'),null);
 const ls=basketLines([{id:'w',qty:3}],[{...p,cost_cents:null}],'staff');
 assert.equal(ls[0].noCost,true);
 assert.throws(()=>saleRequest({saleId:'s',date:'2026-12-21',lines:ls,total:0,payment:'cash',priceList:'staff'}),/No cost price for Water/);
 const h=harness({rpc:(name,args)=>name==='cafeteria_pos_catalog'?{...catalog,member_pct:80,products:catalog.products.map(x=>x.id==='w'?{...x,cost_cents:60}:x)}:{sale_id:args.p_sale_id,invoice_no:1,total_cents:args.p_expected_total_cents,total_lbp:0,revision:catalog.revision}});
 await h.pos.load();
 h.pos.scan('water');h.pos.scan('water');
 await h.pos.action({dataset:{posAction:'price',kind:'club_a'}});
 assert.match(h.pos.page({date:'2026-12-21',locked:false,today:'2026-12-21'}),/Total to take · Club A \(80%\)[\s\S]*\$1\.60/);
 await h.pos.action({dataset:{posAction:'price',kind:'staff'}});
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}});
 await h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-21',locked:false});
 const call=h.calls.filter(c=>c[0]==='cafeteria_pos_record_sale').pop()[1];
 assert.equal(call.p_price_list,'staff');assert.equal(call.p_expected_total_cents,120);
 assert.match(h.pos.page({date:'2026-12-21',locked:false,today:'2026-12-21'}),/Staff \(cost price\)/);
 await h.pos.action({dataset:{posAction:'next'}});
 assert.equal(h.pos.getState().priceList,'regular','next customer starts at the regular price');
});

test('price options migration: 50,000 rounding, cost, % setting, price kept on each sale line',()=>{
 const m=read('supabase/migrations/20261221200000_cafeteria_pos_price_options.sql');
 assert.match(m,/lbp_round_to in \(1,1000,5000,10000,50000\)/);
 assert.match(m,/add column cost_cents/);
 assert.match(m,/member_pct integer not null default 80/);
 assert.match(m,/when 'staff' then p_cost/);
 assert.match(m,/no cost price for/);
 assert.match(m,/v_line\.unit,v_line\.quantity,v_line\.unit\*v_line\.quantity/);
 assert.match(m,/catalog_revision=catalog_revision\+1/);
});
