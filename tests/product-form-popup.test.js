// Cafeteria Products: Add/Edit product opens as a pop-up instead of a panel at the top of the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaProducts} from '../lib/cafeteria-products.js';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const catalog={revision:1,lbp_rate:90000,lbp_round_to:50000,products:[
 {id:'b',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:true,archived:false,updated_at:'2026-12-21T10:00:00Z',barcodes:['8000500037560']}]};
globalThis.FormData=class{constructor(form){this.map=new Map(Object.entries(form._fields));}get(k){return this.map.has(k)?this.map.get(k):null;}[Symbol.iterator](){return this.map.entries();}};
function harness(rpc=()=>({id:'b'})){
 const events=[];
 const store=createCafeteriaProducts({api:{rpc:async(n,a)=>n==='cafeteria_pos_catalog'?catalog:rpc(n,a)},heading:(a,b,c='',d='')=>'<h1>'+b+'</h1>'+d,icon:()=>'',toast:()=>{},
  isAdmin:()=>true,rerender:()=>events.push('render'),owner:()=>'u',showEditor:()=>events.push('show'),hideEditor:()=>events.push('hide')});
 return {store,events};
}
const form=(fields,id)=>({dataset:{productsSave:'product',id},_fields:fields,querySelector:()=>null});
const act=(store,productsAction,more={})=>store.action({dataset:{productsAction,...more}});

test('editing opens the pop-up and leaves the page itself unchanged',async()=>{
 const {store,events}=harness();
 await store.load();
 const before=store.page();
 assert.equal(store.editor(),null);
 await act(store,'edit',{id:'b'});
 assert.equal(events.at(-1),'show');
 assert.equal(store.page(),before);
 const e=store.editor();
 assert.equal(e.title,'Edit product');
 assert.match(e.content,/value="Kinder Bueno"[\s\S]*8000500037560/);
});

test('adding a product uses the same pop-up',async()=>{
 const {store,events}=harness();
 await store.load();await act(store,'new');
 assert.equal(events.at(-1),'show');
 assert.equal(store.editor().title,'Add product');
});

test('everything typed is remembered if the pop-up is drawn again',async()=>{
 const {store}=harness();
 await store.load();await act(store,'new');
 store.typed(form({name:'Red Bull',category:'Drinks',cost:'1.20',price:'2.00'},store.getState().form.id));
 assert.match(store.editor().content,/value="Red Bull"[\s\S]*value="Drinks"[\s\S]*value="1\.20"[\s\S]*value="2\.00"/);
});

test('unsaved changes are noticed for typing and for barcodes, not for an untouched form',async()=>{
 const {store}=harness();
 await store.load();await act(store,'edit',{id:'b'});
 const same={name:'Kinder Bueno',category:'Chocolate',cost:'',price:'1.75',quick_tap:'on'};
 assert.equal(store.hasUnsavedChanges(),false);
 store.typed(form(same,'b'));
 assert.equal(store.hasUnsavedChanges(),false);
 store.typed(form({...same,price:'2.00'},'b'));
 assert.equal(store.hasUnsavedChanges(),true);
 store.typed(form(same,'b'));
 await store.action({dataset:{productsAction:'barcode-remove',code:'8000500037560'},closest:()=>form(same,'b')});
 assert.equal(store.hasUnsavedChanges(),true);
});

test('a successful save closes the pop-up; a failed save keeps it open with the typed values',async()=>{
 let fail=true;
 const {store,events}=harness(()=>{if(fail)throw Error('No connection');return {id:'b'};});
 await store.load();await act(store,'edit',{id:'b'});
 const f=form({name:'Kinder Bueno',category:'Chocolate',cost:'',price:'2.25'},'b');
 await assert.rejects(()=>store.submit(f),/No connection/);
 assert.ok(!events.includes('hide'));
 assert.match(store.editor().content,/value="2\.25"/);
 fail=false;await store.submit(f);
 assert.ok(events.includes('hide'));
 assert.equal(store.editor(),null);
});

test('the pop-up cannot be closed while its save is running',async()=>{
 let finish;
 const {store}=harness(()=>new Promise(r=>{finish=r;}));
 await store.load();await act(store,'edit',{id:'b'});
 const saving=store.submit(form({name:'Kinder Bueno',category:'Chocolate',cost:'',price:'2.25'},'b'));
 assert.equal(store.isSaving(),true);
 finish({id:'b'});await saving;
 assert.equal(store.isSaving(),false);
});

test('tapping outside the product pop-up does nothing',()=>{
 assert.match(app,/e\.target\.id==='modal-backdrop'\)\{if\(!\['product-form','order-item-form','reem-item-form'\]\.includes\(state\.modal\?\.type\)\)closeModal\(\);return;\}/);
});

test('a comma from an iPhone number keypad works as the decimal point: the L.L. price shows and saves',async()=>{
 let saved=null;
 const {store}=harness((n,a)=>{saved=a;return {id:'b'};});
 await store.load();await act(store,'edit',{id:'b'});
 const typed=price=>{const f=form({name:'Kinder Bueno',category:'Chocolate',cost:'',price},'b');store.typed(f);return f;};
 typed('2.15');assert.match(store.editor().content,/= 200,000 L\.L\./);
 const f=typed('2,15');assert.match(store.editor().content,/= 200,000 L\.L\./);
 await store.submit(f);
 assert.equal(saved.p_price_cents,215);
});
