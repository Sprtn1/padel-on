import test from 'node:test';
import assert from 'node:assert/strict';
import {markerOffset,captureNavigation,restoreNavigation} from '../lib/navigation-motion.js';
const active=(top,width=180)=>({getBoundingClientRect:()=>({top,bottom:top+40,height:40,left:10,width}),style:{setProperty(k,v){this[k]=v}},classList:{add(v){this[v]=true}}});
const rail=(item,top=0,left=0)=>({scrollTop:top,scrollLeft:left,querySelector:()=>item,getClientRects:()=>[1],getBoundingClientRect:()=>({top:0,bottom:500,left:0,width:200,height:500})});
const root=(desktop,mobile)=>({querySelector:s=>s==='.sidebar .menu'?desktop:mobile});
test('marker direction follows the previous visible row',()=>{
 assert.equal(markerOffset({center:80,left:10,width:180},{center:180,left:10,width:180}),-100);
 assert.equal(markerOffset({center:180,left:10,width:180},{center:80,left:10,width:180}),100);
});
test('skip hidden, very distant, unchanged or resized navigation markers',()=>{
 const a={center:80,left:10,width:180};
 for(const b of [null,{...a,center:82},{...a,center:501},{...a,left:20},{...a,width:200},{...a,center:NaN}])assert.equal(markerOffset(a,b),null);
});
test('restore both scroll axes on both rails and animate only visible desktop marker',()=>{
 const previous=root(rail(active(60),120,3),rail(active(30),77,2));
 const desktop=active(160),mobile=active(130);
 const next=root(rail(desktop),rail(mobile));
 restoreNavigation(next,captureNavigation(previous),{animate:true});
 assert.equal(next.querySelector('.sidebar .menu').scrollTop,120);
 assert.equal(next.querySelector('.sidebar .menu').scrollLeft,3);
 assert.equal(next.querySelector('.mobile-drawer-links').scrollTop,77);
 assert.equal(next.querySelector('.mobile-drawer-links').scrollLeft,2);
 assert.equal(desktop.style['--po-nav-travel'],'-100px');
 assert.equal(desktop.classList['po-fluid-nav-travel'],true);
 assert.equal(mobile.classList['po-fluid-nav-travel'],undefined);
});
test('refresh restores scroll without animation and missing rails are safe',()=>{
 const prev=root(rail(active(60),30),null),item=active(160),next=root(rail(item),null);
 restoreNavigation(next,captureNavigation(prev));
 assert.equal(next.querySelector('.sidebar .menu').scrollTop,30);
 assert.equal(item.classList['po-fluid-nav-travel'],undefined);
 restoreNavigation(root(null,null),captureNavigation(prev),{animate:true});
});
test('offscreen active row does not create a travelling indicator',()=>{
 const before=root(rail(active(-80)),null),item=active(160);
 restoreNavigation(root(rail(item),null),captureNavigation(before),{animate:true});
 assert.equal(item.classList['po-fluid-nav-travel'],undefined);
});
