import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCafeteriaPos,parseTab,tabLines} from '../lib/cafeteria-pos.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261222140000_cafeteria_pos_open_tabs.sql');
const products=[
 {id:'w',name:'Water',category:'Drinks',price_cents:100,quick_tap:true,archived:false,barcodes:[]},
 {id:'k',name:'Kinder Bueno',category:'Chocolate',price_cents:175,quick_tap:true,archived:false,barcodes:['8000500037560']}
];
const catalog={revision:3,lbp_rate:90000,lbp_round_to:5000,products};
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};
const tick=()=>new Promise(r=>setTimeout(r,0));

// A fake server: open tabs with versions, and sales that close the tab with the same id.
function harness({serverTabs=[]}={}){
 const calls=[],toasts=[];let n=0,timerId=0;
 const server=new Map(serverTabs.map(t=>[t.id,{...t}]));
 const timers=new Map();
 const fail=msg=>Object.assign(Error(msg),{status:400});
 const api={
  listAll:async t=>{calls.push(['list',t]);return t==='cafeteria_pos_open_tabs'?[...server.values()].map(x=>({...x})):[];},
  rpc:async(name,a)=>{
   calls.push([name,a]);
   if(name==='cafeteria_pos_catalog')return catalog;
   if(name==='cafeteria_pos_tab_save'){
    const row=server.get(a.p_id);
    if(a.p_version===null){if(row)throw fail('TAB_CHANGED: Another phone changed this tab.');}
    else if(!row)throw fail('TAB_CLOSED: This tab was closed on another phone.');
    else if(row.version!==a.p_version)throw fail('TAB_CHANGED: Another phone changed this tab.');
    const next={id:a.p_id,name:a.p_name,lines:a.p_lines,price_list:a.p_price_list,version:(row?.version||0)+1,created_at:row?.created_at||'2026-12-22T12:00:00Z'};
    server.set(a.p_id,next);return {id:a.p_id,version:next.version};
   }
   if(name==='cafeteria_pos_tab_discard'){server.delete(a.p_id);return null;}
   if(name==='cafeteria_pos_record_sale'){server.delete(a.p_sale_id);return {invoice_no:7,total_cents:a.p_expected_total_cents,total_lbp:0,revision:3};}
   return {};
  }
 };
 const pos=createCafeteriaPos({api,toast:m=>toasts.push(m),rerender:()=>{},owner:()=>'u1',canSell:()=>true,canDebt:()=>true,storage:memoryStorage(),
  uuid:()=>'id-'+(++n),timers:{setTimeout:f=>{timers.set(++timerId,f);return timerId;},clearTimeout:id=>timers.delete(id)}});
 const runTimers=async()=>{const fs=[...timers.values()];timers.clear();fs.forEach(f=>f());await tick();await tick();};
 return {pos,calls,toasts,server,runTimers,saves:()=>calls.filter(c=>c[0]==='cafeteria_pos_tab_save')};
}
const page=pos=>pos.page({date:'2026-12-22',locked:false,today:'2026-12-22'});
async function openTab(pos,name){await pos.action({dataset:{posAction:'tab-open'}});pos.setField('tab-name',name);await pos.submitTab();}

test('migration: shared open tabs, staff-only, version checked, closed by the paid sale',()=>{
 assert.match(sql,/create table public\.cafeteria_pos_open_tabs/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.cafeteria_pos_open_tabs from public,anon,authenticated/);
 assert.match(sql,/grant select on public\.cafeteria_pos_open_tabs to authenticated/);
 assert.doesNotMatch(sql,/grant (insert|update|delete)/i);
 assert.match(sql,/staff_has_permission\('cafeteria-finances_add'\)/);
 // Only the version this phone saw is replaced; a paid tab cannot be reopened.
 assert.match(sql,/where id=p_id and version=p_version/);
 assert.match(sql,/TAB_CHANGED/);assert.match(sql,/TAB_CLOSED: This tab was already paid/);
 assert.match(sql,/after insert on public\.cafeteria_pos_sales/);
 assert.match(sql,/delete from public\.cafeteria_pos_open_tabs where id=new\.id/);
 // Discarding a tab that still had items leaves an audit record.
 assert.match(sql,/'cafeteria_pos_tab_discard','cafeteria_pos_open_tabs'/);
 // Nothing here changes money or past records.
 assert.doesNotMatch(sql,/update public\.(cafeteria_pos_sales|cafeteria_finance_entries|whish_ledger_entries|cafeteria_debt_entries)/);
});

test('a started basket can be kept open under a person or court name',async()=>{
 const h=harness();await h.pos.load();await tick();
 h.pos.scan('water');h.pos.scan('water');
 await openTab(h.pos,'  Court   3 ');
 const s=h.pos.getState();
 assert.equal(s.tabs.length,1);assert.equal(s.activeTab,s.tabs[0].id);
 assert.deepEqual(h.saves()[0][1],{p_id:s.tabs[0].id,p_name:'Court 3',p_lines:[{product_id:'w',quantity:2}],p_price_list:'regular',p_version:null});
 assert.equal(s.saleId,s.tabs[0].id,'the sale will use the tab id, so paying closes it');
 assert.deepEqual(s.walkIn.basket,[],'the walk-in basket is free for the next customer');
 const html=page(h.pos);
 assert.match(html,/<h2>Court 3<\/h2>/);
 assert.match(html,/Saved on all phones/);
 assert.match(html,/data-action="pos-tab-switch"[^>]*>.*Court 3.*2 items · \$2\.00/);
 assert.match(html,/Pay now/);
});

test('adding to a tab is saved once after a short pause, not on every tap',async()=>{
 const h=harness();await h.pos.load();await tick();
 await openTab(h.pos,'Ali');
 h.pos.scan('water');h.pos.scan('kinder');h.pos.scan('kinder');
 assert.equal(h.saves().length,1,'only the create so far');
 await h.runTimers();
 assert.equal(h.saves().length,2);
 assert.deepEqual(h.saves()[1][1].p_lines,[{product_id:'w',quantity:1},{product_id:'k',quantity:2}]);
 assert.equal(h.saves()[1][1].p_version,1);
 assert.equal(h.server.get(h.pos.getState().activeTab).version,2);
});

test('switching between tabs and the walk-in basket keeps every basket',async()=>{
 const h=harness();await h.pos.load();await tick();
 await openTab(h.pos,'Court 1');h.pos.scan('water');
 const court1=h.pos.getState().activeTab;
 await h.pos.action({dataset:{posAction:'tab-walkin'}});
 assert.equal(h.saves().length,2,'leaving a tab saves its pending change at once');
 assert.equal(h.pos.getState().activeTab,null);assert.deepEqual(h.pos.getState().basket,[]);
 h.pos.scan('kinder');
 await openTab(h.pos,'Court 2');
 const court2=h.pos.getState().activeTab;
 assert.deepEqual(h.pos.getState().basket,[{id:'k',qty:1}]);
 await h.pos.action({dataset:{posAction:'tab-switch',id:court1}});
 assert.deepEqual(h.pos.getState().basket,[{id:'w',qty:1}]);
 assert.equal(h.pos.getState().saleId,court1);
 await h.pos.action({dataset:{posAction:'tab-switch',id:court2}});
 assert.deepEqual(h.pos.getState().basket,[{id:'k',qty:1}]);
 await assert.rejects(openTab(h.pos,'court 1'),/already open/);
});

test('paying closes the tab: same id as the sale, checked first, then back to the walk-in basket',async()=>{
 const h=harness();await h.pos.load();await tick();
 h.pos.scan('kinder');await h.pos.action({dataset:{posAction:'tab-walkin'}});
 await openTab(h.pos,'Court 3');
 h.pos.scan('water');h.pos.scan('water');
 const id=h.pos.getState().activeTab;
 await h.pos.action({dataset:{posAction:'pay',kind:'cash'}});
 await h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-22',locked:false});
 const names=h.calls.map(c=>c[0]).filter(n=>n.startsWith('cafeteria_pos_'));
 assert.deepEqual(names.slice(-2),['cafeteria_pos_tab_save','cafeteria_pos_record_sale']);
 const sale=h.calls.find(c=>c[0]==='cafeteria_pos_record_sale')[1];
 assert.equal(sale.p_sale_id,id);
 assert.deepEqual(sale.p_lines,[{product_id:'k',quantity:1},{product_id:'w',quantity:2}]);
 const s=h.pos.getState();
 assert.equal(s.tabs.length,0);assert.equal(s.activeTab,null);assert.equal(h.server.size,0);
 assert.deepEqual(s.basket,[],'the next customer starts with an empty basket');
 assert.notEqual(s.saleId,id);
 assert.match(page(h.pos),/Tab Court 3 closed · 3 items/);
});

test('a tab can be paid as debt or family debt too, and an unpaid tab never closes by itself',async()=>{
 const h=harness();await h.pos.load();await tick();
 await openTab(h.pos,'Karim');h.pos.scan('water');
 await assert.rejects(h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-22',locked:false}),/how the customer/);
 assert.equal(h.pos.getState().tabs.length,1);
 await h.pos.action({dataset:{posAction:'pay',kind:'family'}});
 await h.pos.action({dataset:{posAction:'complete'}},{date:'2026-12-22',locked:false});
 assert.equal(h.calls.find(c=>c[0]==='cafeteria_pos_record_sale')[1].p_payment,'family');
 assert.equal(h.pos.getState().tabs.length,0);
});

test('another phone changed the tab: show its latest items instead of overwriting them',async()=>{
 const h=harness({serverTabs:[{id:'t1',name:'Court 4',lines:[{product_id:'w',quantity:1}],price_list:'regular',version:1,created_at:'2026-12-22T11:00:00Z'}]});
 await h.pos.load();await tick();
 await h.pos.action({dataset:{posAction:'tab-switch',id:'t1'}});
 h.server.set('t1',{...h.server.get('t1'),lines:[{product_id:'w',quantity:1},{product_id:'k',quantity:3}],version:2});
 h.pos.scan('water');
 await assert.rejects(h.pos.flushTab(),/Another phone changed the tab “Court 4”/);
 assert.deepEqual(h.pos.getState().basket,[{id:'w',qty:1},{id:'k',qty:3}]);
 assert.equal(h.server.get('t1').version,2);
});

test('refresh shows tabs from other phones and leaves a tab closed elsewhere',async()=>{
 const h=harness({serverTabs:[{id:'t1',name:'Court 4',lines:[],price_list:'regular',version:1,created_at:'x'}]});
 await h.pos.load();await tick();
 await h.pos.action({dataset:{posAction:'tab-switch',id:'t1'}});
 h.server.delete('t1');
 h.server.set('t2',{id:'t2',name:'Nour',lines:[{product_id:'k',quantity:1}],price_list:'club_a',version:1,created_at:'y'});
 await h.pos.action({dataset:{posAction:'tab-refresh'}});
 const s=h.pos.getState();
 assert.deepEqual(s.tabs.map(t=>t.name),['Nour']);
 assert.equal(s.activeTab,null);
 assert.match(h.toasts.join(' '),/“Court 4” was closed on another phone/);
 assert.match(page(h.pos),/Nour.*1 item · \$1\.40/s,'Club A price (80%) shown on the chip');
});

test('only an empty tab can be closed without a sale',async()=>{
 const h=harness();await h.pos.load();await tick();
 await openTab(h.pos,'Court 5');h.pos.scan('water');
 assert.doesNotMatch(page(h.pos),/Close empty tab/);
 h.pos.setQty('w',0);
 assert.match(page(h.pos),/Close empty tab/);
 await h.pos.action({dataset:{posAction:'tab-discard'}});
 assert.equal(h.calls.filter(c=>c[0]==='cafeteria_pos_tab_discard').length,1);
 assert.equal(h.pos.getState().tabs.length,0);
});

test('open tabs are read once and then at most once a minute',async()=>{
 const h=harness();
 await h.pos.load();await tick();await h.pos.load();await tick();
 assert.equal(h.calls.filter(c=>c[1]==='cafeteria_pos_open_tabs').length,1);
});

test('tab helpers keep only product ids and quantities',()=>{
 assert.deepEqual(tabLines([{id:'w',qty:2}]),[{product_id:'w',quantity:2}]);
 const t=parseTab({id:'a',name:'X',lines:[{product_id:'w',quantity:2},{product_id:'',quantity:1},{product_id:'k',quantity:0}],price_list:'nope',version:4});
 assert.deepEqual(t.basket,[{id:'w',qty:2}]);assert.equal(t.priceList,'regular');assert.equal(t.version,4);
});

test('app wiring: name field, tab form, save before the phone sleeps, cache rules',()=>{
 const app=read('app.js'),api=read('lib/api.js');
 assert.match(app,/'pos-tab-name':'tab-name'/);
 assert.match(app,/dataset\?\.posTab\)[\s\S]{0,200}cafeteriaPos\.submitTab\(\)/);
 assert.match(app,/if\(document\.hidden\)\{void cafeteriaPos\.flushTab\(\)/);
 assert.match(api,/"rpc\/cafeteria_pos_tab_save":\[\]/);
 assert.match(api,/"rpc\/cafeteria_pos_tab_discard":\["audit_logs"\]/);
 assert.match(read('lib/cafeteria-pos.js'),/listAll\('cafeteria_pos_open_tabs','order=created_at\.asc',\{select:TAB_FIELDS,cache:false\}\)/);
});

test('the scanned sales card can be minimized on Transactions; totals stay and the choice is remembered',async()=>{
 const rows=[{id:'s1',entry_date:'d',invoice_no:1,payment:'cash',price_list:'regular',total_cents:200,cash_cents:200,whish_cents:0,debt_cents:0,family_cents:0,total_lbp:0,created_at:'2026-12-22T10:00:00Z',voided_at:null,cafeteria_pos_sale_lines:[{line_no:1,product_name:'Water',quantity:2,unit_price_cents:100,amount_cents:200}]}];
 const storage=memoryStorage();
 const make=()=>createCafeteriaPos({api:{rpc:async()=>catalog,listAll:async t=>t==='cafeteria_pos_sales'?rows:[]},toast:()=>{},rerender:()=>{},owner:()=>'u',
  canSell:()=>false,canView:()=>true,canDebt:()=>false,storage});
 const pos=make();
 await pos.loadDay('d');
 assert.match(pos.salesCard('d'),/2× Water/);
 assert.match(pos.salesCard('d'),/data-action="pos-sales-toggle" aria-expanded="true">Minimize/);
 await pos.action({dataset:{posAction:'sales-toggle'}});
 const small=pos.salesCard('d');
 assert.doesNotMatch(small,/2× Water/);
 assert.match(small,/Paid today \(cash \+ Whish\) \$2\.00/);
 assert.match(small,/Show 1 sale</);
 const again=make();await again.loadDay('d');
 assert.doesNotMatch(again.salesCard('d'),/2× Water/,'remembered on this device');
});

test('the total and Complete sale sit in a checkout bar that stays on screen',async()=>{
 const h=harness();await h.pos.load();await tick();
 h.pos.scan('water');
 const html=page(h.pos);
 assert.match(html,/<div class="pos-checkout"><div class="pos-total"[^]*Total to take[^]*\$1\.00[^]*pos-complete[^]*Choose how they pay/);
 assert.ok(html.indexOf('pos-pay-btn')<html.indexOf('pos-checkout'),'payment buttons come before the bar');
 const css=read('styles/consignment.css'),app=read('app.js');
 assert.match(css,/\.pos-checkout\{position:sticky;bottom:90px/);
 assert.match(css,/max-height:max\(200px,calc\(100dvh - var\(--pos-basket-top,100px\) - 96px\)\);overflow-y:auto/);
 assert.match(css,/html\[data-theme\] \.workspace \.pos-layout>\.pos-basket\{overflow:visible\}/);
 assert.match(app,/setProperty\('--pos-basket-top',top\+'px'\)/);
});

test('Sell tab search ignores spaces and only auto-adds an exact match',()=>{
 const src=read('lib/cafeteria-pos.js');
 assert.match(src,/import \{searchProducts\} from '\.\/pos-search\.js'/);
 assert.match(src,/matches\.length===1&&!found\.close/);
 assert.match(src,/No exact match\. Closest products:/);
});

test('scan-box name search shows quick-tap style buttons under their category',async()=>{
 const h=harness();await h.pos.load();await tick();
 h.pos.setField('search','water');
 const html=page(h.pos);
 assert.match(html,/<div class="pos-results" aria-label="Search results"><section class="pos-quick-group"><h3 class="pos-quick-cat">[^<]+<\/h3><div class="pos-quick-grid"><div class="pos-quick-item"><button type="button" class="pos-quick-btn" data-action="pos-add"/);
 assert.doesNotMatch(html,/<ul class="pos-results">/);
 assert.match(read('styles/consignment.css'),/\.pos-results>li>button\{/);
});
