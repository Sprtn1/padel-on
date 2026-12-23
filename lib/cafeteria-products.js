// Cafeteria Products: the price list used by barcode selling. Admin-only page.
// Prices are integer USD cents; L.L. amounts are derived from the club's exchange rate.
// Data: one cafeteria_pos_catalog RPC on entry. Refresh sends the known revision, so an
// unchanged catalog answers with a few bytes. Saves are single RPCs that never touch cash.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const DEFAULT_CATEGORIES=Object.freeze(['Drinks','Snacks','Chocolate','Coffee','Ice cream','Other']);
export const LBP_ROUNDING=Object.freeze([[1,'Exact'],[1000,'Nearest 1,000'],[5000,'Nearest 5,000'],[10000,'Nearest 10,000'],[50000,'Nearest 50,000']]);
export const SUGGESTED_MARKUP=1.5;
// Suggested selling price from the cost: 1.5 × cost, to the cent. The administrator picks the final price.
export const suggestedPrice=costCents=>Number.isSafeInteger(costCents)&&costCents>0?Math.round(costCents*SUGGESTED_MARKUP):null;
const BARCODE=/^[0-9A-Za-z._/+-]{3,64}$/;
const MAX_BARCODES=20;

export function posMoneyCents(value){
 const raw=String(value??'').trim().replace(/^\$/,'').replace(/^(\d+),(\d{1,2})$/,'$1.$2'); // some phone keypads type 2,15 for 2.15
 if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Enter a price in dollars, for example 1.50.');
 const [whole,fraction='']=raw.split('.');
 const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents<1||cents>10000000)throw Error('Price must be between $0.01 and $100,000.');
 return cents;
}
export const formatUsd=cents=>'$'+(Number(cents||0)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
// USD cents → L.L., rounded to the club's step (half rounds up). 350 cents at 90,000 = 315,000.
export function lbpAmount(cents,rate,roundTo=1){
 const c=Number(cents),r=Number(rate),step=Number(roundTo)||1;
 if(!Number.isSafeInteger(c)||c<0||!Number.isSafeInteger(r)||r<=0||!Number.isSafeInteger(step)||step<=0)return null;
 const exact=Math.round(c*r/100);
 return Math.round(exact/step)*step;
}
export const formatLbp=amount=>amount==null?'—':Number(amount).toLocaleString('en-US')+' L.L.';
// Small camera outline used by the "scan with the phone camera" buttons.
export const CAMERA_ICON='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
export function normalizeBarcode(value){
 const code=String(value??'').trim();
 if(!BARCODE.test(code))throw Error('Barcodes are 3 to 64 letters or digits (no spaces).');
 return code;
}
export function addBarcode(list,value){
 const code=normalizeBarcode(value);
 if(list.includes(code))return list;
 if(list.length>=MAX_BARCODES)throw Error('A product can have at most '+MAX_BARCODES+' barcodes.');
 return [...list,code];
}
const cleanText=(value,max,label)=>{
 const text=String(value??'').trim().replace(/\s+/g,' ');
 if(!text||text.length>max)throw Error(label+' must be 1 to '+max+' characters.');
 return text;
};
export function productFormValues(data,barcodes=[]){
 return {
  name:cleanText(data.name,120,'Product name'),
  category:cleanText(data.category,60,'Category'),
  price_cents:posMoneyCents(data.price),
  cost_cents:String(data.cost??'').trim()?(()=>{try{return posMoneyCents(data.cost);}catch{throw Error('Enter the cost in dollars, for example 1.00.');}})():null,
  quick_tap:data.quick_tap==='on'||data.quick_tap===true,
  barcodes:barcodes.map(normalizeBarcode)
 };
}
// Validates and normalizes the catalog RPC answer so the page never renders malformed data.
export function parseCatalog(payload){
 if(!payload||typeof payload!=='object'||!Number.isSafeInteger(Number(payload.revision)))throw Error('Unexpected product list response.');
 if(payload.unchanged)return {revision:Number(payload.revision),unchanged:true};
 if(!Array.isArray(payload.products))throw Error('Unexpected product list response.');
 return {
  revision:Number(payload.revision),lbpRate:Number(payload.lbp_rate),lbpRoundTo:Number(payload.lbp_round_to),
  memberPct:Number.isSafeInteger(Number(payload.member_pct))&&Number(payload.member_pct)>0?Number(payload.member_pct):80,
  products:payload.products.map(p=>({
   id:String(p.id),name:String(p.name),category:String(p.category),price_cents:Number(p.price_cents),cost_cents:p.cost_cents==null?null:Number(p.cost_cents),
   quick_tap:p.quick_tap===true,archived:p.archived===true,updated_at:String(p.updated_at),
   pinned:p.pinned===true,
   barcodes:Array.isArray(p.barcodes)?p.barcodes.map(String):[]
  }))
 };
}
// Search by name, category or an exact/partial barcode (a scanner types the full code).
export function filterProducts(products,search='',showArchived=false){
 const tokens=String(search||'').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 return products.filter(p=>{
  if(p.archived&&!showArchived)return false;
  if(!tokens.length)return true;
  const text=(p.name+' '+p.category+' '+p.barcodes.join(' ')).toLocaleLowerCase();
  return tokens.every(t=>text.includes(t));
 });
}
// A UPC-A code (12 digits) is the same item as its EAN-13 form with a leading 0. Scanners
// and phone cameras differ on which form they report, so either form finds the product.
export function barcodeVariants(code){
 const value=String(code??'').trim();
 if(/^[0-9]{12}$/.test(value))return [value,'0'+value];
 if(/^0[0-9]{12}$/.test(value))return [value,value.slice(1)];
 return [value];
}
export function findByBarcode(products,code){
 for(const value of barcodeVariants(code)){
  const hit=products.find(p=>!p.archived&&p.barcodes.includes(value));
  if(hit)return hit;
 }
 return null;
}

// Sales audit periods. Dates are Beirut calendar days; weeks start on Monday.
export function beirutToday(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
const isoDay=d=>d.toISOString().slice(0,10);
export function salesPeriod(kind,today){
 const t=new Date(today+'T00:00:00Z');
 if(kind==='today')return {from:today,to:today};
 if(kind==='week'){const back=(t.getUTCDay()+6)%7;return {from:isoDay(new Date(t.getTime()-back*864e5)),to:today};}
 if(kind==='last-month'){const f=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()-1,1)),e=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth(),0));return {from:isoDay(f),to:isoDay(e)};}
 if(kind==='year')return {from:today.slice(0,4)+'-01-01',to:today};
 return {from:today.slice(0,8)+'01',to:today};
}
export const SALES_PERIODS=Object.freeze([['today','Today'],['week','This week'],['month','This month'],['last-month','Last month'],['year','This year']]);
export function parseSalesReport(r){
 if(!r||typeof r!=='object'||!Array.isArray(r.products))throw Error('Unexpected sales report response.');
 const n=v=>Number(v||0);
 return {from:String(r.from),to:String(r.to),invoices:n(r.invoices),voided:n(r.voided),refunds:n(r.refunds),refunded_cents:n(r.refunded_cents),items:n(r.items),total_cents:n(r.total_cents),
  by_payment:{cash:n(r.by_payment?.cash),whish:n(r.by_payment?.whish),debt:n(r.by_payment?.debt),family:n(r.by_payment?.family)},
  by_price:Object.fromEntries(Object.entries(r.by_price||{}).map(([k,v])=>[k,{invoices:n(v?.invoices),total_cents:n(v?.total_cents)}])),
  products:r.products.map(p=>({product_id:String(p.product_id),name:String(p.name),category:String(p.category),quantity:n(p.quantity),amount_cents:n(p.amount_cents),discounted_quantity:n(p.discounted_quantity)}))};
}
export function salesReportCsv(r){
 const q=v=>{const t=String(v??'');return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
 const money=c=>(c/100).toFixed(2);
 return [['Product','Category','Quantity sold','Amount ($)','Sold at Club A / Pro Swim / Staff price (qty)'].join(','),
  ...r.products.map(p=>[q(p.name),q(p.category),p.quantity,money(p.amount_cents),p.discounted_quantity].join(',')),
  ['Total','',r.items,money(r.total_cents),''].join(',')].join('\n')+'\n';
}

export function createCafeteriaProducts({api,heading,icon,toast,isAdmin,rerender,owner,today=()=>beirutToday(),download=null,camera=()=>Boolean(globalThis.navigator?.mediaDevices?.getUserMedia),showEditor=rerender,hideEditor=rerender}){
 const state={catalog:null,loading:false,error:'',search:'',showArchived:false,form:null,rateOpen:false,busy:false,scope:null,view:'products',period:'month',range:null,report:null,reportLoading:false,reportError:''};
 const reports=new Map();
 let version=0;
 function reset(){version++;reports.clear();Object.assign(state,{catalog:null,loading:false,error:'',search:'',showArchived:false,form:null,rateOpen:false,busy:false,scope:null,view:'products',period:'month',range:null,report:null,reportLoading:false,reportError:''});}
 // Sales audit: one summary RPC per date range, kept in memory so switching back costs nothing.
 let reportTicket=0;
 async function loadReport(range,force=false){
  if(!isAdmin())return;
  const key=range.from+'|'+range.to;
  state.range=range;state.reportError='';
  if(!force&&reports.has(key)){state.report=reports.get(key);rerender();return;}
  const ticket=++reportTicket;state.reportLoading=true;rerender();
  try{
   const data=parseSalesReport(await api.rpc('cafeteria_pos_sales_report',{p_from:range.from,p_to:range.to}));
   if(ticket!==reportTicket)return;
   reports.set(key,data);state.report=data;
  }catch(e){
   if(ticket===reportTicket)state.reportError=/cafeteria_pos_sales_report|PGRST202|Could not find the function/i.test(String(e?.message))?'The sales audit database update is not installed yet.':(e?.message||'Unable to load sales.');
  }finally{if(ticket===reportTicket){state.reportLoading=false;rerender();}}
 }
 async function load(force=false){
  if(!isAdmin())return;
  if(state.scope!==owner()){reset();state.scope=owner();}
  if(state.loading||(state.catalog&&!force))return;
  const ticket=++version;state.loading=true;state.error='';
  try{
   const result=parseCatalog(await api.rpc('cafeteria_pos_catalog',{p_known_revision:state.catalog?.revision??null,p_include_archived:true}));
   if(ticket!==version)return;
   if(!result.unchanged)state.catalog=result;
  }catch(e){
   if(ticket===version)state.error=/cafeteria_pos_catalog|PGRST202|Could not find the function/i.test(String(e?.message))?
    'The cafeteria products database update is not installed yet.':(e?.message||'Unable to load products.');
  }finally{if(ticket===version){state.loading=false;rerender();}}
 }
 const product=id=>{const p=state.catalog?.products.find(x=>x.id===id);if(!p)throw Error('Product not found. Refresh and try again.');return p;};
 // Keep typed values so the pop-up can be redrawn at any time without losing them.
 function captureDraft(form){
  if(!form||!state.form)return;
  const data=new FormData(form);
  state.form.draft={name:data.get('name')??'',category:data.get('category')??'',cost:data.get('cost')??'',price:data.get('price')??'',quick_tap:data.get('quick_tap')==='on',
   pending:form.querySelector('#products-barcode-input')?.value??''};
 }
 const snapshot=f=>JSON.stringify([f.draft.name,f.draft.category,f.draft.cost,f.draft.price,f.draft.pending||'',f.barcodes].map(v=>typeof v==='string'?v.trim():v));
 function openEditor(form){state.form=form;form.saved=snapshot(form);state.rateOpen=false;showEditor();}
 const hasUnsavedChanges=()=>Boolean(state.form&&snapshot(state.form)!==state.form.saved);
 // The pop-up was dismissed; the page underneath did not change.
 function closeEditor(){state.form=null;}
 // Barcode changes update the open form in place, so it does not flash or lose its scroll position.
 function refreshBarcodes(form){
  const chips=form?.querySelector('.pos-chips');
  if(chips)chips.innerHTML=chipsHTML(state.form.barcodes);else rerender();
 }
 function focusBarcode(){if(typeof document!=='undefined')setTimeout(()=>document.getElementById('products-barcode-input')?.focus({preventScroll:true}),0);}
 function addBarcodeFrom(input){
  if(!state.form)return false;
  const value=String(input?.value??'').trim();
  if(!value){focusBarcode();return true;}
  const owned=findByBarcode(state.catalog?.products||[],value);
  if(owned&&owned.id!==state.form.id)throw Error('Barcode '+value+' already belongs to "'+owned.name+'".');
  captureDraft(input.closest('form'));
  state.form.barcodes=addBarcode(state.form.barcodes,value);
  state.form.draft.pending='';input.value='';
  refreshBarcodes(input.closest('form'));focusBarcode();
  return true;
 }
 // A code read by the phone camera goes through the same checks as a typed one.
 function addScannedBarcode(code,doc=globalThis.document){
  const input=doc?.getElementById('products-barcode-input');
  if(!state.form||!input)throw Error('Open a product first.');
  const value=String(code??'').trim();
  input.value=value;
  addBarcodeFrom(input);
  return value;
 }
 async function action(target){
  if(!isAdmin())throw Error('Only administrators can manage cafeteria products.');
  const act=target.dataset.productsAction,id=target.dataset.id;
  if(!act)return false;
  if(state.busy)throw Error('A change is already being saved.');
  if(act==='new'){openEditor({id:crypto.randomUUID(),isNew:true,barcodes:[],draft:{name:'',category:'',cost:'',price:'',quick_tap:true}});return true;}
  if(act==='edit'){
   const p=product(id);
   openEditor({id:p.id,isNew:false,updated_at:p.updated_at,barcodes:[...p.barcodes],
    draft:{name:p.name,category:p.category,cost:p.cost_cents?(p.cost_cents/100).toFixed(2):'',price:(p.price_cents/100).toFixed(2),quick_tap:p.quick_tap}});
   return true;
  }
  if(act==='cancel'){state.rateOpen=false;rerender();return true;}
  if(act==='barcode-add'){
   const form=target.closest?.('form');
   return addBarcodeFrom(form?.querySelector('#products-barcode-input'));
  }
  if(act==='category'){
   const form=target.closest?.('form'),input=form?.querySelector('[name="category"]');
   if(!input)return true;
   input.value=target.dataset.kind||'';
   for(const b of form.querySelectorAll('.pos-category-pick')){const on=b.dataset.kind===input.value;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}
   if(state.form)state.form.draft.category=input.value;
   return true;
  }
  if(act==='barcode-remove'){
   if(!state.form)return true;
   const form=target.closest?.('form');
   captureDraft(form);
   state.form.barcodes=state.form.barcodes.filter(code=>code!==target.dataset.code);
   refreshBarcodes(form);return true;
  }
  if(act==='use-suggested'){
   const form=target.closest?.('form');
   captureDraft(form);
   const s=suggestedPrice((()=>{try{return posMoneyCents(state.form?.draft?.cost);}catch{return null;}})());
   if(!s)throw Error('Enter the cost first.');
   state.form.draft.price=(s/100).toFixed(2);
   const price=form?.querySelector('#products-price');
   if(price){price.value=state.form.draft.price;typed(form);}else rerender();
   return true;
  }
  if(act==='rate'){state.rateOpen=!state.rateOpen;rerender();return true;}
  if(act==='view'){
   state.view=target.dataset.view==='sales'?'sales':'products';
   if(state.view==='sales'&&!state.range)await loadReport(salesPeriod(state.period,today()));else rerender();
   return true;
  }
  if(act==='period'){
   const kind=target.dataset.kind;
   if(!SALES_PERIODS.some(([k])=>k===kind))return true;
   state.period=kind;await loadReport(salesPeriod(kind,today()));return true;
  }
  if(act==='report-refresh'){if(state.range)await loadReport(state.range,true);return true;}
  if(act==='report-csv'){
   if(!state.report)return true;
   const name='cafeteria-sales-'+state.report.from+'-to-'+state.report.to+'.csv';
   if(download)download(name,salesReportCsv(state.report));
   else if(typeof document!=='undefined'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([salesReportCsv(state.report)],{type:'text/csv'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
   return true;
  }
  if(act==='archive'||act==='restore'){
   const p=product(id);
   state.busy=true;
   try{
    await api.rpc('cafeteria_product_set_archived',{p_id:p.id,p_archived:act==='archive'});
    toast(act==='archive'?'"'+p.name+'" archived. It no longer appears when selling.':'"'+p.name+'" restored.');
   }finally{state.busy=false;}
   await load(true);return true;
  }
  return false;
 }
 async function submit(form){
  if(!isAdmin())throw Error('Only administrators can manage cafeteria products.');
  if(state.busy)throw Error('A change is already being saved.');
  const kind=form.dataset.productsSave;
  if(kind==='report'){
   const data=Object.fromEntries(new FormData(form));
   const from=String(data.from||''),to=String(data.to||'');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||to<from)throw Error('Choose a start date and an end date after it.');
   if((Date.parse(to)-Date.parse(from))/864e5>731)throw Error('Choose a range of up to 2 years.');
   state.period='custom';await loadReport({from,to});return;
  }
  state.busy=true;
  try{
   if(kind==='product'){
    if(!state.form||state.form.id!==form.dataset.id)throw Error('Reopen the product form.');
    const pending=String(form.querySelector('#products-barcode-input')?.value??'').trim();
    if(pending)state.form.barcodes=addBarcode(state.form.barcodes,pending);
    const values=productFormValues(Object.fromEntries(new FormData(form)),state.form.barcodes);
    captureDraft(form);
    await api.rpc('cafeteria_product_save',{p_id:state.form.id,p_name:values.name,p_category:values.category,
     p_price_cents:values.price_cents,p_cost_cents:values.cost_cents,p_quick_tap:values.quick_tap,p_barcodes:values.barcodes,
     p_expected_updated_at:state.form.isNew?null:state.form.updated_at});
    toast((state.form.isNew?'Added ':'Saved ')+'"'+values.name+'".');
    closeEditor();hideEditor();
   }else if(kind==='rate'){
    const data=Object.fromEntries(new FormData(form));
    const rate=Number(String(data.lbp_rate??'').replace(/[,\s]/g,''));
    if(!Number.isSafeInteger(rate)||rate<1000||rate>10000000)throw Error('Enter a rate between 1,000 and 10,000,000 L.L.');
    const roundTo=Number(data.lbp_round_to);
    if(!LBP_ROUNDING.some(([v])=>v===roundTo))throw Error('Choose how to round L.L. prices.');
    const pct=Number(String(data.member_pct??'').trim());
    if(!Number.isSafeInteger(pct)||pct<1||pct>100)throw Error('Club A / Pro Swim price must be 1 to 100 % of the normal price.');
    await api.rpc('cafeteria_pos_set_rate',{p_lbp_rate:rate,p_lbp_round_to:roundTo,p_member_pct:pct});
    toast('Exchange rate saved: $1 = '+rate.toLocaleString('en-US')+' L.L.');
    state.rateOpen=false;
   }else throw Error('Unknown products form.');
  }finally{state.busy=false;}
  await load(true);
 }
 function setSearch(value){state.search=String(value??'').slice(0,120);}
 function setShowArchived(value){state.showArchived=Boolean(value);rerender();}

 function suggestHTML(d){
  let cost=null;try{cost=String(d?.cost??'').trim()?posMoneyCents(d.cost):null;}catch{return '<span class="pos-hint">Enter the cost in dollars, for example 1.00.</span>';}
  const s=suggestedPrice(cost);
  if(!s)return '<span class="pos-hint">Enter the cost to see a suggested price (1.5 × cost).</span>';
  return '<span class="pos-label">Suggested price</span><div class="pos-suggest-row"><strong>'+esc(formatUsd(s))+'</strong><small class="pos-hint">1.5 × cost</small>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="products-use-suggested">Use '+esc(formatUsd(s))+'</button></div>';
 }
 const pricePreview=d=>{const c=state.catalog;try{return '= '+formatLbp(lbpAmount(posMoneyCents(d.price),c.lbpRate,c.lbpRoundTo));}catch{return '';}};
 // Every keystroke in the pop-up is remembered; the L.L. price follows the dollar price.
 function typed(form){
  if(!state.form||!form)return;
  captureDraft(form);
  const box=form.querySelector('#products-price-lbp');if(box)box.textContent=pricePreview(state.form.draft);
 }
 const chipsHTML=codes=>codes.length?codes.map(code=>'<span class="pos-chip"><code>'+esc(code)+'</code><button type="button" class="pos-chip-remove" data-action="products-barcode-remove" data-code="'+esc(code)+'" aria-label="Remove barcode '+esc(code)+'">×</button></span>').join(''):'<span class="pos-hint">No barcode yet.</span>';
 // Live update while typing the cost: refresh only the suggestion box, and fill an empty price.
 function costTyped(input){
  if(!state.form||!input)return;
  const form=input.closest('form');captureDraft(form);
  const box=form?.querySelector('#products-suggest');if(box)box.innerHTML=suggestHTML(state.form.draft);
 }
 // The Add/Edit product pop-up: the app shows it in its shared dialog, over the page.
 function editor(){
  const f=state.form,c=state.catalog;if(!f||!c||!isAdmin())return null;
  const d=f.draft;
  const categories=[...new Set([...DEFAULT_CATEGORIES,...c.products.map(p=>p.category)])];
  const content='<form class="pos-product-form" data-products-save="product" data-id="'+esc(f.id)+'" autocomplete="off">'+
   '<div class="pos-editor-grid">'+
    '<label class="form-field"><span>Product name</span><input class="form-input" name="name" maxlength="120" required value="'+esc(d.name)+'" placeholder="Kinder Bueno"></label>'+
    '<div class="pos-category-field"><label class="form-field"><span>Category</span><input class="form-input" name="category" maxlength="60" required list="products-categories" value="'+esc(d.category)+'" placeholder="Chocolate"></label>'+
    '<datalist id="products-categories">'+categories.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>'+
    // iPhone Safari hides datalist suggestions, so existing categories are also tap buttons.
    (categories.length?'<div class="pos-category-picks" role="group" aria-label="Existing categories">'+categories.map(x=>'<button type="button" class="pos-category-pick'+(x===d.category?' active':'')+'" data-action="products-category" data-kind="'+esc(x)+'" aria-pressed="'+(x===d.category)+'">'+esc(x)+'</button>').join('')+'</div>':'')+'</div>'+
    '<label class="form-field"><span>Cost ($) <small>optional</small></span><input class="form-input" name="cost" id="products-cost" inputmode="decimal" value="'+esc(d.cost??'')+'" placeholder="1.00"><small class="pos-hint">Staff pay this price.</small></label>'+
    '<label class="form-field"><span>Selling price ($)</span><input class="form-input" name="price" id="products-price" inputmode="decimal" required value="'+esc(d.price)+'" placeholder="1.50">'+
     '<small class="pos-hint" id="products-price-lbp">'+esc(pricePreview(d))+'</small></label>'+
    '<div class="form-field pos-suggest" id="products-suggest">'+suggestHTML(d)+'</div>'+
    // Every product is a quick-tap button on the Sell tab, so the form no longer asks.
    '<input type="hidden" name="quick_tap" value="on">'+
   '</div>'+
   '<div class="pos-barcodes"><span class="pos-label">Barcodes</span>'+
    '<div class="pos-chips">'+chipsHTML(f.barcodes)+'</div>'+
    '<div class="pos-barcode-row"><input class="form-input" id="products-barcode-input" value="'+esc(d.pending||'')+'" maxlength="64" inputmode="text" enterkeyhint="done" autocapitalize="off" spellcheck="false" placeholder="Scan or type a barcode, then Enter" aria-label="Barcode to add">'+
    '<button type="button" class="btn btn-light" data-action="products-barcode-add">'+icon('plus')+' Add</button>'+
    (camera()?'<button type="button" class="btn btn-light pos-camera-btn" data-action="products-camera" aria-label="Scan the barcode with the phone camera" title="Scan with the phone camera">'+CAMERA_ICON+'</button>':'')+'</div>'+
   '</div>'+
   '<div class="modal-actions"><button type="button" class="btn btn-light" data-action="close-modal">Cancel</button>'+
   '<button type="submit" class="btn btn-primary">'+icon('check')+' Save product</button></div>'+
  '</form>';
  return {title:f.isNew?'Add product':'Edit product',subtitle:'Scan the item, or type its code, to attach a barcode.',content};
 }
 function rateEditor(c){
  if(!state.rateOpen)return '';
  return '<section class="panel pos-editor"><form data-products-save="rate" autocomplete="off"><div class="panel-head"><div><h2>Rate and price options</h2><p>The L.L. rate shows totals in Lebanese lira. Each sale keeps the rate and prices it was sold at.</p></div></div>'+
   '<div class="pos-editor-grid"><label class="form-field"><span>L.L. per $1</span><input class="form-input" name="lbp_rate" inputmode="numeric" required value="'+esc(c.lbpRate)+'"></label>'+
   '<label class="form-field"><span>Round L.L. prices</span><select class="form-input" name="lbp_round_to">'+LBP_ROUNDING.map(([v,label])=>'<option value="'+v+'" '+(v===c.lbpRoundTo?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   '<label class="form-field"><span>Club A / Pro Swim price (% of normal)</span><input class="form-input" name="member_pct" inputmode="numeric" required value="'+esc(c.memberPct)+'"><small class="pos-hint">80 means they pay 0.8 × the rounded L.L. price, with no more rounding.</small></label></div>'+
   '<div class="toolbar pos-editor-actions"><button type="submit" class="btn btn-primary">'+icon('check')+' Save rate</button><button type="button" class="btn btn-light" data-action="products-cancel">Cancel</button></div></form></section>';
 }
 function salesView(){
  const r=state.report,range=state.range||salesPeriod(state.period,today());
  const pay={cash:'Cash',whish:'Whish',debt:'Debt',family:'Family debt'};
  const priceName={regular:'Regular',club_a:'Club A',pro_swim:'Pro Swim',staff:'Staff (cost)'};
  const controls='<section class="panel pos-report-controls"><div class="pos-period" role="group" aria-label="Period">'+
   SALES_PERIODS.map(([k,label])=>'<button type="button" class="pos-price-btn'+(state.period===k?' active':'')+'" data-action="products-period" data-kind="'+k+'" aria-pressed="'+(state.period===k)+'">'+label+'</button>').join('')+'</div>'+
   '<form class="pos-report-dates" data-products-save="report"><label class="form-field"><span>From</span><input class="form-input" type="date" name="from" required value="'+esc(range.from)+'"></label>'+
   '<label class="form-field"><span>To</span><input class="form-input" type="date" name="to" required value="'+esc(range.to)+'"></label>'+
   '<button type="submit" class="btn btn-light">Show</button></form></section>';
  if(state.reportError)return controls+'<div class="notice warn" role="alert">'+esc(state.reportError)+'</div>';
  if(!r||state.reportLoading&&(!r||r.from!==range.from||r.to!==range.to))return controls+'<article class="panel inv-empty" role="status">Loading sales…</article>';
  const cards='<section class="panel pos-stats">'+
   '<div class="pos-stat"><span>Sold</span><strong>'+esc(formatUsd(r.total_cents))+'</strong><small>'+esc(r.from===r.to?r.from:r.from+' to '+r.to)+'</small>'+(r.refunds?'<small>After '+r.refunds+' refund'+(r.refunds===1?'':'s')+' ('+esc(formatUsd(r.refunded_cents))+')</small>':'')+'</div>'+
   '<div class="pos-stat"><span>Items</span><strong>'+r.items+'</strong></div>'+
   '<div class="pos-stat"><span>Invoices</span><strong>'+r.invoices+'</strong>'+(r.voided?'<small>'+r.voided+' voided (not counted)</small>':'')+'</div>'+
   '<div class="pos-stat pos-stat-rate"><span>Paid by</span><small class="pos-report-split">'+Object.entries(pay).map(([k,l])=>l+' <strong>'+esc(formatUsd(r.by_payment[k]))+'</strong>').join(' · ')+'</small></div>'+
  '</section>';
  const prices=Object.entries(r.by_price).filter(([k])=>k!=='regular');
  const priceNote=prices.length?'<p class="pos-hint">Special prices: '+prices.map(([k,v])=>esc(priceName[k]||k)+' '+v.invoices+' invoice'+(v.invoices===1?'':'s')+' ('+esc(formatUsd(v.total_cents))+')').join(' · ')+'</p>':'';
  const table=r.products.length?'<article class="panel inv-table-panel"><div class="panel-head"><div><h2>Sold per product</h2><p>Voided invoices are left out and refunded items are taken off.</p>'+priceNote+'</div>'+
   '<div class="toolbar"><button type="button" class="btn btn-light btn-xs" data-action="products-report-csv">'+icon('download')+' CSV</button><button type="button" class="btn btn-light btn-xs" data-action="products-report-refresh">Refresh</button></div></div>'+
   '<div class="data-table-wrap"><table class="data-table pos-table pos-sales-table"><thead><tr><th>Product</th><th>Category</th><th>Quantity</th><th>Amount</th></tr></thead><tbody>'+
   r.products.map(p=>'<tr><td data-label="Product"><strong>'+esc(p.name)+'</strong>'+(p.discounted_quantity?' <span class="pos-badge pos-badge-muted">'+p.discounted_quantity+' at special price</span>':'')+'</td><td data-label="Category">'+esc(p.category)+'</td><td data-label="Quantity" class="num">'+p.quantity+'</td><td data-label="Amount" class="num"><strong>'+esc(formatUsd(p.amount_cents))+'</strong></td></tr>').join('')+
   '</tbody></table></div></article>':'<article class="panel inv-empty">No scanned sales in this period.</article>';
  return controls+cards+table;
 }
 function page(){
  if(!isAdmin())return heading('Cafeteria','Cafeteria Products','Only administrators can manage products and prices.');
  const c=state.catalog;
  const title=heading('Cafeteria','Cafeteria Products','Prices and barcodes used when selling at the cafeteria counter.',
   c?'<button class="btn btn-primary" type="button" data-action="products-new">'+icon('plus')+' Add product</button>':'');
  if(state.error&&!c)return title+'<div class="notice warn" role="alert">'+esc(state.error)+'</div>';
  if(!c)return title+'<article class="panel inv-empty" role="status">Loading products…</article>';
  const tabs='<nav class="pos-view-tabs" role="tablist" aria-label="Products or sales">'+[['products','Products'],['sales','Sales audit']].map(([k,l])=>'<button type="button" role="tab" class="pos-price-btn'+(state.view===k?' active':'')+'" aria-selected="'+(state.view===k)+'" data-action="products-view" data-view="'+k+'">'+l+'</button>').join('')+'</nav>';
  if(state.view==='sales')return title+tabs+salesView();
  const active=c.products.filter(p=>!p.archived);
  const rows=filterProducts(c.products,state.search,state.showArchived);
  const groups=new Map();for(const p of rows){if(!groups.has(p.category))groups.set(p.category,[]);groups.get(p.category).push(p);}
  const row=p=>'<tr class="'+(p.archived?'pos-archived':'')+'"><td data-label="Product"><strong>'+esc(p.name)+'</strong>'+(p.archived?' <span class="pos-badge pos-badge-muted">Archived</span>':'')+(p.pinned?' <span class="pos-badge pos-badge-muted">Pinned</span>':'')+'</td>'+
   '<td data-label="Price"><strong>'+esc(formatUsd(p.price_cents))+'</strong><br><small>'+esc(formatLbp(lbpAmount(p.price_cents,c.lbpRate,c.lbpRoundTo)))+'</small></td>'+
   '<td data-label="Cost">'+(p.cost_cents?esc(formatUsd(p.cost_cents))+'<br><small>Profit '+esc(formatUsd(p.price_cents-p.cost_cents))+'</small>':'<span class="pos-hint">Not set</span>')+'</td>'+
   '<td data-label="Barcodes">'+(p.barcodes.length?p.barcodes.map(b=>'<code class="pos-code">'+esc(b)+'</code>').join(' '):'<span class="pos-hint">None</span>')+'</td>'+
   '<td data-label="Manage"><div class="inv-actions">'+(p.archived?
    '<button class="btn btn-light btn-xs" type="button" data-action="products-restore" data-id="'+esc(p.id)+'">Restore</button>':
    '<button class="btn btn-light btn-xs" type="button" data-action="products-edit" data-id="'+esc(p.id)+'">Edit</button><button class="btn btn-danger btn-xs" type="button" data-action="products-archive" data-id="'+esc(p.id)+'">Archive</button>')+
   '</div></td></tr>';
  return title+tabs+
   '<section class="panel pos-stats">'+
    '<div class="pos-stat"><span>Products</span><strong>'+active.length+'</strong></div>'+
    '<div class="pos-stat"><span>Missing cost</span><strong>'+active.filter(p=>!p.cost_cents).length+'</strong></div>'+
    '<div class="pos-stat"><span>With a barcode</span><strong>'+active.filter(p=>p.barcodes.length).length+'</strong></div>'+
    '<div class="pos-stat"><span>Categories</span><strong>'+new Set(active.map(p=>p.category)).size+'</strong></div>'+
    '<div class="pos-stat pos-stat-rate"><span>Exchange rate</span><strong>$1 = '+esc(c.lbpRate.toLocaleString('en-US'))+' L.L.</strong>'+
     '<small>'+esc((LBP_ROUNDING.find(([v])=>v===c.lbpRoundTo)||[0,''])[1])+' · Club A / Pro Swim '+esc(c.memberPct)+'% · <button type="button" class="btn-link" data-action="products-rate">Change</button></small></div>'+
   '</section>'+
   (state.error?'<div class="notice warn" role="alert">'+esc(state.error)+'</div>':'')+
   rateEditor(c)+
   '<div class="pos-products-toolbar"><label class="form-field"><span>Search or scan</span><input class="form-input" id="products-search" type="search" maxlength="120" value="'+esc(state.search)+'" placeholder="Name, category or barcode"></label>'+
   '<label class="pos-check"><input type="checkbox" id="products-show-archived" '+(state.showArchived?'checked':'')+'> Show archived</label></div>'+
   (rows.length?'<article class="panel pos-products-panel"><div class="data-table-wrap"><table class="data-table pos-table pos-products-table">'+
    '<colgroup><col class="pos-col-name"><col class="pos-col-price"><col class="pos-col-cost"><col class="pos-col-codes"><col class="pos-col-manage"></colgroup>'+
    '<thead><tr><th>Product</th><th>Price</th><th>Cost</th><th>Barcodes</th><th>Manage</th></tr></thead>'+
    [...groups].map(([category,list])=>'<tbody><tr class="pos-group-row"><th colspan="5" scope="colgroup">'+esc(category)+' <span>'+list.length+' product'+(list.length===1?'':'s')+'</span></th></tr>'+list.map(row).join('')+'</tbody>').join('')+
    '</table></div></article>':
    '<article class="panel inv-empty">'+(c.products.length?'No products match your search.':'No products yet. Use Add product to create the first one.')+'</article>');
 }
 return {page,load,action,submit,reset,setSearch,setShowArchived,addBarcodeFrom,addScannedBarcode,costTyped,typed,editor,closeEditor,hasUnsavedChanges,isSaving:()=>state.busy,focusBarcode,getState:()=>state};
}
