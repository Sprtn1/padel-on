import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarizePrivateAnalytics,summarizeCurrentBundles,summarizeCafeteriaAnalytics,analyticsComparisonRows,relativeChange} from '../lib/report-analytics.js';
import {summarizeCashPeriod} from '../lib/club-finance-insights.js';
const day='2026-12-18',next='2026-12-19';
const session=(extra={})=>({id:'s',entry_type:'session',entry_date:day,coach_id:'a',client_id:'x',session_fee_cents:3000,paid_cents:1000,...extra});
test('private performance separates charges, session receipts, top-ups, credit returns and noncash expiry',()=>{
 const rows=[session({id:'1',bundle_size:6,bundle_id:'b'}),session({id:'2',entry_date:next,coach_id:'b',paid_cents:0,bundle_size:12,bundle_id:'b2'}),session({id:'3',client_id:'y',coach_id:'a',bundle_size:6}),session({id:'4',voided_at:'x'}),session({id:'5',entry_date:'2026-12-17'}),{entry_type:'deposit',entry_date:day,deposit_cents:15000},{entry_type:'balance_close',entry_date:next,session_fee_cents:500},{entry_type:'bundle_expire',entry_date:day,session_fee_cents:6000}];
 const t=summarizePrivateAnalytics(rows,[{id:'a',name:'Coach A',category:'A'},{id:'b',name:'Coach B',category:'B'}],day,next);
 assert.equal(t.sessions,3);assert.equal(t.clients,2);assert.equal(t.repeatClients,1);assert.equal(t.charges,9000);assert.equal(t.sessionPayments,2000);assert.equal(t.topups,15000);assert.equal(t.refunds,500);assert.equal(t.receipts,17000);
 assert.deepEqual(t.bundleCounts,{6:1,12:1,other:1});
 assert.deepEqual(t.coaches.map(c=>[c.name,c.sessions,c.clients,c.charges]),[['Coach A',2,2,6000],['Coach B',1,1,3000]]);
 assert.deepEqual(t.daily.map(d=>d.sessions),[2,1]);
});
test('private no-activity days and former or unknown coaches remain correctly represented',()=>{
 const t=summarizePrivateAnalytics([session({coach_id:'gone'})],[],day,next);
 assert.equal(t.coaches[0].name,'Unknown coach');assert.deepEqual(t.daily.map(d=>d.sessions),[1,0]);
 const blank=summarizePrivateAnalytics([],[],day,next);assert.equal(blank.sessions,0);assert.equal(blank.coaches.length,0);
});
test('current bundle snapshot follows actual freeze/expiry logic and excludes deleted clients',()=>{
 const rows=[session({client_id:'x',entry_date:'2026-11-01',bundle_id:'b',bundle_size:6}),session({client_id:'y',entry_date:'2026-09-01',bundle_id:'c',bundle_size:12}),session({client_id:'z',bundle_id:'d',bundle_size:6})];
 const clients=[{id:'x',bundle_freeze_history:[{bundle_id:'b',frozen_on:'2026-12-01'}]},{id:'y'},{id:'z',deleted_at:'x'}];
 assert.deepEqual(summarizeCurrentBundles(rows,clients,next),{active:0,expiring:0,grace:0,review:1,frozen:1});
});
test('cafeteria direct products are only non-voided cashbook entries; missing counts stay missing',()=>{
 const rows=[{entry_date:day,category:'grips',amount_cents:600,quantity:2},{entry_date:day,category:'balls',amount_cents:1000,quantity:1},{entry_date:next,category:'racket_rental',amount_cents:400,quantity:null},{entry_date:next,category:'cafeteria_stock',amount_cents:2000},{entry_date:day,category:'padel_courts',amount_cents:3200},{entry_date:day,category:'grips',amount_cents:900,quantity:3,voided_at:'x'}];
 const totals=summarizeCashPeriod(day,next,rows,[{day_date:day,closing_cash_cents:6000}],[],[],[]);
 const result=summarizeCafeteriaAnalytics(totals);
 assert.equal(result.recordedProducts,2000);assert.equal(result.stock,2000);assert.equal(result.countedDays,1);assert.equal(result.missingCashDays,1);assert.equal(result.goodsSold,1200);assert.equal(result.averageGoods,1200);
 assert.equal(result.products.find(p=>p.id==='racket_rental').missingQuantity,1);
 const noCounts=summarizeCafeteriaAnalytics(summarizeCashPeriod(day,next,rows,[],[],[],[]));assert.equal(noCounts.goodsSold,null);assert.equal(noCounts.averageGoods,null);
});
test('comparison never converts uncounted sales to zero or invents percentages for nonpositive baseline',()=>{
 assert.equal(relativeChange(120,100),20);assert.equal(relativeChange(50,100),-50);assert.equal(relativeChange(5,0),null);assert.equal(relativeChange(-20,-10),null);
 const p=summarizePrivateAnalytics([session()],[],day,next),q=summarizePrivateAnalytics([],[],day,next);
 const a={recordedProducts:100,stock:20,averageGoods:null},b={recordedProducts:50,stock:10,averageGoods:10};
 const rows=analyticsComparisonRows(p,q,a,b);assert.ok(rows.some(r=>r.key==='analytics-private-sessions'&&r.primary===1&&r.comparison===0));assert.ok(!rows.some(r=>r.key==='analytics-cafe-average'));
});
test('analytics sections share report data, preserve access and introduce no API or storage calls',()=>{
 const module=readFileSync(new URL('../lib/report-analytics.js',import.meta.url),'utf8');
 assert.doesNotMatch(module,/\b(?:fetch|rpc|listAll|localStorage|setInterval)\s*\(/);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/function privateAnalyticsForRange\(start,end\)\{\s*if\(!staffPermission\('private-clients_view'\)/);
 assert.match(app,/view==='analytics'\?reportAnalyticsHTML\(start,end,financial\)/);
 assert.match(app,/if\(!completeReportAccess\(\)\)return heading\(/);
 assert.match(app,/relative-changes/);
});
