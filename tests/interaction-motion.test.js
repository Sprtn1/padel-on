import test from 'node:test';
import assert from 'node:assert/strict';
import {resultSelector,createInteractionMotion} from '../lib/interaction-motion.js';
const node=(text,visible=true)=>({textContent:text,childElementCount:1,getClientRects:()=>visible?[1]:[]});
const workspace=(page,nodes)=>({dataset:{page},contains:()=>true,querySelectorAll:()=>nodes});
const event=(id,type='input',trusted=true)=>({type,isTrusted:trusted,target:{id}});
test('scope filters to their own page and exclude financial writes and booking grid',()=>{
 assert.equal(resultSelector('team','team-sort'),'.team-sections');
 assert.equal(resultSelector('private-clients','private-client-sort'),'.private-client-list');
 assert.equal(resultSelector('debts','team-sort'),null);
 assert.equal(resultSelector('cafeteria-finances','cafe-finance-date'),null);
 assert.equal(resultSelector('court-timetable','cafe-schedule-date'),null);
 assert.equal(resultSelector('private-clients','client_code'),null);
});
test('only changed visible results animate; text remains exact',()=>{
 const calls=[],motion=createInteractionMotion({play:(...args)=>calls.push(args),schedule:()=>{}});
 const a=node('A $25.00'),b=node('B $50.00'),hidden=node('hidden',false);
 motion.begin(event('team-search'),workspace('team',[a]));
 motion.finish(motion.take(),workspace('team',[b,hidden]),{animate:true});
 assert.equal(calls.length,1);assert.equal(calls[0][0],b);assert.equal(b.textContent,'B $50.00');
});
test('no animation for unchanged results, refresh, reduced motion or untrusted events',()=>{
 const calls=[],motion=createInteractionMotion({play:n=>calls.push(n),schedule:()=>{}});
 const a=workspace('team',[node('A')]),b=workspace('team',[node('B')]);
 motion.begin(event('team-search'),a);motion.finish(motion.take(),a,{animate:true});
 motion.finish(motion.take(),b,{animate:true});
 motion.begin(event('team-search'),a);motion.finish(motion.take(),b,{animate:false});
 motion.begin(event('team-search','input',false),a);motion.finish(motion.take(),b,{animate:true});
 assert.equal(calls.length,0);
});
test('rapid typing is throttled and stale intent is cleared',()=>{
 let now=100;const calls=[],queue=[],motion=createInteractionMotion({clock:()=>now,play:n=>calls.push(n),schedule:f=>queue.push(f)});
 const a=workspace('team',[node('A')]),b=workspace('team',[node('B')]);
 motion.begin(event('team-search'),a);motion.finish(motion.take(),b,{animate:true});
 now=150;motion.begin(event('team-search'),a);motion.finish(motion.take(),b,{animate:true});
 now=300;motion.begin(event('team-search'),a);queue.at(-1)();motion.finish(motion.take(),b,{animate:true});
 assert.equal(calls.length,1);
});
test('focused select is restored even without motion, but never on another page',()=>{
 const focus=[],motion=createInteractionMotion({schedule:()=>{}});
 const e=event('team-sort','change'),a=workspace('team',[node('A')]);
 motion.begin(e,a,e.target);motion.finish(motion.take(),a,{restoreFocus:id=>focus.push(id)});
 motion.begin(e,a,e.target);motion.finish(motion.take(),workspace('debts',[]),{restoreFocus:id=>focus.push(id)});
 assert.deepEqual(focus,['team-sort']);
});
