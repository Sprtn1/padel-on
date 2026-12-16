import test from 'node:test';
import assert from 'node:assert/strict';
import {privateClientIsActive,privateClientDirectoryVisible} from '../lib/private-client-selection.js';

const client={id:'1',name:'Example Client',client_code:'123',contact:'555',active:true};
test('zero balance is inactive but does not change booking eligibility',()=>{
 assert.equal(privateClientIsActive(client,0),false);
 assert.equal(privateClientDirectoryVisible(client,0),false);
 assert.equal(client.active,true);
 for(const balance of [100,-100]){
  assert.equal(privateClientIsActive(client,balance),true);
  assert.equal(privateClientDirectoryVisible(client,balance),true);
 }
});
test('settled clients appear after a session today or when searched or included',()=>{
 assert.equal(privateClientDirectoryVisible(client,0,{hasSessionToday:true}),true);
 assert.equal(privateClientIsActive(client,0),false);
 assert.equal(privateClientDirectoryVisible(client,0,{search:'example'}),true);
 assert.equal(privateClientDirectoryVisible(client,0,{search:'123'}),true);
 assert.equal(privateClientDirectoryVisible(client,0,{search:' 555 '}),true);
 assert.equal(privateClientDirectoryVisible(client,0,{includeInactive:true}),true);
 assert.equal(privateClientDirectoryVisible(client,0,{search:'other',hasSessionToday:true}),false);
 assert.equal(privateClientDirectoryVisible(client,0,{includeInactive:true,filter:'owing'}),false);
 assert.equal(privateClientDirectoryVisible(client,0,{hasSessionToday:true,filter:'credit'}),false);
});
test('removed and manually disabled clients retain existing safeguards',()=>{
 assert.equal(privateClientDirectoryVisible({...client,deleted_at:'2026-12-16'},100,{includeInactive:true,hasSessionToday:true}),false);
 assert.equal(privateClientIsActive({...client,active:false},100),false);
 assert.equal(privateClientDirectoryVisible({...client,active:false},100),false);
 assert.equal(privateClientDirectoryVisible({...client,active:false},100,{includeInactive:true}),true);
});
