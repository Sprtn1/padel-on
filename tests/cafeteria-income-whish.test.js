import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAFE_CATEGORIES,cafeIncomeWhishEntry,cafeAcceptsWhish,cafeCategoryWhishTotal,cafeReconciliation} from '../lib/cafeteria-finances.js';

const cat=id=>CAFE_CATEGORIES.find(c=>c.id===id);

test('product sold by Whish becomes a Whish deposit named after the category',()=>{
 assert.deepEqual(cafeIncomeWhishEntry('balls',{quantity:'3',unit_price:'5'}),{entry_type:'deposit',name:'Balls',amount_cents:1500});
 assert.deepEqual(cafeIncomeWhishEntry('racket_rental',{quantity:'2'}),{entry_type:'deposit',name:'Racket Rental',amount_cents:400});
 assert.deepEqual(cafeIncomeWhishEntry('other_income',{amount:'7',name:'Locker'}),{entry_type:'deposit',name:'Locker',amount_cents:700});
});

test('expenses and courts cannot be recorded as Whish income here',()=>{
 assert.throws(()=>cafeIncomeWhishEntry('coaches',{amount:'10'}),/Only sales/);
 assert.throws(()=>cafeIncomeWhishEntry('padel_courts',{amount:'10'}),/Only sales/);
 assert.equal(cafeAcceptsWhish(cat('padel_courts')),false);
 assert.equal(cafeAcceptsWhish(cat('cafeteria_stock')),false);
 assert.equal(cafeAcceptsWhish(cat('grips')),true);
 for(const id of ['pt_gym','gymnastics','classes']){
  assert.equal(cafeAcceptsWhish(cat(id)),false,id);
  assert.throws(()=>cafeIncomeWhishEntry(id,{amount:'10'}),/Only sales/);
 }
});

test('Whish product sales do not lower Goods Sold at the cash count',()=>{
 // $20 closing cash, $5 cash balls. A $10 Whish ball sale is not in the cash ledger.
 const cashOnly=cafeReconciliation([{category:'balls',amount_cents:500}],2000);
 assert.equal(cashOnly.goodsSold,1500);
 // Before the fix staff had to enter the Whish sale as cash, which cut Goods Sold.
 const wrong=cafeReconciliation([{category:'balls',amount_cents:500},{category:'balls',amount_cents:1000}],2000);
 assert.equal(wrong.goodsSold,500);
});

test('category card shows the day Whish total matched by name',()=>{
 const rows=[
  {entry_type:'deposit',entry_date:'2026-12-21',name:'Balls',amount_cents:1500},
  {entry_type:'deposit',entry_date:'2026-12-21',name:' balls ',amount_cents:500},
  {entry_type:'deposit',entry_date:'2026-12-21',name:'Balls',amount_cents:900,voided_at:'x'},
  {entry_type:'deposit',entry_date:'2026-12-20',name:'Balls',amount_cents:700},
  {entry_type:'deposit',entry_date:'2026-12-21',name:'Grips',amount_cents:300}
 ];
 assert.equal(cafeCategoryWhishTotal(rows,cat('balls'),'2026-12-21'),2000);
 assert.equal(cafeCategoryWhishTotal(rows,cat('other_income'),'2026-12-21'),0);
});

test('entry form offers Cash or Whish and routes Whish to the wallet RPC',()=>{
 const src=readFileSync(new URL('../lib/cafeteria-finances.js',import.meta.url),'utf8');
 assert.match(src,/name="paid_by" value="whish"/);
 assert.match(src,/paidByWhish\?cafeIncomeWhishEntry\(form\.dataset\.category,data\)/);
 assert.match(src,/whish_record_entry/);
});

test('Whish sales show the same Arabic names as the cash rows in the PDF',async()=>{
 const {prepareArabicDailySheet}=await import('../lib/arabic-daily-pdf.js');
 const day='2026-12-21';
 const names=['Balls','Grips','Racket Rental','Clothes','Racket Sold','Shoes','Summer Camp','Padel Academy'];
 const sheet=prepareArabicDailySheet({date:day,rows:[],privatePayments:[],privateSessions:[],closingCash:0,courtMovements:[],
  whishRows:names.map((name,i)=>({entry_date:day,entry_type:'deposit',name:cafeIncomeWhishEntry(CAFE_CATEGORIES.find(c=>c.label===name).id,
   CAFE_CATEGORIES.find(c=>c.label===name).kind==='goods'?{quantity:'1',unit_price:String(i+1)}:CAFE_CATEGORIES.find(c=>c.label===name).kind==='rental'?{quantity:'1'}:{amount:String(i+1)}).name,amount_cents:100*(i+1)})),whishOpening:0});
 const shown=[...sheet.whishIn.map(r=>r.name),...sheet.whishDetails.map(r=>r.name)];
 for(const arabic of ['طابات','جربات','إيجار راكات','ملابس','بيع راكات','أحذية','دورة الصيف','اكاديمية بادل'])assert.ok(shown.includes(arabic),arabic);
 assert.ok(!shown.some(n=>/[A-Za-z]/.test(n)),shown.join(','));
});
