import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {incomeExpenseHTML,lineViewHTML,summarizeBreakdown} from '../lib/report-breakdown.js';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const row=(day_date,line,item,channel,amount_cents)=>({day_date,line,item,channel,amount_cents});
const data=summarizeBreakdown([
 row('2026-01-05','padel','court','cash',90000),row('2026-01-05','expense','coaches','cash',30000),
 row('2026-01-06','padel','court','cash',45000),row('2026-01-06','expense','coaches','cash',15000)
],'2026-01-01','2026-01-31');
const options={amount:c=>'$'+(c/100).toFixed(2),summaryCard:label=>'<article class="summary-card">'+label+'</article>',title:'January 2026'};

test('Reloading a page that loads its own data starts that load instead of leaving it locked or blank',()=>{
 const start=app.indexOf('function loadVisiblePageFeeds()'),body=app.slice(start,app.indexOf('\n}\n',start));
 assert.ok(start>0);
 for(const pattern of [
  /tab==='top-days'&&topDaysAccess\(\)\)\{topDays\.open\(\);void topDays\.load\(\);/,
  /tab==='court-heatmap'&&courtOccupancyAccess\(\)\)\{courtHeatmap\.open\(\);void courtHeatmap\.load\(\);/,
  /tab==='cafeteria-products'&&state\.staff\?\.role==='admin'\)void cafeteriaProducts\.load\(\);/,
  /void cafeteriaPos\.load\(\);/
 ])assert.match(body,pattern);
});

test('Income and expenses share a row, and daily bars keep one money scale',()=>{
 const html=incomeExpenseHTML({data},options);
 const pair=html.slice(html.indexOf('po-breakdown-pair'),html.indexOf('po-report-trend'));
 assert.match(pair,/Income by business/);assert.match(pair,/<h2>Expenses<\/h2>/);
 const [,first,second]=html.match(/--first:([\d.]+)fr;--second:([\d.]+)fr/).map(Number);
 const bars=[...html.slice(html.indexOf('po-report-trend-list')).matchAll(/--bar:([\d.]+)%/g)].map(m=>Number(m[1]));
 // Same day: income is three times the expenses, so its drawn bar must be too.
 assert.ok(Math.abs(bars[0]*first/(bars[1]*second)-3)<.02);
 assert.ok(bars.every(b=>b<=100));
 assert.match(lineViewHTML('padel',{data},options),/po-report-trend single/);
});
