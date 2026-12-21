import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeCashPeriod,createCashInsights,accountPaymentChannels} from '../lib/club-finance-insights.js';

const start='2026-10-21',end='2026-10-22';
function sample(){
 return {
  entries:[
   {entry_date:start,category:'padel_courts',amount_cents:2000,checkmarks:[true,false,true,false]},
   {entry_date:start,category:'coaches',amount_cents:1000},
   {entry_date:end,category:'clothes',amount_cents:900},
   {entry_date:start,category:'padel_courts',amount_cents:99999,voided_at:'now'}
  ],
  days:[{day_date:start,closing_cash_cents:5000}],
  privateLedger:[{entry_date:start,entry_type:'session',paid_cents:500,session_fee_cents:9000},
    {entry_date:end,entry_type:'session',paid_cents:0,session_fee_cents:12000}],
  whish:[{entry_date:start,entry_type:'deposit',amount_cents:700},
    {entry_date:start,entry_type:'withdrawal',amount_cents:300}],
  closings:[{day_date:start,status:'approved'}]
 };
}
test('Cash report totals separate Whish from all physical cash figures and flag uncounted dates',()=>{
 const s=sample();
 const r=summarizeCashPeriod(start,end,s.entries,s.days,s.privateLedger,s.whish,s.closings);
 assert.equal(r.recordedIncome,3400);
 assert.equal(r.expenses,1000);
 assert.equal(r.privatePayments,500);
 assert.equal(r.courtRevenue,2000);
 assert.equal(r.unpaidPlayers,2);
 assert.equal(r.generated,6000);
 assert.equal(r.goodsSold,3500);
 assert.equal(r.countedDays,1);
 assert.equal(r.missingCashDays,1);
 assert.equal(r.whishDeposits,700);
 assert.equal(r.whishWithdrawals,300);
 assert.equal(r.whishNet,400);
 assert.equal(r.days.find(x=>x.date===start).status,'approved');
 assert.equal(r.days.find(x=>x.date===end).goodsSold,null);
});
test('Reports count only cash private receipts and preserve Whish wallet values',()=>{
 const data=sample();
 data.privateLedger.push(
  {entry_date:start,entry_type:'deposit',deposit_cents:20000,payment_channel:'whish'},
  {entry_date:start,entry_type:'session',paid_cents:3800,session_fee_cents:5000,payment_channel:'whish'},
  {entry_date:start,entry_type:'deposit',deposit_cents:700,payment_channel:'cash'},
  {entry_date:start,entry_type:'deposit',deposit_cents:2000,payment_channel:'cash',voided_at:'now'}
 );
 data.whish.push({entry_date:start,entry_type:'deposit',amount_cents:23800});
 const result=summarizeCashPeriod(start,end,data.entries,data.days,data.privateLedger,data.whish,data.closings);
 assert.equal(result.privatePayments,1200); // $5 legacy cash plus $7 explicit cash.
 assert.equal(result.recordedIncome,4100);
 assert.equal(result.generated,6000);
 assert.equal(result.goodsSold,2800);
 assert.equal(result.whishDeposits,24500);
 assert.equal(result.whishNet,24200);
 const day=result.days.find(x=>x.date===start);
 assert.equal(day.income,3200);
 assert.equal(day.private,1200);
 assert.equal(day.goodsSold,2800);
 assert.equal(data.privateLedger.filter(x=>x.payment_channel==='whish').length,2);
});
test('Daily, weekly and monthly periods filter records by date, excluding voided transactions',()=>{
 const s=sample();
 const d=summarizeCashPeriod(end,end,s.entries,s.days,s.privateLedger,s.whish,s.closings);
 assert.equal(d.recordedIncome,900);
 assert.equal(d.generated,0);
 assert.equal(d.missingCashDays,1);
 assert.equal(d.whishNet,0);
 const before=summarizeCashPeriod('2026-10-19','2026-10-20',s.entries,s.days,s.privateLedger,s.whish,s.closings);
 assert.equal(before.days.length,0);
 assert.equal(before.recordedIncome,0);
});
test('Overview uses a separate cash desk metric and labels historical status accurately',async()=>{
 const data=sample();const calls=[];
 const tool=createCashInsights({
  api:{getSession:()=>({access_token:'token'}),listAll:async(table,filter)=>{
   calls.push([table,filter]);
   if(table==='cafeteria_finance_entries')return data.entries;
   if(table==='cafeteria_finance_days')return data.days;
   if(table==='private_ledger_entries')return data.privateLedger;
   if(table==='whish_ledger_entries')return data.whish;
   if(table==='cafeteria_day_closings')return data.closings;
   if(table==='whish_wallet_settings')return [{opening_balance_cents:60}];
   if(table==='court_payment_cash_movements')return [];
   throw Error(table);
  }},
  today:()=>start,amount:cents=>'$'+(cents/100).toFixed(2),renderIfVisible:()=>{}
 });
 await tool.loadOverview();
 const html=tool.overviewHTML();
 assert.match(html,/Cash desk today/);
 assert.match(html,/Approved/);
 assert.match(html,/\$60\.00/);
 assert.match(html,/\$35\.00/);
 assert.match(html,/\$4\.60/);
 assert.match(html,/Unmarked court payments/);
 assert.match(html,/Finance Whish/);
 assert.ok(calls.some(([t,f])=>t==='whish_ledger_entries'&&f==='source_cafeteria_debt_entry_id=is.null&order=entry_date.asc'));
});
test('Report shows accurate grouped category and daily financial breakdown',async()=>{
 const data=sample();
 const tool=createCashInsights({
  api:{getSession:()=>({access_token:'token'}),listAll:async(table,filter)=>{
   if(table==='cafeteria_finance_entries')return data.entries;
   if(table==='cafeteria_finance_days')return data.days;
   if(table==='private_ledger_entries')return data.privateLedger;
   if(table==='whish_ledger_entries')return data.whish;
   if(table==='cafeteria_day_closings')return data.closings;
   if(table==='court_payment_cash_movements')return [];
   throw Error(table);
  }},
  today:()=>start,amount:cents=>'$'+(cents/100).toFixed(2),renderIfVisible:()=>{}
 });
 await tool.loadReport(start,end);
 const html=tool.reportHTML(start,end);
 assert.match(html,/Cafeteria financial report/);
 assert.match(html,/\$34\.00/);
 assert.match(html,/\$60\.00/);
 assert.match(html,/\$35\.00/);
 assert.match(html,/Padel Courts/);
 assert.match(html,/Expense/);
 assert.match(html,/2026-10-22/);
 assert.match(html,/Finance Whish/);
 assert.match(html,/1 active day\(s\)/);
});

test('Export rows include period finances and Whish separately, without rounding cents away',async()=>{
 const data=sample();
 const insights=createCashInsights({
  api:{getSession:()=>({access_token:'token'}),listAll:async table=>{
   if(table==='cafeteria_finance_entries')return data.entries;
   if(table==='cafeteria_finance_days')return data.days;
   if(table==='private_ledger_entries')return data.privateLedger;
   if(table==='whish_ledger_entries')return data.whish;
   if(table==='cafeteria_day_closings')return data.closings;
   if(table==='court_payment_cash_movements')return [];
   throw Error(table);
  }},
  today:()=>start,amount:c=>(c/100).toFixed(2),renderIfVisible:()=>{}
 });
 await insights.loadReport(start,end);
 const csv=insights.csvRows(start,end);
 assert.ok(csv.some(row=>row[0]==='Recorded income USD'&&row[1]==='34.00'));
 assert.ok(csv.some(row=>row[0]==='Expenses USD'&&row[1]==='10.00'));
 assert.ok(csv.some(row=>row[0]==='Goods Sold on counted days USD'&&row[1]==='35.00'));
 assert.ok(csv.some(row=>row[0]==='padel_courts'&&row[1]==='Income'));
 assert.ok(csv.some(row=>row[0]==='coaches'&&row[1]==='Expense'));
 assert.ok(csv.some(row=>row[0]==='Net Whish movement USD'&&row[1]==='4.00'));
 assert.ok(!csv.some(row=>row[0]==='Recorded income USD'&&row[1]==='38.00'));
 assert.deepEqual(insights.csvRows('2026-09-01','2026-09-30'),[]);
});

test('Whish reports group repeated descriptions, keep exact totals and filter dates without extra reads',async()=>{
 const data=sample(),calls=[];
 data.whish=[
  {id:'b',entry_date:start,entry_type:'deposit',name:'Court <A>',amount_cents:1250,source_court_split_id:'split',created_at:start+'T11:00:00Z'},
  {id:'a',entry_date:start,entry_type:'deposit',name:'Court <A>',amount_cents:475,created_at:start+'T10:00:00Z'},
  {id:'c',entry_date:end,entry_type:'withdrawal',name:'Transfer',amount_cents:250,created_at:end+'T12:00:00Z'},
  {id:'d',entry_date:end,entry_type:'deposit',name:'Private payment',amount_cents:999,source_private_entry_id:'private'},
  {id:'e',entry_date:end,entry_type:'deposit',name:'VOID',amount_cents:100000,voided_at:'yes'},
  {id:'f',entry_date:'2026-10-23',entry_type:'deposit',name:'OUTSIDE',amount_cents:100000}
 ];
 const tables={cafeteria_finance_entries:data.entries,cafeteria_finance_days:data.days,private_ledger_entries:data.privateLedger,whish_ledger_entries:data.whish,cafeteria_day_closings:data.closings,court_payment_cash_movements:[]};
 const tool=createCashInsights({api:{getSession:()=>({access_token:'token'}),listAll:async(table,filter)=>{calls.push([table,filter]);return tables[table]}},today:()=>start,amount:c=>'$'+(c/100).toFixed(2),renderIfVisible:()=>{}});
 await tool.loadReport(start,end);const t=tool.reportTotals(start,end);
 assert.deepEqual(t.whishTransactions.map(e=>e.id),['a','b','d','c']);
 assert.equal(t.whishDeposits,2724);assert.equal(t.whishWithdrawals,250);assert.equal(t.whishNet,2474);assert.equal(t.recordedIncome,3400);
 assert.equal(t.whishTransactions.find(e=>e.id==='b').source,'Court payment');
 assert.equal(t.whishTransactions.find(e=>e.id==='d').source,'Private session / top-up');
 const html=tool.reportHTML(start,end);assert.match(html,/Whish payment summary/);assert.match(html,/Court &lt;A&gt;/);assert.match(html,/\$17\.25/);assert.doesNotMatch(html,/VOID|OUTSIDE/);
 assert.deepEqual(tool.csvRows(start,end).find(r=>r[0]==='Court <A>'),['Court <A>','deposit',2,'17.25']);
 assert.deepEqual(t.whishGroups.map(g=>[g.name,g.type,g.amountCents,g.count]),[['Court <A>','deposit',1725,2],['Private account payments (unclassified)','deposit',999,1],['Withdrawal','withdrawal',250,1]]);
 assert.equal(calls.length,6);assert.equal(calls.filter(c=>c[0]==='whish_ledger_entries').length,1);
 assert.equal(tool.whishDetailHTML('2026-01-01','2026-01-01'),'');
});

test('Whish payment summaries normalize safe name variations across dates, never net opposing directions or lose cents',()=>{
 const input=[
  ['Padel Courts','deposit',1500],[' padel court ','deposit',2500],['PADEL-COURTS','deposit',75],
  ['Goods Sold','deposit',115],['goods sold!','deposit',101],
  ['Padel Courts','withdrawal',400],['PADEL COURTS','withdrawal',500],
  ['Client 1','deposit',111],['Client 2','deposit',222],['','deposit',333],['Deposit','deposit',444],
  ['Unknown A','withdrawal',555],['Unknown B','withdrawal',666],
  ['علي','deposit',75],['علي','deposit',125],['constructor','deposit',99],['Constructor','deposit',1]
 ].map(([name,entry_type,amount_cents],i)=>({id:String(i),entry_date:i%2?start:end,name,entry_type,amount_cents}));
 const original=JSON.stringify(input);
 const t=summarizeCashPeriod(start,end,[],[],[],input,[]);
 const find=(name,type)=>t.whishGroups.find(g=>g.name===name&&g.type===type);
 assert.deepEqual(find('Padel Courts','deposit'),{name:'Padel Courts',type:'deposit',amountCents:4075,count:3});
 assert.equal(find('Padel Courts','withdrawal').amountCents,900);
 assert.equal(find('Goods Sold','deposit').amountCents,216);
 assert.equal(find('Deposit','deposit').amountCents,1110);
 assert.equal(find('Withdrawal','withdrawal').amountCents,1221);
 assert.equal(find('علي','deposit').amountCents,200);
 assert.equal(find('constructor','deposit').amountCents,100);
 assert.equal(t.whishGroups.filter(g=>g.type==='deposit').reduce((s,g)=>s+g.amountCents,0),t.whishDeposits);
 assert.equal(t.whishGroups.filter(g=>g.type==='withdrawal').reduce((s,g)=>s+g.amountCents,0),t.whishWithdrawals);
 assert.equal(t.whishGroups.reduce((s,g)=>s+g.count,0),input.length);
 assert.equal(JSON.stringify(input),original);
 assert.deepEqual(summarizeCashPeriod(start,end,[],[],[],[],[]).whishGroups,[]);
});

test('Account payment categories survive unique client names; linked wallet movements reconcile without double counting',()=>{
 const priv=[{id:'s',entry_type:'session',entry_date:start,paid_cents:16000,payment_channel:'whish'},{id:'d',entry_type:'deposit',entry_date:end,deposit_cents:90800,payment_channel:'whish'},{id:'c',entry_type:'deposit',entry_date:start,deposit_cents:2500,payment_channel:'cash'},{id:'r',entry_type:'balance_close',entry_date:end,session_fee_cents:500,payment_channel:'whish'}];
 const debt=[{id:'a',entry_type:'payment',entry_date:start,amount_cents:3200,payment_channel:'whish'},{id:'b',entry_type:'payment',entry_date:end,amount_cents:4000,payment_channel:'cash'},{id:'l',entry_type:'payment',entry_date:end,amount_cents:2100},{id:'v',entry_type:'payment',entry_date:end,amount_cents:99999,payment_channel:'whish',voided_at:'yes'}];
 const wallet=[{source_private_entry_id:'s',entry_type:'deposit',entry_date:start,name:'Unique A',amount_cents:16000},{source_private_entry_id:'d',entry_type:'deposit',entry_date:end,name:'Unique B',amount_cents:90800},{source_private_entry_id:'r',entry_type:'withdrawal',entry_date:end,name:'Unique C',amount_cents:500},{source_cafeteria_debt_entry_id:'a',entry_type:'deposit',entry_date:start,name:'Unique D',amount_cents:3200}];
 const t=summarizeCashPeriod(start,end,[],[],priv,wallet,[]);
 assert.equal(t.whishDeposits,106800);assert.equal(t.whishWithdrawals,500);assert.equal(t.recordedIncome,2500);
 const groups=new Map(t.whishGroups.map(g=>[g.name,g.amountCents]));
 assert.equal(groups.get('Private session payments'),16000);assert.equal(groups.get('Private account balance top-ups'),90800);assert.equal(groups.has('Cafeteria account payments'),false);assert.equal(groups.get('Private account balance refunds'),500);
 const channels=accountPaymentChannels(start,end,priv,debt);
 assert.deepEqual(channels.map(r=>[r.cash,r.whish,r.unknown,r.total]),[[0,16000,0,16000],[2500,90800,0,93300],[4000,3200,2100,9300],[0,500,0,500]]);
 assert.equal(accountPaymentChannels(start,end,null,null)[0].cash,null);
});
test('Regression: period reports count timetable court Cash like the daily cashbook',async()=>{
 const s=sample();
 // Timetable reservations record their Cash only as dated movements (including refunds).
 const movements=[{entry_date:start,cash_delta_cents:3000},{entry_date:end,cash_delta_cents:1500},
  {entry_date:end,cash_delta_cents:-500},{entry_date:'2026-10-23',cash_delta_cents:99999}];
 const r=summarizeCashPeriod(start,end,s.entries,s.days,s.privateLedger,s.whish,s.closings,movements);
 assert.equal(r.recordedIncome,3400+4000);
 assert.equal(r.courtRevenue,2000+4000);
 // Goods Sold = closing 50 + expenses 10 − income (20+5+30) = 5, matching the cashbook.
 assert.equal(r.goodsSold,500);
 assert.ok(r.categories.some(([id,cents])=>id==='timetable_court_cash'&&cents===4000));
 assert.throws(()=>summarizeCashPeriod(start,end,[],[],[],[],[],[{entry_date:start,cash_delta_cents:'1.5'}]));
 const calls=[];
 const tool=createCashInsights({api:{getSession:()=>({access_token:'token'}),listAll:async(table,filter)=>{calls.push([table,filter]);
  return {cafeteria_finance_entries:s.entries,cafeteria_finance_days:s.days,private_ledger_entries:s.privateLedger,whish_ledger_entries:s.whish,cafeteria_day_closings:s.closings,court_payment_cash_movements:movements}[table]||[];}},
  today:()=>start,amount:c=>'$'+(c/100).toFixed(2),renderIfVisible:()=>{}});
 await tool.loadReport(start,end);
 assert.equal(tool.reportTotals(start,end).recordedIncome,7400);
 assert.ok(calls.some(([t,f])=>t==='court_payment_cash_movements'&&f==='entry_date=gte.'+start+'&entry_date=lte.'+end));
});
