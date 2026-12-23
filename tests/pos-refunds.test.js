import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos,refundableLines,refundAmount,goodsSoldBreakdown} from '../lib/cafeteria-pos.js';
import {prepareArabicDailySheet} from '../lib/arabic-daily-pdf.js';
import {summarizeDebtDay} from '../lib/cafeteria-debt-daily.js';
import {accountPaymentChannels} from '../lib/club-finance-insights.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
globalThis.FormData=class{constructor(form){this.map=new Map(Object.entries(form._fields||{}));}get(k){return this.map.has(k)?this.map.get(k):null;}};
const D='2026-12-22',TODAY='2026-12-23';
const sale=(over={})=>({id:'s1',entry_date:D,invoice_no:4,payment:'cash',price_list:'regular',total_cents:294,cash_cents:294,whish_cents:0,debt_cents:0,family_cents:0,
 total_lbp:350000,lbp_rate:90000,lbp_round_to:50000,created_at:D+'T10:00:00Z',voided_at:null,cafeteria_pos_sale_lines:[
 {line_no:1,product_name:'Water',quantity:3,unit_price_cents:88,amount_cents:264},{line_no:2,product_name:'Chips',quantity:1,unit_price_cents:30,amount_cents:30}],...over});
const refund=(over={})=>({id:'r1',sale_id:'s1',sale_date:D,invoice_no:4,entry_date:TODAY,method:'cash',total_cents:176,total_lbp:200000,reason:'not opened',created_at:TODAY+'T10:00:00Z',voided_at:null,
 cafeteria_pos_refund_lines:[{line_no:1,product_name:'Water',quantity:2,amount_cents:176}],...over});
function setup({sales=[sale()],refunds=[],canVoid=true,rpc}={}){
 const calls=[],toasts=[];let n=0;
 const pos=createCafeteriaPos({api:{rpc:async(name,a)=>{calls.push([name,a]);return rpc?rpc(name,a):{total_cents:a.p_expected_total_cents,total_lbp:200000};},
  listAll:async(t,q)=>{calls.push([t,q]);return t==='cafeteria_pos_sales'?sales:t==='cafeteria_pos_refunds'?refunds:[];}},
  toast:m=>toasts.push(m),rerender:()=>{},owner:()=>'u',canSell:()=>false,canView:()=>true,canDebt:()=>true,canVoid:()=>canVoid,camera:()=>false,today:()=>TODAY,
  storage:{getItem:()=>null,setItem(){}},uuid:()=>'ref-'+(++n)});
 const act=(name,data={},ctx={date:D,locked:true})=>pos.action({dataset:{posAction:name,...data}},ctx);
 const submit=(reason='not opened')=>pos.submitRefund({dataset:{posRefund:'s1'},_fields:{reason}},D);
 return {pos,calls,toasts,act,submit};
}

test('part of a sale can be refunded, once per item, at the price it was sold for',()=>{
 assert.deepEqual(refundableLines(sale(),[refund()]).map(l=>l.left),[1,1]);
 assert.deepEqual(refundableLines(sale(),[refund({voided_at:'x'})]).map(l=>l.left),[3,1]);
 assert.deepEqual([refundAmount(sale(),[],{1:2}).cents,refundAmount(sale(),[],{1:2}).lbp],[176,200000]);
 assert.equal(refundAmount(sale(),[refund()],{1:9}).cents,88); // never more than is left
 const rest=refundAmount(sale(),[refund()],{1:1,2:1});
 assert.deepEqual([rest.cents,rest.lbp],[118,150000]); // the last part is exactly what is left
 const club=sale({price_list:'club_a',total_cents:234,total_lbp:280000,cafeteria_pos_sale_lines:[{line_no:1,product_name:'Water',quantity:3,unit_price_cents:70},{line_no:2,product_name:'Chips',quantity:1,unit_price_cents:24}]});
 assert.equal(refundAmount(club,[],{1:1}).lbp,80000);
});

test('a sale from a closed day is refunded today with one request, and cannot be saved twice',async()=>{
 let lost=true;
 const h=setup({rpc:(name,a)=>{if(lost){lost=false;throw Error('Network error');}return {total_cents:a.p_expected_total_cents,total_lbp:200000};}});
 await h.pos.loadDay(D);
 await h.act('refund-open',{id:'s1'});
 await assert.rejects(()=>h.submit(),/Choose the items/);
 await h.act('refund-inc',{id:'1'});await h.act('refund-inc',{id:'1'});
 await assert.rejects(()=>h.submit('no'),/reason/);
 assert.match(h.pos.salesCard(D),/\$1\.76[\s\S]*200,000 L\.L\./);
 await assert.rejects(()=>h.submit(),/cannot be saved twice/);
 await h.submit();
 const sent=h.calls.filter(c=>c[0]==='cafeteria_pos_record_refund').map(c=>c[1]);
 assert.equal(sent.length,2);assert.deepEqual(sent[0],sent[1]);
 assert.deepEqual(sent[1],{p_refund_id:sent[0].p_refund_id,p_sale_id:'s1',p_entry_date:TODAY,p_lines:[{line_no:1,quantity:2}],p_method:'cash',p_expected_total_cents:176,p_reason:'not opened'});
 assert.match(h.toasts.at(-1),/Give back \$1\.76 or 200,000 L\.L\. in cash/);
});

test('the reason typed so far is kept while quantities change',async()=>{
 const h=setup();await h.pos.loadDay(D);await h.act('refund-open',{id:'s1'});
 await h.pos.action({dataset:{posAction:'refund-inc',id:'1'},closest:()=>({elements:{reason:{value:'wrong flavour'}}})},{date:D,locked:false});
 assert.match(h.pos.salesCard(D),/value="wrong flavour"/);
});

test('the sale day is offered only while it is open',async()=>{
 const h=setup();await h.pos.loadDay(D);
 await h.act('refund-open',{id:'s1'});
 assert.doesNotMatch(h.pos.salesCard(D),/Count it on/);
 await h.act('refund-open',{id:'s1'},{date:D,locked:false});
 assert.match(h.pos.salesCard(D),/Count it on/);
 await h.act('refund-day',{kind:'sale'});await h.act('refund-inc',{id:'1'});await h.submit();
 assert.equal(h.calls.find(c=>c[0]==='cafeteria_pos_record_refund')[1].p_entry_date,D);
});

test('debt sales go back to the account, Family sales are voided, and permission is required',async()=>{
 const debt=setup({sales:[sale({payment:'debt',cash_cents:0,debt_cents:294})]});
 await debt.pos.loadDay(D);await debt.act('refund-open',{id:'s1'});
 assert.match(debt.pos.salesCard(D),/taken off that account/);
 await debt.act('refund-method',{kind:'cash'});
 await debt.act('refund-all');await debt.submit();
 assert.equal(debt.calls.find(c=>c[0]==='cafeteria_pos_record_refund')[1].p_method,'account');
 const family=setup({sales:[sale({payment:'family',cash_cents:0,family_cents:294})]});
 await family.pos.loadDay(D);
 assert.doesNotMatch(family.pos.salesCard(D),/pos-refund-open/);assert.match(family.pos.salesCard(D),/pos-void-open/);
 const viewer=setup({canVoid:false,refunds:[refund()]});
 await viewer.pos.loadDay(D);
 assert.doesNotMatch(viewer.pos.salesCard(D),/pos-refund-open|pos-refund-undo-open/);
 await assert.rejects(()=>viewer.act('refund-open',{id:'s1'}),/permission/);
 await assert.rejects(()=>viewer.submit(),/permission/);
});

test('a refunded sale shows the refund with Undo, and cannot be voided on top of it',async()=>{
 const h=setup({refunds:[refund()]});await h.pos.loadDay(D);
 const html=h.pos.salesCard(D);
 assert.match(html,/Refunded on 2026-12-23: \$1\.76/);assert.match(html,/pos-refund-open/);
 assert.doesNotMatch(html,/pos-void-open/);
 assert.match(html,/Paid today \(cash \+ Whish\) \$2\.94/); // the refund belongs to the 23rd
 await h.act('refund-undo-open',{id:'r1'});
 await h.pos.submitUndoRefund({dataset:{posRefundUndo:'r1'},_fields:{reason:'mistake'}},D);
 assert.deepEqual(h.calls.find(c=>c[0]==='cafeteria_pos_void_refund')[1],{p_refund_id:'r1',p_reason:'mistake'});
});

test('the day the money is given back shows it and lowers scanned sales',async()=>{
 const today=sale({id:'s9',entry_date:TODAY,invoice_no:1});
 const h=setup({sales:[today],refunds:[refund(),refund({id:'r2',method:'whish',total_cents:30,cafeteria_pos_refund_lines:[]}),refund({id:'r3',voided_at:'x',total_cents:5000})]});
 await h.pos.loadDay(TODAY);
 const html=h.pos.salesCard(TODAY);
 assert.match(html,/Refund of sale #4 from 2026-12-22: \$1\.76/);
 assert.match(html,/Paid today \(cash \+ Whish\) \$0\.88/);
 assert.match(html,/Cash −\$1\.76 · Whish −\$0\.30/);
 assert.deepEqual(goodsSoldBreakdown(118,[today],[refund()]),{scanned:118,unscanned:0,short:0});
 assert.match(h.pos.goodsBreakdownHTML(TODAY,118),/\$1\.18<\/strong> \(after \$1\.76 cash refunds\)/);
 // Two reads per day opened: the sales, and the (usually empty) refunds.
 assert.equal(h.calls.length,2);
});

test('refunds are not counted as payments received or as an unnamed Whish expense',()=>{
 const rows=[{entry_type:'charge',amount_cents:500},{entry_type:'payment',amount_cents:100},{entry_type:'payment',amount_cents:88,source_pos_refund_id:'r'}];
 assert.deepEqual(summarizeDebtDay(rows),{count:3,charges:500,payments:100,refunds:88,net:312});
 const channels=accountPaymentChannels(D,D,[],rows.map(r=>({...r,entry_date:D})));
 assert.equal(channels.find(r=>r.name==='Cafeteria account payments').total,100);
 const sheet=prepareArabicDailySheet({date:D,rows:[],privateSessions:[],closingCash:null,whishOpening:0,
  whishRows:[{entry_date:D,entry_type:'withdrawal',name:'Goods Sold refund',amount_cents:88}]});
 assert.equal(sheet.whishOut.find(r=>r.name==='مرتجع مبيعات')?.amount_cents,88);
});

test('refund migration: permission, open refund day, saved prices, nothing deleted',()=>{
 const sql=read('supabase/migrations/20261223120000_cafeteria_pos_refunds.sql');
 assert.match(sql,/staff_has_permission\('cafeteria-finances_delete'\)/);
 assert.match(sql,/cafeteria_closed_pos_refunds_guard/);
 assert.doesNotMatch(sql,/grant (insert|update|delete)|delete from/i);
 assert.match(read('lib/api.js'),/"rpc\/cafeteria_pos_record_refund":\{cash:\["audit_logs"\]/);
});
