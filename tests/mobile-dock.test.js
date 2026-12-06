import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileDockIndex,renderMobileDock,renderMobileExtraLinks} from '../lib/mobile-dock.js';
const icon=name=>'<svg data-icon="'+name+'"></svg>';
test('four direct shortcuts and More map to five positions',()=>{
 assert.deepEqual(['dashboard','court-timetable','cafeteria-finances','private-clients','settings','reports'].map(mobileDockIndex),[0,1,2,3,4,4]);
});
test('dock marks exactly one active shortcut and More opens existing drawer',()=>{
 const html=renderMobileDock('court-timetable',icon,()=>true);
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
 assert.match(html,/data-tab="court-timetable" aria-label="Court Timetable" aria-current="page"/);
 assert.match(html,/data-action="mobile-menu-toggle"[^>]*aria-controls="mobile-drawer" aria-expanded="false"/);
 assert.match(html,/--po-dock-left:20%/);
});
test('other pages highlight More without claiming a different current page',()=>{
 const html=renderMobileDock('settings',icon,()=>true,true);
 assert.doesNotMatch(html,/aria-current="page"/);
 assert.match(html,/mobile-menu-toggle po-mobile-dock-item active/);
 assert.match(html,/aria-expanded="true"/);
});
test('permission-denied shortcuts are disabled',()=>{
 const html=renderMobileDock('dashboard',icon,key=>key==='dashboard');
 assert.equal((html.match(/ disabled/g)||[]).length,3);
});

test('ordering shortcuts obey permissions and mark the exact current route',()=>{
 const html=renderMobileExtraLinks('reem-items',icon,()=>true);
 assert.match(html,/data-tab="reem-items" aria-current="page"/);
 assert.match(html,/data-tab="order-counter" aria-current="false"/);
 assert.equal(renderMobileExtraLinks('dashboard',icon,()=>false),'');
});
