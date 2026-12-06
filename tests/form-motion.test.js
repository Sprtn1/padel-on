import test from 'node:test';
import assert from 'node:assert/strict';
import {createFormMotionState,disclosureFrames,shouldDismiss} from '../lib/form-motion.js';
test('draft survives redraw of the same modal, not a new modal',()=>{
 const s=createFormMotionState(),a={},b={};s.begin(a);s.mark(a);s.begin(a);assert.equal(s.needsDiscard(a),true);s.begin(b);assert.equal(s.needsDiscard(b),false);s.mark(a);assert.equal(s.needsDiscard(b),false);s.mark(b);s.reset();assert.equal(s.needsDiscard(b),false);
});
test('discard confirmation is explicit; saving prevents dismiss',()=>{
 let asks=0;const deny=()=>{asks++;return false};
 assert.equal(shouldDismiss({dirty:false,confirmDiscard:deny}),true);
 assert.equal(shouldDismiss({working:true,dirty:true,confirmDiscard:deny}),false);
 assert.equal(asks,0);assert.equal(shouldDismiss({dirty:true,confirmDiscard:deny}),false);assert.equal(asks,1);
 assert.equal(shouldDismiss({dirty:true,confirmDiscard:()=>true}),true);
});
test('opening disclosure animates only when motion is permitted',()=>{
 assert.equal(disclosureFrames(false,true),null);assert.equal(disclosureFrames(true,false),null);
 assert.equal(disclosureFrames(true,true).length,2);
});
