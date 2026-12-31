import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarizeBreakdown,createReportBreakdown,incomeExpenseHTML,lineViewHTML} from '../lib/report-breakdown.js';
import {workspaceOptions} from '../lib/operational-layout.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const r=(day_date,line,item,channel,amount_cents)=>({day_date,line,item,channel,amount_cents});
const amount=c=>'$'+(c/100).toFixed(2);
const summaryCard=(label,num,sub)=>`<card>${label}|${num}|${sub}</card>`;
const D1='2026-12-01',D2='2026-12-02';
const rows=[
 r(D1,'padel','court','cash',27000),r(D1,'padel','court','whish',5000),
 r(D1,'padel','private','cash',10000),r(D1,'padel','private','whish',4000),
 r(D1,'club_a','pt_gym','cash',18000),r(D1,'club_a','classes','cash',2000),
 r(D1,'cafeteria','balls','cash',3000),r(D1,'cafeteria','goods_sold','whish',700),
 r(D1,'basketball','court','cash',800),
 r(D1,'expense','coaches','cash',6000),r(D1,'expense','whish_payment','whish',1500),
 r(D1,'transfer','whish_to_cash_box','whish',2000),
 // Cash count: closing 600 + cash expenses 60 − cash income (270+100+180+20+30+8 = 608) = 52,
 // less the 13 of the 20 moved from Whish that was not Whish Goods Sold (7) = 39 Goods Sold.
 r(D1,'cash_count','closing_cash','cash',60000),
 // Day 2 has no cash count: Goods Sold unknown, not zero.
 r(D2,'padel','court','cash',1000),r(D2,'expense','private_credit_returned','cash',500),
 r('2026-11-30','padel','court','cash',999999)
];

test('income vs expenses: Cash and Whish by business, Goods Sold from the cash count, transfers not expenses',()=>{
 const s=summarizeBreakdown(rows,D1,D2);
 const padel=s.line('padel');
 assert.deepEqual([padel.cash,padel.whish,padel.total],[38000,9000,47000]);
 assert.deepEqual(padel.items.map(i=>[i.id,i.total]),[['court',33000],['private',14000]]);
 assert.equal(s.line('club_a').total,20000);
 const cafe=s.line('cafeteria');
 assert.deepEqual(cafe.items.map(i=>[i.id,i.cash,i.whish]),[['goods_sold',3900,0],['balls',3000,0]]);
 assert.equal(s.line('basketball').total,800);
 assert.equal(s.expenses.total,6000+1500+500);
 assert.equal(s.transfers,2000);
 assert.ok(!s.expenseItems.some(i=>i.id==='whish_to_cash_box'));
 // Income total = all lines; counted day Cash income equals closing cash + Cash expenses,
 // without the 13 that only moved from Whish.
 const d1=s.days.find(d=>d.date===D1);
 assert.equal(d1.income.cash,60000+6000-1300);
 assert.equal(s.income.total,47000+20000+(3900+3000)+800+0);
 assert.equal(s.net,s.income.total-s.expenses.total);
 assert.equal(s.countedDays,1);assert.equal(s.missingCountDays,1);
 assert.equal(s.days.find(d=>d.date===D2).goodsSold,null);
 assert.ok(!s.days.some(d=>d.date==='2026-11-30'),'rows outside the period are ignored');
 assert.throws(()=>summarizeBreakdown([r(D1,'padel','court','cash','1.5')],D1,D2));
 assert.throws(()=>summarizeBreakdown(null,D1,D2));
});

test('negative Goods Sold is kept and flagged as a cash difference',()=>{
 const s=summarizeBreakdown([r(D1,'padel','court','cash',5000),r(D1,'cash_count','closing_cash','cash',4000)],D1,D1);
 assert.equal(s.days[0].goodsSold,-1000);assert.equal(s.negativeGoodsDays,1);
 assert.match(incomeExpenseHTML({data:s},{amount,summaryCard,title:'1 Dec'}),/negative Goods Sold/);
});

test('pages: overview shows net, businesses and expenses; Padel and Club A stand alone',()=>{
 const data=summarizeBreakdown(rows,D1,D2);
 const html=incomeExpenseHTML({data},{amount,summaryCard,title:'Dec'});
 assert.match(html,/Total income\|\$/);assert.match(html,/Net \(income − expenses\)/);
 assert.match(html,/Padel courts/);assert.match(html,/Club A/);assert.match(html,/Cafeteria &amp; shop/);
 assert.match(html,/Paid from Whish/);assert.match(html,/\$20\.00 was moved from Whish to the cash box/);
 assert.match(html,/no closing cash count/);
 const padel=lineViewHTML('padel',{data},{amount,summaryCard,title:'Dec'});
 assert.match(padel,/Padel courts\|\$470\.00/);assert.match(padel,/Private client payments/);assert.doesNotMatch(padel,/PT Gym/);
 const clubA=lineViewHTML('club-a',{data},{amount,summaryCard,title:'Dec'});
 assert.match(clubA,/Club A\|\$200\.00\|PT Gym, Gymnastics and Classes/);assert.doesNotMatch(clubA,/Court bookings/);
 assert.match(lineViewHTML('padel',{loading:true,data:null},{amount,summaryCard,title:''}),/Loading/);
 assert.match(incomeExpenseHTML({error:'<x>',data:null},{amount,summaryCard,title:''}),/&lt;x&gt;/);
 assert.equal(lineViewHTML('unknown',{data},{amount,summaryCard,title:''}),'');
});

test('loader: one request per period, reused across tabs, background refresh keeps figures, other users see nothing',async()=>{
 const calls=[];let user='u1',renders=0;
 const api={rpc:async(name,args)=>{calls.push([name,args]);return rows;}};
 const c=createReportBreakdown({api,canRead:()=>true,owner:()=>user,render:()=>renders++});
 await c.load(D1,D2);await c.load(D1,D2);
 assert.deepEqual(calls,[['report_period_breakdown',{p_start:D1,p_end:D2}]]);
 assert.equal(c.snapshot(D1,D2).data.line('padel').total,47000);
 const pending=c.load(D1,D2,true);assert.ok(c.snapshot(D1,D2).data,'figures stay visible during a background refresh');await pending;
 assert.equal(calls.length,2);
 assert.equal(c.snapshot(D1,D1).data,null);
 user='u2';await c.load(D1,D2);assert.equal(calls.length,3,'a new user never reuses another user\'s cache');
 const missing=createReportBreakdown({api:{rpc:async()=>{throw Error('Could not find the function public.report_period_breakdown');}},canRead:()=>true,owner:()=>'u',render:()=>{}});
 await missing.load(D1,D2);assert.match(missing.snapshot(D1,D2).error,/not installed yet/);
});

test('reports page: new views first, summary views skip the ledger download, SQL is permission-checked and read-only',()=>{
 assert.deepEqual(workspaceOptions('reports').map(([id])=>id).slice(0,4),['overview','padel','club-a','cafeteria']);
 const app=read('app.js');
 assert.match(app,/reports:'overview'/);
 assert.match(app,/const insightFetch=ledger\?clubInsights\.loadReport/);
 assert.match(app,/REPORT_LEDGER_VIEWS=new Set\(\['finances','analytics','compare'\]\)/);
 const sql=read('supabase/migrations/20261221140000_report_period_breakdown.sql');
 assert.match(sql,/staff_has_permission\('reports_view'\)[\s\S]*cafeteria-finances_view[\s\S]*private-clients_view/);
 assert.match(sql,/p_end-p_start>366/);
 assert.match(sql,/security definer set search_path=''/);
 assert.match(sql,/court_payment_cash_movements/);
 assert.match(sql,/source_cafeteria_debt_entry_id is null/);
 assert.doesNotMatch(sql,/\b(insert|update|delete)\s+(into\s+)?public\./i);
 assert.match(sql,/revoke all on function public\.report_period_breakdown\(date,date\) from public,anon,authenticated/);
});

test('report file opens with the same structure as the tabs, then the supporting detail',async()=>{
 const {breakdownSections}=await import('../lib/report-breakdown.js');
 const ex=await import('../lib/report-export.js');
 const d=summarizeBreakdown(rows,D1,D2);
 const secs=breakdownSections(d,ex);
 assert.deepEqual(secs.map(s=>s.id),['glance','business','padel','club-a','cafeteria','other-income','expense-breakdown','daily-net']);
 assert.ok(secs.every(s=>s.group==='Overview'));
 assert.equal(secs[0].kind,'kpis');
 assert.deepEqual(secs[0].rows.slice(0,3).map(r=>r[0]),['Total income','Total expenses','Net (income − expenses)']);
 const padel=secs.find(s=>s.id==='padel');
 assert.deepEqual(padel.rows.at(-1),['Total',380,90,470]);
 assert.ok(padel.totalRow);
 assert.deepEqual(secs.find(s=>s.id==='other-income').rows[0],['Basketball court · Court bookings',8,0,8]);
 assert.match(secs.find(s=>s.id==='expense-breakdown').note,/\$20\.00 moved from Whish to the cash box is a transfer/);
 assert.deepEqual(secs.find(s=>s.id==='daily-net').rows.map(r=>r[4]),['Counted','Missing','1 counted']);
 // Readable values: percent shares, negative money with a minus sign, no "Not available" for a missing share.
 assert.equal(ex.displayValue(52.3,ex.col('Share','percent')),'52.3%');
 assert.equal(ex.displayValue(null,ex.col('Share','percent')),'—');
 assert.equal(ex.displayValue(-4.5,ex.col('Net','usd')),'−$4.50');
 const csv=ex.reportCSV({start:D1,end:D2,generated:'now',mode:'monthly',sections:secs});
 assert.match(csv,/"Income by business"/);assert.match(csv,/"Padel courts"/);
 const app=read('app.js');
 assert.match(app,/\.\.\.reportBreakdownModule\.breakdownSections\(breakdown,reportExportModule\)/);
 assert.match(app,/group:x\.group\|\|'Supporting details'/);
 assert.match(app,/\(s\.rows\.length\?'checked':''\)/,'empty sections start unticked');
});

test('export loads a comparison period without changing the page',async()=>{
 const calls=[];
 const c=createReportBreakdown({api:{rpc:async(n,a)=>{calls.push(a);return rows;}},canRead:()=>true,owner:()=>'u',render:()=>{}});
 await c.load(D1,D2);
 const other=await c.fetchSummary('2026-11-01','2026-11-30');
 assert.equal(other.income.total,999999,'only the November row counts');
 assert.equal(c.snapshot(D1,D2).data.line('padel').total,47000);
 assert.ok(c.summary('2026-11-01','2026-11-30'));
 await c.fetchSummary(D1,D2);assert.equal(calls.length,2,'cached periods are not fetched again');
});
