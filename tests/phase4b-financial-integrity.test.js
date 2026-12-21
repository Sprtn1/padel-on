import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFinancialAttemptRegistry,uncertainFinancialFailure,recentFinancialDuplicate,confirmFinancialDuplicate,projectedFinancialBalance} from '../lib/financial-integrity.js';
import {createCafeteriaFinances as createCafeteriaFinancesReal} from '../lib/cafeteria-finances.js';
import {mockWhishBalances} from './whish-balance-mock.js';
const createCafeteriaFinances=options=>createCafeteriaFinancesReal(mockWhishBalances(options));

const now=Date.parse('2026-12-19T10:00:00Z'),day='2026-12-19';
const example={id:'record',entry_date:day,entry_type:'payment',person_id:'person',amount_cents:700,payment_channel:'cash',created_at:new Date(now-60000).toISOString()};
const duplicateFields={entry_date:day,entry_type:'payment',person_id:'person',amount_cents:700,payment_channel:'cash'};

test('Duplicate check only flags recent, non-voided matching amount, type, account and channel',()=>{
 const rows=[{...example,id:'old',created_at:new Date(now-360001).toISOString()},{...example,id:'void',voided_at:day},{...example,id:'other-channel',payment_channel:'whish'},{...example,id:'other-account',person_id:'other'},example];
 assert.equal(recentFinancialDuplicate(rows,duplicateFields,{now})?.id,'record');
 assert.equal(recentFinancialDuplicate(rows,duplicateFields,{now,excludeId:'record'}),null);
 assert.equal(recentFinancialDuplicate(rows,{...duplicateFields,amount_cents:701},{now}),null);
 let warned='';assert.equal(confirmFinancialDuplicate(example,'Payment $7',m=>{warned=m;return false;}),false);assert.match(warned,/Possible duplicate/);
 assert.equal(confirmFinancialDuplicate(example,'Payment $7',()=>true),true);
 assert.equal(confirmFinancialDuplicate(null,'Payment $7',()=>{throw Error('unexpected prompt')}),true);
});
test('Debt and private balance previews keep credits and debts distinct and use integer cents',()=>{
 assert.equal(projectedFinancialBalance('debt-charge',700,{amount:300}),1000);
 assert.equal(projectedFinancialBalance('debt-payment',700,{amount:1000}),-300);
 assert.equal(projectedFinancialBalance('private-deposit',-700,{amount:1000}),300);
 assert.equal(projectedFinancialBalance('private-session',2000,{fee:3500,paid:500}),-1000);
 assert.throws(()=>projectedFinancialBalance('private-session',0,{fee:0.3}),/valid/);
});
test('Uncertain retries preserve reference, refuse changed details, and clear only after acknowledgement',()=>{
 let seq=0;const registry=createFinancialAttemptRegistry({makeId:()=>String(++seq)});
 const a=registry.begin('scope',{amount:300});registry.failure(a,{status:0});
 assert.equal(registry.begin('scope',{amount:300}),a);
 assert.throws(()=>registry.begin('scope',{amount:400}),/previous save was not confirmed/);
 registry.failure(a,{status:400});assert.equal(registry.current('scope'),a,'earlier uncertain result cannot be disproved by later rejection');
 registry.success(a);
 assert.notEqual(registry.begin('scope',{amount:300}).id,a.id);
});
test('A definite first rejection allows correction; logout reset invalidates old attempts',()=>{
 let seq=0;const reg=createFinancialAttemptRegistry({makeId:()=>String(++seq)});
 const old=reg.begin('scope',{amount:10});reg.failure(old,{status:400});
 const fresh=reg.begin('scope',{amount:20});assert.notEqual(fresh.id,old.id);
 reg.reset();const next=reg.begin('scope',{amount:20});reg.success(fresh);assert.equal(reg.current('scope'),next);
 assert.equal(uncertainFinancialFailure({status:503}),true);assert.equal(uncertainFinancialFailure({status:409}),true);assert.equal(uncertainFinancialFailure({status:403}),false);
});
function financeFixture(){
 let fail=null;const calls=[],reads=[],saved=[];
 const api={getSession:()=>({access_token:'fake',user:{id:'staff'}}),listAll:async(table)=>{reads.push(table);return table==='cafeteria_finance_entries'?saved:[];},rpc:async(name,args)=>{
  if(name==='cafeteria_pending_private_sessions'){reads.push(name);return [];}
  calls.push({name,args});if(fail)throw fail;return args.p_entry_id;
 }};
 const finance=createCafeteriaFinances({api,today:()=>day,addDays:()=>day,rerender(){},toast(){},heading(){return '';},icon(){return '';},amount:n=>String(n),isAdmin:()=>true});
 return {finance,calls,reads,saved,setFail:v=>fail=v};
}
function form(kind,values){
 const button={disabled:false,isConnected:true};
 return {dataset:kind==='whish'?{cafeSave:'whish',whishType:'deposit'}:{cafeSave:'entry',category:'other_income'},values,button,querySelector:()=>button,reset(){this.resetCalled=true;}};
}
async function withFormData(fn){const native=globalThis.FormData;globalThis.FormData=class{constructor(f){this.f=f;}entries(){return Object.entries(this.f.values);}};try{return await fn();}finally{globalThis.FormData=native;}}
test('Cashbook and Whish use the same UUID after unknown result even if form is remounted',async()=>withFormData(async()=>{
 for(const kind of ['entry','whish']){
  const f=financeFixture();await f.finance.load();const baseline=f.reads.length;
  f.setFail(Object.assign(Error('Network error'),{status:0}));
  const original=form(kind,{name:'Manual reference',amount:'10.00'});
  await assert.rejects(f.finance.submit(original),/Retry these same details/);assert.equal(f.calls.length,1);assert.equal(f.reads.length,baseline);
  const changed=form(kind,{name:'Manual reference',amount:'12.00'});
  await assert.rejects(f.finance.submit(changed),/previous save was not confirmed/);assert.equal(f.calls.length,1);
  f.setFail(null);const retry=form(kind,{name:'Manual reference',amount:'10.00'});await f.finance.submit(retry);
  assert.equal(f.calls[1].name,kind==='whish'?'whish_record_entry':'cafeteria_finance_record_entry');
  assert.equal(f.calls[0].args.p_entry_id,f.calls[1].args.p_entry_id);assert.equal(retry.resetCalled,true);
  await f.finance.submit(form(kind,{name:'Manual reference',amount:'10.00'}));
  assert.notEqual(f.calls[2].args.p_entry_id,f.calls[1].args.p_entry_id);
 }
}));
test('Declining a possible duplicate manual cashbook entry issues zero reads or writes',async()=>withFormData(async()=>{
 const f=financeFixture();f.saved.push({id:'old',category:'other_income',entry_date:day,name:'Manual reference',amount_cents:1000,quantity:1,unit_price_cents:0,created_at:new Date().toISOString()});
 await f.finance.load();const baseline=f.reads.length;const native=globalThis.confirm;
 try{globalThis.confirm=()=>false;await f.finance.submit(form('entry',{name:'Manual reference',amount:'10.00'}));assert.equal(f.calls.length,0);assert.equal(f.reads.length,baseline);}
 finally{if(native===undefined)delete globalThis.confirm;else globalThis.confirm=native;}
}));
test('Account retry helper preserves payload on unknown result and never changes the recorded reference',async()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8'),from=source.indexOf('async function recordAccountFinancialIntent'),to=source.indexOf('function mutationSuccessMessage',from);
 assert.ok(from>=0&&to>from);
 const module=await import('../lib/financial-integrity.js');let reject=true;const calls=[];
 const rpc=new Function('api','financialIntegrityModule',source.slice(from,to)+'return recordAccountFinancialIntent;')({rpc:async(name,payload)=>{calls.push({name,payload});if(reject)throw Object.assign(Error('Network error'),{status:0});return payload.p_entry_id;}},module);
 const modal={},payload={p_entry_id:'id',p_amount_cents:500};
 await assert.rejects(rpc(modal,'cafeteria_record_entry_with_channel',payload),/Retry the same details/);
 await assert.rejects(rpc(modal,'cafeteria_record_entry_with_channel',{...payload,p_amount_cents:600}),/previous save was not confirmed/);
 assert.equal(calls.length,1);reject=false;assert.equal(await rpc(modal,'cafeteria_record_entry_with_channel',payload),'id');assert.equal(modal.financialAttempt,undefined);
});
