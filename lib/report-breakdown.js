// Reports: income vs expenses by business line, from one server-side summary
// (RPC report_period_breakdown). Amounts are integer USD cents. Pure helpers
// plus a small loader; rendering takes its formatters from the app.
//
// Money rules match the daily cashbook:
// * Cash income = ledger income + timetable court Cash + private Cash receipts.
// * Goods Sold (Cash) = closing cash + Cash expenses − Cash income − money
//   moved from Whish to the cash box, only on
//   days with a closing cash count. Days without a count stay unknown, not 0.
// * Whish deposits are income, Whish payments are expenses, and transfers
//   from Whish to the cash box are neither (money moving between boxes).

import {splitWhishTransfer} from './whish-cash-transfer.js';

export const LINES=Object.freeze([
 ['padel','Padel courts'],['club_a','Club A'],['cafeteria','Cafeteria & shop'],
 ['other','Academy & other'],['basketball','Basketball court'],['pickleball','Pickleball court'],
 ['unverified_court','Courts (sport not verified)']
]);
const LINE_IDS=new Set(LINES.map(([id])=>id));
const LINE_LABELS=new Map(LINES);
export const ITEM_LABELS=Object.freeze({
 court:'Court bookings',private:'Private client payments',
 pt_gym:'PT Gym',gymnastics:'Gymnastics',classes:'Classes',
 goods_sold:'Goods Sold',grips:'Grips',balls:'Balls',racket_rental:'Racket rental',clothes:'Clothes',
 racket_sold:'Rackets sold',shoes:'Shoes',shop_items:'Shop items',
 padel_academy:'Padel Academy',summer_camp:'Summer Camp',other_income:'Other income',
 coaches:'Coaches',cafeteria_stock:'Cafeteria stock',general_payment:'General payments',
 family_debt:'Family debt',other_expense:'Other payments',private_credit_returned:'Private credit returned',
 whish_payment:'Paid from Whish',whish_to_cash_box:'Whish moved to cash box'
});
export const itemLabel=id=>ITEM_LABELS[id]||String(id||'').replace(/_/g,' ').replace(/^\w/,c=>c.toUpperCase());
// Club A line definition shown to staff (Jad, 2026-12-20).
export const CLUB_A_NOTE='PT Gym, Gymnastics and Classes';
export const PADEL_NOTE='Court Cash + Whish court payments + private client payments';

const int=v=>{const n=Number(v??0);if(!Number.isSafeInteger(n))throw Error('Invalid amount in report data.');return n;};
const blank=()=>({cash:0,whish:0,total:0});
function add(target,channel,cents){
 if(channel==='whish')target.whish+=cents;else target.cash+=cents;
 target.total+=cents;
}
function bucket(map,key,extra={}){if(!map.has(key))map.set(key,{...blank(),...extra});return map.get(key);}

// rows: [{day_date,line,item,channel,amount_cents}] for the period.
export function summarizeBreakdown(rows,start,end){
 if(!Array.isArray(rows))throw Error('Unexpected report response.');
 const days=new Map();
 const day=date=>{
  if(!days.has(date))days.set(date,{date,closing:null,cashIncome:0,cashExpenses:0,lines:new Map(),expenses:new Map(),transfers:0});
  return days.get(date);
 };
 for(const r of rows){
  const date=String(r.day_date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<start||date>end)continue;
  const cents=int(r.amount_cents),channel=r.channel==='whish'?'whish':'cash',d=day(date);
  if(r.line==='cash_count'){d.closing=cents;continue;}
  if(r.line==='transfer'){d.transfers+=cents;continue;}
  if(r.line==='expense'){
   add(bucket(d.expenses,r.item),channel,cents);
   if(channel==='cash')d.cashExpenses+=cents;
   continue;
  }
  const line=LINE_IDS.has(r.line)?r.line:'other';
  const items=bucket(d.lines,line,{items:new Map()});
  add(items,channel,cents);add(bucket(items.items,r.item),channel,cents);
  if(channel==='cash')d.cashIncome+=cents;
 }
 // Goods Sold is cafeteria Cash income worked out from the cash count.
 const series=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(d=>{
  const counted=d.closing!==null;
  // Like the daily sheet: Whish Goods Sold covered by a transfer becomes Cash
  // Goods Sold; the rest of the transfer is not income at all.
  const whishGoods=d.lines.get('cafeteria')?.items.get('goods_sold')?.whish||0;
  const {sold,moved}=splitWhishTransfer(d.transfers,whishGoods);
  const goodsSold=counted?d.closing+d.cashExpenses-d.cashIncome-moved:null;
  if(counted&&sold){
   const cafe=d.lines.get('cafeteria');
   add(cafe,'whish',-sold);add(cafe.items.get('goods_sold'),'whish',-sold);
  }
  if(counted&&goodsSold!==0){
   const cafe=bucket(d.lines,'cafeteria',{items:new Map()});
   add(cafe,'cash',goodsSold);add(bucket(cafe.items,'goods_sold'),'cash',goodsSold);
  }
  const lineTotals={};let income=blank();
  for(const [id,v] of d.lines){lineTotals[id]=v.total;income.cash+=v.cash;income.whish+=v.whish;income.total+=v.total;}
  const expenses=blank();for(const v of d.expenses.values()){expenses.cash+=v.cash;expenses.whish+=v.whish;expenses.total+=v.total;}
  const active=d.lines.size>0||d.expenses.size>0;
  return {date:d.date,counted,goodsSold,negativeGoodsSold:goodsSold!==null&&goodsSold<0,missingCount:!counted&&active,
   income,expenses,net:income.total-expenses.total,lines:lineTotals,raw:d};
 });
 const lines=new Map(),expenseItems=new Map();
 const income=blank(),expenses=blank();let transfers=0;
 for(const d of series){
  transfers+=d.raw.transfers;
  for(const [id,v] of d.raw.lines){
   const line=bucket(lines,id,{items:new Map()});
   line.cash+=v.cash;line.whish+=v.whish;line.total+=v.total;
   for(const [item,iv] of v.items){const t=bucket(line.items,item);t.cash+=iv.cash;t.whish+=iv.whish;t.total+=iv.total;}
  }
  for(const [item,v] of d.raw.expenses){const t=bucket(expenseItems,item);t.cash+=v.cash;t.whish+=v.whish;t.total+=v.total;}
  income.cash+=d.income.cash;income.whish+=d.income.whish;income.total+=d.income.total;
  expenses.cash+=d.expenses.cash;expenses.whish+=d.expenses.whish;expenses.total+=d.expenses.total;
 }
 const sortItems=map=>[...map.entries()].map(([id,v])=>({id,label:itemLabel(id),cash:v.cash,whish:v.whish,total:v.total}))
  .sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label));
 const lineList=LINES.filter(([id])=>lines.has(id)||['padel','club_a','cafeteria'].includes(id)).map(([id,label])=>{
  const v=lines.get(id)||{...blank(),items:new Map()};
  return {id,label,cash:v.cash,whish:v.whish,total:v.total,items:sortItems(v.items),
   share:income.total>0?v.total/income.total*100:null};
 });
 const daysOut=series.map(({raw,...d})=>d);
 return {start,end,income,expenses,net:income.total-expenses.total,transfers,
  lines:lineList,line:id=>lineList.find(l=>l.id===id)||{id,label:LINE_LABELS.get(id)||id,...blank(),items:[],share:null},
  expenseItems:sortItems(expenseItems),days:daysOut,
  countedDays:daysOut.filter(d=>d.counted).length,missingCountDays:daysOut.filter(d=>d.missingCount).length,
  negativeGoodsDays:daysOut.filter(d=>d.negativeGoodsSold).length};
}

// One request per period; switching tabs or re-rendering reuses it.
export function createReportBreakdown({api,canRead,owner,render}){
 let scope=null,version=0,loading=false,error='',key='',data=null;
 const cache=new Map(); // "start|end" -> rows (last few periods)
 function reset(){version++;scope=null;loading=false;error='';key='';data=null;cache.clear();}
 const allowed=()=>Boolean(scope&&scope===owner()&&canRead());
 async function load(start,end,force=false){
  if(scope!==owner()){reset();scope=owner();}
  if(!allowed())return;
  const k=start+'|'+end;
  if(!force&&cache.has(k)){if(key!==k){key=k;data=summarizeBreakdown(cache.get(k),start,end);error='';}return;}
  if(loading&&key===k&&!force)return;
  // A background refresh keeps the current figures on screen until new ones arrive.
  const keep=force&&key===k&&data;
  const request=++version;key=k;loading=true;error='';if(!keep)data=null;
  if(!keep)render();
  try{
   const rows=await api.rpc('report_period_breakdown',{p_start:start,p_end:end});
   const summary=summarizeBreakdown(rows,start,end);
   if(request===version&&allowed()){
    cache.set(k,rows);if(cache.size>4)cache.delete(cache.keys().next().value);
    data=summary;
   }
  }catch(e){
   if(request===version&&allowed())error=/report_period_breakdown|PGRST202|Could not find the function/i.test(String(e?.message))?
    'The income report database function is not installed yet.':(e?.message||'Unable to load the income report.');
  }finally{if(request===version){loading=false;if(allowed())render();}}
 }
 function snapshot(start,end){
  if(!allowed()||key!==start+'|'+end)return {loading:false,error:'',data:null};
  return {loading,error,data};
 }
 // Any loaded period (for exports that need the comparison period too).
 function summary(start,end){
  if(!allowed())return null;
  const rows=cache.get(start+'|'+end);
  return rows?summarizeBreakdown(rows,start,end):null;
 }
 // Load a period for an export without changing what the page shows.
 async function fetchSummary(start,end){
  if(scope!==owner()){reset();scope=owner();}
  if(!allowed())throw Error('Report access is required.');
  const k=start+'|'+end;
  if(cache.has(k))return summarizeBreakdown(cache.get(k),start,end);
  const owner0=scope;
  let rows;
  try{rows=await api.rpc('report_period_breakdown',{p_start:start,p_end:end});}
  catch(e){throw Error(/report_period_breakdown|PGRST202|Could not find the function/i.test(String(e?.message))?'The income report database function is not installed yet.':(e?.message||'Unable to load the income report.'));}
  const result=summarizeBreakdown(rows,start,end);
  if(scope===owner0&&allowed()){cache.set(k,rows);if(cache.size>4)cache.delete(cache.keys().next().value);}
  return result;
 }
 return {load,snapshot,summary,fetchSummary,reset};
}

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=v=>v===null||!Number.isFinite(v)?'—':v.toFixed(v>=10?0:1)+'%';

function statusHTML(s,label){
 if(s.error)return '<div class="notice">'+esc(s.error)+'</div>';
 if(!s.data)return '<div class="panel-empty">'+(s.loading?'Loading '+esc(label)+'…':'No report loaded. Use the period arrows to retry.')+'</div>';
 return '';
}
function warnings(d){
 const out=[];
 if(d.missingCountDays)out.push(d.missingCountDays+' day(s) have no closing cash count, so their cafeteria Goods Sold is not included.');
 if(d.negativeGoodsDays)out.push(d.negativeGoodsDays+' day(s) have negative Goods Sold (a cash difference to check in the cashbook).');
 if(d.lines.some(l=>l.id==='unverified_court'&&l.total))out.push('Some court payments could not be matched to a sport; they are shown separately.');
 return out.length?'<div class="po-breakdown-warn">'+out.map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>':'';
}
// Compact rows (label + total, then Cash · Whish · share) read well on phones,
// where wide tables turn into long stacked cards.
function listHTML(rows,amount,{empty,total=null,share=null}={}){
 const row=(r,cls='')=>{
  const sh=share&&!cls?share(r):null;
  return '<div class="po-bd-row'+cls+'"><div class="po-bd-main"><strong>'+esc(r.label)+'</strong><b class="num">'+signed(amount,r.total)+'</b></div>'+
   '<div class="po-bd-meta"><span>Cash '+signed(amount,r.cash)+'</span><span>Whish '+amount(r.whish)+'</span>'+(sh!==null?'<span>'+pct(sh)+'</span>':'')+'</div>'+
   (sh!==null&&!cls?'<i class="po-bd-bar" style="--bar:'+Math.max(0,Math.min(100,sh)).toFixed(1)+'%"></i>':'')+'</div>';
 };
 return '<div class="po-breakdown-list">'+(rows.length?rows.map(r=>row(r)).join(''):'<p class="po-bd-empty">'+esc(empty)+'</p>')+
  (total?row({label:'Total',...total},' total'):'')+'</div>';
}
function itemsTable(items,amount,{empty='No income recorded.',total=null}={}){
 return listHTML(items,amount,{empty,total,share:total&&total.total>0?r=>r.total/total.total*100:null});
}
function signed(amount,v){return v<0?'−'+amount(-v):amount(v);}
function dailyBars(days,amount,{value,title,note,second=null}){
 const shown=days.filter(d=>value(d)||(second&&second.value(d)));
 if(!shown.length)return '';
 // Both series share one money scale; each column is only as wide as its series needs.
 const peak=fn=>Math.max(1,...shown.map(d=>Math.abs(fn(d))));
 const a=peak(value),b=second?peak(second.value):0,share=second?Math.min(.75,Math.max(.25,b/(a+b))):0;
 const unit=second?Math.max(a/(1-share),b/share):a,max=unit*(1-share),max2=unit*share;
 return '<section class="panel po-report-trend'+(second?'':' single')+'"><div class="panel-head"><div><h2>'+esc(title)+'</h2><p>'+esc(note)+'</p></div></div><div class="po-report-trend-list"'+(second?' style="--first:'+(1-share).toFixed(3)+'fr;--second:'+share.toFixed(3)+'fr"':'')+'>'+
  shown.map(d=>'<div class="po-report-trend-row"><span>'+esc(d.date)+'</span><div><i style="--bar:'+Math.max(0,value(d)/max*100).toFixed(1)+'%"></i><small>'+signed(amount,value(d))+'</small></div>'+
   (second?'<div class="expense"><i style="--bar:'+Math.max(0,second.value(d)/max2*100).toFixed(1)+'%"></i><small>'+amount(second.value(d))+'</small></div>':'')+'</div>').join('')+
  '</div>'+(second?'<p class="management-note">Green: '+esc(second.first)+' · Amber: '+esc(second.label)+'</p>':'')+'</section>';
}

export function incomeExpenseHTML(s,{amount,summaryCard,title}){
 const status=statusHTML(s,'income and expenses');if(status)return status;
 const d=s.data;
 const cards='<section class="finance-grid four-up">'+
  summaryCard('Total income',amount(d.income.total),'Cash '+amount(d.income.cash)+' · Whish '+amount(d.income.whish),'wallet',true)+
  summaryCard('Total expenses',amount(d.expenses.total),'Cash '+amount(d.expenses.cash)+' · Whish '+amount(d.expenses.whish),'coins')+
  summaryCard('Net (income − expenses)',signed(amount,d.net),d.net>=0?'Money kept this period':'Spent more than received','activity')+
  summaryCard('Padel courts',amount(d.line('padel').total),'Courts + private clients','calendar')+'</section>';
 const lines='<article class="panel"><div class="panel-head"><div><h2>Income by business</h2><p>'+esc(title)+' · Cash and Whish received</p></div></div>'+
  listHTML(d.lines,amount,{empty:'No income recorded.',total:{label:'Total income',...d.income},share:l=>l.share})+'</article>';
 const exp='<article class="panel"><div class="panel-head"><div><h2>Expenses</h2><p>Cash paid from the cashbook and payments made from Whish</p></div></div>'+
  itemsTable(d.expenseItems,amount,{empty:'No expenses recorded.',total:d.expenses})+
  (d.transfers?'<p class="management-note">'+amount(d.transfers)+' was moved from Whish to the cash box. It is a transfer, so it is not counted as an expense or as extra income.</p>':'')+'</article>';
 const trend=dailyBars(d.days,amount,{value:x=>x.income.total,title:'Daily income vs expenses',note:'Cash + Whish per business day (Asia/Beirut)',second:{value:x=>x.expenses.total,label:'expenses',first:'income'}});
 return warnings(d)+cards+'<div class="po-breakdown-pair">'+lines+exp+'</div>'+trend+
  '<p class="management-note">Income is money received (Cash and Whish), not bookings or charges. Cafeteria Goods Sold is worked out from the closing cash count, like the daily cashbook. Cafeteria debt accounts are separate.</p>';
}

const LINE_VIEWS=Object.freeze({
 padel:{line:'padel',note:PADEL_NOTE,empty:'No padel income recorded.'},
 'club-a':{line:'club_a',note:CLUB_A_NOTE,empty:'No Club A income recorded.'},
 cafeteria:{line:'cafeteria',note:'Goods Sold (from the cash count), shop items and rentals',empty:'No cafeteria income recorded.'}
});
export function lineViewHTML(view,s,{amount,summaryCard,title}){
 const cfg=LINE_VIEWS[view];if(!cfg)return '';
 const status=statusHTML(s,'this report');if(status)return status;
 const d=s.data,l=d.line(cfg.line);
 const activeDays=d.days.filter(x=>x.lines[cfg.line]).length;
 const best=d.days.reduce((b,x)=>(x.lines[cfg.line]||0)>(b?.lines[cfg.line]||0)?x:b,null);
 const cards='<section class="finance-grid four-up">'+
  summaryCard(l.label,amount(l.total),cfg.note,'wallet',true)+
  summaryCard('Cash',amount(l.cash),'Received in cash','coins')+
  summaryCard('Whish',amount(l.whish),'Received on Whish','activity')+
  summaryCard('Share of all income',pct(l.share),activeDays?'Average '+amount(Math.round(l.total/activeDays))+' per active day':'No active days','calendar')+'</section>';
 const extra=cfg.line==='padel'?padelSplitHTML(l,amount):'';
 const table='<article class="panel"><div class="panel-head"><div><h2>'+esc(l.label)+' breakdown</h2><p>'+esc(title)+(best&&best.lines[cfg.line]?' · Best day '+esc(best.date)+' ('+amount(best.lines[cfg.line])+')':'')+'</p></div></div>'+itemsTable(l.items,amount,{empty:cfg.empty,total:l})+'</article>';
 const trend=dailyBars(d.days,amount,{value:x=>x.lines[cfg.line]||0,title:'Daily '+l.label.toLowerCase(),note:'Cash + Whish per business day (Asia/Beirut)'});
 const goods=cfg.line==='cafeteria'&&d.missingCountDays?'<p class="management-note">Goods Sold is only known on days with a closing cash count.</p>':'';
 return warnings(d)+cards+extra+table+trend+goods;
}
function padelSplitHTML(l,amount){
 const court=l.items.find(i=>i.id==='court')||{total:0},priv=l.items.find(i=>i.id==='private')||{total:0};
 const share=v=>l.total>0?Math.round(v/l.total*100):0;
 return '<section class="finance-grid po-padel-split">'+
  '<article class="summary-card"><div class="card-top"><span class="label">Court bookings</span></div><div class="metric num">'+amount(court.total)+'</div><div class="submetric">'+share(court.total)+'% of padel income</div></article>'+
  '<article class="summary-card"><div class="card-top"><span class="label">Private client payments</span></div><div class="metric num">'+amount(priv.total)+'</div><div class="submetric">'+share(priv.total)+'% · sessions and top-ups</div></article></section>';
}

// Export sections (PDF, Excel, CSV) in the same order as the report tabs:
// at a glance, businesses, each business on its own, expenses, then days.
// Amounts are converted with the export helpers' usd(); shares are percents.
export function breakdownSections(d,{section,col,usd}){
 const group='Overview';
 const money=[col('Cash (USD)','usd',1),col('Whish (USD)','usd',1),col('Total (USD)','usd',1)];
 const itemRows=(items,total)=>[...items.map(i=>[i.label,usd(i.cash),usd(i.whish),usd(i.total)]),['Total',usd(total.cash),usd(total.whish),usd(total.total)]];
 const pad=d.line('padel'),clubA=d.line('club_a'),cafe=d.line('cafeteria');
 const others=d.lines.filter(l=>!['padel','club_a','cafeteria'].includes(l.id)&&l.total);
 const otherTotal=others.reduce((t,l)=>({cash:t.cash+l.cash,whish:t.whish+l.whish,total:t.total+l.total}),{cash:0,whish:0,total:0});
 const counted=d.missingCountDays?d.missingCountDays+' day(s) had no closing cash count, so their Goods Sold is not included. ':'';
 const out=[
  {...section('glance','At a glance',[col('Measure','text',2),col('Amount (USD)','usd',1),col('Detail','text',2)],[
   ['Total income',usd(d.income.total),'Cash '+fmt(d.income.cash)+' · Whish '+fmt(d.income.whish)],
   ['Total expenses',usd(d.expenses.total),'Cash '+fmt(d.expenses.cash)+' · Whish '+fmt(d.expenses.whish)],
   ['Net (income − expenses)',usd(d.net),d.net>=0?'Money kept this period':'Spent more than received'],
   ['Padel courts',usd(pad.total),'Courts + private clients'],
   ['Club A',usd(clubA.total),CLUB_A_NOTE],
   ['Cafeteria & shop',usd(cafe.total),'Goods Sold + shop items']
  ],counted+'Income is money received (Cash and Whish), not bookings or charges.'),kind:'kpis',group},
  {...section('business','Income by business',[col('Business','text',2),...money,col('Share (%)','percent',.7)],
   [...d.lines.map(l=>[l.label,usd(l.cash),usd(l.whish),usd(l.total),l.share===null?null:Math.round(l.share*10)/10]),
    ['Total income',usd(d.income.cash),usd(d.income.whish),usd(d.income.total),d.income.total>0?100:null]],
   'Cash and Whish received in the period, by business.'),totalRow:true,group},
  {...section('padel','Padel courts',[col('Item','text',2),...money],itemRows(pad.items,pad),PADEL_NOTE+'.'),totalRow:true,group},
  {...section('club-a','Club A',[col('Item','text',2),...money],itemRows(clubA.items,clubA),CLUB_A_NOTE+'.'),totalRow:true,group},
  {...section('cafeteria','Cafeteria & shop',[col('Item','text',2),...money],itemRows(cafe.items,cafe),counted+'Goods Sold is worked out from the closing cash count, like the daily cashbook.'),totalRow:true,group}
 ];
 if(others.length)out.push({...section('other-income','Other income',[col('Item','text',2),...money],
  [...others.flatMap(l=>l.items.map(i=>[l.label+' · '+i.label,usd(i.cash),usd(i.whish),usd(i.total)])),['Total',usd(otherTotal.cash),usd(otherTotal.whish),usd(otherTotal.total)]],
  'Academy, other courts and other income.'),totalRow:true,group});
 out.push({...section('expense-breakdown','Expenses',[col('Expense','text',2),...money],itemRows(d.expenseItems,d.expenses),
  'Cash paid from the cashbook and payments made from Whish.'+(d.transfers?' '+fmt(d.transfers)+' moved from Whish to the cash box is a transfer, not an expense or extra income.':'')),totalRow:true,group});
 out.push({...section('daily-net','Daily income vs expenses',[col('Date','date',1.1),col('Income (USD)','usd',1),col('Expenses (USD)','usd',1),col('Net (USD)','usd',1),col('Cash count','text',1)],
  [...d.days.map(x=>[x.date,usd(x.income.total),usd(x.expenses.total),usd(x.net),x.counted?(x.negativeGoodsSold?'Difference to check':'Counted'):x.missingCount?'Missing':'—']),
   ['Total',usd(d.income.total),usd(d.expenses.total),usd(d.net),d.countedDays+' counted']],
  'Business days in Asia/Beirut. Cash + Whish.'),totalRow:true,group});
 return out;
}
const moneyText=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
function fmt(cents){return (cents<0?'−':'')+moneyText.format(Math.abs(cents)/100);}
