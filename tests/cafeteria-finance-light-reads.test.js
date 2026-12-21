import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaFinances,cafeWhishBalances,cafeWhishBalanceCheck,cafeAttentionAfterStatus,CAFE_ATTENTION_LABELS} from '../lib/cafeteria-finances.js';
import {prepareArabicDailySheet} from '../lib/arabic-daily-pdf.js';

const DAY='2026-12-20';
function harness({admin=true,attention=[],pendingFor={},balances={opening_cents:60,current_cents:12560,through_day_cents:10060}}={}){
 const toasts=[];
 const reads=[],rpcs=[];
 const api={
  getSession:()=>({access_token:'token',user:{id:'u1'}}),
  listAll:async(table,filter='')=>{reads.push([table,filter]);
   if(table==='whish_ledger_entries')return [{id:'w1',entry_date:DAY,entry_type:'deposit',name:'Balls',amount_cents:1500}];
   if(table==='cafeteria_finance_days')return [{day_date:DAY,closing_cash_cents:5000}];
   return [];},
  rpc:async(name,args)=>{rpcs.push([name,args]);
   if(name==='cafeteria_pending_private_sessions')return pendingFor[args?.p_day_date]||[];
   if(name==='whish_wallet_balances')return balances;
   if(name==='cafeteria_days_needing_attention')return attention;
   return null;}
 };
 let renders=0;
 const page=createCafeteriaFinances({api,heading:()=>'',icon:()=>'',amount:n=>'$'+(n/100).toFixed(2),
  today:()=>'2026-12-21',addDays:(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);},
  rerender:()=>{renders++;},toast:m=>{toasts.push(m);},isAdmin:()=>admin});
 return {page,reads,rpcs,renders:()=>renders,toasts:()=>toasts};
}

test('database Whish balances are validated, never invented',()=>{
 assert.deepEqual(cafeWhishBalances({opening_cents:60,current_cents:500,through_day_cents:400}),{opening:60,current:500,throughDay:400});
 assert.deepEqual(cafeWhishBalances([{opening_cents:0,current_cents:-5,through_day_cents:0}]),{opening:0,current:-5,throughDay:0});
 assert.throws(()=>cafeWhishBalances(null),/opening balance/);
 assert.throws(()=>cafeWhishBalances({opening_cents:60}),/unavailable/);
});

test('Whish app balance check reports the difference in cents',()=>{
 assert.equal(cafeWhishBalanceCheck('',1000),null);
 assert.deepEqual(cafeWhishBalanceCheck('10',1000),{actual:1000,difference:0});
 assert.deepEqual(cafeWhishBalanceCheck('12.50',1000),{actual:1250,difference:250});
 assert.deepEqual(cafeWhishBalanceCheck('0',1000),{actual:0,difference:-1000});
 assert.throws(()=>cafeWhishBalanceCheck('abc',1000));
});

test('opening a day reads only that day of Whish, plus one balance call',async()=>{
 const h=harness({admin:false});
 await h.page.action({dataset:{action:'cafe-prev-date'}});
 const whishReads=h.reads.filter(([t])=>t==='whish_ledger_entries');
 assert.equal(whishReads.length,1);
 assert.match(whishReads[0][1],/^entry_date=eq\.\d{4}-\d{2}-\d{2}&source_cafeteria_debt_entry_id=is\.null/);
 assert.equal(h.reads.some(([t])=>t==='whish_wallet_settings'),false);
 assert.equal(h.rpcs.filter(([n])=>n==='whish_wallet_balances').length,1);
 const html=h.page.page();
 assert.match(html,/\$125\.60/);
});

test('admins see the past days list once per visit; staff never request it',async()=>{
 const staff=harness({admin:false});
 await staff.page.load();staff.page.page();
 assert.equal(staff.rpcs.some(([n])=>n==='cafeteria_days_needing_attention'),false);
 const rows=[{day_date:'2026-12-20',status:'submitted',closing_cash_cents:5000},{day_date:'2026-11-17',status:'not_closed',closing_cash_cents:null},{day_date:'2026-11-02',status:'reopened',closing_cash_cents:100}];
 const admin=harness({attention:rows});
 await admin.page.load();
 admin.page.page();
 await new Promise(r=>setTimeout(r,0));
 const html=admin.page.page();admin.page.page();
 assert.equal(admin.rpcs.filter(([n])=>n==='cafeteria_days_needing_attention').length,1);
 assert.match(html,/Days needing attention \(3\)/);
 assert.match(html,/Waiting for approval/);assert.match(html,/Not closed/);assert.match(html,/Reopened/);
 assert.match(html,/data-action="cafe-attention-open" data-day="2026-11-17"/);
 assert.match(html,/No cash count/);
 await admin.page.action({dataset:{action:'cafe-attention-open',day:'2026-11-17'}});
 assert.equal(admin.page.getDate(),'2026-11-17');
 assert.ok(admin.reads.some(([t,f])=>t==='cafeteria_finance_entries'&&f.includes('2026-11-17')));
});

test('approving or reopening updates the list without another request',()=>{
 const rows=[{day_date:'2026-12-20',status:'submitted'},{day_date:'2026-11-02',status:'reopened'}];
 assert.deepEqual(cafeAttentionAfterStatus(rows,'2026-12-20','approve','2026-12-21').map(r=>r.day_date),['2026-11-02']);
 assert.equal(cafeAttentionAfterStatus(rows,'2026-11-02','close','2026-12-21').find(r=>r.day_date==='2026-11-02').status,'submitted');
 const reopened=cafeAttentionAfterStatus(rows,'2026-12-01','reopen','2026-12-21');
 assert.deepEqual(reopened.map(r=>r.day_date),['2026-12-20','2026-12-01','2026-11-02']);
 assert.equal(cafeAttentionAfterStatus(rows,'2026-12-21','close','2026-12-21').length,2);
 assert.equal(CAFE_ATTENTION_LABELS.submitted,'Waiting for approval');
});

test('Arabic PDF wallet balance uses the database balance when given',()=>{
 const src=readFileSync(new URL('../lib/arabic-daily-pdf.js',import.meta.url),'utf8');
 assert.match(src,/Number\.isSafeInteger\(data\.whishBalanceCents\)\?data\.whishBalanceCents:/);
 const sheet=prepareArabicDailySheet({date:DAY,rows:[],privatePayments:[],privateSessions:[],closingCash:0,courtMovements:[],
  whishRows:[{entry_date:DAY,entry_type:'deposit',name:'Balls',amount_cents:1500}],whishOpening:60,whishBalanceCents:98765});
 assert.equal(sheet.walletBalance,98765);
 const page=readFileSync(new URL('../lib/cafeteria-finances.js',import.meta.url),'utf8');
 assert.match(page,/whishBalanceCents:whishBalance\?\.current/);
});

test('migration adds read-only, caller-permission summaries and the client treats them as reads',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261221190000_cafeteria_finance_light_reads.sql',import.meta.url),'utf8');
 assert.match(sql,/function public\.whish_wallet_balances\(p_day date\)[\s\S]*stable security invoker/);
 assert.match(sql,/function public\.cafeteria_days_needing_attention\(\)[\s\S]*stable security invoker/);
 assert.match(sql,/source_cafeteria_debt_entry_id is null/);
 assert.match(sql,/revoke all on function public\.cafeteria_days_needing_attention\(\) from public,anon/);
 assert.doesNotMatch(sql,/\b(insert|update|delete)\b\s/i);
 const api=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
 assert.match(api,/'whish_wallet_balances','cafeteria_days_needing_attention'/);
});

test('a missing Whish balance keeps the cash ledger usable and blocks only the PDF',async()=>{
 const h=harness({admin:false,balances:[]});
 await h.page.load();
 const html=h.page.page();
 assert.match(html,/Unavailable/);
 assert.match(html,/data-action="cafe-export-arabic-pdf" disabled/);
 assert.match(html,/Goods Sold/);
 await assert.rejects(h.page.action({dataset:{action:'cafe-export-arabic-pdf'}}),/Whish balance could not be loaded/);
});

test('Approve all approves only submitted days, skips unconfirmed private training, one approve call per day',async()=>{
 const rows=[{day_date:'2026-12-20',status:'submitted',closing_cash_cents:5000},{day_date:'2026-12-18',status:'submitted',closing_cash_cents:4000},
  {day_date:'2026-12-10',status:'submitted',closing_cash_cents:3000},{day_date:'2026-11-27',status:'reopened',closing_cash_cents:100},{day_date:'2026-11-17',status:'not_closed',closing_cash_cents:null}];
 const h=harness({attention:rows});
 const approvals=[];let toastMsg='';
 const realRpc=h.rpcs;
 // Wrap the harness API: 2026-12-18 has unconfirmed private training.
 const page=h.page;
 await page.load();page.page();await new Promise(r=>setTimeout(r,0));
 const html=page.page();
 assert.match(html,/data-action="cafe-attention-approve-all"/);assert.match(html,/Approve all \(3\)/);
 const origConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 try{await page.action({dataset:{action:'cafe-attention-approve-all'}});}finally{globalThis.confirm=origConfirm;}
 const approveCalls=realRpc.filter(([n,a])=>n==='cafeteria_change_day_status');
 assert.deepEqual(approveCalls.map(([,a])=>[a.p_day_date,a.p_action]),[['2026-12-10','approve'],['2026-12-18','approve'],['2026-12-20','approve']]);
 const after=page.page();
 assert.match(after,/Days needing attention \(2\)/);
 assert.doesNotMatch(after,/cafe-attention-approve-all/);
});

test('Approve all asks first and does nothing when cancelled',async()=>{
 const h=harness({attention:[{day_date:'2026-12-20',status:'submitted',closing_cash_cents:1}]});
 await h.page.load();h.page.page();await new Promise(r=>setTimeout(r,0));h.page.page();
 const origConfirm=globalThis.confirm;globalThis.confirm=()=>false;
 try{await h.page.action({dataset:{action:'cafe-attention-approve-all'}});}finally{globalThis.confirm=origConfirm;}
 assert.equal(h.rpcs.some(([n])=>n==='cafeteria_change_day_status'),false);
});

test('Approve all skips a day with unconfirmed private training',async()=>{
 const h=harness({attention:[{day_date:'2026-12-20',status:'submitted'},{day_date:'2026-12-18',status:'submitted'}],pendingFor:{'2026-12-18':[{client:'X',date:'2026-12-18',start:'10:00'}]}});
 await h.page.load();h.page.page();await new Promise(r=>setTimeout(r,0));h.page.page();
 const origConfirm=globalThis.confirm;globalThis.confirm=()=>true;
 try{await h.page.action({dataset:{action:'cafe-attention-approve-all'}});}finally{globalThis.confirm=origConfirm;}
 assert.deepEqual(h.rpcs.filter(([n])=>n==='cafeteria_change_day_status').map(([,a])=>a.p_day_date),['2026-12-20']);
 assert.match(h.toasts().at(-1),/1 day approved\. Not approved: 2026-12-18 \(unconfirmed private training\)/);
 assert.match(h.page.page(),/Days needing attention \(1\)/);
});
