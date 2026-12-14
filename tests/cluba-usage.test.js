import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeClubA,validateClubAEntry} from '../lib/cluba-usage.js';
import {renderMobileExtraLinks} from '../lib/mobile-dock.js';
import {hashForTab,resolveTabFromHash} from '../lib/hash-routing.js';
test('case totals and costs use integer cents',()=>{
 assert.deepEqual(summarizeClubA([{large_cases:3,small_cases:2},{large_cases:1,small_cases:5}],{large_cents:400,small_cents:250}),{large:4,small:7,largeCost:1600,smallCost:1750,total:3350});
 assert.equal(summarizeClubA([{large_cases:2,small_cases:0}],null).total,null);
 assert.equal(summarizeClubA([],{large_cents:0,small_cents:0}).total,0);
});
test('entry validation rejects invalid dates and quantities',()=>{
 const check=(d,l,s)=>validateClubAEntry(d,l,s,'2026-12','2026-12-14');
 assert.doesNotThrow(()=>check('2026-12-14',2,0));
 for(const args of [['2026-11-30',1,0],['2026-12-15',1,0],['2026-12-01',0,0],['2026-12-01',-1,2],['2026-12-01',1.5,2]])assert.throws(()=>check(...args));
});
test('standalone route and permission-aware ordering link',()=>{
 assert.equal(hashForTab('cluba-usage'),'#cluba-usage');
 assert.equal(resolveTabFromHash('#cluba-usage','staff'),'cluba-usage');
 assert.match(renderMobileExtraLinks('cluba-usage',()=>'',()=>true),/data-tab="cluba-usage" aria-current="page"/);
 assert.doesNotMatch(renderMobileExtraLinks('dashboard',()=>'',key=>key!=='cluba-usage'),/data-tab="cluba-usage"/);
});
