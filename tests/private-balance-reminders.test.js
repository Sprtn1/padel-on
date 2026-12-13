import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPrivateBalanceIndex,findPrivateBalance,privateBalanceHTML,hasPrivateDebt,createPrivateBalanceStore} from '../lib/debt-reminders.js';
const clients=[{id:'a',name:'Example Player',client_code:'101',active:true,opening_balance_cents:2000},{id:'b',name:'Credit Client',active:true,opening_balance_cents:6000},{id:'c',name:'Same Name',active:true},{id:'d',name:'Same Name',active:true},{id:'e',name:'Removed',deleted_at:'x'}];
const entries=[{client_id:'a',session_fee_cents:4500,paid_cents:1000},{client_id:'b',session_fee_cents:2000},{client_id:'a',deposit_cents:500,voided_at:'x'},{client_id:'c',session_fee_cents:1000}];
test('private balances use opening credit, payments, deposits and recorded fees only',()=>{
 const i=buildPrivateBalanceIndex(clients,entries);
 const a=findPrivateBalance(i,' example  player ');
 assert.equal(a.balance,-1500);assert.equal(a.verified,false);assert.equal(hasPrivateDebt(a),true);
 const b=findPrivateBalance(i,'Credit Client');assert.equal(b.balance,4000);assert.equal(hasPrivateDebt(b),false);
 assert.equal(findPrivateBalance(i,'Removed'),null);
});
test('duplicate names require verification and an explicit selected ID takes precedence',()=>{
 const i=buildPrivateBalanceIndex(clients,entries);
 assert.equal(findPrivateBalance(i,'Same Name').ambiguous,true);
 assert.equal(findPrivateBalance(i,'Same Name','d').balance,0);
 assert.equal(findPrivateBalance(i,'Example Player','missing'),null);
 assert.equal(findPrivateBalance(i,'Different Name','a').verified,true);
});
test('selected credit, projected balance and recorded-session handling',()=>{
 const i=buildPrivateBalanceIndex(clients,entries);
 const b=findPrivateBalance(i,'','b');
 assert.match(privateBalanceHTML(b,{showCredit:true,feeCents:5000}),/Credit \$40\.00/);
 assert.match(privateBalanceHTML(b,{showCredit:true,feeCents:5000}),/Owes \$10\.00/);
 assert.doesNotMatch(privateBalanceHTML(b,{showCredit:true,feeCents:5000,recorded:true}),/After this session/);
 assert.equal(privateBalanceHTML(b,{compact:true}),'');
 assert.match(privateBalanceHTML(findPrivateBalance(i,'','a'),{compact:true}),/PT DEBT/);
});
test('private balance reads are permission and session scoped and use projected columns',async()=>{
 let allowed=true,id='staff',calls=[];
 const store=createPrivateBalanceStore({allowed:()=>allowed,api:{getSession:()=>({user:{id}}),listAll:async(table,filter,opts)=>{calls.push([table,filter,opts]);return table==='private_clients'?clients:entries;}}});
 await store.load();assert.equal(store.find('','a').balance,-1500);assert.equal(calls.length,2);
 assert.match(calls[1][2].select,/session_fee_cents/);
 allowed=false;assert.equal(store.find('','a'),null);await store.load();assert.equal(calls.length,2);
 allowed=true;id='other';assert.equal(store.find('','a'),null);
});

test('private account name suggestions tolerate minor spelling differences, but linked client IDs always win',()=>{
 const i=buildPrivateBalanceIndex([{id:'a',name:'Ghida Sayes',active:true},{id:'b',name:'Other Client',active:true}], [{client_id:'a',session_fee_cents:2500}]);
 const match=findPrivateBalance(i,'Ghida Sayess');
 assert.equal(match.fuzzy,true);assert.equal(match.balance,-2500);assert.equal(match.verified,false);
 assert.match(privateBalanceHTML(match,{canOpen:true,canSettle:true}),/Possible private client spelling match/);
 assert.match(privateBalanceHTML(match,{canOpen:true,canSettle:true}),/Open private account/);
 assert.doesNotMatch(privateBalanceHTML(match,{canOpen:true,canSettle:true}),/Settle in Private Sessions/);
 assert.equal(findPrivateBalance(i,'Ghida Sayess','b').balance,0);
 assert.equal(findPrivateBalance(i,'Ghida'),null);
 const ambiguous=buildPrivateBalanceIndex([{id:'a',name:'Ghida Sayes',active:true},{id:'b',name:'Ghida Sayess',active:true}],[{client_id:'a',session_fee_cents:1000}]);
 assert.equal(findPrivateBalance(ambiguous,'Ghida Saye').ambiguous,true);
 assert.equal(findPrivateBalance(ambiguous,'Ghida Sayess').balance,0);
});
