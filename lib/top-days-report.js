// Top 10 days report. Read-only; amounts are integer USD cents.
// Data comes from the report_daily_income RPC: one compact totals row per
// business day, so a whole year costs one small request. A loaded year is
// kept in memory and every month or quarter of that year is derived from it
// without another request. Nothing is fetched until the page is opened, and
// nothing refreshes in the background.
import {section,col,usd} from './report-export.js';

export const TOP_DAYS_LIMIT=10;
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
export const PERIOD_KINDS=Object.freeze(['month','quarter','year']);
export const CLUB_A_LABEL='Club A (PT Gym, Gymnastics, Classes)';
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const pad=n=>String(n).padStart(2,'0');
const lastDay=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate();
const int=v=>{const n=Number(v??0);if(!Number.isSafeInteger(n))throw Error('Invalid amount in report data.');return n;};

export function weekdayName(date){return WEEKDAYS[new Date(date+'T12:00:00Z').getUTCDay()];}
export const quarterOfMonth=month=>Math.floor((Number(month)-1)/3)+1;

// Calendar periods: Q1 = Jan–Mar, Q2 = Apr–Jun, Q3 = Jul–Sep, Q4 = Oct–Dec.
export function periodRange(kind,year,index=1){
 const y=Number(year),i=Number(index);
 if(!Number.isInteger(y)||y<2000||y>2100)throw Error('Choose a valid year.');
 if(kind==='year')return {start:y+'-01-01',end:y+'-12-31',label:String(y)};
 if(kind==='quarter'){
  if(!Number.isInteger(i)||i<1||i>4)throw Error('Choose a valid quarter.');
  const first=(i-1)*3+1,last=first+2;
  return {start:y+'-'+pad(first)+'-01',end:y+'-'+pad(last)+'-'+pad(lastDay(y,last)),label:'Q'+i+' '+y+' ('+MONTHS[first-1].slice(0,3)+'–'+MONTHS[last-1].slice(0,3)+')'};
 }
 if(kind==='month'){
  if(!Number.isInteger(i)||i<1||i>12)throw Error('Choose a valid month.');
  return {start:y+'-'+pad(i)+'-01',end:y+'-'+pad(i)+'-'+pad(lastDay(y,i)),label:MONTHS[i-1]+' '+y};
 }
 throw Error('Choose monthly, quarterly or yearly.');
}

// The range fetched for a year never asks for future days.
export function yearFetchRange(year,today){
 const start=year+'-01-01',end=year+'-12-31';
 if(today<start)throw Error('That year has not started yet.');
 return {start,end:today<end?today:end};
}

// One day's business total, Club A excluded.
// With a closing cash count, Cash = closing cash + cash expenses (the daily
// sheet's "total generated") less Whish money moved to the box, so calculated Goods Sold is included exactly as
// on the Arabic daily sheet. Without a count only recorded receipts are known.
// Whish deposits are added separately; cafeteria debt payments are excluded.
export function dayTotals(row){
 const r={};
 for(const k of ['cash_expense_cents','court_cash_cents','shop_cents','other_income_cents','club_a_cash_cents','coaching_cash_cents',
  'whish_court_cents','whish_coaching_cents','whish_shop_cents','whish_other_cents','whish_club_a_cents'])r[k]=int(row[k]);
 const counted=row.closing_cash_cents!==null&&row.closing_cash_cents!==undefined;
 const recordedCash=r.court_cash_cents+r.shop_cents+r.other_income_cents+r.club_a_cash_cents+r.coaching_cash_cents;
 // Whish moved to the cash box is in the count but is not income. Whish Goods
 // Sold is added in full below, so the whole transfer comes off here.
 const goodsSold=counted?int(row.closing_cash_cents)+r.cash_expense_cents-recordedCash-int(row.whish_to_cash_cents??0):null;
 const courts=r.court_cash_cents+r.whish_court_cents;
 const cafeteria=r.shop_cents+r.whish_shop_cents+(goodsSold??0);
 const coaching=r.coaching_cash_cents+r.whish_coaching_cents;
 const other=r.other_income_cents+r.whish_other_cents;
 return {date:String(row.day_date),weekday:weekdayName(String(row.day_date)),counted,goodsSold,
  courts,cafeteria,coaching,other,total:courts+cafeteria+coaching+other,
  clubA:r.club_a_cash_cents+r.whish_club_a_cents};
}

export function topDays(rows,start,end,limit=TOP_DAYS_LIMIT){
 const days=rows.filter(r=>r.day_date>=start&&r.day_date<=end).map(dayTotals);
 const active=days.filter(d=>d.total!==0||d.counted);
 const ranked=[...active].sort((a,b)=>b.total-a.total||a.date.localeCompare(b.date)).slice(0,limit)
  .map((d,i)=>({...d,rank:i+1}));
 const sum=k=>active.reduce((t,d)=>t+d[k],0);
 return {start,end,ranked,activeDays:active.length,uncountedDays:active.filter(d=>!d.counted).length,
  periodTotal:sum('total'),clubAExcluded:days.reduce((t,d)=>t+d.clubA,0),
  average:active.length?Math.round(sum('total')/active.length):0};
}

export function topDaysDocument(result,{label,kind,generated}){
 const columns=[col('#','number',.4),col('Date','date',1),col('Weekday','text',1),col('Total (USD)','usd',1.1),
  col('Courts (USD)','usd',1),col('Cafeteria & shop (USD)','usd',1.1),col('Coaching (USD)','usd',1),col('Academy & other (USD)','usd',1.1),col('Cash count','text',.9)];
 const rows=result.ranked.map(d=>[d.rank,d.date,d.weekday,usd(d.total),usd(d.courts),usd(d.cafeteria),usd(d.coaching),usd(d.other),d.counted?'Counted':'Missing']);
 const summary=section('top-days-summary','Period summary',[col('Measure','text',2),col('Value','text',1.4)],[
  ['Period',label],['Days with activity',String(result.activeDays)],
  ['Period total, Club A excluded',usd(result.periodTotal)],['Average day',usd(result.average)],
  [CLUB_A_LABEL+' left out',usd(result.clubAExcluded)],['Days without a closing cash count',String(result.uncountedDays)]
 ].map(([a,b])=>[a,typeof b==='number'?money.format(b):b]),'');
 return {mode:'top-10-days',title:'Top 10 days | '+label,start:result.start,end:result.end,generated,
  sections:[section('top-days','Top 10 days | '+label,columns,rows,
   'Ranked by total income per business day (Beirut), Cash and Whish together. '+CLUB_A_LABEL+' is left out. Cafeteria includes Goods Sold calculated from the closing cash count; days without a count show recorded receipts only. Cafeteria debt payments are not counted as income.'),summary],kind};
}

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function createTopDaysReport({api,today,canRead,owner,render}){
 const now=today();
 let scope=null,version=0,kind='month',year=Number(now.slice(0,4)),index=Number(now.slice(5,7));
 let loading=false,error='';
 const cache=new Map(); // year -> {rows,loadedAt}; cleared with the session.
 function reset(){version++;scope=null;loading=false;error='';cache.clear();}
 const allowed=()=>Boolean(scope&&scope===owner()&&canRead());
 function open(){
  if(scope!==owner()){reset();scope=owner();}
  const t=today();if(!cache.size){year=Number(t.slice(0,4));index=Number(t.slice(5,7));kind='month';}
 }
 async function load(force=false){
  if(!allowed()||loading)return;
  if(!force&&cache.has(year))return;
  const request=++version,requestedYear=year;loading=true;error='';render();
  try{
   const range=yearFetchRange(requestedYear,today());
   const rows=await api.rpc('report_daily_income',{p_start:range.start,p_end:range.end});
   if(!Array.isArray(rows))throw Error('Unexpected report response.');
   if(request===version&&allowed())cache.set(requestedYear,{rows,loadedAt:new Date()});
  }catch(e){
   if(request===version&&allowed())error=/report_daily_income|PGRST202|Could not find the function/i.test(String(e?.message))?
    'The Top 10 days database function is not installed yet.':(e?.message||'Unable to load the report.');
  }finally{if(request===version){loading=false;if(allowed())render();}}
 }
 // Changing period only re-reads when a different year is chosen.
 function change(key,value){
  if(!allowed()||loading)return false;
  if(key==='kind'&&PERIOD_KINDS.includes(value)){
   if(value==='quarter'&&kind==='month')index=quarterOfMonth(index);
   else if(value==='month'&&kind==='quarter')index=(index-1)*3+1;
   else if(value!=='year'&&kind==='year')index=value==='quarter'?quarterOfMonth(Number(today().slice(5,7))):Number(today().slice(5,7));
   kind=value;
  }else if(key==='year'){const y=Number(value);if(!Number.isInteger(y))return false;year=y;}
  else if(key==='index'){const i=Number(value);if(!Number.isInteger(i))return false;index=i;}
  else return false;
  error='';render();
  if(!cache.has(year))void load();
  return true;
 }
 function snapshot(){
  if(!allowed())return null;
  const range=periodRange(kind,year,kind==='year'?1:index),entry=cache.get(year);
  return {kind,year,index,loading,error,range,loadedAt:entry?.loadedAt||null,
   result:entry?topDays(entry.rows,range.start,range.end):null};
 }
 return {open,reset,load,change,snapshot};
}

// Page markup. Helpers come from app.js to keep the shared look.
export function topDaysPageHTML(s,{heading,btn,amount,today,canExport,summaryCard,firstYear=2026}){
 const disabled=s.loading?'disabled':'';
 const thisYear=Number(today().slice(0,4)),years=[];for(let y=thisYear;y>=firstYear;y--)years.push(y);
 const opt=(v,label,sel)=>'<option value="'+v+'" '+(String(v)===String(sel)?'selected':'')+'>'+esc(label)+'</option>';
 const periodSelect=s.kind==='month'?MONTHS.map((m,i)=>opt(i+1,m,s.index)).join(''):
  s.kind==='quarter'?[1,2,3,4].map(q=>opt(q,'Q'+q+' ('+MONTHS[(q-1)*3].slice(0,3)+'–'+MONTHS[(q-1)*3+2].slice(0,3)+')',s.index)).join(''):'';
 const exportButtons=canExport&&s.result&&!s.loading?
  btn('Export PDF','top-days-export-pdf','btn-primary')+btn('Excel','top-days-export-xlsx','btn-light')+btn('CSV','top-days-export-csv','btn-light'):'';
 const title=heading('Reports & Analytics','Top 10 days','The busiest days by total income. Club A (PT Gym, Gymnastics, Classes) is left out.',exportButtons);
 const toolbar='<section class="panel settings-box top-days-toolbar"><div class="form-cols">'+
  '<label class="form-field"><span>View</span><select class="form-input" id="top-days-kind" '+disabled+'>'+opt('month','Monthly',s.kind)+opt('quarter','Quarterly',s.kind)+opt('year','Yearly',s.kind)+'</select></label>'+
  '<label class="form-field"><span>Year</span><select class="form-input" id="top-days-year" '+disabled+'>'+years.map(y=>opt(y,y,s.year)).join('')+'</select></label>'+
  (periodSelect?'<label class="form-field"><span>'+(s.kind==='month'?'Month':'Quarter')+'</span><select class="form-input" id="top-days-index" '+disabled+'>'+periodSelect+'</select></label>':'')+
  '</div><div class="toolbar top-days-actions"><button type="button" class="btn btn-light" data-action="top-days-refresh" '+disabled+'>'+(s.loading?'Loading…':'Refresh')+'</button>'+
  '<span class="top-days-loaded">'+(s.loadedAt?'Loaded '+esc(s.loadedAt.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Beirut'}))+' · switching month or quarter in the same year uses no extra data':'')+'</span></div></section>';
 if(s.error)return title+toolbar+'<div class="notice warn" role="alert">'+esc(s.error)+'</div>';
 if(s.loading||!s.result)return title+toolbar+'<div class="panel-empty" role="status">Loading daily totals…</div>';
 const r=s.result;
 const cards='<section class="finance-grid four-up top-days-cards">'+
  summaryCard('Period total',amount(r.periodTotal),esc(s.range.label),'coins',true)+summaryCard('Average day',amount(r.average),r.activeDays+' active days','activity')+
  summaryCard('Best day',r.ranked[0]?amount(r.ranked[0].total):'—',r.ranked[0]?esc(r.ranked[0].weekday+' '+r.ranked[0].date):'No activity','calendar')+
  summaryCard('Club A left out',amount(r.clubAExcluded),'PT Gym, Gymnastics, Classes','wallet')+'</section>';
 const rows=r.ranked.map(d=>'<tr><td class="num top-days-rank">'+d.rank+'</td><td>'+esc(d.date)+'</td><td>'+esc(d.weekday)+'</td><td class="num"><strong>'+amount(d.total)+'</strong></td><td class="num">'+amount(d.courts)+'</td><td class="num">'+amount(d.cafeteria)+'</td><td class="num">'+amount(d.coaching)+'</td><td class="num">'+amount(d.other)+'</td><td>'+(d.counted?'Counted':'<span class="top-days-missing">Missing</span>')+'</td></tr>').join('');
 const table='<article class="panel"><div class="panel-head"><div><h2>Top 10 days · '+esc(s.range.label)+'</h2><p>Cash and Whish together, Beirut business days.</p></div></div>'+
  '<div class="data-table-wrap"><table class="data-table top-days-table"><thead><tr><th>#</th><th>Date</th><th>Day</th><th>Total</th><th>Courts</th><th>Cafeteria &amp; shop</th><th>Coaching</th><th>Academy &amp; other</th><th>Cash count</th></tr></thead><tbody>'+
  (rows||'<tr><td colspan="9">No recorded activity in this period.</td></tr>')+'</tbody></table></div>'+
  (r.uncountedDays?'<p class="club-insight-warn">'+r.uncountedDays+' day(s) have no closing cash count, so their Goods Sold is not included.</p>':'')+
  '<p class="club-insight-note">Cafeteria includes Goods Sold calculated from the closing cash count, as on the daily sheet. Cafeteria debt payments are not counted as income.</p></article>';
 return title+toolbar+cards+table;
}
