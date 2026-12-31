import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {whishMovedToCash} from '../lib/whish-cash-transfer.js';
import {cafeReconciliation} from '../lib/cafeteria-finances.js';
import {prepareArabicDailySheet} from '../lib/arabic-daily-pdf.js';
import {summarizeCashPeriod} from '../lib/club-finance-insights.js';
import {summarizeBreakdown} from '../lib/report-breakdown.js';
import {dayTotals} from '../lib/top-days-report.js';
const D='2026-12-01';
const w=(entry_type,name,amount_cents,o={})=>({entry_date:D,entry_type,name,amount_cents,...o});
const TRANSFER='Transfer from Whish to Miscellaneous Cash Box';
const ledger=[{entry_date:D,category:'padel_courts',amount_cents:20000},{entry_date:D,category:'cafeteria_stock',amount_cents:3000}];

// Closing 450, expenses 30, courts 200. 120 left Whish, 20 of it was Goods Sold by Whish.
const whish=[w('deposit','Goods Sold',2000),w('withdrawal',TRANSFER,12000),
 w('withdrawal',TRANSFER,9900,{voided_at:'x'}),w('withdrawal',TRANSFER,7700,{entry_date:'2026-11-30'}),w('withdrawal','Supplier',500)];
const day=(t,g)=>summarizeBreakdown([['padel','court','cash',20000],['expense','cafeteria_stock','cash',3000],['cash_count','closing_cash','cash',45000],
 ...(g?[['cafeteria','goods_sold','whish',g]]:[]),...(t?[['transfer','whish_to_cash_box','whish',t]]:[])]
 .map(([line,item,channel,amount_cents])=>({day_date:D,line,item,channel,amount_cents})),D,D);

test('every page gives the same Goods Sold as the Arabic PDF when Whish money enters the cash box',()=>{
 assert.equal(whishMovedToCash(whish,D),10000);
 const expected=45000+3000-20000-10000;
 assert.equal(cafeReconciliation(ledger,45000,[],[],whishMovedToCash(whish,D)).goodsSold,expected);
 assert.equal(prepareArabicDailySheet({date:D,rows:ledger,whishRows:whish,whishOpening:0,closingCash:45000}).goodsSold,expected);
 const period=summarizeCashPeriod(D,D,ledger,[{day_date:D,closing_cash_cents:45000}],[],whish,[]);
 assert.equal(period.goodsSold,expected);assert.equal(period.generated,48000,'cash generated is unchanged');
 const s=day(12000,2000),cafe=s.line('cafeteria');
 assert.equal(s.days[0].goodsSold,expected);
 assert.deepEqual([cafe.cash,cafe.whish,cafe.total],[expected,0,expected]);
 assert.equal(s.income.total,20000+expected,'transferred money is not income twice');
 const top=dayTotals({day_date:D,closing_cash_cents:45000,cash_expense_cents:3000,court_cash_cents:20000,whish_shop_cents:2000,whish_to_cash_cents:12000});
 assert.equal(top.cafeteria,expected);assert.equal(top.total,20000+expected);
});

test('transfers smaller than Whish Goods Sold, no transfer, and no cash count',()=>{
 let cafe=day(500,2000).line('cafeteria');
 assert.deepEqual([cafe.cash,cafe.whish],[28000,1500]);
 cafe=day(0,2000).line('cafeteria');
 assert.deepEqual([cafe.cash,cafe.whish],[28000,2000]);
 assert.equal(whishMovedToCash([w('withdrawal',TRANSFER,500),w('deposit','Goods Sold',2000)],D),0);
 const open=summarizeBreakdown([{day_date:D,line:'cafeteria',item:'goods_sold',channel:'whish',amount_cents:2000},
  {day_date:D,line:'transfer',item:'whish_to_cash_box',channel:'whish',amount_cents:12000}],D,D);
 assert.equal(open.line('cafeteria').whish,2000,'Whish sales stay known when cash was not counted');
 assert.equal(open.days[0].goodsSold,null);
});

test('Top 10 days works before and after the database update, which keeps its access rules',()=>{
 assert.equal(dayTotals({day_date:D,closing_cash_cents:1000,court_cash_cents:400}).goodsSold,600);
 const sql=readFileSync(new URL('../supabase/migrations/20261231160000_top_days_whish_to_cash.sql',import.meta.url),'utf8');
 assert.match(sql,/whish_to_cash_cents bigint/);
 assert.match(sql,/staff_has_permission\('reports_view'\)/);
 assert.match(sql,/revoke all on function public\.report_daily_income\(date,date\) from public,anon,authenticated;/);
 assert.match(sql,/^begin;[\s\S]*commit;\s*$/m);
});
