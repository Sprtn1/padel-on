import test from 'node:test';
import assert from 'node:assert/strict';
import {metricKind,benefitUsage,createDashboardMotion} from '../lib/dashboard-motion.js';
test('only exact currency and count labels are animated',()=>{
 for(const text of ['$0.00','$1,234.50','$-10.25','$12000.00'])assert.equal(metricKind(text),'money');
 for(const text of ['0','17','1,000'])assert.equal(metricKind(text),'count');
 for(const text of ['—','Pending','Open','Cash count pending','12 days','NaN','$1,00.00'])assert.equal(metricKind(text),null);
});
test('usage is derived from used and remaining, with no fabricated zero denominator',()=>{
 assert.equal(benefitUsage(3,7),30);
 assert.equal(benefitUsage(0,5),0);
 assert.equal(benefitUsage(9,0),100);
 for(const values of [[0,0],[-1,5],[2.5,4],[NaN,0]])assert.equal(benefitUsage(...values),null);
});
const metric=text=>({textContent:text,isConnected:true});
const card=(label,node)=>({querySelector:s=>s==='.metric'||s==='strong'?node:{textContent:label}});
const root=(cards=[],cash=[],progress=null)=>({querySelectorAll:s=>s==='.summary-card'?cards:cash,querySelector:()=>progress});
test('values stay exact and animate once per visit even when the DOM is replaced',()=>{
 const calls=[],motion=createDashboardMotion({observer:null,play:(node)=>calls.push(node)});
 const a=metric('$42.25'),b=metric('12'),pending=metric('Pending');
 motion.observe(root([card('Receipts',a),card('Sessions',b)],[card('Cash',pending)]));
 assert.deepEqual(calls,[a,b]);assert.equal(a.textContent,'$42.25');
 const replacement=metric('$50.00'),cash=metric('$20.00');
 motion.observe(root([card('Receipts',replacement)],[card('Cash',cash)]));
 assert.deepEqual(calls,[a,b,cash]);
 motion.reset();motion.observe(root([card('Receipts',replacement)]));
 assert.deepEqual(calls,[a,b,cash,replacement]);
});
test('disabled motion and disconnected nodes never animate',()=>{
 const calls=[],motion=createDashboardMotion({observer:null,play:n=>calls.push(n)});
 const a=metric('4');a.isConnected=false;
 motion.observe(root([card('A',a)]));motion.observe(root([card('B',metric('7'))]),{enabled:false});
 assert.equal(calls.length,0);
});
test('viewport observer waits for visibility and disconnects on redraw',()=>{
 const instances=[],calls=[];
 class Observer{constructor(callback){this.callback=callback;this.nodes=[];instances.push(this)}observe(n){this.nodes.push(n)}unobserve(n){this.nodes=this.nodes.filter(x=>x!==n)}disconnect(){this.disconnected=true}}
 const motion=createDashboardMotion({observer:Observer,play:n=>calls.push(n)});
 const a=metric('4');motion.observe(root([card('A',a)]));
 assert.equal(calls.length,0);instances[0].callback([{target:a,isIntersecting:false}]);assert.equal(calls.length,0);
 instances[0].callback([{target:a,isIntersecting:true}]);assert.deepEqual(calls,[a]);
 motion.observe(root([card('A',metric('5'))]));assert.equal(instances[0].disconnected,true);assert.equal(instances[1].nodes.length,0);
});
test('stale observer callbacks cannot reveal obsolete dashboard values',()=>{
 const instances=[],calls=[];
 class Observer{constructor(callback){this.callback=callback;instances.push(this)}observe(){}unobserve(){}disconnect(){}}
 const motion=createDashboardMotion({observer:Observer,play:n=>calls.push(n)});
 const a=metric('4'),b=metric('8');
 motion.observe(root([card('A',a)]));motion.observe(root([card('A',b)]));
 instances[0].callback([{target:a,isIntersecting:true}]);assert.equal(calls.length,0);
 instances[1].callback([{target:b,isIntersecting:true}]);assert.deepEqual(calls,[b]);
});
