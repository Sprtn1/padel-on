import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos} from '../lib/cafeteria-pos.js';
import {prepareArabicDailySheet} from '../lib/arabic-daily-pdf.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261222110000_debt_whish_payment_goods_sold.sql');

test('a debt paid by Whish becomes a "Goods Sold" Whish deposit on the payment day',()=>{
 assert.match(sql,/values\(gen_random_uuid\(\),new\.entry_date,'deposit','Goods Sold',new\.amount_cents,new\.created_by,new\.id\)/);
 // Linked through the new column, so the existing "source_cafeteria_debt_entry_id is null" filters count it.
 assert.match(sql,/insert into public\.whish_ledger_entries\(id,entry_date,entry_type,name,amount_cents,created_by,goods_from_debt_entry_id\)/);
 assert.doesNotMatch(sql,/update public\.whish_ledger_entries set (name|source_cafeteria_debt_entry_id)/,'old rows are never renamed or relinked');
 assert.match(sql,/void_reason='Linked cafeteria payment voided or moved to cash'/);
 assert.match(sql,/old\.goods_from_debt_entry_id is not null/);
 assert.match(sql,/whish_debt_goods_active_unique/);
});

test('the Arabic PDF prints it as مبيع متفرقات in the Whish box',()=>{
 const day='2026-12-22';
 const sheet=prepareArabicDailySheet({date:day,rows:[],privateSessions:[],closingCash:null,whishOpening:0,
  whishRows:[{entry_date:day,entry_type:'deposit',name:'Goods Sold',amount_cents:380,goods_from_debt_entry_id:'d1'}]});
 assert.equal(sheet.whishIn.find(r=>r.name==='مبيع متفرقات')?.amount_cents,380);
});

test('sales card: headline is cash + Whish; debt and family sales are labelled',async()=>{
 const products=[{id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,barcodes:[]}];
 const rows=[
  {id:'a',invoice_no:1,created_at:'2026-12-22T08:00:00Z',payment:'cash',total_cents:300,cash_cents:300,whish_cents:0,debt_cents:0,family_cents:0,cafeteria_pos_sale_lines:[]},
  {id:'b',invoice_no:2,created_at:'2026-12-22T08:10:00Z',payment:'debt',total_cents:380,cash_cents:0,whish_cents:0,debt_cents:380,family_cents:0,cafeteria_pos_sale_lines:[]},
  {id:'c',invoice_no:3,created_at:'2026-12-22T08:20:00Z',payment:'family',total_cents:500,cash_cents:0,whish_cents:0,debt_cents:0,family_cents:500,cafeteria_pos_sale_lines:[]}];
 const pos=createCafeteriaPos({api:{rpc:async()=>({revision:1,lbp_rate:90000,lbp_round_to:5000,products}),listAll:async()=>rows},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,camera:()=>false,
  storage:{getItem:()=>null,setItem(){},removeItem(){}}});
 await pos.loadDay('2026-12-22');
 const html=pos.salesCard('2026-12-22');
 assert.match(html,/<strong title="Paid today: cash \+ Whish">\$3\.00<\/strong>/);
 assert.match(html,/Paid today \(cash \+ Whish\) \$3\.00/);
 assert.match(html,/On account · not in today's cash/);
 assert.match(html,/Written off as Family debt/);
});
