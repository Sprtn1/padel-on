// Cafeteria Sell tab: supermarket-style checkout inside Cafeteria Finances.
// Scan or tap items, adjust quantities, show the total in $ and L.L., take payment
// (cash, Whish, split, debt or family debt), then start the next customer.
// Supabase usage: the product list is kept on the device with its revision, so opening
// the tab costs one tiny "unchanged?" call and scanning costs nothing. A finished sale is
// one RPC. Prices are re-checked on the server; the device never decides the price.
import {searchProducts} from './pos-search.js';
import {beirutToday,parseCatalog,lbpAmount,formatLbp,formatUsd,posMoneyCents,findByBarcode,CAMERA_ICON} from './cafeteria-products.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const PAYMENTS=Object.freeze([['cash','Cash'],['whish','Whish'],['split','Cash + Whish'],['debt','Debt'],['family','Family debt']]);
// Payment keys on the counter computer (Jad, 2026-12-30): one press takes the payment and saves
// the sale. After any sale the next customer's basket opens by itself.
export const PAYMENT_KEYS=Object.freeze({F9:'cash',F8:'whish',F7:'family'});
export const NEXT_CUSTOMER_MS=2000;
export const MAX_QTY=999;
// Price options at checkout. Club A and Pro Swim pay a set % of the normal price (80% by
// default); staff pay the product's cost. The server applies the same rule.
export const PRICE_LISTS=Object.freeze([['regular','Regular'],['club_a','Club A'],['pro_swim','Pro Swim'],['staff','Staff (cost)']]);
export function unitPrice(product,list='regular',memberPct=80){
 if(!product)return null;
 if(list==='club_a'||list==='pro_swim')return Math.max(1,Math.round(product.price_cents*memberPct/100));
 if(list==='staff')return Number.isSafeInteger(product.cost_cents)&&product.cost_cents>0?product.cost_cents:null;
 return product.price_cents;
}
export const priceListLabel=(list,memberPct=80)=>list==='club_a'?'Club A ('+memberPct+'%)':list==='pro_swim'?'Pro Swim ('+memberPct+'%)':list==='staff'?'Staff (cost price)':'Regular';
const CACHE_PREFIX='padelon_pos_catalog_v1:';
const SCANNER_KEY='padelon_pos_scanner_v1';
const SALES_HIDDEN_KEY='padelon_pos_sales_hidden_v1';

export function clampQty(value){
 const n=Math.floor(Number(value));
 if(!Number.isFinite(n)||n<0)return 0;
 return Math.min(MAX_QTY,n);
}
// Basket is [{id,qty}] in the order items were first added.
export function basketAdd(basket,id,qty=1){
 const i=basket.findIndex(line=>line.id===id);
 if(i<0)return [...basket,{id,qty:clampQty(qty)||1}];
 return basket.map((line,j)=>j===i?{...line,qty:clampQty(line.qty+qty)||1}:line);
}
export function basketSetQty(basket,id,qty){
 const n=clampQty(qty);
 return n?basket.map(line=>line.id===id?{...line,qty:n}:line):basket.filter(line=>line.id!==id);
}
export function basketLines(basket,products,list='regular',memberPct=80){
 const byId=new Map(products.map(p=>[p.id,p]));
 return basket.map(line=>{
  const p=byId.get(line.id);
  if(!p)return {...line,product:null,unit:0,amount:0,missing:true};
  const unit=unitPrice(p,list,memberPct);
  return {...line,product:p,unit:unit||0,amount:(unit||0)*line.qty,missing:p.archived||!unit,noCost:!p.archived&&!unit};
 });
}
// L.L. total of a basket. The rounding step applies to each product's normal price; Club A and
// Pro Swim then pay their % of that rounded price and the total is not rounded again, so 80%
// of a 100,000 item is 80,000 (Jad, 2026-12-23). Staff pay cost, rounded on the total.
// The server saves the same amount. `step` is the smallest L.L. step for change.
export function unitLbp(product,list,{lbpRate,lbpRoundTo,memberPct=80}){
 const normal=lbpAmount(product.price_cents,lbpRate,lbpRoundTo)||lbpAmount(product.price_cents,lbpRate);
 return list==='club_a'||list==='pro_swim'?Math.round(normal*memberPct/100):normal;
}
export function basketLbp(lines,list,catalog){
 const {lbpRate,lbpRoundTo}=catalog;
 if(list==='staff')return {total:lbpAmount(basketTotal(lines),lbpRate,lbpRoundTo),step:lbpRoundTo};
 return {total:lines.reduce((t,l)=>t+(l.product?unitLbp(l.product,list,catalog)*l.qty:0),0),
  step:list==='regular'?lbpRoundTo:Math.min(lbpRoundTo,1000)};
}
export const basketTotal=lines=>lines.reduce((t,l)=>t+l.amount,0);
export const basketCount=basket=>basket.reduce((t,l)=>t+l.qty,0);

// Optional money a customer hands over, in $ and/or L.L.; change shown both ways.
export function changeDue(totalCents,receivedUsd,receivedLbp,rate,roundTo,totalLbp=lbpAmount(totalCents,rate,roundTo)){
 const usd=String(receivedUsd??'').trim(),lbpText=String(receivedLbp??'').replace(/[,\s]/g,'');
 if(!usd&&!lbpText)return null;
 let usdCents=0,lbp=0;
 if(usd){try{usdCents=posMoneyCents(usd);}catch{if(!/^0*(\.0*)?$/.test(usd))return {error:'Enter the dollars received, for example 5 or 5.50.'};}}
 if(lbpText){lbp=Number(lbpText);if(!Number.isSafeInteger(lbp)||lbp<0)return {error:'Enter the lira received as a whole number.'};}
 if(!lbp){
  const change=usdCents-totalCents;
  return {short:change<0,usdCents:Math.abs(change),lbp:lbpAmount(Math.abs(change),rate,roundTo)};
 }
 // Mixed or lira payment: work in lira, then convert the change back to dollars.
 const receivedLbpTotal=Math.round(usdCents*rate/100)+lbp;
 const diff=receivedLbpTotal-totalLbp;
 const step=Number(roundTo)||1;
 return {short:diff<0,lbp:Math.round(Math.abs(diff)/step)*step,usdCents:Math.round(Math.abs(diff)*100/rate)};
}
// Cash + Whish: staff enter either side and the other side is worked out. With both entered,
// the cash is compared with what Whish leaves to pay. `whish` and `cash` are what the sale
// records; change is given back from the cash, so it is never counted as income.
export function splitParts(totalCents,whishText,{usd='',lbp='',rate=0,roundTo=1,totalLbp=lbpAmount(totalCents,rate,roundTo)}={}){
 const raw=String(whishText??'').trim();
 let whish=0;
 if(raw){
  try{whish=posMoneyCents(raw);}catch{return {error:'Enter the Whish amount in dollars, for example 5 or 5.50.'};}
  if(whish>=totalCents)return {error:'The Whish part must be less than the total. Use Whish for the full amount.'};
 }
 // The lira left after Whish is the same share of the lira total as the dollars left.
 const cashLbp=raw?Math.round(totalLbp*(totalCents-whish)/totalCents/roundTo)*roundTo:totalLbp;
 const given=changeDue(totalCents-whish,usd,lbp,rate,roundTo,cashLbp);
 if(given?.error)return {error:given.error};
 if(raw){
  const parts={whish,cash:totalCents-whish,cashLbp};
  if(!given)return {...parts,need:'cash'};
  // A lira gap smaller than the rounding step counts as paid.
  if(given.short&&(given.lbp||!String(lbp??'').trim()))return {...parts,need:'more',left:given};
  return {...parts,need:'',change:given.short?null:given};
 }
 if(!given)return {empty:true,error:'Enter the cash given or the Whish amount.'};
 let cash=0;
 try{cash=posMoneyCents(usd);}catch{}
 cash+=Math.round(Number(String(lbp??'').replace(/[,\s]/g,''))*100/(rate||1));
 if(cash<1)return {empty:true,error:'Enter the cash given or the Whish amount.'};
 if(!given.short||cash>=totalCents)return {error:'The cash covers the total. Enter the Whish amount too, or choose Cash.'};
 return {whish:totalCents-cash,cash,need:'whish'};
}
export function saleRequest({saleId,date,lines,total,payment,whishText,cashGiven,debtPersonId,priceList='regular'}){
 if(!lines.length)throw Error('Scan or tap at least one item.');
 if(!PRICE_LISTS.some(([id])=>id===priceList))throw Error('Choose a price.');
 const noCost=lines.filter(l=>l.noCost);
 if(noCost.length)throw Error('No cost price for '+noCost.map(l=>l.product.name).join(', ')+'. Ask an administrator to add it, or use another price.');
 if(lines.some(l=>l.missing))throw Error('Remove items that are no longer for sale.');
 if(!PAYMENTS.some(([id])=>id===payment))throw Error('Choose how the customer is paying.');
 let whish=0;
 if(payment==='split'){
  const parts=splitParts(total,whishText,cashGiven);
  if(parts.error)throw Error(parts.error);
  if(parts.need==='more')throw Error('Still to pay: '+formatUsd(parts.left.usdCents)+'. Take it in cash or by Whish, then update the amounts.');
  whish=parts.whish;
 }
 if(payment==='debt'&&!debtPersonId)throw Error('Choose the account to charge.');
 return {p_sale_id:saleId,p_entry_date:date,p_lines:lines.map(l=>({product_id:l.id,quantity:l.qty})),
  p_expected_total_cents:total,p_payment:payment,p_whish_cents:whish,p_debt_person_id:payment==='debt'?debtPersonId:null,p_price_list:priceList};
}
function readJSON(storage,key){try{const v=storage?.getItem(key);return v?JSON.parse(v):null;}catch{return null;}}
function writeJSON(storage,key,value){try{storage?.setItem(key,JSON.stringify(value));}catch{}}

// Cash part of the day's non-voided scanned sales, less cash refunds given that day; the rest
// of Goods Sold was not scanned.
export function goodsSoldBreakdown(goodsSold,sales,refunds=[]){
 if(goodsSold==null||!Array.isArray(sales))return null;
 const scanned=sales.filter(s=>!s.voided_at).reduce((t,s)=>t+Number(s.cash_cents||0),0)-refundSum(refunds,'cash');
 const rest=goodsSold-scanned;
 return {scanned,unscanned:Math.max(0,rest),short:Math.max(0,-rest)};
}
// Refunds (Jad, 2026-12-23): items brought back from a sale. The sale never changes; a refund
// is its own record on the day the money is given back, so a closed day stays closed.
const REFUND_FIELDS='id,sale_id,sale_date,invoice_no,entry_date,method,total_cents,total_lbp,reason,created_at,voided_at,void_reason,cafeteria_pos_refund_lines(line_no,product_name,quantity,amount_cents)';
const activeRefunds=refunds=>(refunds||[]).filter(r=>!r.voided_at);
export const refundSum=(refunds,method=null)=>activeRefunds(refunds).filter(r=>!method||r.method===method).reduce((t,r)=>t+Number(r.total_cents||0),0);
// The lines of a sale with how many of each can still be returned.
export function refundableLines(sale,refunds){
 const back=new Map();
 for(const r of activeRefunds(refunds))if(r.sale_id===sale.id)for(const l of r.cafeteria_pos_refund_lines||[])back.set(l.line_no,(back.get(l.line_no)||0)+Number(l.quantity));
 return (sale.cafeteria_pos_sale_lines||[]).slice().sort((a,b)=>a.line_no-b.line_no).map(l=>({...l,left:Math.max(0,Number(l.quantity)-(back.get(l.line_no)||0))}));
}
// What to give back for the chosen quantities ({line_no: quantity}). The L.L. amount follows the
// rounding of the sale and never passes what is left of it; the server saves the same amounts.
export function refundAmount(sale,refunds,qty,memberPct=80){
 const lines=refundableLines(sale,refunds).map(l=>({...l,back:Math.min(l.left,clampQty(qty?.[l.line_no]))})).filter(l=>l.back>0);
 const cents=lines.reduce((t,l)=>t+Number(l.unit_price_cents)*l.back,0);
 const prior=activeRefunds(refunds).filter(r=>r.sale_id===sale.id);
 const lbpLeft=Number(sale.total_lbp||0)-prior.reduce((t,r)=>t+Number(r.total_lbp||0),0);
 const rate=Number(sale.lbp_rate),step=Number(sale.lbp_round_to)||1,list=sale.price_list||'regular';
 let lbp;
 if(refundSum(prior)+cents===Number(sale.total_cents))lbp=lbpLeft;
 else if(list==='staff')lbp=lbpAmount(cents,rate,step);
 else{
  const pct=list==='regular'?100:memberPct;
  lbp=lines.reduce((t,l)=>t+unitLbp({price_cents:Math.round(l.unit_price_cents*100/pct)},list,{lbpRate:rate,lbpRoundTo:step,memberPct:pct})*l.back,0);
 }
 return {lines,cents,lbp:Math.max(0,Math.min(lbp,lbpLeft))};
}
const SALE_FIELDS='id,entry_date,invoice_no,payment,price_list,total_cents,cash_cents,whish_cents,debt_cents,family_cents,total_lbp,lbp_rate,lbp_round_to,created_at,voided_at,void_reason,cafeteria_pos_sale_lines(line_no,product_name,quantity,unit_price_cents,amount_cents)';
// Long names like "Nescafe/Coffee/Tea/Hot Chocolate" may wrap after each slash.
const PIN_ICON='<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M14.5 2.5l7 7-2.1.7-3.6 3.6.4 4.6-1.6 1.6-4.2-4.2-5.6 5.6-1.4-1.4 5.6-5.6-4.2-4.2 1.6-1.6 4.6.4 3.6-3.6z"/></svg>';
export const breakable=name=>esc(name).replace(/\//g,'/<wbr>');
// Quick-tap buttons grouped by product category, categories A to Z, names A to Z inside.
// Pinned products (shared by all staff) come first under "Pinned" and leave their category.
export const PINNED_GROUP='Pinned';
export function quickGroups(products){
 const by=new Map();
 const cmpName=(a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'});
 const pinned=products.filter(p=>p.pinned).sort(cmpName);
 for(const p of products){if(p.pinned)continue;const c=String(p.category||'').trim()||'Other';if(!by.has(c))by.set(c,[]);by.get(c).push(p);}
 const cmp=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'});
 const groups=[...by].sort(([a],[b])=>cmp(a,b)).map(([category,items])=>({category,items:items.sort((a,b)=>cmp(a.name,b.name))}));
 return pinned.length?[{category:PINNED_GROUP,pinned:true,items:pinned},...groups]:groups;
}
// Category buttons above the product tiles: All, Pinned (when there are pins), then each
// category A to Z. A pinned product also stays in its own category.
export const productCategory=p=>String(p.category||'').trim()||'Other';
export function categoryChips(products){
 const names=[...new Set(products.map(productCategory))].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
 return [{key:'all',label:'All'},...(products.some(p=>p.pinned)?[{key:'pinned',label:PINNED_GROUP,pinned:true}]:[]),...names.map(n=>({key:'cat:'+n,label:n}))];
}
export function tilesFor(products,key='all'){
 if(key==='pinned')return products.filter(p=>p.pinned).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));
 if(key.startsWith('cat:'))return quickGroups(products.filter(p=>productCategory(p)===key.slice(4))).flatMap(g=>g.items);
 return quickGroups(products).flatMap(g=>g.items);
}
// Open tabs (Jad, 2026-12-22): a basket named after a person or a court stays open, on every
// staff phone, until it is paid. The server keeps only product ids and quantities.
export const TAB_FIELDS='id,name,lines,price_list,version,created_at';
export function parseTab(r){
 const basket=(Array.isArray(r?.lines)?r.lines:[]).map(l=>({id:String(l?.product_id||''),qty:clampQty(Number(l?.quantity))})).filter(l=>l.id&&l.qty);
 return {id:String(r.id),name:String(r.name||'').slice(0,40),basket,priceList:PRICE_LISTS.some(([id])=>id===r.price_list)?r.price_list:'regular',
  version:Number(r.version)||1,saved:true,createdAt:String(r.created_at||'')};
}
export const tabLines=basket=>basket.map(l=>({product_id:l.id,quantity:l.qty}));
export function createCafeteriaPos({api,toast,rerender:drawPage,redrawTyping=drawPage,typingDelay=200,onNextCustomer=null,fullscreen=()=>false,owner,canSell,canDebt,canView=canSell,canVoid=()=>false,today=()=>beirutToday(),camera=()=>Boolean(globalThis.navigator?.mediaDevices?.getUserMedia),storage=globalThis.localStorage,uuid=()=>crypto.randomUUID(),saveDelay=1200,timers=globalThis}){
 const state={catalog:null,checking:false,error:'',basket:[],payment:'',whish:'',receivedUsd:'',receivedLbp:'',debtPersonId:'',
  debtPeople:null,debtLoading:false,search:'',quickFilter:'',category:'all',saving:false,saleId:uuid(),lastSale:null,scope:null,day:null,voidId:null,viewId:null,refund:null,undoId:null,priceList:'regular',changeNote:null,
  scanner:readJSON(storage,SCANNER_KEY)===true,salesHidden:readJSON(storage,SALES_HIDDEN_KEY)===true,...tabDefaults()};
 function tabDefaults(){return {tabs:null,tabsLoading:false,tabsError:'',tabsAt:0,activeTab:null,walkIn:null,naming:'',tabName:'',tabDirty:false,tabSaving:false,tabSaveError:''};}
 // A scanner types a barcode as 13 separate keys. Drawing the page for each one made a scan take
 // seconds on the counter computer, so typed searches are drawn once, when the typing pauses.
 let typingTimer=null;
 function cancelTyping(){if(typingTimer!==null){timers.clearTimeout(typingTimer);typingTimer=null;}}
 function rerender(){cancelTyping();drawPage();}
 function redrawAfterTyping(){cancelTyping();typingTimer=timers.setTimeout(()=>{typingTimer=null;redrawTyping();},typingDelay);}
 // The saved invoice shows briefly, then the next customer starts without a press. Scanning,
 // browsing sales or pressing Next customer first makes the waiting timer do nothing.
 let nextTimer=null;
 function cancelNext(){if(nextTimer!==null){timers.clearTimeout(nextTimer);nextTimer=null;}}
 function scheduleNext(sale){
  cancelNext();
  nextTimer=timers.setTimeout(()=>{
   nextTimer=null;
   if(state.lastSale!==sale)return;
   state.lastSale=null;state.viewId=null;
   if(onNextCustomer)onNextCustomer();else rerender();
  },NEXT_CUSTOMER_MS);
 }
 let version=0,saveTimer=null,savePromise=null,tabsTicket=0;
 const cacheKey=()=>CACHE_PREFIX+(owner()||'');
 function reset(){cancelTyping();version++;Object.assign(state,{catalog:null,checking:false,error:'',basket:[],payment:'',whish:'',receivedUsd:'',receivedLbp:'',
  debtPersonId:'',debtPeople:null,debtLoading:false,search:'',quickFilter:'',category:'all',saving:false,saleId:uuid(),lastSale:null,scope:null,day:null,voidId:null,viewId:null,refund:null,undoId:null,priceList:'regular',changeNote:null,...tabDefaults()});cancelNext();
  if(saveTimer){timers.clearTimeout(saveTimer);saveTimer=null;}savePromise=null;tabsTicket++;}
 function ensureScope(){if(state.scope!==owner()){reset();state.scope=owner();}}
 // Use the device copy at once, then ask the server whether it is still current.
 async function load(force=false){
  ensureScope();
  if(!canSell())return;
  void loadTabs(force);
  if(state.checking)return;
  if(!state.catalog){const cached=readJSON(storage,cacheKey());if(cached?.products&&Number.isSafeInteger(cached.revision))state.catalog=cached;}
  if(state.catalog&&state.catalogCheckedAt&&!force&&Date.now()-state.catalogCheckedAt<60000)return;
  const ticket=++version;state.checking=true;
  try{
   const result=parseCatalog(await api.rpc('cafeteria_pos_catalog',{p_known_revision:state.catalog?.revision??null,p_include_archived:false}));
   if(ticket!==version)return;
   if(!result.unchanged){state.catalog=result;writeJSON(storage,cacheKey(),result);}
   state.catalogCheckedAt=Date.now();state.error='';
  }catch(e){
   if(ticket===version)state.error=/cafeteria_pos_catalog|PGRST202|Could not find the function/i.test(String(e?.message))?
    'Selling is not switched on yet (the database update is not installed).':(state.catalog?'Could not check for price changes. Using the saved product list.':(e?.message||'Unable to load products.'));
  }finally{if(ticket===version){state.checking=false;rerender();}}
 }
 // The day's sales: read once when Summary or Transactions is shown, kept up to date locally
 // after this device's own sales, and re-read only on Refresh or a date change.
 let dayVersion=0;
 async function loadDay(date,force=false){
  ensureScope();
  if(!canView()||!date)return;
  if(!force&&state.day&&state.day.date===date&&(state.day.rows||state.day.loading))return;
  const ticket=++dayVersion;state.day={date,rows:state.day?.date===date?state.day.rows:null,refunds:state.day?.date===date?state.day.refunds:[],loading:true,error:''};
  try{
   // Refunds of this day's sales plus refunds given on this day for older sales: usually no rows.
   const [rows,refunds]=await Promise.all([
    api.listAll('cafeteria_pos_sales','entry_date=eq.'+date+'&order=invoice_no.desc',{select:SALE_FIELDS,cache:false}),
    api.listAll('cafeteria_pos_refunds','or=(entry_date.eq.'+date+',sale_date.eq.'+date+')&order=created_at.asc',{select:REFUND_FIELDS,cache:false})]);
   if(ticket===dayVersion)state.day={date,rows:Array.isArray(rows)?rows:[],refunds:Array.isArray(refunds)?refunds:[],loading:false,error:''};
  }catch(e){
   if(ticket===dayVersion)state.day={date,rows:null,loading:false,error:/cafeteria_pos_(sales|refunds)|PGRST|does not exist/i.test(String(e?.message))?'Scanned sales are not switched on yet.':(e?.message||'Could not load sales.')};
  }finally{if(ticket===dayVersion)rerender();}
 }
 function ensureDay(date){if(canView()&&(!state.day||state.day.date!==date))void loadDay(date);}
 function invalidateDay(){state.day=null;}
 const products=()=>state.catalog?.products||[];
 const lines=()=>basketLines(state.basket,products(),state.priceList,state.catalog?.memberPct||80);
 const cashGiven=()=>{const lira=basketLbp(lines(),state.priceList,state.catalog);return {usd:state.receivedUsd,lbp:state.receivedLbp,rate:state.catalog.lbpRate,roundTo:lira.step,totalLbp:lira.total};};
 const cashChange=total=>{const g=cashGiven();return changeDue(total,g.usd,g.lbp,g.rate,g.roundTo,g.totalLbp);};
 function basketChanged(){state.lastSale=null;markTabDirty();}
 function add(id,qty=1){
  const p=products().find(x=>x.id===id&&!x.archived);
  if(!p)throw Error('This product is not for sale.');
  state.basket=basketAdd(state.basket,id,qty);basketChanged();state.search='';state.viewId=null;
  return p;
 }
 // A scanner types the code and presses Enter. Text that is not a barcode searches by name.
 function scan(value){
  const text=String(value??'').trim();
  if(!text)return null;
  const byCode=findByBarcode(products(),text);
  if(byCode){add(byCode.id);rerender();return byCode;}
  const found=searchProducts(products().filter(p=>!p.archived),text,8),matches=found.items;
  // Only an exact single match is added straight away; close guesses wait for a tap.
  if(matches.length===1&&!found.close){add(matches[0].id);rerender();return matches[0];}
  // An unknown barcode is not kept in the box: the next scan would be typed onto it.
  const unknownCode=!matches.length&&/^[0-9]{6,}$/.test(text);
  state.search=unknownCode?'':text;rerender();
  if(!matches.length)throw Error(unknownCode?'Unknown barcode '+text+'. Ask an administrator to add it in Cafeteria Products.':'No product matches "'+text+'".');
  return null;
 }
 function searchResults(text=state.search){
  return searchProducts(products().filter(p=>!p.archived),text,8).items;
 }
 function setField(name,value){
  const text=String(value??'').slice(0,40);
  if(name==='whish')state.whish=text;
  else if(name==='received-usd')state.receivedUsd=text;
  else if(name==='received-lbp')state.receivedLbp=text;
  else if(name==='search')state.search=String(value??'').slice(0,80);
  else if(name==='quick-filter')state.quickFilter=String(value??'').slice(0,60);
  else if(name==='tab-name')state.tabName=String(value??'').slice(0,40);
  else if(name==='debt-person')state.debtPersonId=String(value||'');
  else if(name==='scanner'){state.scanner=Boolean(value);writeJSON(storage,SCANNER_KEY,state.scanner);}
  else return false;
  if(name==='search'||name==='quick-filter')redrawAfterTyping();
  else rerender();
  return true;
 }
 function setQty(id,qty){state.basket=basketSetQty(state.basket,id,qty);basketChanged();rerender();}
 async function loadDebtPeople(){
  if(state.debtPeople||state.debtLoading||!canDebt())return;
  state.debtLoading=true;rerender();
  try{
   const rows=await api.listAll('cafeteria_debt_people','active=eq.true&deleted_at=is.null&order=name.asc',{select:'id,name'});
   state.debtPeople=Array.isArray(rows)?rows.map(r=>({id:String(r.id),name:String(r.name)})):[];
  }catch(e){toast(e.message||'Could not load accounts.',true);}
  finally{state.debtLoading=false;rerender();}
 }
 function clear(){state.basket=[];state.payment='';state.whish='';state.receivedUsd='';state.receivedLbp='';state.debtPersonId='';state.search='';state.saleId=uuid();state.lastSale=null;state.priceList='regular';}
 // Pin or unpin a product for every staff device: one small request, then a catalog re-read
 // so this device has the new revision (other devices pick it up within a minute).
 async function togglePin(id){
  const p=products().find(x=>x.id===id&&!x.archived);
  if(!p)throw Error('This product is not for sale.');
  const next=!p.pinned;
  p.pinned=next;rerender();
  try{await api.rpc('cafeteria_pos_set_pinned',{p_product_id:id,p_pinned:next});}
  catch(e){p.pinned=!next;rerender();throw e;}
  writeJSON(storage,cacheKey(),state.catalog);
  void load(true);
 }
 // ---- Open tabs ----
 const activeTabRow=()=>state.activeTab?state.tabs?.find(t=>t.id===state.activeTab)||null:null;
 const tabCode=e=>String(e?.message||'').match(/(TAB_CHANGED|TAB_CLOSED):\s*(.*)$/);
 function resetPayment(){Object.assign(state,{payment:'',whish:'',receivedUsd:'',receivedLbp:'',debtPersonId:'',search:'',lastSale:null,viewId:null,voidId:null});}
 // Read the open tabs: once when the Sell tab opens, then at most once a minute, on Refresh,
 // or after another phone changed a tab. Edits on this phone are kept until they are saved.
 async function loadTabs(force=false){
  if(!canSell()||state.tabsLoading)return;
  if(!force&&state.tabs&&Date.now()-state.tabsAt<60000)return;
  const ticket=++tabsTicket;state.tabsLoading=true;
  try{
   const rows=await api.listAll('cafeteria_pos_open_tabs','order=created_at.asc',{select:TAB_FIELDS,cache:false});
   if(ticket!==tabsTicket)return;
   const fresh=(Array.isArray(rows)?rows:[]).map(parseTab);
   const local=state.tabs||[],active=activeTabRow();
   const merged=fresh.map(t=>{
    const mine=local.find(x=>x.id===t.id);
    return mine&&mine.id===state.activeTab&&(state.tabDirty||state.tabSaving)?mine:t;
   });
   for(const t of local)if(!t.saved&&!merged.some(x=>x.id===t.id))merged.push(t);
   state.tabs=merged;
   if(active){
    const now=merged.find(t=>t.id===active.id);
    if(!now){toast('The tab “'+active.name+'” was closed on another phone.');leaveTab(true);}
    else if(now!==active){state.basket=now.basket.map(l=>({...l}));state.priceList=now.priceList;}
   }
   state.tabsAt=Date.now();state.tabsError='';
  }catch(e){
   if(ticket===tabsTicket)state.tabsError=/cafeteria_pos_open_tabs|PGRST205|does not exist/i.test(String(e?.message))?
    'Open tabs are not switched on yet (the database update is not installed).':'Could not load open tabs. '+(e?.message||'');
  }finally{if(ticket===tabsTicket){state.tabsLoading=false;rerender();}}
 }
 function markTabDirty(){
  const t=activeTabRow();
  if(!t)return;
  t.basket=state.basket.map(l=>({...l}));t.priceList=state.priceList;state.tabDirty=true;
  if(saveTimer)timers.clearTimeout(saveTimer);
  saveTimer=timers.setTimeout(()=>{saveTimer=null;void flushTab().catch(e=>toast(e.message||'Could not save the tab.',true));},saveDelay);
 }
 // Save the open tab now (one small request). Only the version this phone last saw is
 // replaced, so two phones adding to the same tab never overwrite each other silently.
 async function flushTab({selling=false}={}){
  if(saveTimer){timers.clearTimeout(saveTimer);saveTimer=null;}
  while(savePromise)await savePromise.catch(()=>{});
  const t=activeTabRow();
  if(!t||!state.tabDirty)return;
  state.tabDirty=false;state.tabSaving=true;
  const sent={basket:t.basket,priceList:t.priceList,name:t.name};
  savePromise=(async()=>{
   try{
    const r=await api.rpc('cafeteria_pos_tab_save',{p_id:t.id,p_name:sent.name,p_lines:tabLines(sent.basket),p_price_list:sent.priceList,p_version:t.saved?t.version:null});
    t.version=Number(r?.version)||t.version+1;t.saved=true;state.tabSaveError='';
   }catch(e){
    const code=tabCode(e);
    if(code){
     state.tabSaveError='';
     if(code[1]==='TAB_CLOSED'&&selling)throw Object.assign(Error(code[2]),{tabClosed:true});
     if(code[1]==='TAB_CLOSED'){state.tabs=(state.tabs||[]).filter(x=>x.id!==t.id);if(state.activeTab===t.id)leaveTab(true);throw Object.assign(Error('The tab “'+t.name+'” is already closed. '+code[2]),{status:409});}
     state.tabSaving=false;state.tabDirty=false;state.tabsAt=0;await loadTabs(true);
     throw Object.assign(Error('Another phone changed the tab “'+t.name+'”. Showing its latest items. Add your item again if it is missing.'),{status:409});
    }
    state.tabDirty=true;state.tabSaveError='Not saved yet. It will try again with the next change.';
    if(!t.saved&&e?.status){state.tabs=(state.tabs||[]).filter(x=>x.id!==t.id);if(state.activeTab===t.id)leaveTab(false);state.tabDirty=false;state.tabSaveError='';}
    throw e;
   }
  })();
  try{await savePromise;}finally{savePromise=null;state.tabSaving=false;rerender();}
 }
 // Back to the walk-in basket (sales that are paid at once). keepEmpty drops the tab's items.
 function leaveTab(keepEmpty){
  const w=state.walkIn||{basket:[],priceList:'regular',saleId:uuid()};
  if(!keepEmpty){const t=activeTabRow();if(t&&!t.saved){w.basket=t.basket.map(l=>({...l}));w.priceList=t.priceList;}}
  state.activeTab=null;state.walkIn=null;state.tabDirty=false;
  state.basket=w.basket;state.priceList=w.priceList;state.saleId=w.saleId;resetPayment();
 }
 async function switchTab(id){
  if(id&&id===state.activeTab){resetPayment();state.naming='';rerender();return;}
  const target=id?(state.tabs||[]).find(t=>t.id===id):null;
  if(id&&!target)throw Error('This tab is no longer open. Press Refresh.');
  if(state.activeTab){try{await flushTab();}catch(e){toast(e.message||'Could not save the tab.',true);}}
  else state.walkIn={basket:state.basket,priceList:state.priceList,saleId:state.saleId};
  state.naming='';
  if(!target){leaveTab(false);rerender();return;}
  state.activeTab=target.id;state.basket=target.basket.map(l=>({...l}));state.priceList=target.priceList;state.saleId=target.id;resetPayment();
  rerender();
 }
 // Name the basket after a person or a court. A new tab takes the items already in the
 // walk-in basket, so a started order can be kept open.
 async function submitTab(){
  if(!canSell())throw Error('You do not have permission to record sales.');
  const name=state.tabName.trim().replace(/\s+/g,' ');
  if(!name||name.length>40)throw Error('Type a name for the tab: a person or a court (up to 40 letters).');
  if(state.naming==='rename'){
   const t=activeTabRow();if(!t)throw Error('Choose a tab first.');
   t.name=name;state.naming='';state.tabName='';state.tabDirty=true;rerender();await flushTab();return;
  }
  const lower=name.toLocaleLowerCase();
  if((state.tabs||[]).some(t=>t.name.toLocaleLowerCase()===lower))throw Error('A tab named “'+name+'” is already open. Tap it in the list, or use another name.');
  if(state.activeTab){await flushTab();state.walkIn=state.walkIn||{basket:[],priceList:'regular',saleId:uuid()};}
  const fromWalkIn=!state.activeTab;
  const t={id:uuid(),name,basket:fromWalkIn?state.basket.map(l=>({...l})):[],priceList:fromWalkIn?state.priceList:'regular',version:0,saved:false,createdAt:new Date().toISOString()};
  state.tabs=[...(state.tabs||[]),t];
  state.walkIn={basket:[],priceList:'regular',saleId:uuid()};
  state.activeTab=t.id;state.basket=t.basket.map(l=>({...l}));state.priceList=t.priceList;state.saleId=t.id;resetPayment();
  state.naming='';state.tabName='';state.tabDirty=true;rerender();
  await flushTab();
  toast('Tab “'+name+'” is open. Add items now or later.');
 }
 async function discardTab(){
  const t=activeTabRow();
  if(!t)return;
  if(state.basket.length)throw Error('Remove the items first, or complete the sale.');
  if(saveTimer){timers.clearTimeout(saveTimer);saveTimer=null;}
  while(savePromise)await savePromise.catch(()=>{});
  if(t.saved){
   try{await api.rpc('cafeteria_pos_tab_discard',{p_id:t.id,p_version:t.version});}
   catch(e){if(tabCode(e)){state.tabsAt=0;await loadTabs(true);throw Error('Another phone changed this tab. Check it again.');}throw e;}
  }
  state.tabs=(state.tabs||[]).filter(x=>x.id!==t.id);leaveTab(true);state.naming='';rerender();
 }
 async function complete(date,locked){
  if(state.saving)return;
  if(!canSell())throw Error('You do not have permission to record sales.');
  if(locked)throw Error('This day is closed. Ask an administrator to reopen it.');
  const ls=lines(),total=basketTotal(ls);
  if(state.payment==='debt'&&!canDebt())throw Error('You do not have permission to add debts.');
  // A tab is checked against the server first (one tiny save) so items another phone added
  // are never left out. If it was already paid, the sale below returns the saved invoice.
  const tab=activeTabRow();
  const request=saleRequest({saleId:state.saleId,date,lines:ls,total,payment:state.payment,whishText:state.whish,cashGiven:cashGiven(),debtPersonId:state.debtPersonId,priceList:state.priceList});
  state.saving=true;rerender();
  try{
   if(tab){
    state.tabDirty=true;
    try{await flushTab({selling:true});}catch(e){if(!e?.tabClosed)throw e;}
   }
   const result=await api.rpc('cafeteria_pos_record_sale',request);
   const parts=state.payment==='split'?splitParts(total,state.whish,cashGiven()):null;
   const change=state.payment==='cash'?cashChange(total):parts?.change;
   const person=state.payment==='debt'?(state.debtPeople||[]).find(p=>p.id===state.debtPersonId)?.name||'':'';
   const sale={invoice:Number(result?.invoice_no),total:Number(result?.total_cents??total),totalLbp:Number(result?.total_lbp??basketLbp(ls,state.priceList,state.catalog).total),
    payment:state.payment,priceList:state.priceList,parts,person,tab:tab?.name||'',change:change&&!change.error&&!change.short&&(state.payment==='cash'||change.lbp||change.usdCents)?change:null,date,items:basketCount(state.basket)};
   if(state.day&&state.day.date===date&&Array.isArray(state.day.rows)){
    const parts=sale.parts&&!sale.parts.error?sale.parts:null;
    state.day.rows=[{id:request.p_sale_id,entry_date:date,invoice_no:sale.invoice,payment:sale.payment,price_list:sale.priceList,total_cents:sale.total,
     cash_cents:sale.payment==='cash'?sale.total:parts?parts.cash:0,whish_cents:sale.payment==='whish'?sale.total:parts?parts.whish:0,
     debt_cents:sale.payment==='debt'?sale.total:0,family_cents:sale.payment==='family'?sale.total:0,total_lbp:sale.totalLbp,lbp_rate:state.catalog.lbpRate,lbp_round_to:state.catalog.lbpRoundTo,
     created_at:new Date().toISOString(),voided_at:null,void_reason:null,
     cafeteria_pos_sale_lines:ls.map((l,i)=>({line_no:i+1,product_name:l.product.name,quantity:l.qty,unit_price_cents:l.unit,amount_cents:l.amount}))},
     ...state.day.rows.filter(r=>r.id!==request.p_sale_id)];
   }
   if(tab){state.tabs=(state.tabs||[]).filter(x=>x.id!==tab.id);if(state.activeTab===tab.id)leaveTab(true);}
   else clear();
   state.lastSale=sale;
   // Change stays visible above the next basket, so moving on never hides it.
   state.changeNote=sale.change&&(sale.change.usdCents||sale.change.lbp)?{invoice:sale.invoice,...sale.change}:null;
   scheduleNext(sale);
   if(Number.isSafeInteger(Number(result?.revision))&&Number(result.revision)!==state.catalog?.revision)void load(true);
  }catch(e){
   const message=String(e?.message||'');
   if(/PRICES_CHANGED/.test(message)){await load(true);throw Error(message.replace(/^.*PRICES_CHANGED:\s*/,''));}
   if(/already used/i.test(message))throw Error('This basket may already be saved. Check today’s sales in Transactions before trying again, or clear the basket.');
   if(!e?.status)throw Error('No answer from the server. Press Complete sale again: it cannot be saved twice.');
   throw e;
  }finally{state.saving=false;rerender();}
 }
 // Go back and forward through the day's invoices. The day's list is read once (only when
 // staff first press Previous), then stepping costs no requests. The basket is kept.
 function daySales(date){return state.day?.date===date&&Array.isArray(state.day.rows)?state.day.rows.slice().sort((a,b)=>a.invoice_no-b.invoice_no):null;}
 async function stepSale(date,dir){
  if(!canView())throw Error('You do not have permission to view sales.');
  if(!daySales(date))await loadDay(date);
  const rows=daySales(date);
  if(!rows){throw Error(state.day?.error||'Could not load this day’s sales.');}
  const current=rows.find(r=>r.id===state.viewId);
  const from=current?current.invoice_no:state.lastSale?state.lastSale.invoice+(dir<0?0:1e9):Infinity;
  const target=dir<0?rows.filter(r=>r.invoice_no<from).pop():current?rows.find(r=>r.invoice_no>from):null;
  if(dir<0&&!target){if(!rows.length)throw Error('No sales yet on this day.');throw Error('This is the first sale of the day.');}
  state.lastSale=null;state.viewId=target?target.id:null;state.voidId=null;state.refund=null;state.undoId=null;rerender();
 }
 async function action(target,{date,locked}={}){
  const act=target.dataset.posAction;
  if(!act)return false;
  if(act==='sales-toggle'){state.salesHidden=!state.salesHidden;writeJSON(storage,SALES_HIDDEN_KEY,state.salesHidden);rerender();return true;}
  if(act.startsWith('refund-'))return refundAction(act.slice(7),target,{date,locked});
  if(!['void-open','void-cancel','prev-sale','next-sale','new-sale','tab-refresh'].includes(act)&&!canSell())throw Error('You do not have permission to record sales.');
  if(state.saving&&act==='quick-pay')return true;
  if(state.saving&&!['next','prev-sale','next-sale','new-sale'].includes(act))throw Error('The sale is being saved.');
  switch(act){
   case 'add':add(target.dataset.id);rerender();return true;
   case 'quick-clear':state.quickFilter='';rerender();return true;
   case 'category':state.category=String(target.dataset.kind||'all');state.quickFilter='';rerender();return true;
   case 'pin':await togglePin(target.dataset.id);return true;
   case 'inc':setQty(target.dataset.id,(state.basket.find(l=>l.id===target.dataset.id)?.qty||0)+1);return true;
   case 'dec':setQty(target.dataset.id,(state.basket.find(l=>l.id===target.dataset.id)?.qty||0)-1);return true;
   case 'remove':setQty(target.dataset.id,0);return true;
   case 'pay':{
    const kind=target.dataset.kind;
    if(!PAYMENTS.some(([id])=>id===kind))return true;
    if(kind==='debt'&&!canDebt())throw Error('You do not have permission to add debts.');
    state.payment=state.payment===kind?'':kind;state.changeNote=null;
    if(state.payment==='debt')void loadDebtPeople();
    rerender();return true;
   }
   case 'quick-pay':{
    const kind=target.dataset.kind;
    // On the saved invoice a second press does nothing, so it can never sell another basket.
    if(!Object.values(PAYMENT_KEYS).includes(kind)||state.lastSale||state.viewId)return true;
    if(!state.basket.length)throw Error('Scan or tap at least one item.');
    state.payment=kind;state.changeNote=null;
    await complete(date,locked);return true;
   }
   case 'price':{
    const kind=target.dataset.kind;
    if(!PRICE_LISTS.some(([id])=>id===kind))return true;
    state.priceList=kind;basketChanged();rerender();return true;
   }
   case 'complete':await complete(date,locked);return true;
   case 'clear':if(state.activeTab){state.basket=[];resetPayment();basketChanged();}else clear();rerender();return true;
   case 'tab-open':state.naming=state.naming==='new'?'':'new';state.tabName='';rerender();return true;
   case 'tab-rename':state.naming='rename';state.tabName=activeTabRow()?.name||'';rerender();return true;
   case 'tab-cancel':state.naming='';state.tabName='';rerender();return true;
   case 'tab-switch':await switchTab(target.dataset.id);return true;
   case 'tab-walkin':await switchTab(null);return true;
   case 'tab-discard':await discardTab();return true;
   case 'tab-refresh':if(state.activeTab)await flushTab().catch(e=>toast(e.message,true));await loadTabs(true);return true;
   case 'next':state.lastSale=null;state.viewId=null;rerender();return true;
   case 'prev-sale':await stepSale(date,-1);return true;
   case 'next-sale':await stepSale(date,1);return true;
   case 'new-sale':state.viewId=null;state.lastSale=null;rerender();return true;
   case 'refresh':await load(true);return true;
   case 'void-open':if(!canVoid())throw Error('You do not have permission to void sales.');state.voidId=target.dataset.id;state.refund=null;state.undoId=null;rerender();return true;
   case 'void-cancel':state.voidId=null;rerender();return true;
  }
  return false;
 }

 function lineRow(l,c){
  const name=l.product?l.product.name:'Removed product';
  return '<li class="pos-line'+(l.missing?' pos-line-missing':'')+'"><div class="pos-line-name"><strong>'+esc(name)+'</strong><small>'+(l.noCost?'No cost price set. Ask an administrator, or use another price.':l.product&&!l.product.archived?esc(formatUsd(l.unit))+' each'+(l.unit!==l.product.price_cents?' <s>'+esc(formatUsd(l.product.price_cents))+'</s>':''):'No longer for sale. Remove it.')+'</small></div>'+
   '<div class="pos-qty" role="group" aria-label="Quantity of '+esc(name)+'">'+
    '<button type="button" class="pos-qty-btn" data-action="pos-dec" data-id="'+esc(l.id)+'" aria-label="One less '+esc(name)+'">−</button>'+
    '<input class="pos-qty-input" type="number" inputmode="numeric" min="0" max="'+MAX_QTY+'" value="'+l.qty+'" data-pos-qty="'+esc(l.id)+'" aria-label="Quantity of '+esc(name)+'">'+
    '<button type="button" class="pos-qty-btn" data-action="pos-inc" data-id="'+esc(l.id)+'" aria-label="One more '+esc(name)+'">+</button></div>'+
   '<strong class="pos-line-total">'+esc(formatUsd(l.amount))+'</strong>'+
   '<button type="button" class="pos-line-remove" data-action="pos-remove" data-id="'+esc(l.id)+'" aria-label="Remove '+esc(name)+'">×</button></li>';
 }
 function paymentDetails(total){
  const both=m=>'<strong>'+esc(formatUsd(m.usdCents))+'</strong> or <strong>'+esc(formatLbp(m.lbp))+'</strong>';
  const warn=text=>'<p class="pos-warn" role="alert">'+esc(text)+'</p>';
  const received=(usdLabel,lbpLabel,extra='')=>'<div class="pos-received'+(extra?' pos-received-split':'')+'">'+
   '<label class="form-field"><span>'+usdLabel+'</span><input class="form-input" id="pos-received-usd" inputmode="decimal" value="'+esc(state.receivedUsd)+'" placeholder="0.00"></label>'+
   '<label class="form-field"><span>'+lbpLabel+'</span><input class="form-input" id="pos-received-lbp" inputmode="numeric" value="'+esc(state.receivedLbp)+'" placeholder="0"></label>'+extra+'</div>';
  if(state.payment==='cash'){
   const change=cashChange(total);
   return '<div class="pos-pay-details"><p class="pos-hint">Optional: enter what the customer handed you to see the change.</p>'+received('Received $','Received L.L.')+
    (change?change.error?warn(change.error):
     change.short?'<p class="pos-warn" role="status">Still to pay: '+both(change)+'</p>':
     '<p class="pos-change" role="status">Change to give: '+both(change)+'</p>':'')+'</div>';
  }
  if(state.payment==='split'){
   const parts=splitParts(total,state.whish,cashGiven());
   const recorded=()=>'<small>Recorded as cash '+esc(formatUsd(parts.cash))+' + Whish '+esc(formatUsd(parts.whish))+'</small>';
   let result='';
   if(parts.error)result=parts.empty?'':warn(parts.error);
   else if(parts.need==='whish')result='<p class="pos-change pos-split-result" role="status"><span>Customer must send by Whish: <strong>'+esc(formatUsd(parts.whish))+'</strong></span>'+recorded()+'</p>';
   else if(parts.need==='cash')result='<p class="pos-change pos-split-result" role="status"><span>Take in cash: <strong>'+esc(formatUsd(parts.cash))+'</strong> or <strong>'+esc(formatLbp(parts.cashLbp))+'</strong></span>'+recorded()+'</p>';
   else if(parts.need==='more')result='<p class="pos-warn" role="status">Still to pay: '+both(parts.left)+'</p>';
   else result='<p class="pos-change pos-split-result" role="status"><span>'+(parts.change&&(parts.change.usdCents||parts.change.lbp)?'Change to give: '+both(parts.change):'<strong>Paid in full.</strong> No change to give.')+'</span>'+recorded()+'</p>';
   return '<div class="pos-pay-details"><p class="pos-hint">Enter the cash or the Whish amount to see what is left to pay. Enter both to see the change.</p>'+
    received('Cash given $','Cash given L.L.','<label class="form-field"><span>Whish sent $</span><input class="form-input" id="pos-whish" inputmode="decimal" value="'+esc(state.whish)+'" placeholder="0.00"></label>')+result+'</div>';
  }
  if(state.payment==='debt'){
   if(state.debtLoading||!state.debtPeople)return '<div class="pos-pay-details"><p class="pos-hint" role="status">Loading accounts…</p></div>';
   return '<div class="pos-pay-details"><label class="form-field"><span>Charge to account</span><select class="form-input" id="pos-debt-person"><option value="">Choose an account</option>'+
    state.debtPeople.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===state.debtPersonId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+
    '<p class="pos-hint">Added to the account in Cafeteria Debts. No money is taken now.</p></div>';
  }
  if(state.payment==='family')return '<div class="pos-pay-details"><p class="pos-hint">No money is taken. Recorded as Family debt, the same as entering it by hand.</p></div>';
  if(state.payment==='whish')return '<div class="pos-pay-details"><p class="pos-hint">Added to the Whish wallet as Goods Sold.</p></div>';
  return '';
 }
 function receipt(s,c){
  const pay={cash:'Cash',whish:'Whish',split:'Cash + Whish',debt:'Debt',family:'Family debt'}[s.payment];
  const detail=s.payment==='split'&&s.parts&&!s.parts.error?'Cash '+formatUsd(s.parts.cash)+' + Whish '+formatUsd(s.parts.whish):s.payment==='debt'&&s.person?'Charged to '+s.person:pay;
  return '<section class="panel pos-receipt" role="status" aria-live="polite"><span class="pos-receipt-badge">Invoice #'+esc(s.invoice)+' saved</span>'+
   '<div class="pos-total-big"><strong>'+esc(formatUsd(s.total))+'</strong><span>'+esc(formatLbp(s.totalLbp))+'</span></div>'+
   '<p>'+esc((s.tab?'Tab '+s.tab+' closed · ':'')+s.items+' item'+(s.items===1?'':'s')+' · '+detail+(s.priceList&&s.priceList!=='regular'?' · '+priceListLabel(s.priceList,c.memberPct):''))+'</p>'+
   (s.change?'<p class="pos-change">Change to give: <strong>'+esc(formatUsd(s.change.usdCents))+'</strong> or <strong>'+esc(formatLbp(s.change.lbp))+'</strong></p>':'')+
   '<button type="button" class="btn btn-primary pos-next" data-action="pos-next" autofocus><span>Next customer</span><i class="pos-next-timer" style="animation-duration:'+NEXT_CUSTOMER_MS+'ms" aria-hidden="true"></i></button></section>';
 }
 // ---- Refunds ----
 const saleRefunds=id=>(state.day?.refunds||[]).filter(r=>r.sale_id===id);
 const givenOn=date=>state.day?.date===date?(state.day.refunds||[]).filter(r=>r.entry_date===date):[];
 const canRefund=r=>canVoid()&&!r.voided_at&&r.payment!=='family'&&refundableLines(r,saleRefunds(r.id)).some(l=>l.left);
 const REFUND_METHOD={cash:'Cash',whish:'Whish',account:'Taken off the account'};
 function keepReason(target){const input=target.closest?.('form')?.elements?.reason;if(input&&state.refund)state.refund.reason=String(input.value||'').slice(0,300);}
 function refundAction(act,target,{locked}){
  if(!canVoid())throw Error('You do not have permission to refund sales.');
  const id=target.dataset.id,f=state.refund;
  if(f?.saving)throw Error('The refund is being saved.');
  keepReason(target);
  if(act==='undo-open'){state.undoId=id;state.refund=null;state.voidId=null;}
  else if(act==='undo-cancel')state.undoId=null;
  else if(act==='cancel')state.refund=null;
  else if(act==='open'){
   const sale=state.day?.rows?.find(r=>r.id===id);
   if(!sale||!canRefund(sale))throw Error('Nothing is left to refund on this sale.');
   const lines=refundableLines(sale,saleRefunds(id)),only=lines.filter(l=>l.left);
   // One single item left: it is the one coming back.
   state.refund={saleId:id,refundId:uuid(),qty:only.length===1&&only[0].left===1?{[only[0].line_no]:1}:{},
    method:sale.payment==='debt'?'account':sale.payment==='whish'?'whish':'cash',reason:'',onSaleDay:false,saleDayLocked:Boolean(locked),saving:false};
   state.voidId=null;state.undoId=null;
  }else{
   const sale=f&&state.day?.rows?.find(r=>r.id===f.saleId);
   if(!sale)throw Error('Open the refund again.');
   const lines=refundableLines(sale,saleRefunds(sale.id)),line=lines.find(l=>String(l.line_no)===id);
   if(act==='all')f.qty=Object.fromEntries(lines.map(l=>[l.line_no,l.left]));
   else if((act==='inc'||act==='dec')&&line)f.qty={...f.qty,[id]:Math.max(0,Math.min(line.left,(f.qty[id]||0)+(act==='inc'?1:-1)))};
   else if(act==='method'&&sale.payment!=='debt'&&['cash','whish'].includes(target.dataset.kind))f.method=target.dataset.kind;
   else if(act==='day')f.onSaleDay=target.dataset.kind==='sale'&&!f.saleDayLocked;
   else return false;
  }
  rerender();return true;
 }
 // One request. The same reference is kept while the form is open, so pressing again after a
 // lost answer cannot refund twice.
 async function submitRefund(form,date){
  if(!canVoid())throw Error('You do not have permission to refund sales.');
  const f=state.refund,sale=f&&state.day?.rows?.find(r=>r.id===f.saleId);
  if(!sale||form.dataset.posRefund!==sale.id)throw Error('Open the refund again.');
  if(f.saving)return;
  const reason=String(new FormData(form).get('reason')??'').trim();
  f.reason=reason;
  const amount=refundAmount(sale,saleRefunds(sale.id),f.qty,state.catalog?.memberPct||80);
  if(!amount.lines.length)throw Error('Choose the items the customer brought back.');
  if(reason.length<3||reason.length>300)throw Error('Enter a reason (3 to 300 characters).');
  f.saving=true;rerender();
  try{
   const result=await api.rpc('cafeteria_pos_record_refund',{p_refund_id:f.refundId,p_sale_id:sale.id,p_entry_date:f.onSaleDay?sale.entry_date:today(),
    p_lines:amount.lines.map(l=>({line_no:l.line_no,quantity:l.back})),p_method:f.method,p_expected_total_cents:amount.cents,p_reason:reason});
   const cents=Number(result?.total_cents??amount.cents),lbp=Number(result?.total_lbp??amount.lbp);
   if(state.refund===f)state.refund=null;
   toast(f.method==='account'?'Refund saved: '+formatUsd(cents)+' taken off the account.':
    'Refund saved. Give back '+formatUsd(cents)+(f.method==='whish'?' by Whish.':' or '+formatLbp(lbp)+' in cash.'));
  }catch(e){
   if(!e?.status)throw Error('No answer from the server. Press Refund again: it cannot be saved twice.');
   if(/reference already used/i.test(e.message)){state.refund=null;await loadDay(date,true);throw Error('This refund was already saved. Check it under the sale.');}
   throw e;
  }finally{f.saving=false;rerender();}
  await loadDay(date,true);
 }
 async function submitUndoRefund(form,date){
  if(!canVoid())throw Error('You do not have permission to undo refunds.');
  const id=form.dataset.posRefundUndo,reason=String(new FormData(form).get('reason')??'').trim();
  if(reason.length<3||reason.length>300)throw Error('Enter a reason (3 to 300 characters).');
  await api.rpc('cafeteria_pos_void_refund',{p_refund_id:id,p_reason:reason});
  state.undoId=null;
  toast('Refund undone.');
  await loadDay(date,true);
 }
 function refundForm(r){
  const f=state.refund,refunds=saleRefunds(r.id),lines=refundableLines(r,refunds);
  const amount=refundAmount(r,refunds,f.qty,state.catalog?.memberPct||80);
  const choice=(act,kind,label,on)=>'<button type="button" class="pos-pay-btn'+(on?' active':'')+'" data-action="pos-refund-'+act+'" data-kind="'+kind+'" aria-pressed="'+on+'">'+esc(label)+'</button>';
  const olderSale=r.entry_date!==today();
  return '<form class="pos-refund-form" data-pos-refund="'+esc(r.id)+'"><div class="pos-refund-head"><strong>What came back?</strong><button type="button" class="btn btn-light btn-xs" data-action="pos-refund-all">Everything</button></div>'+
   '<ul class="pos-refund-lines">'+lines.map(l=>{
    const n=Math.min(l.left,f.qty[l.line_no]||0);
    return '<li'+(l.left?'':' class="is-returned"')+'><div><strong>'+breakable(l.product_name)+'</strong><small>'+esc(formatUsd(l.unit_price_cents))+' each · '+(l.left?l.left+' of '+l.quantity+' can come back':'all refunded')+'</small></div>'+
     (l.left?'<div class="pos-qty" role="group" aria-label="Quantity returned of '+esc(l.product_name)+'"><button type="button" class="pos-qty-btn" data-action="pos-refund-dec" data-id="'+esc(l.line_no)+'" '+(n?'':'disabled')+' aria-label="One less '+esc(l.product_name)+'">−</button>'+
      '<strong class="pos-refund-qty">'+n+'</strong><button type="button" class="pos-qty-btn" data-action="pos-refund-inc" data-id="'+esc(l.line_no)+'" '+(n<l.left?'':'disabled')+' aria-label="One more '+esc(l.product_name)+'">+</button></div>':'')+'</li>';
   }).join('')+'</ul>'+
   (r.payment==='debt'?'<p class="pos-hint">This sale was put on an account. The refund is taken off that account; no money is given back.</p>':
    '<div class="pos-refund-choice" role="group" aria-label="Give the money back by"><span class="pos-label">Give the money back by</span><div>'+choice('method','cash','Cash',f.method==='cash')+choice('method','whish','Whish',f.method==='whish')+'</div></div>')+
   // Usually today. The sale's own day is offered while it is still open (after midnight).
   (olderSale&&state.day?.date===r.entry_date&&!f.saleDayLocked?'<div class="pos-refund-choice" role="group" aria-label="Count it on"><span class="pos-label">Count it on</span><div>'+choice('day','today','Today',!f.onSaleDay)+choice('day','sale',r.entry_date,f.onSaleDay)+'</div></div>':'')+
   '<input class="form-input" name="reason" maxlength="300" required value="'+esc(f.reason)+'" placeholder="Reason, e.g. wrong flavour" aria-label="Reason for the refund">'+
   '<div class="pos-refund-foot"><div class="pos-total-big" aria-live="polite"><strong>'+esc(formatUsd(amount.cents))+'</strong><span>'+esc(formatLbp(amount.lbp))+'</span></div>'+
   '<button class="btn btn-primary" type="submit" '+(amount.lines.length&&!f.saving?'':'disabled')+'>'+(f.saving?'Saving…':'Refund')+'</button><button class="btn btn-light" type="button" data-action="pos-refund-cancel">Cancel</button></div></form>';
 }
 // Refunds already given, with Undo while the day of the refund is open (the server checks).
 function refundNote(x,{sale=false}={}){
  const items=(x.cafeteria_pos_refund_lines||[]).slice().sort((a,b)=>a.line_no-b.line_no).map(l=>l.quantity+'× '+l.product_name).join(', ');
  const head=(sale?'Refund of sale #'+x.invoice_no+' from '+x.sale_date:'Refunded'+(x.entry_date!==x.sale_date?' on '+x.entry_date:''))+': ';
  return '<div class="pos-refund-note'+(x.voided_at?' pos-refund-undone':'')+'"><p><strong>'+esc(head+formatUsd(x.total_cents))+'</strong> · '+esc((REFUND_METHOD[x.method]||x.method)+' · '+items+' · '+x.reason)+(x.voided_at?' · Undone: '+esc(x.void_reason||''):'')+'</p>'+
   (x.voided_at||!canVoid()?'':state.undoId===x.id?'<form class="pos-void-form" data-pos-refund-undo="'+esc(x.id)+'"><input class="form-input" name="reason" maxlength="300" required placeholder="Why undo this refund?" aria-label="Reason for undoing the refund"><button class="btn btn-danger btn-xs" type="submit">Undo refund</button><button class="btn btn-light btn-xs" type="button" data-action="pos-refund-undo-cancel">Cancel</button></form>':
    '<button class="btn btn-light btn-xs" type="button" data-action="pos-refund-undo-open" data-id="'+esc(x.id)+'">Undo</button>')+'</div>';
 }
 // Refund and Void under one sale. Void cancels a mistake on its own day; a sale that already
 // has a refund cannot be voided on top of it.
 function saleActions(r,voidLabel){
  if(r.voided_at)return '';
  const refunds=saleRefunds(r.id),notes=refunds.map(x=>refundNote(x)).join('');
  if(state.refund?.saleId===r.id)return notes+refundForm(r);
  if(state.voidId===r.id)return notes+'<form class="pos-void-form" data-pos-void="'+esc(r.id)+'"><input class="form-input" name="reason" maxlength="300" required placeholder="Reason, e.g. entered by mistake" aria-label="Reason for voiding sale #'+esc(r.invoice_no)+'"><button class="btn btn-danger btn-xs" type="submit">Void sale</button><button class="btn btn-light btn-xs" type="button" data-action="pos-void-cancel">Cancel</button></form>';
  if(!canVoid())return notes;
  return notes+'<div class="pos-sale-actions">'+(canRefund(r)?'<button class="btn btn-light btn-xs" type="button" data-action="pos-refund-open" data-id="'+esc(r.id)+'">Refund</button>':'')+
   (activeRefunds(refunds).length?'':'<button class="btn btn-light btn-xs" type="button" data-action="pos-void-open" data-id="'+esc(r.id)+'">'+voidLabel+'</button>')+'</div>';
 }
 function saleView(r,rows,date){
  const pos=rows.findIndex(x=>x.id===r.id)+1;
  const time=iso=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit'}).format(new Date(iso));}catch{return '';}};
  const lines=(r.cafeteria_pos_sale_lines||[]).slice().sort((a,b)=>a.line_no-b.line_no);
  const count=lines.reduce((t,l)=>t+Number(l.quantity||0),0);
  return '<section class="panel pos-view" aria-label="Invoice #'+esc(r.invoice_no)+'">'+
   '<div class="pos-view-head"><span class="pos-receipt-badge'+(r.voided_at?' pos-badge-void':'')+'">Invoice #'+esc(r.invoice_no)+(r.voided_at?' · Voided':'')+'</span><span class="pos-hint">'+esc(pos+' of '+rows.length+' · '+time(r.created_at))+'</span></div>'+
   '<ul class="pos-view-lines">'+lines.map(l=>'<li><span>'+esc(l.quantity+'× '+l.product_name)+'</span><small>'+esc(formatUsd(l.unit_price_cents))+' each</small><strong>'+esc(formatUsd(l.amount_cents))+'</strong></li>').join('')+'</ul>'+
   '<div class="pos-total-big"><strong>'+esc(formatUsd(r.total_cents))+'</strong><span>'+esc(formatLbp(Number(r.total_lbp||0)))+'</span></div>'+
   '<p class="pos-hint">'+esc(count+' item'+(count===1?'':'s')+' · '+saleDetail(r))+'</p>'+
   (r.voided_at?'<p class="pos-warn">Voided: '+esc(r.void_reason||'')+'</p>':
    saleActions(r,'Void this sale'))+
  '</section>';
 }
 function saleNav(date,rows){
  const viewing=rows?.find(r=>r.id===state.viewId);
  const hasPrev=!rows||(viewing?rows.some(r=>r.invoice_no<viewing.invoice_no):rows.length>0||!!state.lastSale);
  const basket=basketCount(state.basket);
  const note=!viewing&&!state.lastSale?state.changeNote:null;
  return '<nav class="pos-nav" aria-label="Browse sales">'+
   (note?'<p class="pos-change pos-change-note" role="status">Invoice #'+esc(note.invoice)+' · Change to give: <strong>'+esc(formatUsd(note.usdCents))+'</strong> or <strong>'+esc(formatLbp(note.lbp))+'</strong></p>':'')+
   '<button type="button" class="btn btn-light" data-action="pos-prev-sale" '+(hasPrev?'':'disabled')+'>‹ Previous sale</button>'+
   (viewing?'<button type="button" class="btn btn-light" data-action="pos-next-sale">Next sale ›</button>'+
    '<button type="button" class="btn btn-primary" data-action="pos-new-sale">'+(basket?'Back to basket ('+basket+')':'New sale')+'</button>':'')+
   '<button type="button" class="btn btn-light" data-action="pos-fullscreen" aria-pressed="'+fullscreen()+'">'+(fullscreen()?'Exit full screen':'Full screen')+'</button>'+
  '</nav>';
 }
 // The list of open tabs above the basket: walk-in basket first, then each tab with its
 // item count and total, then New tab. Tapping one switches the basket to it.
 function tabsStrip(c){
  const tabs=state.tabs||[];
  const memberPct=c.memberPct||80;
  const walkInBasket=state.activeTab?state.walkIn?.basket||[]:state.basket;
  const n=basketCount(walkInBasket);
  const chip=t=>{
   const basket=t.id===state.activeTab?state.basket:t.basket;
   const items=basketCount(basket),total=basketTotal(basketLines(basket,c.products,t.id===state.activeTab?state.priceList:t.priceList,memberPct));
   return '<button type="button" class="pos-tab-chip'+(t.id===state.activeTab?' active':'')+'" data-action="pos-tab-switch" data-id="'+esc(t.id)+'" aria-pressed="'+(t.id===state.activeTab)+'">'+
    '<strong>'+esc(t.name)+'</strong><small>'+items+' item'+(items===1?'':'s')+' · '+esc(formatUsd(total))+'</small></button>';
  };
  const naming=state.naming?'<form class="pos-tab-form" data-pos-tab="1"><label class="form-field" for="pos-tab-name">'+(state.naming==='rename'?'New name for this tab':'Name the tab: a person or a court')+'</label>'+
   '<div class="pos-tab-form-row"><input class="form-input" id="pos-tab-name" maxlength="40" autocomplete="off" enterkeyhint="done" value="'+esc(state.tabName)+'" placeholder="e.g. Court 3 or Ali" required>'+
   '<button type="submit" class="btn btn-primary">'+(state.naming==='rename'?'Save':'Open tab')+'</button><button type="button" class="btn btn-light" data-action="pos-tab-cancel">Cancel</button></div>'+
   (state.naming==='new'&&!state.activeTab&&state.basket.length?'<p class="pos-hint">The '+basketCount(state.basket)+' item'+(basketCount(state.basket)===1?'':'s')+' in the basket move to this tab.</p>':'')+'</form>':'';
  if(state.tabsError&&!tabs.length)return '<div class="pos-tabs"><p class="pos-hint" role="status">'+esc(state.tabsError)+'</p>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="pos-tab-refresh">Try again</button></div>';
  const head='<div class="pos-tabs-head"><span class="pos-label">Open tabs'+(tabs.length?' ('+tabs.length+')':'')+'</span>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="pos-tab-refresh" '+(state.tabsLoading?'disabled':'')+'>'+(state.tabsLoading?'Checking…':'Refresh')+'</button></div>';
  return '<div class="pos-tabs" role="group" aria-label="Open tabs">'+head+'<div class="pos-tab-list">'+
   (tabs.length||state.activeTab?'<button type="button" class="pos-tab-chip pos-tab-walkin'+(!state.activeTab?' active':'')+'" data-action="pos-tab-walkin" aria-pressed="'+(!state.activeTab)+'"><strong>Pay now</strong><small>'+(n?n+' item'+(n===1?'':'s'):'Walk-in basket')+'</small></button>':'')+
   tabs.map(chip).join('')+
   '<button type="button" class="pos-tab-chip pos-tab-new'+(state.naming==='new'?' active':'')+'" data-action="pos-tab-open"><strong>+ New tab</strong><small>'+(!state.activeTab&&state.basket.length?'Keep this basket open':'Person or court')+'</small></button>'+
   '</div>'+naming+(state.tabsError?'<p class="pos-warn" role="status">'+esc(state.tabsError)+'</p>':'')+'</div>';
 }
 function page({date,locked,today}){
  ensureScope();
  if(!canSell())return '<section class="panel pos-empty"><p>Your account cannot record sales. Ask an administrator for the Cafeteria Finances “add” permission.</p></section>';
  const c=state.catalog;
  if(!c)return '<section class="panel pos-empty" role="status">'+esc(state.error||'Loading products…')+'</section>';
  const notices=(locked?'<div class="notice warn" role="alert">This day is closed. Sales cannot be added. Ask an administrator to reopen it.</div>':'')+
   (date!==today?'<div class="notice warn" role="status">You are selling on <strong>'+esc(date)+'</strong>, not today. Use Today above to switch.</div>':'')+
   (state.error?'<div class="notice warn" role="status">'+esc(state.error)+'</div>':'');
  const rows=daySales(date);
  if(state.viewId){
   const r=rows?.find(x=>x.id===state.viewId);
   if(r)return notices+saleNav(date,rows)+saleView(r,rows,date);
   if(!state.day||state.day.date!==date||!state.day.loading)state.viewId=null;
   else return notices+'<section class="panel pos-empty" role="status">Loading sales…</section>';
  }
  if(state.lastSale)return notices+saleNav(date,rows)+receipt(state.lastSale,c);
  const ls=lines(),total=basketTotal(ls),count=basketCount(state.basket);
  // Every active product is a quick-tap button, grouped by category (Jad, 2026-12-22).
  const quick=c.products.filter(p=>!p.archived);
  const found=state.search.trim()?searchProducts(quick,state.search,8):{items:[],close:false},results=found.items;
  // Product tile (Jad, 2026-12-23): tap to add one. A product in the basket gets a green border,
  // its quantity and a minus button. No photos, so tiles cost no storage or downloads.
  const inBasket=new Map(state.basket.map(l=>[l.id,l.qty]));
  const tile=(p,withPin=true)=>{
   const n=inBasket.get(p.id)||0;
   return '<div class="pos-quick-item'+(p.pinned&&withPin?' is-pinned':'')+(n?' in-basket':'')+'"><button type="button" class="pos-quick-btn" data-action="pos-add" data-id="'+esc(p.id)+'">'+
    (n?'<b class="pos-tile-qty" aria-label="'+n+' in the basket">'+n+'</b>':'<em class="pos-tile-cat">'+esc(productCategory(p))+'</em>')+
    '<span>'+breakable(p.name)+'</span><small>'+esc(formatUsd(p.price_cents))+'</small></button>'+
    (n?'<button type="button" class="pos-tile-minus" data-action="pos-dec" data-id="'+esc(p.id)+'" aria-label="One less '+esc(p.name)+'">−</button>':'')+
    // Small pin at the bottom right: pinned items come first for all staff.
    (withPin?'<button type="button" class="pos-pin" data-action="pos-pin" data-id="'+esc(p.id)+'" aria-pressed="'+p.pinned+'" aria-label="'+(p.pinned?'Unpin ':'Pin ')+esc(p.name)+'" title="'+(p.pinned?'Unpin':'Pin to the top')+'">'+PIN_ICON+'</button>':'')+'</div>';
  };
  const cameraBtn=camera()?'<button type="button" class="btn btn-light pos-camera-btn" data-action="pos-camera" aria-label="Scan with the phone camera" title="Scan with the phone camera">'+CAMERA_ICON+'</button>':'';
  const scanBox='<div class="pos-scan"><label class="form-field" for="pos-scan">Scan a barcode or type a product name</label><div class="pos-scan-row'+(cameraBtn?' has-camera':'')+'">'+
   '<input class="form-input pos-scan-input" id="pos-scan" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" '+(state.scanner?'inputmode="none" ':'')+'value="'+esc(state.search)+'" placeholder="Scan now…">'+cameraBtn+'</div>'+
   '<label class="pos-check"><input type="checkbox" id="pos-scanner-mode" '+(state.scanner?'checked':'')+'> Scanner connected (keep the box ready, hide the phone keyboard)</label>'+
   // Name search results look like the quick-tap buttons, under their category (Jad, 2026-12-22).
   (results.length?'<div class="pos-results" aria-label="Search results">'+(found.close?'<p class="pos-hint">No exact match. Closest products:</p>':'')+
    quickGroups(results.map(p=>({...p,pinned:false}))).map(g=>'<section class="pos-quick-group"><h3 class="pos-quick-cat">'+esc(g.category)+'</h3><div class="pos-quick-grid">'+
     g.items.map(p=>tile(p,false)).join('')+'</div></section>').join('')+'</div>':'')+'</div>';
  // Search box above the quick-tap products: filters by name or category as staff type.
  // Ignores capitals and spaces ("RedBull" = "Red Bull") and shows close matches for small typos.
  const quickFound=state.quickFilter.trim()?searchProducts(quick,state.quickFilter):null;
  // Searching looks through every category. A category that no longer exists falls back to All.
  const chips=categoryChips(quick);
  const category=!quickFound&&chips.some(x=>x.key===state.category)?state.category:'all';
  const shown=tilesFor(quickFound?quickFound.items:quick,category);
  const chipRow='<div class="pos-cats" role="group" aria-label="Categories" data-preserve-scroll="pos-cats">'+chips.map(x=>'<button type="button" class="pos-cat'+(x.key===category?' active':'')+'" data-action="pos-category" data-kind="'+esc(x.key)+'" aria-pressed="'+(x.key===category)+'">'+(x.pinned?PIN_ICON:'')+esc(x.label)+'</button>').join('')+'</div>';
  const quickSearch='<div class="pos-quick-search"><input class="form-input" id="pos-quick-filter" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="60" value="'+esc(state.quickFilter)+'" placeholder="Search products by name" aria-label="Search products by name">'+
   (state.quickFilter?'<button type="button" class="btn btn-light" data-action="pos-quick-clear">Clear</button>':'')+'</div>';
  const quickGrid=quick.length?'<div class="pos-quick">'+quickSearch+chipRow+(!shown.length?'<p class="pos-hint">No product matches "'+esc(state.quickFilter.trim())+'".</p>':
   (quickFound?.close?'<p class="pos-hint">No exact match. Closest products:</p>':'')+'<div class="pos-quick-grid pos-tiles">'+shown.map(p=>tile(p)).join('')+'</div>')+
   // Phones: the basket is above the tiles, so the total follows staff down here too.
   (count?'<div class="pos-mini"><span><small>'+count+' item'+(count===1?'':'s')+'</small><strong>'+esc(formatUsd(total))+'</strong></span><button type="button" class="btn btn-primary" data-action="pos-to-basket">Go to basket</button></div>':'')+'</div>':'';
  const keyOf=id=>Object.keys(PAYMENT_KEYS).find(k=>PAYMENT_KEYS[k]===id)||'';
  const pay=PAYMENTS.filter(([id])=>id!=='debt'||canDebt());
  const canComplete=ls.length&&!ls.some(l=>l.missing)&&state.payment&&!locked&&!state.saving;
  const tab=activeTabRow();
  const tabStatus=tab?(state.tabSaving?'Saving…':state.tabSaveError?state.tabSaveError:state.tabDirty||!tab.saved?'Not saved yet':'Saved on all phones'):'';
  const basket='<section class="panel pos-basket'+(tab?' pos-basket-tab':'')+'" aria-label="'+(tab?'Tab '+esc(tab.name):'Basket')+'">'+tabsStrip(c)+
   '<div class="pos-basket-head"><h2>'+(tab?esc(tab.name):'Basket')+'</h2><span>'+count+' item'+(count===1?'':'s')+'</span>'+
    (ls.length?'<button type="button" class="btn btn-light btn-xs" data-action="pos-clear">Clear</button>':'')+
    (tab?'<button type="button" class="btn btn-light btn-xs" data-action="pos-tab-rename">Rename</button>'+
     (!ls.length?'<button type="button" class="btn btn-light btn-xs" data-action="pos-tab-discard">Close empty tab</button>':''):'')+'</div>'+
   (tab?'<p class="pos-tab-status'+(state.tabSaveError?' pos-warn':'')+'" role="status">Open tab · '+esc(tabStatus)+'. It stays open until it is paid.</p>':'')+
   (ls.length?'<ul class="pos-lines">'+ls.map(l=>lineRow(l,c)).join('')+'</ul>':'<p class="pos-hint pos-basket-empty">Scan an item or tap a button to '+(tab?'add it to this tab.':'start.')+'</p>')+
   (ls.length?'<div class="pos-price" role="group" aria-label="Price"><span class="pos-label">Price</span><div class="pos-price-grid">'+PRICE_LISTS.map(([id])=>'<button type="button" class="pos-price-btn'+(state.priceList===id?' active':'')+'" data-action="pos-price" data-kind="'+id+'" aria-pressed="'+(state.priceList===id)+'">'+esc(priceListLabel(id,c.memberPct))+'</button>').join('')+'</div></div>':'')+
   (ls.length?'<div class="pos-pay" role="group" aria-label="Payment method">'+pay.map(([id,label])=>'<button type="button" class="pos-pay-btn'+(state.payment===id?' active':'')+'" data-action="pos-pay" data-kind="'+id+'" aria-pressed="'+(state.payment===id)+'"'+(keyOf(id)?' title="Press '+keyOf(id)+' to take the full payment and save the sale" aria-keyshortcuts="'+keyOf(id)+'"':'')+'><span>'+label+'</span>'+(keyOf(id)?'<kbd class="pos-key" aria-hidden="true">'+keyOf(id)+'</kbd>':'')+'</button>').join('')+'</div>'+
    paymentDetails(total):'')+
   // The total to take and Complete sale stay on screen while staff scroll (Jad, 2026-12-22).
   '<div class="pos-checkout"><div class="pos-total" aria-live="polite"><span>Total to take'+(tab?' · '+esc(tab.name):'')+(state.priceList!=='regular'?' · '+esc(priceListLabel(state.priceList,c.memberPct)):'')+'</span><div class="pos-total-big"><strong>'+esc(formatUsd(total))+'</strong><span>'+esc(formatLbp(basketLbp(ls,state.priceList,c).total))+'</span></div><small>$1 = '+esc(c.lbpRate.toLocaleString('en-US'))+' L.L.</small></div>'+
   (ls.length?'<button type="button" class="btn btn-primary pos-complete" data-action="pos-complete" '+(canComplete?'':'disabled')+'>'+(state.saving?'Saving…':!state.payment?'Choose how they pay':'Complete sale · '+esc(formatUsd(total)))+'</button>':'')+'</div>'+
  '</section>';
  // Three blocks: scan box, basket, quick-tap products. Desktop keeps the basket in the
  // right column; on phones the basket sits right under the scan box, above the products.
  const empty=!c.products.some(p=>!p.archived)?'<p class="pos-hint">No products yet. An administrator can add them in Cafeteria Products.</p>':'';
  return notices+saleNav(date,rows)+'<div class="pos-layout"><section class="panel pos-pick pos-pick-scan">'+scanBox+empty+'</section>'+basket+
   (quickGrid?'<section class="panel pos-pick pos-pick-quick">'+quickGrid+'</section>':'')+'</div>';
 }
 async function submitVoid(form,date){
  if(!canVoid())throw Error('You do not have permission to void sales.');
  const id=form.dataset.posVoid,reason=String(new FormData(form).get('reason')??'').trim();
  if(reason.length<3||reason.length>300)throw Error('Enter a reason (3 to 300 characters).');
  const sale=state.day?.rows?.find(r=>r.id===id);
  if(!sale)throw Error('Sale not found. Refresh and try again.');
  await api.rpc('cafeteria_pos_void_sale',{p_sale_id:id,p_reason:reason});
  state.voidId=null;
  toast('Sale #'+sale.invoice_no+' voided.');
  await loadDay(date,true);
 }
 const PAY_LABEL={cash:'Cash',whish:'Whish',split:'Cash + Whish',debt:'Debt',family:'Family debt'};
 function saleDetail(r){
  const base=r.payment==='split'?'Cash '+formatUsd(r.cash_cents)+' + Whish '+formatUsd(r.whish_cents):PAY_LABEL[r.payment]||r.payment;
  const list={club_a:'Club A price',pro_swim:'Pro Swim price',staff:'Staff (cost price)'}[r.price_list];
  return list?base+' · '+list:base;
 }
 // Transactions tab card: today's invoices with items and payment split.
 function salesCard(date){
  if(!canView())return '';
  ensureDay(date);
  const d=state.day;
  // The headline is money taken today (cash + Whish). Debt sales go on the person's account
  // and count when they pay; Family sales are written off as Family debt.
  // Money refunded today comes off, also for an older sale.
  const given=givenOn(date),moneyBack=refundSum(given,'cash')+refundSum(given,'whish');
  const paid=d?.rows?d.rows.filter(r=>!r.voided_at).reduce((t,r)=>t+Number(r.cash_cents||0)+Number(r.whish_cents||0),0)-moneyBack:null;
  // Staff can minimize the invoice list (remembered on this device); the totals stay visible.
  const n=d?.rows?.length||0;
  const toggle=n?'<button type="button" class="btn btn-light btn-xs pos-sales-toggle" data-action="pos-sales-toggle" aria-expanded="'+(!state.salesHidden)+'">'+(state.salesHidden?'Show '+n+' sale'+(n===1?'':'s'):'Minimize')+'</button>':'';
  const head='<div class="cafe-category-top"><h3>Cafeteria sales (scanned)</h3>'+toggle+'<strong title="Paid today: cash + Whish">'+(paid===null?'—':esc(formatUsd(paid)))+'</strong></div>';
  if(!d||d.loading&&!d.rows)return '<section class="panel cafe-category-card pos-sales-card">'+head+'<p class="cafe-no-entries" role="status">Loading sales…</p></section>';
  if(d.error)return '<section class="panel cafe-category-card pos-sales-card">'+head+'<p class="cafe-no-entries">'+esc(d.error)+'</p></section>';
  const older=given.filter(x=>x.sale_date!==date).map(x=>refundNote(x,{sale:true})).join('');
  if(!d.rows.length&&!older)return '<section class="panel cafe-category-card pos-sales-card">'+head+'<p class="cafe-no-entries">No scanned sales for this day yet.</p></section>';
  const active=d.rows.filter(r=>!r.voided_at);
  const sum=k=>active.reduce((t,r)=>t+Number(r[k]||0),0);
  const totals='<p class="pos-sales-totals"><strong>Paid today (cash + Whish) '+esc(formatUsd(paid))+'</strong><br>Cash '+esc(formatUsd(sum('cash_cents')))+' · Whish '+esc(formatUsd(sum('whish_cents')))+' · Debt '+esc(formatUsd(sum('debt_cents')))+' · Family '+esc(formatUsd(sum('family_cents')))+(moneyBack?'<br>After refunds given back: '+[['cash','Cash'],['whish','Whish']].filter(([k])=>refundSum(given,k)).map(([k,l])=>l+' −'+esc(formatUsd(refundSum(given,k)))).join(' · '):'')+'</p>';
  const time=iso=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit'}).format(new Date(iso));}catch{return '';}};
  const list='<ul class="pos-sales">'+d.rows.map(r=>{
   const items=(r.cafeteria_pos_sale_lines||[]).slice().sort((a,b)=>a.line_no-b.line_no).map(l=>l.quantity+'× '+l.product_name).join(', ');
   return '<li class="pos-sale'+(r.voided_at?' pos-sale-void':'')+'"><div class="pos-sale-head"><strong>#'+esc(r.invoice_no)+'</strong><span>'+esc(time(r.created_at))+'</span><span>'+esc(saleDetail(r))+'</span><strong class="pos-sale-total">'+esc(formatUsd(r.total_cents))+'</strong></div>'+
    '<p>'+esc(items)+'</p>'+
    (!r.voided_at&&Number(r.debt_cents)>0?'<p class="pos-sale-note">On account · not in today\'s cash. It counts as Goods Sold when it is paid.</p>':'')+
    (!r.voided_at&&Number(r.family_cents)>0?'<p class="pos-sale-note">Written off as Family debt.</p>':'')+
    (r.voided_at?'<p class="pos-hint">Voided: '+esc(r.void_reason||'')+'</p>':
     saleActions(r,'Void'))+'</li>';
  }).join('')+'</ul>'+(older?'<div class="pos-refund-older"><h4>Refunds given this day for older sales</h4>'+older+'</div>':'');
  if(state.salesHidden)return '<section class="panel cafe-category-card pos-sales-card pos-sales-min">'+head+totals+'</section>';
  return '<section class="panel cafe-category-card pos-sales-card">'+head+totals+list+'</section>';
 }
 // Closing card detail: how much of Goods Sold was scanned and how much was extra cash.
 function goodsBreakdownHTML(date,goodsSold){
  if(!canView())return '';
  ensureDay(date);
  if(!state.day?.rows||state.day.date!==date)return '';
  const cashBack=refundSum(givenOn(date),'cash'),backNote=cashBack?' (after '+esc(formatUsd(cashBack))+' cash refunds)':'';
  const b=goodsSoldBreakdown(goodsSold,state.day.rows,givenOn(date));
  const scannedOnly=state.day.rows.filter(r=>!r.voided_at).reduce((t,r)=>t+Number(r.cash_cents||0),0)-cashBack;
  if(!b)return scannedOnly?'<p class="pos-breakdown">Scanned cash sales so far: <strong>'+esc(formatUsd(scannedOnly))+'</strong>'+backNote+'</p>':'';
  return '<p class="pos-breakdown">Scanned sales (cash): <strong>'+esc(formatUsd(b.scanned))+'</strong>'+backNote+' · Not scanned (extra cash): <strong>'+esc(formatUsd(b.unscanned))+'</strong>'+
   (b.short?' · <span class="pos-short">Cash short: <strong>'+esc(formatUsd(b.short))+'</strong></span>':'')+'</p>';
 }
 return {page,load,action,scan,setField,setQty,reset,loadDay,invalidateDay,salesCard,goodsBreakdownHTML,submitVoid,submitRefund,submitUndoRefund,submitTab,flushTab,loadTabs,getState:()=>state};
}
