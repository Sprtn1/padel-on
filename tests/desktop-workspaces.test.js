import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PAGE_HASHES,canAccessTab} from '../lib/hash-routing.js';
import {renderNavigation} from '../lib/navigation.js';
import {renderMobileDock,renderMobileExtraLinks} from '../lib/mobile-dock.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=read('styles/v3-desktop-workspaces.css'),app=read('app.js');
const icon=()=>'<svg></svg>';
test('all 16 routes remain reachable from shared dock and More with correct permissions',()=>{
 for(const role of ['staff','admin']){
  const allowed=key=>canAccessTab(key,role);
  const html=renderMobileDock('dashboard',icon,allowed)+renderNavigation('dashboard',icon,false,role==='admin','drawer')+renderMobileExtraLinks('dashboard',icon,allowed);
  const routes=new Set([...html.matchAll(/data-tab="([^"]+)"/g)].map(m=>m[1]));
  for(const route of Object.keys(PAGE_HASHES))assert.equal(routes.has(route),allowed(route),role+': '+route);
 }
});
test('desktop workspace route coverage and shared bottom dock remain explicit',()=>{
 for(const route of Object.keys(PAGE_HASHES))assert.ok(css.includes('[data-page="'+route+'"]'),route);
 assert.match(read('styles/v3-native-workspace.css'),/\.po-v3-bottom-shell>\.sidebar\{display:none!important\}/);
 assert.match(css,/\.po-mobile-dock\{max-width:640px/);
 assert.match(app,/class="workspace po-v3-editorial/);
});
test('editorial dashboard contains a single activity chart and named bento regions',()=>{
 assert.equal((app.match(/activityVisualization\(\)/g)||[]).length,2);
 for(const area of ['cash','occupancy','metrics','agenda','activity','quick','attention','coaching'])assert.ok(css.includes(area));
 assert.match(app,/overviewExtra\(quickActions='',activityPanel=''\)/);
});
test('directory controls, IDs and balance rendering are retained',()=>{
 for(const key of ['private-select-client','debt-select-person','private-client-search','debt-search','private-client-sort'])assert.ok(app.includes(key));
 assert.match(app,/privateBalanceLabel\(balance\)/);
 assert.match(css,/max-height:clamp\(280px,52vh,650px\);overflow-y:auto/);
});
test('desktop style is loaded after native mobile style and print stays isolated',()=>{
 const boot=read('bootstrap.js');assert.ok(boot.indexOf('v3-desktop-workspaces.css')>boot.indexOf('v3-native-workspace.css'));
 assert.match(css,/@media screen and \(min-width:831px\)/);
 assert.match(css,/@media print\{\.po-v3-account-avatar\{display:none!important\}\}/);
});

test('single-column dashboard declares all nine named areas, including activity, without a competing mobile template',()=>{
 const native=read('styles/v3-native-workspace.css');
 assert.doesNotMatch(native,/\.po-dashboard-command\{[^}]*grid-template-areas/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\);grid-template-areas:"title" "cash" "occupancy" "metrics" "agenda" "activity" "quick" "attention" "coaching"/);
 assert.match(css,/grid-auto-columns:minmax\(0,1fr\)/);
});
