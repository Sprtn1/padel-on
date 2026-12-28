// Analytics over already-loaded records. No API, persistence, or account mutations.
import {addDays} from './date.js';
import {clubSetup} from './club-config.js';
import {privateBundleGroups,activePrivateBundle,privateBundleExpiry} from './private-history.js';

const cents=value=>Number(value||0);
const within=(row,start,end)=>!row.voided_at&&row.entry_date>=start&&row.entry_date<=end;
export function summarizePrivateAnalytics(entries,coaches,start,end){
 const coachById=new Map(coaches.map(c=>[c.id,c])),byCoach=new Map(),clients=new Map(),daily=new Map(),bundleCounts={...Object.fromEntries(clubSetup().bundle_sizes.map(n=>[n,0])),other:0};
 const t={sessions:0,clients:0,repeatClients:0,charges:0,sessionPayments:0,topups:0,refunds:0,bundleCounts,coaches:[],daily:[]};
 const dayFor=date=>{if(!daily.has(date))daily.set(date,{date,sessions:0,charges:0,sessionPayments:0,topups:0,refunds:0});return daily.get(date);};
 for(const row of entries){
  if(!within(row,start,end))continue;
  if(!['session','deposit','balance_close'].includes(row.entry_type))continue;
  const day=dayFor(row.entry_date);
  if(row.entry_type==='deposit'){t.topups+=cents(row.deposit_cents);day.topups+=cents(row.deposit_cents);continue;}
  if(row.entry_type==='balance_close'){t.refunds+=cents(row.session_fee_cents);day.refunds+=cents(row.session_fee_cents);continue;}
  const charge=cents(row.session_fee_cents),paid=cents(row.paid_cents);
  t.sessions++;t.charges+=charge;t.sessionPayments+=paid;day.sessions++;day.charges+=charge;day.sessionPayments+=paid;
  if(row.client_id)clients.set(row.client_id,(clients.get(row.client_id)||0)+1);
  const size=row.bundle_id&&Number(row.bundle_size)||'other';bundleCounts[size]=(bundleCounts[size]||0)+1;
  const id=row.coach_id||'unknown',coach=coachById.get(id),group=byCoach.get(id)||{id,name:coach?.name||'Unknown coach',category:coach?.category||'—',sessions:0,charges:0,sessionPayments:0,clients:new Set()};
  group.sessions++;group.charges+=charge;group.sessionPayments+=paid;if(row.client_id)group.clients.add(row.client_id);byCoach.set(id,group);
 }
 t.clients=clients.size;t.repeatClients=[...clients.values()].filter(n=>n>=2).length;t.receipts=t.sessionPayments+t.topups;
 t.coaches=[...byCoach.values()].map(c=>({...c,clients:c.clients.size})).sort((a,b)=>b.sessions-a.sessions||a.name.localeCompare(b.name));
 // The report range is day/week/month (at most 31 days); zero-activity days remain visible.
 for(let date=start;date<=end;date=addDays(date,1))t.daily.push(dayFor(date));
 return t;
}
export function summarizeCurrentBundles(entries,clients,today){
 const rowsByClient=new Map();
 for(const row of entries){if(row.voided_at||row.entry_date>today)continue;const rows=rowsByClient.get(row.client_id)||[];rows.push(row);rowsByClient.set(row.client_id,rows);}
 const counts={active:0,expiring:0,grace:0,review:0,frozen:0};
 for(const client of clients){
  if(client.deleted_at)continue;
  const group=activePrivateBundle(privateBundleGroups(rowsByClient.get(client.id)||[],client.opening_balance_cents));
  const expiry=privateBundleExpiry(group,today,client.bundle_freeze_history);
  if(expiry&&Object.hasOwn(counts,expiry.status))counts[expiry.status]++;
 }
 return counts;
}
export const PRODUCT_CATEGORIES=Object.freeze({grips:'Grips',balls:'Balls',racket_rental:'Racket rental'});
export function addRecordedProduct(products,row){
 if(!Object.hasOwn(PRODUCT_CATEGORIES,row.category)||row.voided_at)return;
 const item=products.get(row.category)||{id:row.category,label:PRODUCT_CATEGORIES[row.category],amount:0,transactions:0,quantity:0,missingQuantity:0};
 item.amount+=cents(row.amount_cents);item.transactions++;
 const qty=Number(row.quantity);if(Number.isSafeInteger(qty)&&qty>0)item.quantity+=qty;else item.missingQuantity++;
 products.set(row.category,item);
}
export function summarizeCafeteriaAnalytics(totals){
 const products=Array.isArray(totals.products)?totals.products:[];
 const category=new Map(totals.categories||[]);
 const counted=(totals.days||[]).filter(d=>d.generated!==null);
 const stock=cents(category.get('cafeteria_stock'));
 const recordedProducts=products.reduce((n,r)=>n+r.amount,0);
 return {products,stock,recordedProducts,goodsSold:totals.countedDays?totals.goodsSold:null,countedDays:totals.countedDays,missingCashDays:totals.missingCashDays,
  averageGoods:counted.length?Math.round(counted.reduce((n,d)=>n+cents(d.goodsSold),0)/counted.length):null,
  daily:counted.map(d=>({date:d.date,goodsSold:d.goodsSold})),topDay:counted.slice().sort((a,b)=>b.goodsSold-a.goodsSold||a.date.localeCompare(b.date))[0]||null};
}
// Percentage is meaningful only against a positive baseline. No fake infinity/zero.
export function relativeChange(primary,comparison){
 return Number.isFinite(primary)&&Number.isFinite(comparison)&&comparison>0?(primary-comparison)/comparison*100:null;
}
export function analyticsComparisonRows(primaryPrivate,comparedPrivate,primaryCafe,comparedCafe){
 const out=[],add=(key,label,kind,a,b)=>{if(Number.isFinite(a)&&Number.isFinite(b))out.push({key,label,kind,primary:a,comparison:b});};
 if(primaryPrivate&&comparedPrivate){
  for(const [key,label,kind] of [['sessions','Recorded private sessions','count'],['clients','Private clients with sessions','count'],['repeatClients','Private clients with multiple sessions','count'],['charges','Private session charges','money'],['sessionPayments','Private payments at sessions','money'],['topups','Private account top-ups','money'],['refunds','Private account refunds','money']])
   add('analytics-private-'+key,label,kind,primaryPrivate[key],comparedPrivate[key]);
 }
 if(primaryCafe&&comparedCafe){
  add('analytics-cafe-product','Direct recorded products / rentals','money',primaryCafe.recordedProducts,comparedCafe.recordedProducts);
  add('analytics-cafe-stock','Cafeteria stock payments','money',primaryCafe.stock,comparedCafe.stock);
  add('analytics-cafe-average','Average calculated Goods Sold per counted day','money',primaryCafe.averageGoods,comparedCafe.averageGoods);
 }
 return out;
}
