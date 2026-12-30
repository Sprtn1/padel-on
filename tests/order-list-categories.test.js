import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {guessCategory,arrangeCatalog,catalogProducts,makeCustomProduct,normalizeCatalog,storeCatalogProduct,storeCatalogCategory,syncCatalogProducts,OTHER_CATEGORY} from '../lib/editable-order-catalog.js';
import {orderProducts,orderMessage,defaultOrderDraft} from '../lib/order-counter.js';
import {reemProducts,reemMessage,defaultReemDraft} from '../lib/reem-items.js';
import {whatsappShareUrl} from '../lib/order-list-ui.js';
import {reemItemsPage,reemInput,reemAction,reemAddItem,reemOpenEditor,reemEditor} from '../lib/reem-items-ui.js';

const custom=(names,base)=>normalizeCatalog({custom:names.map((name,i)=>({id:'custom-item-'+i,name,category:'Added Items'}))},base).custom;

test('items staff already added are sorted into the right category by name',()=>{
 const reem={'Boom Boom':'Gatorade & Energy Drinks','Castania — honey roasted':'Castania & Snacks','Indomie Cup - Curry':'Indomie Cups',
  'Lipton Iced Tea - Mango Tango':'Lipton Iced Tea','Orange Juice':'Pacha & Maccaw','Pepsi Zero':'Soft Drinks','Gatorad Red':'Gatorade & Energy Drinks'};
 for(const [name,category] of Object.entries(reem))assert.equal(guessCategory(name,reemProducts),category,name);
 const order={'Twirl':'Chocolates & biscuits','Chocoprince':'Chocolates & biscuits','Cadburry Hot Chocolate box (10 sachets per box)':'Coffee & supplies',
  'Paper Cupz 4oz':'Coffee & supplies','carton cups':'Coffee & supplies','wooden stirrers pack':'Coffee & supplies','Najjar Raqwa Classic with Cardamom':'Coffee & supplies',
  'Fitness Choco Banana':'Fitness & protein bars','Makbar Brown Colored':'Fitness & protein bars',
  'Khoury Labneh With Zaatar Crackers':'Yogurt & chilled','labneh with crackers':'Yogurt & chilled'};
 for(const [name,category] of Object.entries(order))assert.equal(guessCategory(name,orderProducts),category,name);
 assert.equal(guessCategory('Zzz thing',orderProducts),OTHER_CATEGORY);
});

test('the message puts added items behind similar products, without category names',()=>{
 const added=custom(['Lipton Iced Tea - Mango Tango','Boom Boom','Indomie Cup - Curry'],reemProducts);
 const products=catalogProducts(reemProducts,added,[]);
 const id=name=>products.find(p=>p.name===name).id;
 const draft=defaultReemDraft();
 for(const p of ['tannourine_05','lipton_peach','pepsi_185','redbull','indomie_chicken'])draft.qty[p]=1;
 for(const p of added)draft.qty[id(p.name)]=2;
 assert.equal(reemMessage(draft,products),["Reem's Items List:\n",'- Tannourine Water 0.5 L x1','- Lipton Iced Tea — Peach x1','- Lipton Iced Tea - Mango Tango x2',
  '- Red Bull — Original x1','- Boom Boom x2','- Pepsi 185 ml — Regular x1','- Indomie Cup — Chicken x1','- Indomie Cup - Curry x2'].join('\n'));
});

test('an added item follows the same product line inside its category',()=>{
 const names=arrangeCatalog(orderProducts,custom(['Makbar Brown Colored','Najjar Raqwa Classic with Cardamom','Fitness Caramel'],orderProducts)).map(p=>p.name);
 assert.equal(names[names.indexOf('Makbar Brown Colored')-1],'Mak Bar — Blue');
 assert.equal(names[names.indexOf('Najjar Raqwa Classic with Cardamom')-1],'Najar Raqwa Classic');
 assert.match(names[names.indexOf('Fitness Caramel')-1],/^Fitness/);
 assert.equal(names.length,orderProducts.length+3);
});

test('a category picked by staff wins over the guess and is shared',async()=>{
 const {product}=makeCustomProduct('Boom Boom',reemProducts,[],'Soft Drinks');
 assert.equal(product.category,'Soft Drinks');
 let sent;
 await storeCatalogProduct({request:async(...a)=>{sent=a[2];}},'reem',product);
 assert.deepEqual(sent,{catalog:'reem',id:product.id,name:'Boom Boom',category:'Soft Drinks'});
 const ui={owner:'x',custom:[],hidden:[],draft:{qty:{}}};
 await syncCatalogProducts({listAll:async()=>[{catalog:'reem',id:'custom-boom1',name:'Boom Boom',category:'Soft Drinks'}]},'reem',ui,reemProducts);
 assert.equal(ui.custom[0].category,'Soft Drinks');
 await assert.rejects(storeCatalogCategory({request:async()=>[]},'reem',product,'Water'),/could not be changed/);
});

test('near-identical names are refused as duplicates',()=>{
 assert.match(makeCustomProduct('Lipton Iced Tea Tropical',reemProducts,[]).error,/already exists/);
});

test('pieces or cartons are added to the message only when chosen',()=>{
 const draft=defaultOrderDraft();
 draft.qty={twix:2,mars:1,snickers:3};draft.units={twix:'ctn',mars:'ctn',snickers:'bogus'};
 assert.match(orderMessage(draft),/- Twix x2 cartons\n- Snickers x3\n- Mars x1 carton\n/);
});

test('the page searches loosely, filters by category and adds an item where it belongs',async()=>{
 const memory=new Map(),previous=[globalThis.localStorage,globalThis.document];
 globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 globalThis.document={getElementById:()=>null};
 try{
  const rows=()=>[...reemItemsPage('cat').matchAll(/data-reem-row="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(rows().length,59);
  for(const [q,id] of [['redbull','redbull'],['gatorade blue','gatorade_330_blue']]){
   reemInput({dataset:{reemInput:'search'},value:q});assert.ok(rows().includes(id),q);assert.ok(rows().length<6);
  }
  await reemAction({dataset:{action:'reem-filter',filter:'cat:Water'}},()=>{});
  assert.equal(rows().length,4);
  reemOpenEditor();
  reemInput({dataset:{reemInput:'new-name'},value:'Lipton Iced Tea Lemon'});
  assert.match(reemEditor().content,/name="item_category"[^>]*value="Lipton Iced Tea"/);
  const db=[];
  const api={request:async(_,__,row)=>{db.push(row);},listAll:async()=>db};
  assert.equal(await reemAddItem('Lipton Iced Tea Lemon','Lipton Iced Tea',()=>{},api),true);
  assert.equal(rows().length,8);
  assert.match(reemItemsPage('cat'),/Lipton Iced Tea Lemon/);
 }finally{[globalThis.localStorage,globalThis.document]=previous;}
});

test('WhatsApp opens with the text and no phone number',()=>{
 assert.equal(whatsappShareUrl('Hi\n- A x1 & B'),'https://wa.me/?text=Hi%0A-%20A%20x1%20%26%20B');
});

test('changing an order item keeps unrelated cached reads, and only its category is editable',()=>{
 assert.match(fs.readFileSync(new URL('../lib/api.js',import.meta.url),'utf8'),/startsWith\('order_catalog_items\?'\)\?\["order_catalog_items","audit_logs"\]/);
 const sql=fs.readFileSync(new URL('../supabase/migrations/20261230160000_order_item_categories.sql',import.meta.url),'utf8');
 assert.match(sql,/grant update\(category\)/);assert.match(sql,/as restrictive for update/);
});
