import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSearch,rankSearch,searchScore,rememberSearch,dateSearch,expandSearch,historicalSearchRequests,HISTORY_PAGE_SIZE} from '../lib/global-search.js';
const records=[{kind:'private',title:'Ahmad Ali',id:'a',sub:'Private session unpaid',phone:'+961 71 234 567'},{kind:'debt',title:'أحمد حسن',id:'b',sub:'Cafeteria debts'},{kind:'page',title:'Reports',id:'c'}];
test('rank exact, typo, partial and category',()=>{
 assert.equal(rankSearch(records,'Ahmad')[0].id,'a');
 assert.equal(rankSearch(records,'Ahmd','private')[0].id,'a');
 assert.equal(rankSearch(records,'Ali Ahmad')[0].id,'a');
 assert.equal(rankSearch(records,'reports','debt').length,0);
 assert.equal(rankSearch(records,'234567')[0].id,'a');
});
test('Arabic normalization and approximate cross-script matching',()=>{
 assert.equal(normalizeSearch('أَحْمَد ١٢٣'),'احمد 123');
 assert.ok(searchScore(records[1],'Ahmad')>=0);
});
test('recent searches are bounded and deduplicated',()=>assert.deepEqual(rememberSearch(['a','b'],'b',2),['b','a']));
test('date phrases and status search',()=>{
 const add=(d,n)=>n===1?'2026-12-05':'2026-12-03';
 assert.equal(dateSearch('Court 2 tomorrow','2026-12-04',add),'2026-12-05');
 assert.equal(expandSearch('unpaid private sessions','2026-12-04',add),'unpaid private session');
 assert.equal(dateSearch('reservations 2026-12-01','2026-12-04',add),'2026-12-01');
});

test('historical internet search is server filtered with no date limit',()=>{
 const requests=historicalSearchRequests('when did we pay for internet','all','2026-12-04',()=>'',{role:'staff',privateLoaded:true,debtLoaded:true});
 const finance=requests.find(r=>r.table==='cafeteria_finance_entries');
 const url=new URL('https://example.test/'+finance.path);
 assert.match(url.searchParams.get('and'),/name\.ilike\.\*internet\*/);
 assert.equal(url.searchParams.get('entry_date'),null);
 assert.equal(url.searchParams.get('voided_at'),'is.null');
 assert.equal(url.searchParams.get('limit'),String(HISTORY_PAGE_SIZE+1));
 assert.equal(url.searchParams.get('select'),'id,entry_date,category,name,amount_cents');
 assert.ok(!requests.some(r=>r.table==='cafeteria_payables'));
});
test('historical search limits scope, handles dates and pages, guards short and special inputs',()=>{
 const add=(d,n)=>'2026-12-03';
 assert.deepEqual(historicalSearchRequests('a','all','2026-12-04',add),[]);
 const [r]=historicalSearchRequests('reservations yesterday','reservation','2026-12-04',add,{offset:25});
 const p=new URL('https://example.test/'+r.path).searchParams;
 assert.equal(p.get('business_date'),'eq.2026-12-03');assert.equal(p.get('offset'),'25');
 const admin=historicalSearchRequests('Internet','transaction','2026-12-04',add,{role:'admin'});
 assert.ok(admin.some(r=>r.table==='cafeteria_payables'));
 assert.ok(!historicalSearchRequests('x),&','all','2026-12-04',add).length);
});
