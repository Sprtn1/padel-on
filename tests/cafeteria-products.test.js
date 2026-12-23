import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {posMoneyCents,lbpAmount,formatLbp,formatUsd,normalizeBarcode,addBarcode,productFormValues,parseCatalog,filterProducts,findByBarcode,createCafeteriaProducts,suggestedPrice,LBP_ROUNDING,salesPeriod,parseSalesReport,salesReportCsv} from '../lib/cafeteria-products.js';
import {canAccessTab,PAGE_HASHES} from '../lib/hash-routing.js';
import {NAV_SECTIONS,renderNavigation} from '../lib/navigation.js';
import {staffRefreshFeedIndexes} from '../lib/refresh-policy.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261221160000_cafeteria_pos_products.sql');

test('prices are parsed to integer cents',()=>{
 assert.equal(posMoneyCents('1.5'),150);
 assert.equal(posMoneyCents('$3.50'),350);
 assert.equal(posMoneyCents('0.05'),5);
 assert.equal(posMoneyCents('12'),1200);
 for(const bad of ['','0','0.00','1.505','-1','abc','1,500','1,234.50','100000.01'])assert.throws(()=>posMoneyCents(bad),bad);
 assert.equal(formatUsd(350),'$3.50');
});

test('L.L. amounts use the club rate and rounding step',()=>{
 assert.equal(lbpAmount(350,90000,5000),315000);
 assert.equal(lbpAmount(75,90000,1),67500);
 assert.equal(lbpAmount(75,90000,5000),70000);   // 67,500 rounds half up
 assert.equal(lbpAmount(70,90000,5000),65000);   // 63,000 rounds to the nearest step
 assert.equal(lbpAmount(150,89500,1000),134000); // 134,250 → nearest 1,000
 assert.equal(lbpAmount(0,90000,5000),0);
 assert.equal(lbpAmount(100,0,5000),null);
 assert.equal(formatLbp(315000),'315,000 L.L.');
 assert.equal(formatLbp(null),'—');
});

test('barcodes are trimmed, validated, deduplicated and capped',()=>{
 assert.equal(normalizeBarcode(' 6291234567890 '),'6291234567890');
 assert.throws(()=>normalizeBarcode('ab cd'));
 assert.throws(()=>normalizeBarcode('12'));
 let list=addBarcode([],'6291234567890');
 assert.deepEqual(addBarcode(list,'6291234567890 '),['6291234567890']);
 for(let i=0;i<19;i++)list=addBarcode(list,'CODE'+i);
 assert.equal(list.length,20);
 assert.throws(()=>addBarcode(list,'ONEMORE'),/at most 20/);
});

test('product form values are cleaned before saving',()=>{
 const v=productFormValues({name:'  Kinder   Bueno ',category:' Chocolate ',price:'1.75',quick_tap:'on'},['8000500037560']);
 assert.deepEqual(v,{name:'Kinder Bueno',category:'Chocolate',price_cents:175,cost_cents:null,quick_tap:true,barcodes:['8000500037560']});
 assert.equal(productFormValues({name:'Water',category:'Drinks',price:'1'}).quick_tap,false);
 assert.throws(()=>productFormValues({name:'',category:'Drinks',price:'1'}),/Product name/);
 assert.throws(()=>productFormValues({name:'x'.repeat(121),category:'Drinks',price:'1'}),/Product name/);
});

const payload={revision:4,lbp_rate:90000,lbp_round_to:5000,products:[
 {id:'a',name:'Water 0.5 L',category:'Drinks',price_cents:100,quick_tap:true,archived:false,updated_at:'2026-12-21T10:00:00Z',barcodes:[]},
 {id:'b',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:false,archived:false,updated_at:'2026-12-21T10:00:00Z',barcodes:['8000500037560','8000500037577']},
 {id:'c',name:'Old chips',category:'Snacks',price_cents:50,quick_tap:false,archived:true,updated_at:'2026-12-21T10:00:00Z',barcodes:['111222333']}
]};

test('catalog responses are validated, and an unchanged answer carries no products',()=>{
 const c=parseCatalog(payload);
 assert.equal(c.revision,4);assert.equal(c.lbpRate,90000);assert.equal(c.products.length,3);
 assert.deepEqual(parseCatalog({revision:4,unchanged:true}),{revision:4,unchanged:true});
 assert.throws(()=>parseCatalog([]));
 assert.throws(()=>parseCatalog({revision:4}));
});

test('search matches name, category or barcode and hides archived products by default',()=>{
 const {products}=parseCatalog(payload);
 assert.deepEqual(filterProducts(products,'').map(p=>p.id),['a','b']);
 assert.deepEqual(filterProducts(products,'',true).map(p=>p.id),['a','b','c']);
 assert.deepEqual(filterProducts(products,'8000500037577').map(p=>p.id),['b']);
 assert.deepEqual(filterProducts(products,'drinks water').map(p=>p.id),['a']);
 assert.equal(findByBarcode(products,'8000500037560').id,'b');
 assert.equal(findByBarcode(products,'111222333'),null); // archived products are not sold
});

function harness({admin=true,rpc}={}){
 const calls=[],toasts=[];let renders=0;
 const api={rpc:async(name,args)=>{calls.push([name,args]);return rpc?rpc(name,args):payload;}};
 const store=createCafeteriaProducts({api,heading:(a,b,c='',d='')=>'<h1>'+b+'</h1><p>'+c+'</p>'+d,icon:()=>'',toast:m=>toasts.push(m),
  isAdmin:()=>admin,rerender:()=>renders++,owner:()=>'user-1'});
 return {store,calls,toasts,renders:()=>renders};
}

test('the page loads once, then refresh sends the known revision',async()=>{
 const h=harness({rpc:(name,args)=>args.p_known_revision===4?{revision:4,unchanged:true}:payload});
 await h.store.load();await h.store.load();
 assert.equal(h.calls.length,1);
 assert.deepEqual(h.calls[0],['cafeteria_pos_catalog',{p_known_revision:null,p_include_archived:true}]);
 await h.store.load(true);
 assert.deepEqual(h.calls[1][1],{p_known_revision:4,p_include_archived:true});
 assert.equal(h.store.getState().catalog.products.length,3); // unchanged answer keeps the list
 const html=h.store.page();
 assert.match(html,/Kinder Bueno/);assert.match(html,/\$1\.75/);assert.match(html,/160,000 L\.L\./);
 assert.doesNotMatch(html,/Old chips/);
 assert.match(html,/\$1 = 90,000 L\.L\./);
});

test('staff never load or see the products page',async()=>{
 const h=harness({admin:false});
 await h.store.load();
 assert.equal(h.calls.length,0);
 assert.match(h.store.page(),/Only administrators/);
 await assert.rejects(()=>h.store.action({dataset:{productsAction:'new'}}),/Only administrators/);
});

function fakeForm(fields,dataset,barcodeValue=''){
 const input={value:barcodeValue,closest:()=>form};
 const form={dataset,querySelector:sel=>sel==='#products-barcode-input'?input:null,_fields:fields};
 return {form,input};
}
globalThis.FormData=class{constructor(form){this.map=new Map(Object.entries(form._fields));}get(k){return this.map.has(k)?this.map.get(k):null;}entries(){return this.map.entries();}[Symbol.iterator](){return this.map.entries();}};

test('saving a new product sends one RPC with cents, barcodes and no expected timestamp',async()=>{
 const h=harness({rpc:(name)=>name==='cafeteria_pos_catalog'?payload:{id:'x'}});
 await h.store.load();
 await h.store.action({dataset:{productsAction:'new'}});
 const id=h.store.getState().form.id;
 const {form,input}=fakeForm({name:'Gong Rice Cake',category:'Snacks',price:'1.25'},{productsSave:'product',id},'5281234000011');
 h.store.addBarcodeFrom(input);
 assert.deepEqual(h.store.getState().form.barcodes,['5281234000011']);
 assert.equal(h.store.getState().form.draft.name,'Gong Rice Cake');
 input.value='';
 await h.store.submit(form);
 const save=h.calls.find(c=>c[0]==='cafeteria_product_save');
 assert.deepEqual(save[1],{p_id:id,p_name:'Gong Rice Cake',p_category:'Snacks',p_price_cents:125,p_cost_cents:null,p_quick_tap:false,p_barcodes:['5281234000011'],p_expected_updated_at:null});
 assert.equal(h.store.getState().form,null);
});

test('a barcode already used by another product is refused before saving',async()=>{
 const h=harness();
 await h.store.load();
 await h.store.action({dataset:{productsAction:'new'}});
 const {input}=fakeForm({name:'',category:'',price:''},{},'8000500037560');
 assert.throws(()=>h.store.addBarcodeFrom(input),/already belongs to "Kinder Bueno"/);
});

test('editing sends the loaded timestamp so a stale screen cannot overwrite a newer price',async()=>{
 const h=harness({rpc:(name)=>name==='cafeteria_pos_catalog'?payload:{id:'b'}});
 await h.store.load();
 await h.store.action({dataset:{productsAction:'edit',id:'b'}});
 const {form}=fakeForm({name:'Kinder Bueno',category:'Chocolate',price:'2.00'},{productsSave:'product',id:'b'});
 await h.store.submit(form);
 const save=h.calls.find(c=>c[0]==='cafeteria_product_save');
 assert.equal(save[1].p_expected_updated_at,'2026-12-21T10:00:00Z');
 assert.equal(save[1].p_price_cents,200);
 assert.deepEqual(save[1].p_barcodes,['8000500037560','8000500037577']);
});

test('the exchange rate form validates and saves through one RPC',async()=>{
 const h=harness({rpc:(name)=>name==='cafeteria_pos_catalog'?payload:{}});
 await h.store.load();
 const bad=fakeForm({lbp_rate:'500',lbp_round_to:'5000'},{productsSave:'rate'}).form;
 await assert.rejects(()=>h.store.submit(bad),/between 1,000/);
 await assert.rejects(()=>h.store.submit(fakeForm({lbp_rate:'90000',lbp_round_to:'50000',member_pct:'0'},{productsSave:'rate'}).form),/1 to 100/);
 await h.store.submit(fakeForm({lbp_rate:'89,500',lbp_round_to:'50000',member_pct:'80'},{productsSave:'rate'}).form);
 assert.deepEqual(h.calls.find(c=>c[0]==='cafeteria_pos_set_rate')[1],{p_lbp_rate:89500,p_lbp_round_to:50000,p_member_pct:80});
});

test('the Products page is admin-only in routing and navigation',()=>{
 assert.equal(PAGE_HASHES['cafeteria-products'],'cafeteria-products');
 assert.equal(canAccessTab('cafeteria-products','admin'),true);
 assert.equal(canAccessTab('cafeteria-products','staff'),false);
 assert.ok(NAV_SECTIONS.find(s=>s.id==='facility').tabs.includes('cafeteria-products'));
 assert.doesNotMatch(renderNavigation('dashboard',()=>'',false,false),/cafeteria-products/);
});

test('product and rate changes do not reload any shared data on other devices',()=>{
 assert.deepEqual(staffRefreshFeedIndexes('cafeteria-finances',['cafeteria_pos_settings']),[]);
 const api=read('lib/api.js');
 assert.match(api,/'cafeteria_pos_catalog'[,\]]/); // read-only RPC: does not clear caches
 for(const rpc of ['cafeteria_product_save','cafeteria_product_set_archived','cafeteria_pos_set_rate'])
  assert.match(api,new RegExp('"rpc/'+rpc+'":\\["audit_logs"\\]'));
});

test('migration enforces admin-only writes, staff read access and one signal table',()=>{
 for(const fn of ['cafeteria_product_save','cafeteria_product_set_archived','cafeteria_pos_set_rate']){
  const body=sql.slice(sql.indexOf('create function public.'+fn+'('));
  assert.match(body.slice(0,body.indexOf('end$$')),/not public\.is_admin\(\)/,fn);
 }
 assert.match(sql,/staff_has_permission\('cafeteria-finances_view'\)/);
 assert.match(sql,/revoke all on public\.cafeteria_products from public,anon,authenticated/);
 assert.doesNotMatch(sql,/grant (insert|update|delete)/i);
 assert.equal((sql.match(/notify_staff_data_change/g)||[]).length,1);
 assert.match(sql,/lbp_rate integer not null default 90000/);
 assert.match(sql,/price_cents bigint not null check \(price_cents between 1 and 10000000\)/);
});

test('cost is optional, 1.5 × cost is suggested, and the admin keeps the final price',async()=>{
 assert.equal(suggestedPrice(100),150);
 assert.equal(suggestedPrice(117),176);
 assert.equal(suggestedPrice(null),null);
 assert.equal(productFormValues({name:'Water',category:'Drinks',price:'0.75',cost:'0.40'}).cost_cents,40);
 assert.throws(()=>productFormValues({name:'Water',category:'Drinks',price:'0.75',cost:'abc'}),/cost/);
 assert.equal(lbpAmount(281,90000,50000),250000);
 assert.ok(LBP_ROUNDING.some(([v])=>v===50000));
 const h=harness({rpc:(name)=>name==='cafeteria_pos_catalog'?payload:{}});
 await h.store.load();
 await h.store.action({dataset:{productsAction:'new'}});
 const {form}=fakeForm({name:'Chips',category:'Snacks',cost:'1.00',price:'',quick_tap:''},{productsSave:'product',id:h.store.getState().form.id});
 await h.store.action({dataset:{productsAction:'use-suggested'},closest:()=>form});
 assert.equal(h.store.getState().form.draft.price,'1.50');
 assert.match(h.store.editor().content,/Suggested price[\s\S]*\$1\.50/);
 const save=fakeForm({name:'Chips',category:'Snacks',cost:'1.00',price:'1.75',quick_tap:''},{productsSave:'product',id:h.store.getState().form.id}).form;
 await h.store.submit(save);
 const call=h.calls.find(c=>c[0]==='cafeteria_product_save')[1];
 assert.equal(call.p_cost_cents,100);assert.equal(call.p_price_cents,175);
});

test('sales audit periods use Beirut calendar days, weeks start Monday',()=>{
 assert.deepEqual(salesPeriod('today','2026-12-21'),{from:'2026-12-21',to:'2026-12-21'});
 assert.deepEqual(salesPeriod('week','2026-12-21'),{from:'2026-12-21',to:'2026-12-21'}); // a Monday
 assert.deepEqual(salesPeriod('week','2026-12-24'),{from:'2026-12-21',to:'2026-12-24'});
 assert.deepEqual(salesPeriod('month','2026-12-21'),{from:'2026-12-01',to:'2026-12-21'});
 assert.deepEqual(salesPeriod('last-month','2026-03-10'),{from:'2026-02-01',to:'2026-02-28'});
 assert.deepEqual(salesPeriod('year','2026-12-21'),{from:'2026-01-01',to:'2026-12-21'});
});

test('sales audit is one summary request per period, cached, with CSV export',async()=>{
 const report={from:'2026-12-01',to:'2026-12-21',invoices:3,voided:1,items:7,total_cents:950,by_payment:{cash:500,whish:300,debt:0,family:150},
  by_price:{regular:{invoices:2,total_cents:800},staff:{invoices:1,total_cents:150}},
  products:[{product_id:'a',name:'Water, small',category:'Drinks',quantity:5,amount_cents:450,discounted_quantity:2},{product_id:'b',name:'Chips',category:'Snacks',quantity:2,amount_cents:500,discounted_quantity:0}]};
 let file=null;
 const calls=[];
 const store=createCafeteriaProducts({api:{rpc:async(n,a)=>{calls.push([n,a]);return n==='cafeteria_pos_catalog'?payload:{...report,from:a.p_from,to:a.p_to};}},heading:(a,b,c='',d='')=>'<h1>'+b+'</h1>'+d,icon:()=>'',toast:()=>{},isAdmin:()=>true,rerender:()=>{},owner:()=>'u',today:()=>'2026-12-21',download:(n,t)=>{file={n,t};}});
 await store.load();
 await store.action({dataset:{productsAction:'view',view:'sales'}});
 const reads=()=>calls.filter(c=>c[0]==='cafeteria_pos_sales_report');
 assert.deepEqual(reads()[0][1],{p_from:'2026-12-01',p_to:'2026-12-21'});
 const html=store.page();
 assert.match(html,/\$9\.50[\s\S]*1 voided[\s\S]*Water, small[\s\S]*2 at special price/);
 assert.match(html,/Staff \(cost\) 1 invoice/);
 await store.action({dataset:{productsAction:'period',kind:'year'}});
 await store.action({dataset:{productsAction:'period',kind:'month'}});
 assert.equal(reads().length,2,'going back to a period already loaded costs no request');
 await store.action({dataset:{productsAction:'report-csv'}});
 assert.match(file.n,/cafeteria-sales-2026-12-01-to-2026-12-21\.csv/);
 assert.match(file.t,/"Water, small",Drinks,5,4\.50,2/);
 await assert.rejects(()=>store.submit(fakeForm({from:'2026-12-10',to:'2026-12-01'},{productsSave:'report'}).form),/end date/);
 await store.submit(fakeForm({from:'2026-11-01',to:'2026-11-30'},{productsSave:'report'}).form);
 assert.deepEqual(reads().pop()[1],{p_from:'2026-11-01',p_to:'2026-11-30'});
 assert.throws(()=>parseSalesReport({}),/Unexpected/);
 assert.match(salesReportCsv(parseSalesReport(report)),/^Product,Category/);
});

test('sales audit migration: admin only, voided left out, summary only',()=>{
 const m=read('supabase/migrations/20261221220000_cafeteria_pos_sales_report.sql');
 assert.match(m,/not public\.is_admin\(\)/);
 assert.match(m,/voided_at is null/);
 assert.match(m,/p_to-p_from>731/);
 assert.match(m,/stable security definer/);
});
