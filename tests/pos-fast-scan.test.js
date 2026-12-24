import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos} from '../lib/cafeteria-pos.js';
const CODE='5280000000017';
const products=[
 {id:'w',name:'Water',category:'Drinks',price_cents:50,pinned:false,quick_tap:true,archived:false,barcodes:[CODE]},
 {id:'p',name:'Pepsi',category:'Drinks',price_cents:150,pinned:false,quick_tap:true,archived:false,barcodes:['5280000000024']}];
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};
async function harness(){
 let next=1;const waiting=new Map(),count={draws:0,typing:0,requests:0};
 const timers={setTimeout:fn=>{waiting.set(next,fn);return next++;},clearTimeout:id=>waiting.delete(id)};
 const pause=()=>{const fns=[...waiting.values()];waiting.clear();fns.forEach(fn=>fn());};
 const pos=createCafeteriaPos({api:{rpc:async()=>{count.requests++;return {revision:1,lbp_rate:90000,lbp_round_to:5000,products:structuredClone(products)};},listAll:async()=>{count.requests++;return [];}},
  toast:()=>{},rerender:()=>count.draws++,redrawTyping:()=>count.typing++,owner:()=>'u',canSell:()=>true,canDebt:()=>true,camera:()=>false,storage:memoryStorage(),uuid:()=>'id',timers});
 await pos.load();await new Promise(r=>setTimeout(r,0));
 Object.assign(count,{draws:0,typing:0,requests:0});
 const type=(field,text)=>{for(let i=1;i<=text.length;i++)pos.setField(field,text.slice(0,i));};
 return {pos,count,pause,type,waiting};
}

test('scanning a barcode draws the page once, not once per digit',async()=>{
 const h=await harness();
 for(let n=1;n<=3;n++){
  h.type('search',CODE);
  assert.equal(h.count.draws,n-1,'typing the digits draws nothing');
  h.pos.scan(CODE);
  assert.equal(h.count.draws,n);
 }
 h.pause();
 assert.equal(h.count.typing,0,'no late redraw is left behind after a scan');
 assert.deepEqual(h.pos.getState().basket,[{id:'w',qty:3}]);
 assert.equal(h.pos.getState().search,'');
 assert.equal(h.count.requests,0,'scanning makes no requests');
});

test('typing a name still shows results, once the typing pauses',async()=>{
 const h=await harness(),html=()=>h.pos.page({date:'d',locked:false,today:'d'});
 h.type('search','pepsi');
 assert.equal(h.count.typing,0);
 h.pause();
 assert.equal(h.count.typing,1);assert.equal(h.count.draws,0);
 assert.match(html(),/pos-results/);
 h.type('quick-filter','water');h.pause();
 assert.equal(h.count.typing,2);
});

test('an unknown barcode is reported and does not stay in the box for the next scan',async()=>{
 const h=await harness();
 h.type('search','9999999999999');
 assert.throws(()=>h.pos.scan('9999999999999'),/Unknown barcode 9999999999999/);
 assert.equal(h.pos.getState().search,'');
 h.type('search',CODE);h.pos.scan(CODE);
 assert.deepEqual(h.pos.getState().basket,[{id:'w',qty:1}]);
 // A mistyped name stays, so staff can correct it.
 assert.throws(()=>h.pos.scan('zzzzzz'),/No product matches/);
 assert.equal(h.pos.getState().search,'zzzzzz');
});

test('other fields are drawn at once and signing out drops a waiting redraw',async()=>{
 const h=await harness();
 h.pos.setField('received-usd','5');
 assert.equal(h.count.draws,1);
 h.pos.setField('search','w');h.pos.reset();
 assert.equal(h.waiting.size,0);
});

test('the app keeps the cursor and empties the scan box',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/redrawTyping:\(\)=>\{[\s\S]{0,400}focusPosField\(id,caret\)/);
 assert.match(app,/if\(box&&box\.value!==search\)box\.value=search;/);
});
