import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos,categoryChips,tilesFor} from '../lib/cafeteria-pos.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const product=(id,name,category,price_cents,pinned=false)=>({id,name,category,price_cents,pinned,quick_tap:true,archived:false,barcodes:[]});
const products=[product('w','Water','Drinks',100,true),product('p','Pepsi','Drinks',150),product('k','Kinder','Chocolate',175),product('x','Tape','',300)];
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};
async function harness(list=products){
 const calls=[];
 const pos=createCafeteriaPos({api:{rpc:async n=>{calls.push(n);return {revision:1,lbp_rate:90000,lbp_round_to:5000,products:structuredClone(list)};},listAll:async n=>{calls.push(n);return [];}},
  toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>true,camera:()=>false,storage:memoryStorage(),uuid:()=>'id'});
 await pos.load();await new Promise(r=>setTimeout(r,0));
 const act=(posAction,data={})=>pos.action({dataset:{posAction,...data}},{date:'d',locked:false});
 const html=()=>pos.page({date:'d',locked:false,today:'d'});
 const tiles=()=>[...html().split('pos-tiles')[1].matchAll(/data-action="pos-add" data-id="(\w+)"/g)].map(m=>m[1]);
 return {pos,calls,act,html,tiles};
}

test('category buttons: All, Pinned only when something is pinned, then A to Z',()=>{
 assert.deepEqual(categoryChips(products).map(c=>c.label),['All','Pinned','Chocolate','Drinks','Other']);
 assert.deepEqual(categoryChips([products[1]]).map(c=>c.label),['All','Drinks']);
 assert.deepEqual(tilesFor(products,'all').map(p=>p.id),['w','k','p','x'],'pinned first, then by category');
 assert.deepEqual(tilesFor(products,'pinned').map(p=>p.id),['w']);
 assert.deepEqual(tilesFor(products,'cat:Drinks').map(p=>p.id),['w','p'],'a pinned product stays in its own category');
 // A category that happens to be called "Pinned" is not mixed up with the pins.
 assert.deepEqual(tilesFor([product('a','A','Pinned',100),products[0]],'cat:Pinned').map(p=>p.id),['a']);
});

test('tapping a category shows only its tiles, and search looks through all of them',async()=>{
 const h=await harness();
 await h.act('category',{kind:'cat:Chocolate'});
 assert.deepEqual(h.tiles(),['k']);
 assert.match(h.html(),/data-kind="cat:Chocolate" aria-pressed="true"/);
 h.pos.setField('quick-filter','pepsi');
 assert.deepEqual(h.tiles(),['p']);
 assert.match(h.html(),/data-kind="all" aria-pressed="true"/);
 await h.act('category',{kind:'cat:Drinks'});
 assert.equal(h.pos.getState().quickFilter,'','choosing a category ends the search');
 assert.deepEqual(h.tiles(),['w','p']);
});

test('a chosen category that disappears falls back to All',async()=>{
 const h=await harness();
 await h.act('category',{kind:'cat:Gone'});
 assert.equal(h.tiles().length,4);
});

test('a tile in the basket shows its quantity and a minus button',async()=>{
 const h=await harness();
 assert.doesNotMatch(h.html(),/pos-tile-minus|pos-tile-qty|pos-mini/);
 await h.act('add',{id:'p'});await h.act('add',{id:'p'});
 assert.match(h.html(),/<b class="pos-tile-qty"[^>]*>2<\/b><span>Pepsi/);
 assert.match(h.html(),/pos-tile-minus" data-action="pos-dec" data-id="p" aria-label="One less Pepsi"/);
 assert.match(h.html(),/pos-mini"><span><small>2 items<\/small><strong>\$3\.00/);
 await h.act('dec',{id:'p'});await h.act('dec',{id:'p'});
 assert.deepEqual(h.pos.getState().basket,[]);
 assert.doesNotMatch(h.html(),/pos-tile-minus/);
});

test('tiles and categories add no requests and no photos',async()=>{
 const h=await harness(),before=h.calls.length;
 await h.act('category',{kind:'cat:Drinks'});await h.act('add',{id:'w'});await h.act('add',{id:'w'});await h.act('dec',{id:'w'});await h.act('category',{kind:'all'});
 h.html();
 assert.equal(h.calls.length,before);
 assert.doesNotMatch(h.html(),/<img|background-image/);
});

test('phones: the tapped tile stays in place while the basket above it grows',()=>{
 const app=read('app.js');
 assert.match(app,/window\.scrollBy\(\{top:moved-anchored,behavior:'instant'\}\)/);
 assert.match(app,/act==='pos-to-basket'/);
});
