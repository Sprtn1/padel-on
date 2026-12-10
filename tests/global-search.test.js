import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSearch,rankSearch,searchScore,rememberSearch,dateSearch,expandSearch,historicalSearchRequests,historicalSearchScope,HISTORY_PAGE_SIZE,HISTORY_DEBOUNCE_MS,HISTORY_CACHE_TTL} from '../lib/global-search.js';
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
 const [r]=historicalSearchRequests('reservations yesterday','reservation','2026-12-04',add,{offset:HISTORY_PAGE_SIZE});
 const p=new URL('https://example.test/'+r.path).searchParams;
 assert.equal(p.get('business_date'),'eq.2026-12-03');assert.equal(p.get('offset'),String(HISTORY_PAGE_SIZE));
 const admin=historicalSearchRequests('Internet','transaction','2026-12-04',add,{role:'admin'});
 assert.ok(admin.some(r=>r.table==='cafeteria_payables'));
 assert.ok(!historicalSearchRequests('x),&','all','2026-12-04',add).length);
});

test('intelligent scopes reduce requests and preserve full historical fallback',()=>{
 const opts={role:'admin'},add=()=>'',day='2026-12-04';
 const plan=(q,k='all',extra={})=>historicalSearchRequests(q,k,day,add,{...opts,...extra}).map(s=>s.table);
 assert.deepEqual(plan('Internet payment'),['cafeteria_finance_entries','whish_ledger_entries','cafeteria_payables']);
 assert.deepEqual(plan('Ahmad reservation'),['padel_court_reservations']);
 assert.deepEqual(plan('matchmaking commissions'),['nazih_games','nazih_settlements']);
 assert.deepEqual(historicalSearchScope('unpaid clients'),['private','debt']);
 assert.deepEqual(historicalSearchScope('Ahmad'),['all']);
 assert.ok(plan('Internet payment','all',{everywhere:true}).includes('padel_court_reservations'));
 assert.ok(plan('Ahmad').includes('private_clients'));
 assert.deepEqual(plan('Internet','reservation'),['padel_court_reservations']);
 assert.deepEqual(plan('Internet','all',{onlyTables:['whish_ledger_entries']}),['whish_ledger_entries']);
 assert.equal(HISTORY_PAGE_SIZE,20);assert.equal(HISTORY_DEBOUNCE_MS,1000);assert.equal(HISTORY_CACHE_TTL,300000);
});

test('category plurals, wireless synonyms and balance filters do not cause false matches',()=>{
 const day='2026-12-04',add=()=>day;
 const plan=(q,k='all')=>historicalSearchRequests(q,k,day,add,{role:'staff'});
 const rental=new URL('https://example.test/'+plan('racket rentals')[0].path).searchParams.get('and');
 assert.match(rental,/category\.ilike\.\*rental\*/);
 assert.doesNotMatch(rental,/\*rentals\*/);
 const wifi=new URL('https://example.test/'+plan('wifi')[0].path).searchParams.get('and');
 assert.match(wifi,/name\.ilike\.\*internet\*/);
 assert.deepEqual(plan('unpaid clients'),[]);
 const court=new URL('https://example.test/'+plan('court 2 today')[0].path).searchParams;
 assert.equal(court.get('business_date'),'eq.2026-12-04');
 assert.doesNotMatch(court.get('and'),/ilike\.\*court\*/);
});

test('Finance historical Whish search excludes debt-linked payments',()=>{
 const r=historicalSearchRequests('whish today','transaction','2026-12-10',()=> '2026-12-09').find(r=>r.table==='whish_ledger_entries');assert.ok(r);assert.equal(new URLSearchParams(r.path.split('?')[1]).get('source_cafeteria_debt_entry_id'),'is.null');
});
