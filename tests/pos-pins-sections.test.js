import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos,quickGroups,goodsSoldBreakdown,PINNED_GROUP} from '../lib/cafeteria-pos.js';
import {parseCatalog,productFormValues,PRODUCT_SECTIONS} from '../lib/cafeteria-products.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261222160000_cafeteria_pos_pins_sections.sql');
const raw={revision:5,lbp_rate:90000,lbp_round_to:5000,products:[
 {id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,updated_at:'x',barcodes:[],pinned:true,section:null},
 {id:'c',name:'Coffee',category:'Hot drinks',price_cents:150,quick_tap:true,archived:false,updated_at:'x',barcodes:[],pinned:true,section:null},
 {id:'k',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:true,archived:false,updated_at:'x',barcodes:[]},
 {id:'g',name:'Head Grip',category:'Grips',price_cents:500,quick_tap:true,archived:false,updated_at:'x',barcodes:[],section:'grips'},
 {id:'z',name:'Odd',category:'X',price_cents:100,quick_tap:true,archived:false,updated_at:'x',barcodes:[],section:'gym'}
]};
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};

test('catalog keeps pins and the Transactions section of each product',()=>{
 const c=parseCatalog(raw);
 assert.deepEqual(c.products.map(p=>[p.id,p.pinned,p.section]),[['w',true,null],['c',true,null],['k',false,null],['g',false,'grips'],['z',false,null]]);
 assert.deepEqual(PRODUCT_SECTIONS.map(([id])=>id),['grips','balls','clothes','racket_sold','shoes']);
 assert.equal(productFormValues({name:'Grip',category:'Grips',price:'5',section:'grips'}).section,'grips');
 assert.equal(productFormValues({name:'Grip',category:'Grips',price:'5',section:'nope'}).section,null);
});

test('pinned products move to a Pinned section at the top of Quick tap',()=>{
 const groups=quickGroups(parseCatalog(raw).products);
 assert.equal(groups[0].category,PINNED_GROUP);
 assert.deepEqual(groups[0].items.map(p=>p.name),['Coffee','Water']);
 assert.ok(!groups.slice(1).some(g=>g.items.some(p=>p.pinned)),'a pinned item leaves its category');
 assert.ok(!groups.some(g=>g.category==='Drinks'),'an emptied category disappears');
});

test('staff pin a product with one request, shared through the catalog revision',async()=>{
 const calls=[];
 const server=structuredClone(raw);
 const pos=createCafeteriaPos({api:{rpc:async(n,a)=>{calls.push([n,a]);if(n==='cafeteria_pos_catalog')return server;server.products.find(p=>p.id===a.p_product_id).pinned=a.p_pinned;server.revision=6;return {revision:6};},listAll:async()=>[]},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,storage:memoryStorage(),uuid:()=>'id'});
 await pos.load();
 const html=pos.page({date:'d',locked:false,today:'d'});
 assert.match(html,/pos-quick-pinned[^]*Coffee[^]*Water/);
 assert.match(html,/data-action="pos-pin" data-id="k" aria-pressed="false" aria-label="Pin Kinder Bueno"/);
 assert.match(html,/Head Grip<\/span><small>\$5\.00 · Grips/);
 await pos.action({dataset:{posAction:'pin',id:'k'}});
 assert.deepEqual(calls.find(c=>c[0]==='cafeteria_pos_set_pinned'),['cafeteria_pos_set_pinned',{p_product_id:'k',p_pinned:true}]);
 assert.equal(pos.getState().catalog.products.find(p=>p.id==='k').pinned,true);
 await new Promise(r=>setTimeout(r,0));
 assert.equal(pos.getState().catalog.revision,6,'re-read so this device has the new revision');
 assert.equal(pos.getState().catalog.products.find(p=>p.id==='k').pinned,true);
});

test('a failed pin is undone on screen',async()=>{
 const pos=createCafeteriaPos({api:{rpc:async n=>{if(n==='cafeteria_pos_set_pinned')throw Error('Staff permission denied');return raw;},listAll:async()=>[]},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,storage:memoryStorage(),uuid:()=>'id'});
 await pos.load();
 await assert.rejects(pos.action({dataset:{posAction:'pin',id:'w'}}),/permission/);
 assert.equal(pos.getState().catalog.products.find(p=>p.id==='w').pinned,true);
});

test('basket shows where grips go, and grips cash is not cafeteria Goods Sold',async()=>{
 const pos=createCafeteriaPos({api:{rpc:async()=>raw,listAll:async()=>[]},toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,storage:memoryStorage(),uuid:()=>'id'});
 await pos.load();pos.scan('head grip');
 assert.match(pos.page({date:'d',locked:false,today:'d'}),/Grips go to their own section in Transactions, not cafeteria Goods Sold/);
 // $11 cash taken by scanned sales, $10 of it was grips: only $1 is scanned Goods Sold.
 assert.deepEqual(goodsSoldBreakdown(5_00,[{cash_cents:1100,section_cash_cents:1000},{cash_cents:300,section_cash_cents:0,voided_at:'x'}]),{scanned:100,unscanned:400,short:0});
});

test('migration: pins for staff, sections set by admins, sale records section income once',()=>{
 assert.match(sql,/add column if not exists pinned_at timestamptz/);
 assert.match(sql,/finance_category in \('grips','balls','clothes','racket_sold','shoes'\)/);
 assert.match(sql,/function public\.cafeteria_pos_set_pinned[\s\S]*staff_has_permission\('cafeteria-finances_add'\)[\s\S]*cafeteria_pos_bump_revision/);
 assert.match(sql,/function public\.cafeteria_product_set_section[\s\S]*is_admin\(\)/);
 assert.match(sql,/'pinned',p\.pinned_at is not null,'section',p\.finance_category/);
 // Cash: an income entry in the section; Whish: a deposit named after the section; Goods Sold keeps the rest.
 assert.match(sql,/cafeteria_finance_record_entry\(gen_random_uuid\(\),p_entry_date,v_line\.finance_category/);
 assert.match(sql,/public\.cafeteria_pos_section_label\(v_sec\.cat\)/);
 assert.match(sql,/v_goods_whish:=v_whish-v_section_whish/);
 assert.match(sql,/section_cash_cents/);
 // Linked entries can only change by voiding the sale; voiding the sale voids them all.
 assert.match(sql,/This entry comes from a scanned sale/);
 assert.match(sql,/where source_pos_sale_id=p_sale_id and voided_at is null/);
 assert.match(sql,/whish_pos_sale_name_active_unique/);
 assert.doesNotMatch(sql,/update public\.cafeteria_pos_sales set (cash|total)/);
});

test('linked section entries are not voidable on their own in Transactions; cache rules listed',()=>{
 const fin=read('lib/cafeteria-finances.js'),api=read('lib/api.js');
 assert.match(fin,/!e\.source_pos_sale_id\?'<button type="button" class="cafe-remove" data-action="cafe-void"/);
 assert.match(fin,/e\.source_pos_sale_id\?'<small class="whish-correction-hint">From a scanned sale/);
 assert.match(api,/"rpc\/cafeteria_pos_set_pinned":\["audit_logs"\]/);
 assert.match(api,/"rpc\/cafeteria_product_set_section":\["audit_logs"\]/);
});
