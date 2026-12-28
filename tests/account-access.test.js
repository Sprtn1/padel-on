import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recoveryCode,newPassword,twoStepCode,roleActions,canSuspend,createAccountAccess,myAccountHTML,roleControlsHTML} from '../lib/account-access.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const owner={id:'o',role:'admin',is_owner:true,suspended:false},admin={id:'a',role:'admin',is_owner:false,suspended:false},staff={id:'s',role:'staff',is_owner:false,suspended:false};
const ui={esc:x=>String(x).replaceAll('<','&lt;'),btn:(l,a)=>'<b data-action="'+a+'">'+l+'</b>',field:(n,l)=>'<input name="'+n+'" aria-label="'+l+'">',tag:t=>'['+t+']'};
test('typed codes and passwords are checked before any request',()=>{
 assert.equal(recoveryCode(' abcde-FGHJK-mnpqr-23456 '),'ABCDEFGHJKMNPQR23456');
 for(const bad of ['','ABCDE','ABCDE-FGHJK-MNPQR-2345O'])assert.throws(()=>recoveryCode(bad),/20 letters/);
 assert.equal(newPassword('a'.repeat(12),'a'.repeat(12)).length,12);
 assert.throws(()=>newPassword('short','short'),/12 to 128/);assert.throws(()=>newPassword('a'.repeat(12),'b'.repeat(12)),/match/);
 assert.equal(twoStepCode('123 456'),'123456');assert.throws(()=>twoStepCode('12345'),/6-digit/);
});
test('only the Owner changes roles, and never their own',()=>{
 assert.deepEqual(roleActions(admin,owner),['make-staff','transfer']);assert.deepEqual(roleActions(staff,owner),['make-admin']);
 assert.deepEqual(roleActions(owner,owner),[]);assert.deepEqual(roleActions(staff,admin),[]);assert.deepEqual(roleActions({...admin,suspended:true},owner),[]);
 assert.equal(canSuspend(admin,owner),true);assert.equal(canSuspend(admin,{...admin,id:'b'}),false);assert.equal(canSuspend(staff,admin),true);assert.equal(canSuspend(owner,admin),false);
 assert.equal(roleControlsHTML(admin,{...admin,id:'b'},ui),'');assert.match(roleControlsHTML(admin,owner,ui),/transfer-owner-form/);
});
test('two-step set-up waits for a recovery code, and codes are escaped and shown once',async()=>{
 const html=(s,who=owner)=>myAccountHTML({status:null,error:'',enroll:null,code:'',...s},{...who,email:'x'},ui);
 assert.doesNotMatch(html({status:{two_step:false,recovery_created_at:null}}),/two-step-start/);
 assert.match(html({status:{two_step:false,recovery_created_at:null}}),/Nobody in the app can reset/);
 assert.match(html({status:{two_step:false,recovery_created_at:'2026-12-28T00:00:00Z'}}),/two-step-start/);
 let user='o';const calls=[];
 const api={getSession:()=>user?{user:{id:user}}:null,functionCall:async(n,d)=>{calls.push(d.action);return d.action==='my_account'?{two_step:false,recovery_created_at:null}:{code:'AAAAA-BBBBB'};}};
 const store=createAccountAccess({api,changed(){}});
 await store.load();await store.load();assert.deepEqual(calls,['my_account']);
 await store.createCode('p');assert.equal(store.snapshot().code,'AAAAA-BBBBB');store.hideCode();assert.equal(store.snapshot().code,'');
 await store.createCode('p');user='z';await store.load();assert.equal(store.snapshot().code,'');
});
test('a password-only session never reaches storage while two-step login is on',async()=>{
 const saved=new Map(),old={fetch:globalThis.fetch,localStorage:globalThis.localStorage};
 globalThis.localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
 const asked=[];
 globalThis.fetch=async(url)=>{asked.push(url.split('/auth/v1/')[1]);
  const body=url.includes('/token')?{access_token:'weak',expires_in:3600,user:{id:'o',factors:[{id:'f',factor_type:'totp',status:'verified'}]}}
   :url.endsWith('/challenge')?{id:'c'}:{access_token:'strong',refresh_token:'r',expires_in:3600,user:{id:'o'}};
  return new Response(JSON.stringify(body),{status:200});};
 try{
  const api=await import('../lib/api.js?two-step');
  assert.deepEqual(await api.login('e','p'),{twoStep:true});assert.equal(saved.size,0);assert.equal(api.getSession(),null);
  await api.finishTwoStepLogin('123456');assert.equal(api.getSession().access_token,'strong');
  assert.deepEqual(asked,['token?grant_type=password','factors/f/challenge','factors/f/verify']);
  await assert.rejects(api.finishTwoStepLogin('123456'),/sign in again/);
 }finally{globalThis.fetch=old.fetch;globalThis.localStorage=old.localStorage;}
});
test('the account services keep their guards',()=>{
 const edge=read('../supabase/functions/staff-user-management/index.ts'),recovery=read('../supabase/functions/account-recovery/index.ts');
 assert.match(edge,/twoStep&&loginLevel\(jwt\)!=="aal2"/);
 for(const action of ['role','transfer_ownership'])assert.match(edge,new RegExp('input\\.action==="'+action+'"\\)\\{\\n   if\\(!actor\\.is_owner\\)'));
 for(const action of ['my_account','own_password','recovery_code'])assert.ok(edge.indexOf('input.action==="'+action+'"')<edge.indexOf('if(actor.role!=="admin")'),action);
 assert.match(recovery,/\.delete\(\)\.eq\("staff_id",account\.id\)\.eq\("code_hash",hash\)/);
 assert.ok(recovery.indexOf('test(code)')<recovery.indexOf('.from('));
 assert.doesNotMatch(recovery,/console\.[a-z]+\([^\n]*(password|input|hash|email|[^.]code\))/);
});
