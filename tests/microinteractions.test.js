import test from 'node:test';
import assert from 'node:assert/strict';
import {changedValue,chartFrames,selectionFrames,statusChanged,captureMicroState,applyMicroChanges,MICRO} from '../lib/microinteractions.js';
const rect=(left=0,top=0,width=60,height=20)=>({left,top,width,height,right:left+width,bottom:top+height});
function element(value,box=rect()){return {textContent:value,isConnected:true,style:{},dataset:{},getClientRects:()=>[box],getBoundingClientRect:()=>box};}
function fixture(value,height=50,day='2026-12-07',page='dashboard'){
 const metric=element(value),label=element('Daily income'),card={querySelector:s=>s==='.label'?label:metric};
 const count=element('5'),bar=element('');bar.style.height=height+'%';
 const item={dataset:{motionDay:day},querySelector:s=>s==='.po-chart-bar'?bar:count};
 const root={dataset:{page},querySelector:()=>null,querySelectorAll:s=>s==='.summary-card'?[card]:s==='[data-motion-day]'?[item]:[]};
 return {root,metric,bar};
}
test('only different valid numeric labels qualify',()=>{
 for(const [a,b] of [['$10.00','$12.50'],['1,000','999'],['15%','20%'],['$-5.00','$0.00'],['1 / 2','2 / 3']])assert.equal(changedValue(a,b),true);
 for(const [a,b] of [[undefined,'5'],['5','5'],['Pending','$15'],['Cash count pending','0'],['$12','Not entered']])assert.equal(changedValue(a,b),false);
});
test('chart animation begins at old proportional size and ends at actual size',()=>{
 assert.equal(chartFrames(25,50)[0].scale,'1 0.5');assert.equal(chartFrames(25,50)[1].scale,'1 1');
 assert.equal(chartFrames(100,1)[0].scale,'1 4');assert.equal(chartFrames(0,50)[0].scale,'1 0');
 assert.equal(chartFrames(50,50),null);assert.equal(chartFrames(50,0),null);assert.equal(chartFrames(undefined,50),null);
});
test('selection moves between real measured rectangles',()=>{
 assert.equal(selectionFrames(rect(10,20,50,30),rect(100,20,100,30))[0].transform,'translate(-90px,0px) scale(0.5,1)');
 assert.equal(selectionFrames(rect(),rect()),null);assert.equal(selectionFrames(null,rect()),null);
});
test('unchanged refresh does not start effects; actual changes do, without modifying values',()=>{
 const prev=fixture('$10.00',25),before=captureMicroState(prev.root),calls=[];
 const play=(...args)=>calls.push(args);
 applyMicroChanges(prev.root,before,{play});assert.equal(calls.length,0);
 const next=fixture('$12.50',50);applyMicroChanges(next.root,before,{play});
 assert.equal(calls.length,2);assert.equal(calls[0][0],next.metric);assert.equal(calls[0][2],MICRO.value);
 assert.equal(next.metric.textContent,'$12.50');assert.equal(next.bar.style.height,'50%');
});
test('initial mounts, other routes and reduced-motion mode skip changed-value effects',()=>{
 const prev=fixture('10'),next=fixture('11',70),before=captureMicroState(prev.root),calls=[],play=(...a)=>calls.push(a);
 applyMicroChanges(next.root,null,{play});applyMicroChanges(next.root,before,{play,enabled:false});
 applyMicroChanges(fixture('11',70,'2026-12-07','debts').root,before,{play});assert.equal(calls.length,0);
});
test('chart dates are semantic keys, not array position',()=>{
 const before=captureMicroState(fixture('10',25,'2026-12-06').root),next=fixture('10',50,'2026-12-07'),calls=[];
 applyMicroChanges(next.root,before,{play:(...a)=>calls.push(a)});assert.equal(calls.length,0);
});
test('status animation is triggered by a transition, never a repeated status',()=>{
 assert.equal(statusChanged('online','offline'),true);assert.equal(statusChanged('online','online'),false);assert.equal(statusChanged(undefined,'online'),false);
});
