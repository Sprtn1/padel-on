import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createScanGate,cropBox,cameraErrorMessage,ZXING_FORMATS} from '../lib/pos-camera.js';
import {findByBarcode,barcodeVariants,createCafeteriaProducts} from '../lib/cafeteria-products.js';
import {createCafeteriaPos} from '../lib/cafeteria-pos.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const products=[
 {id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,barcodes:['012345678905']},
 {id:'k',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:false,archived:false,barcodes:['8000500037560']}
];
const catalog={revision:3,lbp_rate:90000,lbp_round_to:5000,products};

test('scan gate: 1.5 s pause after each item, no repeats while the item stays in view',()=>{
 let t=0;const gate=createScanGate({now:()=>t});
 assert.equal(gate('8000500037560'),true);
 for(t=100;t<=1400;t+=100)assert.equal(gate('8000500037560'),false); // same item, 13 frames
 t=500;assert.equal(gate('012345678905'),false);    // another item during the pause
 t=1600;assert.equal(gate('012345678905'),true);    // after the pause it is added
 t=1700;assert.equal(gate('0012345678905'),false);  // same item in its EAN-13 form
 t=2000;assert.equal(gate('8000500037560'),false);  // first item still in view (seen at 1400)
 // Held in view for a long time with misreads in between: still added only once.
 for(t=1800;t<=5000;t+=100){assert.equal(gate('012345678905'),false);if(t===3500)gate('999');}
 // Out of view for 1.5 s and past the pause: the same drink counts again.
 t=6000;assert.equal(gate('8000500037560'),true);
 t=6200;assert.equal(gate('8000500037560'),false);
});

test('frames are cropped to the aim box and kept small',()=>{
 const b=cropBox(1920,1080);
 assert.equal(b.sw,1651);assert.equal(b.sh,540);
 assert.equal(b.sx,Math.round((1920-1651)/2));assert.equal(b.sy,270);
 assert.ok(b.dw<=720);assert.equal(b.dh,Math.round(540*720/1651));
 const small=cropBox(640,480);assert.equal(small.dw,small.sw); // never scaled up
});

test('camera errors are explained in plain words',()=>{
 assert.match(cameraErrorMessage({name:'NotAllowedError'}),/Settings › Safari › Camera/);
 assert.match(cameraErrorMessage({name:'NotFoundError'}),/No camera/);
 assert.match(cameraErrorMessage({name:'NotReadableError'}),/busy/);
 assert.equal(cameraErrorMessage(Error('boom')),'boom');
});

test('UPC-A and its EAN-13 form find the same product',()=>{
 assert.deepEqual(barcodeVariants('012345678905'),['012345678905','0012345678905']);
 assert.deepEqual(barcodeVariants('0012345678905'),['0012345678905','012345678905']);
 assert.deepEqual(barcodeVariants('ABC-1'),['ABC-1']);
 assert.equal(findByBarcode(products,'0012345678905').id,'w');
 assert.equal(findByBarcode(products,'8000500037560').id,'k');
 assert.equal(findByBarcode(products,'000500037560'),null);
});

test('the reader is bundled with the app and the page allows only WebAssembly, not eval',()=>{
 const src=read('lib/pos-camera.js');
 assert.match(src,/\.\.\/vendor\/zxing-reader-3\.1\.9\.js/);
 assert.match(src,/\.\.\/vendor\/zxing_reader-3\.1\.9\.wasm/);
 assert.doesNotMatch(src,/\bapi\.(rpc|list)|fetch\(|createClient/);
 assert.ok(statSync(new URL('../vendor/zxing_reader-3.1.9.wasm',import.meta.url)).size>500000);
 assert.match(read('vendor/zxing-reader-3.1.9.js'),/^var ZXingWASM=/);
 assert.match(read('vendor/zxing-wasm-LICENSE'),/MIT/);
 assert.deepEqual(ZXING_FORMATS.slice(0,4),['EAN13','EAN8','UPCA','UPCE']);
 const csp=read('index.html').match(/script-src[^;]*/)[0];
 assert.equal(csp,"script-src 'self' 'wasm-unsafe-eval'");
});

test('the camera module loads only when the camera button is tapped',()=>{
 const app=read('app.js');
 assert.doesNotMatch(app,/^import[^\n]*pos-camera/m);
 assert.equal((app.match(/import\(`\.\/lib\/pos-camera\.js\?v=\$\{assetVersion\}`\)/g)||[]).length,2);
 assert.match(app,/act==='pos-camera'/);assert.match(app,/act==='products-camera'/);
});

test('Sell tab shows a small camera button only where the camera can be used',async()=>{
 const make=camera=>createCafeteriaPos({api:{rpc:async()=>catalog,listAll:async()=>[]},toast:()=>{},rerender:()=>{},owner:()=>'u',
  canSell:()=>true,canDebt:()=>false,camera:()=>camera,storage:memoryStorage(),uuid:()=>'s1'});
 const on=make(true);await on.load();
 const html=on.page({date:'2026-12-22',locked:false});
 assert.match(html,/data-action="pos-camera"/);
 assert.match(html,/aria-label="Scan with the phone camera"/);
 assert.match(html,/id="pos-scan"/);
 const off=make(false);await off.load();
 assert.doesNotMatch(off.page({date:'2026-12-22',locked:false}),/pos-camera/);
 // A code from the camera goes through the normal scan, including the UPC/EAN forms.
 assert.equal(on.scan('0012345678905').name,'Water');
 assert.deepEqual(on.getState().basket,[{id:'w',qty:1}]);
});

test('Products page: the camera fills the barcode of the open product',async()=>{
 const payload={revision:1,lbp_rate:90000,lbp_round_to:5000,member_pct:80,products};
 const make=camera=>createCafeteriaProducts({api:{rpc:async()=>payload},heading:(a,b,c='',d='')=>'<h1>'+b+'</h1>'+d,icon:()=>'',toast:()=>{},
  isAdmin:()=>true,rerender:()=>{},owner:()=>'u',camera:()=>camera});
 const store=make(true);await store.load();
 await store.action({dataset:{productsAction:'new'}});
 assert.match(store.editor().content,/data-action="products-camera"/);
 const input={value:'',closest:()=>null};
 const doc={getElementById:id=>id==='products-barcode-input'?input:null};
 assert.equal(store.addScannedBarcode(' 5449000000996 ',doc),'5449000000996');
 assert.deepEqual(store.getState().form.barcodes,['5449000000996']);
 assert.throws(()=>store.addScannedBarcode('8000500037560',doc),/already belongs to "Kinder Bueno"/);
 const off=make(false);await off.load();await off.action({dataset:{productsAction:'new'}});
 assert.doesNotMatch(off.editor().content,/products-camera/);
});

test('long quick-tap names can wrap after slashes and stay inside their button',async()=>{
 const {breakable}=await import('../lib/cafeteria-pos.js');
 assert.equal(breakable('Nescafe/Coffee/Tea/Hot Chocolate'),'Nescafe/<wbr>Coffee/<wbr>Tea/<wbr>Hot Chocolate');
 assert.equal(breakable('<b>/x'),'&lt;b&gt;/<wbr>x');
 const css=read('styles/consignment.css');
 assert.match(css,/\.pos-quick-btn,\.pos-results button span\{min-width:0;overflow-wrap:anywhere\}/);
});

test('product form: existing categories are tap buttons that fill the field (iPhone hides datalist)',async()=>{
 const payload={revision:1,lbp_rate:90000,lbp_round_to:5000,member_pct:80,products};
 const store=createCafeteriaProducts({api:{rpc:async()=>payload},heading:(a,b,c='',d='')=>'<h1>'+b+'</h1>'+d,icon:()=>'',toast:()=>{},
  isAdmin:()=>true,rerender:()=>{},owner:()=>'u',camera:()=>false});
 await store.load();await store.action({dataset:{productsAction:'new'}});
 const html=store.editor().content;
 assert.match(html,/data-action="products-category" data-kind="Chocolate"/);
 assert.match(html,/data-action="products-category" data-kind="Drinks"/);
 const input={value:''};const picks=['Drinks','Chocolate'].map(kind=>({dataset:{kind},classList:{toggle(c,on){this.on=on;}},setAttribute(){}}));
 const form={querySelector:s=>s==='[name="category"]'?input:null,querySelectorAll:()=>picks};
 assert.equal(await store.action({dataset:{productsAction:'category',kind:'Chocolate'},closest:()=>form}),true);
 assert.equal(input.value,'Chocolate');
 assert.equal(picks[1].classList.on,true);assert.equal(picks[0].classList.on,false);
});

test('quick-tap buttons are grouped by category, A to Z',async()=>{
 const {quickGroups}=await import('../lib/cafeteria-pos.js');
 const g=quickGroups([{name:'Tea',category:'Coffee'},{name:'Water',category:'Drinks'},{name:'Coffee',category:'Coffee'},{name:'X',category:''}]);
 assert.deepEqual(g.map(x=>x.category),['Coffee','Drinks','Other']);
 assert.deepEqual(g[0].items.map(x=>x.name),['Coffee','Tea']);
 const cat={revision:1,lbp_rate:90000,lbp_round_to:5000,products:[
  {id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,barcodes:[]},
  {id:'c',name:'Nescafe',category:'Coffee',price_cents:150,quick_tap:true,archived:false,barcodes:[]}]};
 const pos=createCafeteriaPos({api:{rpc:async()=>cat,listAll:async()=>[]},toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>false,camera:()=>false,storage:memoryStorage()});
 await pos.load();
 const html=pos.page({date:'2026-12-22',locked:false});
 assert.ok(html.indexOf('data-kind="cat:Coffee"')<html.indexOf('data-kind="cat:Drinks"'));
 assert.ok(html.indexOf('Nescafe')<html.indexOf('Water'));
});

test('every active product is a quick-tap button and the form no longer asks',async()=>{
 const pos=createCafeteriaPos({api:{rpc:async()=>catalog,listAll:async()=>[]},toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>false,camera:()=>false,storage:memoryStorage()});
 await pos.load();
 const html=pos.page({date:'2026-12-22',locked:false});
 assert.match(html,/class="pos-quick-btn" data-action="pos-add" data-id="k"/); // Kinder has quick_tap:false
 const payload={revision:1,lbp_rate:90000,lbp_round_to:5000,member_pct:80,products};
 const store=createCafeteriaProducts({api:{rpc:async()=>payload},heading:(a,b,c='',d='')=>'<h1>'+b+'</h1>'+d,icon:()=>'',toast:()=>{},isAdmin:()=>true,rerender:()=>{},owner:()=>'u',camera:()=>false});
 await store.load();await store.action({dataset:{productsAction:'new'}});
 const form=store.editor().content;
 assert.doesNotMatch(form,/type="checkbox" name="quick_tap"/);
 assert.match(form,/<input type="hidden" name="quick_tap" value="on">/);
});

test('Sell tab: search box filters the quick-tap products by name or category',async()=>{
 const cat={revision:1,lbp_rate:90000,lbp_round_to:5000,products:[
  {id:'w',name:'Water 0.5 L',category:'Drinks',price_cents:100,quick_tap:true,archived:false,barcodes:[]},
  {id:'k',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:true,archived:false,barcodes:[]},
  {id:'s',name:'Sparkling water',category:'Drinks',price_cents:150,quick_tap:true,archived:false,barcodes:[]}]};
 const pos=createCafeteriaPos({api:{rpc:async()=>cat,listAll:async()=>[]},toast:()=>{},rerender:()=>{},owner:()=>'u',canSell:()=>true,canDebt:()=>false,camera:()=>false,storage:memoryStorage()});
 await pos.load();
 const page=()=>pos.page({date:'2026-12-22',locked:false});
 assert.match(page(),/id="pos-quick-filter"/);
 pos.setField('quick-filter','WATER');
 let html=page();
 assert.match(html,/data-id="w"/);assert.match(html,/data-id="s"/);assert.doesNotMatch(html,/class="pos-quick-btn" data-action="pos-add" data-id="k"/);
 assert.match(html,/data-action="pos-quick-clear"/);
 pos.setField('quick-filter','choc');
 html=page();assert.match(html,/data-id="k"/);assert.doesNotMatch(html,/class="pos-quick-btn" data-action="pos-add" data-id="w"/);
 pos.setField('quick-filter','zzz');assert.match(page(),/No product matches "zzz"/);
 await pos.action({dataset:{posAction:'quick-clear'}},{date:'2026-12-22',locked:false});
 assert.equal(pos.getState().quickFilter,'');
});
