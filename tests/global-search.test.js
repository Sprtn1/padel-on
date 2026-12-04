import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSearch,rankSearch,searchScore,rememberSearch,dateSearch,expandSearch} from '../lib/global-search.js';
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
