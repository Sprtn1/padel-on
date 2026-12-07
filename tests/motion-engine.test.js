import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotionEngine,routeMotionAllowed,entryFrames,staggerDelay,MOTION,updateRailMarker} from '../lib/motion-engine.js';
function mockNode(){
 const calls=[];
 const node={isConnected:true,calls,animate(frames,options){
  let resolve,reject;const finished=new Promise((a,b)=>{resolve=a;reject=b;});
  const animation={frames,options,finished,cancelled:false,cancel(){this.cancelled=true;reject(Error('cancelled'));},finish(){resolve();}};
  calls.push(animation);return animation;
 }};
 return node;
}
test('route changes interrupt every active animation without delaying navigation',()=>{
 const engine=createMotionEngine(),a=mockNode(),b=mockNode();
 assert.equal(engine.beginRoute('dashboard'),true);
 engine.play(a,entryFrames());engine.play(b,entryFrames());
 assert.equal(engine.beginRoute('debts'),true);
 assert.equal(engine.activeCount(),0);assert.ok(a.calls[0].cancelled&&b.calls[0].cancelled);
 assert.equal(engine.beginRoute('debts'),false);
});
test('rapid navigation through 120 routes leaves only latest animation',async()=>{
 const engine=createMotionEngine(),node=mockNode();
 for(let i=0;i<120;i++){engine.beginRoute('route-'+i);engine.play(node,entryFrames());}
 await Promise.resolve();assert.equal(node.calls.length,120);
 assert.ok(node.calls.slice(0,-1).every(a=>a.cancelled));assert.equal(engine.activeCount(),1);
 node.calls.at(-1).finish();await Promise.resolve();assert.equal(engine.activeCount(),0);
});
test('replacing an animation on the same element cannot delete the new registration',async()=>{
 const engine=createMotionEngine(),node=mockNode();
 engine.play(node,entryFrames());engine.play(node,entryFrames({title:true}));
 await Promise.resolve();assert.ok(node.calls[0].cancelled);assert.equal(engine.activeCount(),1);
});
test('reduced motion prevents new animations and existing motion can be cancelled',()=>{
 let reduced=false;const engine=createMotionEngine({reduced:()=>reduced}),node=mockNode();
 engine.play(node,entryFrames());reduced=true;engine.cancelAll();
 assert.equal(engine.play(node,entryFrames()),undefined);assert.equal(node.calls.length,1);
});
test('disconnected content is pruned after rendering',()=>{
 const engine=createMotionEngine(),node=mockNode();engine.play(node,entryFrames());node.isConnected=false;engine.sweep();
 assert.equal(engine.activeCount(),0);assert.ok(node.calls[0].cancelled);
});
test('unchanged routes, refreshes, initial mount and reduced motion cannot trigger page entry',()=>{
 assert.equal(routeMotionAllowed({changed:true,refresh:false,reduced:false}),true);
 for(const flag of [{changed:false},{refresh:true},{reduced:true},{initial:true}])
  assert.equal(routeMotionAllowed({changed:true,refresh:false,reduced:false,...flag}),false);
});
test('booking and finance surfaces use opacity only',()=>{
 assert.deepEqual(entryFrames({stationary:true,title:true}),[{opacity:.78},{opacity:1}]);
});
test('stagger is bounded and title has blur with a clear final frame',()=>{
 assert.equal(staggerDelay(0),0);assert.equal(staggerDelay(100),MOTION.staggerCap);
 assert.equal(entryFrames({title:true}).at(-1).filter,'blur(0)');
 assert.equal(MOTION.page,340);assert.equal(MOTION.marker,280);
});
test('persistent desktop marker calculates rail-relative coordinates and retargets same node',()=>{
 const props={},attrs={};const marker={style:{setProperty:(k,v)=>props[k]=v},setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k]};
 let top=120;const active={getBoundingClientRect:()=>({top,left:23,width:120,height:42})};
 const rail={scrollTop:30,scrollLeft:0,clientTop:1,clientLeft:1,getBoundingClientRect:()=>({top:100,left:20,width:160,height:400}),querySelector:s=>s.includes('marker')?marker:active};
 const root={querySelector:()=>rail};
 assert.equal(updateRailMarker(root),true);assert.equal(props['--po-marker-y'],'55px');assert.equal(props['--po-marker-x'],'4px');
 top=190;updateRailMarker(root);assert.equal(props['--po-marker-y'],'125px');assert.equal(attrs['data-ready'],'true');
});
test('reset cancels all active effects at authentication boundary',()=>{
 const engine=createMotionEngine(),node=mockNode();engine.beginRoute('dashboard');engine.play(node,entryFrames());engine.reset();
 assert.ok(node.calls[0].cancelled);assert.equal(engine.activeCount(),0);assert.equal(engine.beginRoute('dashboard'),true);
});
