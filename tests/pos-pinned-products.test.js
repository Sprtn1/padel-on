import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos,quickGroups,PINNED_GROUP} from '../lib/cafeteria-pos.js';
import {parseCatalog} from '../lib/cafeteria-products.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261222160000_cafeteria_pos_pinned_products.sql');
const raw={revision:5,lbp_rate:90000,lbp_round_to:5000,products:[
 {id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,updated_at:'x',barcodes:[],pinned:true},
 {id:'c',name:'Coffee',category:'Hot drinks',price_cents:150,quick_tap:true,archived:false,updated_at:'x',barcodes:[],pinned:true},
 {id:'k',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:true,archived:false,updated_at:'x',barcodes:[]}
]};
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};

test('catalog keeps which products are pinned',()=>{
 assert.deepEqual(parseCatalog(raw).products.map(p=>[p.id,p.pinned]),[['w',true],['c',true],['k',false]]);
});

test('pinned products move to a Pinned section at the top of Quick tap',()=>{
 const groups=quickGroups(parseCatalog(raw).products);
 assert.equal(groups[0].category,PINNED_GROUP);
 assert.deepEqual(groups[0].items.map(p=>p.name),['Coffee','Water']);
 assert.ok(!groups.slice(1).some(g=>g.items.some(p=>p.pinned)),'a pinned item leaves its category');
 assert.ok(!groups.some(g=>g.category==='Drinks'),'an emptied category disappears');
});

test('staff pin a product with one request, shared through the catalog revision',async()=>{
 const calls=[];const server=structuredClone(raw);
 const pos=createCafeteriaPos({api:{rpc:async(n,a)=>{calls.push([n,a]);if(n==='cafeteria_pos_catalog')return server;server.products.find(p=>p.id===a.p_product_id).pinned=a.p_pinned;server.revision=6;return {revision:6};},listAll:async()=>[]},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,storage:memoryStorage(),uuid:()=>'id'});
 await pos.load();
 const html=pos.page({date:'d',locked:false,today:'d'});
 const tiles=html.slice(html.indexOf('pos-tiles'));
 assert.ok(tiles.indexOf('Pin Coffee')<0&&tiles.indexOf('>Coffee<')<tiles.indexOf('>Water<')&&tiles.indexOf('>Water<')<tiles.indexOf('>Kinder Bueno<'),'pinned products come first');
 assert.match(html,/data-action="pos-pin" data-id="k" aria-pressed="false" aria-label="Pin Kinder Bueno"/);
 await pos.action({dataset:{posAction:'pin',id:'k'}});
 assert.deepEqual(calls.find(c=>c[0]==='cafeteria_pos_set_pinned'),['cafeteria_pos_set_pinned',{p_product_id:'k',p_pinned:true}]);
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

test('migration: pins are saved for everyone, by staff who can sell, and nothing else changes',()=>{
 assert.match(sql,/add column if not exists pinned_at timestamptz/);
 assert.match(sql,/function public\.cafeteria_pos_set_pinned[\s\S]*staff_has_permission\('cafeteria-finances_add'\)[\s\S]*cafeteria_pos_bump_revision/);
 assert.match(sql,/'pinned',p\.pinned_at is not null/);
 assert.doesNotMatch(sql,/cafeteria_pos_record_sale|finance_entries|whish_ledger/);
 assert.match(read('lib/api.js'),/"rpc\/cafeteria_pos_set_pinned":\["audit_logs"\]/);
});
