import test from 'node:test';
import assert from 'node:assert/strict';
import {overlayEntryFlags} from '../lib/overlay-motion.js';
test('a newly opened modal animates',()=>{
 const nextModal={type:'private-client'};
 assert.deepEqual(overlayEntryFlags({nextModal}),{modal:true,search:false});
});
test('redrawing the same modal does not replay motion',()=>{
 const modal={type:'private-client'};
 assert.deepEqual(overlayEntryFlags({previousModal:modal,nextModal:modal,hadModal:true}),{modal:false,search:false});
});
test('replacement dialogs and reopened dialogs animate',()=>{
 const modal={type:'private-client'};
 assert.equal(overlayEntryFlags({previousModal:modal,nextModal:{type:'debt-person'},hadModal:true}).modal,true);
 assert.equal(overlayEntryFlags({previousModal:modal,nextModal:modal,hadModal:false}).modal,true);
});
test('search animates only on entry',()=>{
 assert.equal(overlayEntryFlags({searchOpen:true}).search,true);
 assert.equal(overlayEntryFlags({searchOpen:true,hadSearch:true}).search,false);
});
test('reduced motion and automatic refresh suppress all overlay entrances',()=>{
 for(const options of [{motionAllowed:false},{autoRefresh:true}]){
  assert.deepEqual(overlayEntryFlags({nextModal:{},searchOpen:true,...options}),{modal:false,search:false});
 }
});
test('closing an overlay does not start a new entrance',()=>{
 assert.deepEqual(overlayEntryFlags({previousModal:{},hadModal:true,hadSearch:true}),{modal:false,search:false});
});
