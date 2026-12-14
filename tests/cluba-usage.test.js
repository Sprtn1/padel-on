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
