import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeClubA,validateClubAEntry,summarizeClubAItems,validateClubAOther,mergeClubASavedRow} from '../lib/cluba-usage.js';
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

import {readFileSync} from 'node:fs';
test('database policy allows staff recording and reserves pricing for admins',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261214172500_cluba_usage.sql',import.meta.url),'utf8');
 assert.match(sql,/cluba_usage_entries enable row level security/);
 assert.match(sql,/cluba_monthly_prices enable row level security/);
 assert.match(sql,/cluba_usage_add[^\n]*staff_has_permission\('cluba-usage_add'\)/);
 assert.match(sql,/cluba_prices_admin_add[^\n]*is_admin\(\)/);
 assert.match(sql,/cluba_prices_admin_update[^\n]*is_admin\(\)/);
 assert.doesNotMatch(sql,/insert into public\.cafeteria|update public\.cafeteria/i);
});

test('ClubA layout keeps consistent section gaps and aligned responsive forms',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const page=app.slice(app.indexOf('function clubAUsagePage(){'),app.indexOf('async function clubAAction'));
 const css=readFileSync(new URL('../styles/v3-desktop-workspaces.css',import.meta.url),'utf8');
 assert.match(page,/cluba-sections/);
 assert.match(page,/cluba-form-grid-paired/);
 assert.match(page,/cluba-entry-fields/);
 assert.match(page,/cluba-price-fields/);
 assert.doesNotMatch(page,/class="toolbar" style="flex-wrap:wrap"/);
 assert.match(css,/\.cluba-sections\{[^}]*gap:18px/);
 assert.match(css,/\.cluba-form-grid\{[^}]*align-items:stretch/);
 assert.match(css,/\.cluba-form-card form>\.btn\{[^}]*margin:auto 0 0/);
});

test('other items keep their recorded unit prices and contribute to the month cost',()=>{
 const rows=[{large_cases:1,small_cases:1},{item_name:'Juice',item_quantity:2,item_unit_cents:125},{item_name:'juice',item_quantity:1,item_unit_cents:125},{item_name:'Juice',item_quantity:3,item_unit_cents:200}];
 const m=summarizeClubAItems(rows,{large_cents:200,small_cents:200});
 assert.equal(m.total,1375);assert.equal(m.otherQuantity,6);assert.equal(m.otherCost,975);assert.deepEqual(m.otherGroups,[{name:'Juice',quantity:6,unitCents:null,cost:975}]);
 assert.deepEqual(summarizeClubAItems(rows.slice(1,3),null).otherGroups,[{name:'Juice',quantity:3,unitCents:125,cost:375}]);
 assert.equal(summarizeClubAItems([...rows,{item_name:'Orange juice',item_quantity:1,item_unit_cents:125}],null).otherGroups.length,2);
 assert.equal(summarizeClubAItems(rows,null).total,null);
 assert.equal(summarizeClubAItems(rows.slice(1),null).total,975);
});
test('custom item validation and schema preserve staff permission and water pricing isolation',()=>{
 const check=(n,q,c)=>validateClubAOther('2026-12-14',n,q,c,'2026-12','2026-12-14');
 assert.doesNotThrow(()=>check('Juice',2,125));
 for(const args of [[' ',1,10],['Juice',0,1],['Juice',1.5,1],['Juice',1,-1],['Juice',1,1.5]])assert.throws(()=>check(...args));
 const sql=readFileSync(new URL('../supabase/migrations/20261214173500_cluba_other_items.sql',import.meta.url),'utf8');
 assert.match(sql,/grant insert \(item_name,item_quantity,item_unit_cents\)/);
 assert.match(sql,/large_cases=0 and small_cases=0/);
 assert.doesNotMatch(sql,/cluba_monthly_prices/);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const page=app.slice(app.indexOf('function clubAUsagePage(){'),app.indexOf('async function clubAAction'));
 assert.match(page,/const other=canAdd\?/);
 assert.match(page,/const price=admin\?/);
 assert.match(page,/Usage history[\s\S]*\+price\+'<\/div>'/);
});

test('saved entries update the local month in date order without duplicates',()=>{
 const old={id:'a',taken_on:'2026-12-14',created_at:'2026-12-14T12:00:00Z'};
 const saved={id:'b',taken_on:'2026-12-13',created_at:'2026-12-14T13:00:00Z'};
 assert.deepEqual(mergeClubASavedRow([old],saved),[old,saved]);
 assert.deepEqual(mergeClubASavedRow([old,saved],{...saved,item_quantity:3}),[old,{...saved,item_quantity:3}]);
});
test('ClubA writes do not reload the month or invalidate unrelated caches',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const save=app.slice(app.indexOf('async function saveClubAUsage'),app.indexOf('function financePage(){',app.indexOf('async function saveClubAUsage')));
 assert.doesNotMatch(save,/loadClubAUsage\(/);
 assert.match(save,/mergeClubASavedRow/);
 assert.match(save,/clubAState.rate=saved/);
 assert.match(save,/form.reset\(\)/);
 const api=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
 assert.match(api,/isolatedClubA=mutation/);
 assert.equal((api.match(/mutation&&!isolatedClubA/g)||[]).length,2);
 const renderer=readFileSync(new URL('../lib/workspace-renderer.js',import.meta.url),'utf8');
 assert.match(renderer,/workspaceChanged&&!patchClubARegions/);
});

test('paired desktop water form fills its existing card with two aligned field rows',()=>{
 const css=readFileSync(new URL('../styles/v3-desktop-workspaces.css',import.meta.url),'utf8');
 assert.match(css,/\.cluba-form-grid-paired \.cluba-entry-fields\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(css,/\.cluba-form-grid-paired \.cluba-entry-fields>\.form-field:first-child\{grid-column:1\/-1\}/);
});
