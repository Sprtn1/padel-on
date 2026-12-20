import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {periodRange,yearFetchRange,dayTotals,topDays,topDaysDocument,createTopDaysReport,weekdayName,topDaysPageHTML} from '../lib/top-days-report.js';
import {reportCSV} from '../lib/report-export.js';
import {canAccessTab,PAGE_HASHES} from '../lib/hash-routing.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const row=(day_date,o={})=>({day_date,closing_cash_cents:null,cash_expense_cents:0,court_cash_cents:0,shop_cents:0,other_income_cents:0,
 club_a_cash_cents:0,coaching_cash_cents:0,whish_court_cents:0,whish_coaching_cents:0,whish_shop_cents:0,whish_other_cents:0,whish_club_a_cents:0,...o});

test('calendar periods: quarters are Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec; months clamp to their last day',()=>{
 assert.deepEqual([1,2,3,4].map(q=>{const r=periodRange('quarter',2026,q);return [r.start,r.end];}),
  [['2026-01-01','2026-03-31'],['2026-04-01','2026-06-30'],['2026-07-01','2026-09-30'],['2026-10-01','2026-12-31']]);
 assert.equal(periodRange('month',2028,2).end,'2028-02-29');
 assert.equal(periodRange('month',2026,2).end,'2026-02-28');
 assert.deepEqual(periodRange('year',2026),{start:'2026-01-01',end:'2026-12-31',label:'2026'});
 assert.throws(()=>periodRange('week',2026,1));
 assert.throws(()=>periodRange('quarter',2026,5));
});

test('a year is fetched once, never past today',()=>{
 assert.deepEqual(yearFetchRange(2026,'2026-12-20'),{start:'2026-01-01',end:'2026-12-20'});
 assert.deepEqual(yearFetchRange(2025,'2026-12-20'),{start:'2025-01-01',end:'2025-12-31'});
 assert.throws(()=>yearFetchRange(2027,'2026-12-20'));
});

test('counted day uses the daily sheet total generated, adds Whish and leaves Club A out',()=>{
 // closing 500 + expenses 127 = 627 generated; recorded cash 133+24+240 = 397 → goods sold 230.
 const d=dayTotals(row('2026-12-01',{closing_cash_cents:50000,cash_expense_cents:12700,court_cash_cents:13300,shop_cents:2400,
  club_a_cash_cents:24000,whish_court_cents:5000,whish_shop_cents:100,whish_club_a_cents:700}));
 assert.equal(d.goodsSold,23000);
 assert.equal(d.courts,18300);
 assert.equal(d.cafeteria,2400+100+23000);
 assert.equal(d.total,50000+12700-24000+5000+100);
 assert.equal(d.clubA,24700);
 assert.equal(d.weekday,'Tuesday');
 assert.equal(d.counted,true);
});

test('uncounted day uses recorded receipts only and is flagged',()=>{
 const d=dayTotals(row('2026-12-02',{court_cash_cents:1000,coaching_cash_cents:500,club_a_cash_cents:9999,whish_coaching_cents:200,other_income_cents:300,whish_other_cents:50}));
 assert.equal(d.counted,false);assert.equal(d.goodsSold,null);
 assert.equal(d.total,1000+500+200+300+50);
 assert.equal(d.coaching,700);assert.equal(d.other,350);
});

test('ranking: top 10 by total, ties by earlier date, limited to the period',()=>{
 const rows=[];for(let i=1;i<=15;i++)rows.push(row('2026-11-'+String(i).padStart(2,'0'),{court_cash_cents:i*100}));
 rows.push(row('2026-11-16',{court_cash_cents:1500}));
 rows.push(row('2026-12-01',{court_cash_cents:999999}));
 rows.push(row('2026-11-17',{club_a_cash_cents:500000}));
 const r=topDays(rows,'2026-11-01','2026-11-30');
 assert.equal(r.ranked.length,10);
 assert.deepEqual(r.ranked.slice(0,2).map(d=>d.date),['2026-11-15','2026-11-16']);
 assert.equal(r.ranked[0].rank,1);
 assert.ok(!r.ranked.some(d=>d.date==='2026-12-01'));
 assert.ok(!r.ranked.some(d=>d.date==='2026-11-17'),'a Club A only day is not a top day');
 assert.equal(r.clubAExcluded,500000);
 assert.equal(r.activeDays,16);
 assert.throws(()=>dayTotals(row('2026-11-01',{court_cash_cents:'1.5'})));
});

test('weekday follows the calendar date, not the browser zone',()=>{
 assert.equal(weekdayName('2026-12-20'),'Sunday');
});

test('exports carry the ranked rows and a filename-safe mode',()=>{
 const r=topDays([row('2026-12-01',{court_cash_cents:2500,closing_cash_cents:2500})],'2026-12-01','2026-12-31');
 const doc=topDaysDocument(r,{label:'December 2026',kind:'month',generated:'20 Dec 2026'});
 assert.equal(doc.mode,'top-10-days');
 assert.match(doc.title,/Top 10 days \| December 2026/);
 const csv=reportCSV(doc);
 assert.match(csv,/"Total \(USD\)","25","USD"/);
 assert.match(csv,/Club A \(PT Gym, Gymnastics, Classes\)/);
});

test('controller: one request per year, month and quarter switches reuse it, and wrong owners see nothing',async()=>{
 const calls=[];let user='u1';
 const api={rpc:async(name,args)=>{calls.push([name,args]);return [row('2026-12-03',{court_cash_cents:100}),row('2026-04-03',{court_cash_cents:200})];}};
 const c=createTopDaysReport({api,today:()=>'2026-12-20',canRead:()=>true,owner:()=>user,render:()=>{}});
 c.open();await c.load();
 assert.deepEqual(calls,[['report_daily_income',{p_start:'2026-01-01',p_end:'2026-12-20'}]]);
 assert.equal(c.snapshot().result.ranked[0].date,'2026-12-03');
 c.change('kind','quarter');assert.equal(c.snapshot().index,4);
 c.change('index','2');assert.equal(c.snapshot().result.ranked[0].date,'2026-04-03');
 c.change('kind','year');assert.equal(c.snapshot().result.ranked.length,2);
 await c.load();
 assert.equal(calls.length,1,'no extra requests inside the same year');
 await c.load(true);assert.equal(calls.length,2,'refresh is explicit');
 user='u2';assert.equal(c.snapshot(),null);
});

test('missing database function shows a clear message',async()=>{
 const api={rpc:async()=>{throw Error('Could not find the function public.report_daily_income');}};
 const c=createTopDaysReport({api,today:()=>'2026-12-20',canRead:()=>true,owner:()=>'u',render:()=>{}});
 c.open();await c.load();
 assert.match(c.snapshot().error,/not installed/);
});

test('page markup offers PDF, Excel and CSV only to staff allowed to export',()=>{
 const c=createTopDaysReport({api:{rpc:async()=>[row('2026-12-03',{court_cash_cents:100})]},today:()=>'2026-12-20',canRead:()=>true,owner:()=>'u',render:()=>{}});
 return (async()=>{c.open();await c.load();
  const helpers={heading:(a,b,c,d='')=>'<h1>'+b+'</h1>'+d,btn:(l,a)=>'<button data-action="'+a+'">'+l+'</button>',amount:c=>'$'+(c/100).toFixed(2),today:()=>'2026-12-20',summaryCard:(l,v)=>'<b>'+l+v+'</b>'};
  const yes=topDaysPageHTML(c.snapshot(),{...helpers,canExport:true}),no=topDaysPageHTML(c.snapshot(),{...helpers,canExport:false});
  for(const a of ['top-days-export-pdf','top-days-export-xlsx','top-days-export-csv'])assert.ok(yes.includes(a));
  assert.ok(!no.includes('top-days-export'));
  assert.match(yes,/Monthly[\s\S]*Quarterly[\s\S]*Yearly/);
  assert.doesNotMatch(yes,/Weekly/);
 })();
});

test('route, navigation and server-side permission are wired',()=>{
 assert.equal(PAGE_HASHES['top-days'],'top-days');
 assert.equal(canAccessTab('top-days','staff'),true);
 const app=read('app.js');
 assert.match(app,/tab!=='top-days'\|\|topDaysAccess\(\)/);
 assert.match(app,/function topDaysAccess\(\)\{return \['reports','cafeteria-finances','private-clients'\]/);
 const sql=read('supabase/migrations/20261220210000_report_top_days.sql');
 assert.match(sql,/security definer set search_path=''/);
 for(const p of ['reports_view','cafeteria-finances_view','private-clients_view'])assert.ok(sql.includes("staff_has_permission('"+p+"')"),p);
 assert.match(sql,/'pt_gym','gymnastics','classes','gym_membership'/);
 assert.match(sql,/source_cafeteria_debt_entry_id is null/);
 assert.match(sql,/revoke all on function public\.report_daily_income\(date,date\) from public,anon,authenticated/);
 assert.match(sql,/p_end-p_start>366/);
});
