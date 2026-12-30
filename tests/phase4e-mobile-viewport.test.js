import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {keyboardViewport,isKeyboardField,inputScrollDelta,installMobileFormViewport} from '../lib/mobile-form-viewport.js';
const baseline={mobile:true,editing:true,layoutHeight:844,height:490,offsetTop:22,scale:1};
test('Keyboard sizing detects a substantial mobile viewport loss without treating browser chrome or zoom as a keyboard',()=>{
 assert.deepEqual(keyboardViewport(baseline),{height:490,top:22});
 for(const override of [{mobile:false},{editing:false},{height:790},{scale:1.25},{height:0},{offsetTop:NaN}])assert.equal(keyboardViewport({...baseline,...override}),null);
 assert.deepEqual(keyboardViewport({...baseline,offsetTop:-10,height:400.6}),{height:401,top:0});
});
test('Text, numeric and textarea controls qualify; read-only and nontyping controls do not',()=>{
 for(const type of ['text','search','number','tel','email','url','password'])assert.equal(isKeyboardField({tagName:'INPUT',type}),true);
 for(const type of ['date','checkbox','radio','button','hidden'])assert.equal(isKeyboardField({tagName:'INPUT',type}),false);
 assert.equal(isKeyboardField({tagName:'TEXTAREA'}),true);
 assert.equal(isKeyboardField({tagName:'TEXTAREA',readOnly:true}),false);
 assert.equal(isKeyboardField({tagName:'INPUT',type:'number',disabled:true}),false);
 assert.equal(isKeyboardField({tagName:'INPUT',type:'text',getAttribute:()=> 'none'}),false);
});
test('Scroll only enough to expose obscured input, with a margin and tall-field guard',()=>{
 const visible={top:100,bottom:400};
 assert.equal(inputScrollDelta({top:140,bottom:180},visible),0);
 assert.equal(inputScrollDelta({top:370,bottom:420},visible),32);
 assert.equal(inputScrollDelta({top:90,bottom:130},visible),-22);
 assert.equal(inputScrollDelta({top:120,bottom:450},visible),8);
 assert.equal(inputScrollDelta({top:90,bottom:130},{top:100,bottom:110}),0);
});
function eventTarget(properties={}){
 const events=new Map();
 return {...properties,addEventListener(type,fn){events.set(type,fn)},removeEventListener(type){events.delete(type)},fire(type){events.get(type)?.()},get count(){return events.size}};
}
test('Viewport tracking is frame-coalesced, scrolls the dialog not the page, resets on blur and disposes',()=>{
 const frame=new Map(),values=new Map();
 let frameId=0;
 const scroller={scrollTop:10,getBoundingClientRect:()=>({top:80,bottom:510}),querySelector:()=>({getBoundingClientRect:()=>({top:450})})};
 const field={tagName:'INPUT',type:'number',closest:()=>scroller,getBoundingClientRect:()=>({top:420,bottom:460})};
 const root={clientHeight:844,dataset:{},style:{setProperty:(k,v)=>values.set(k,v),removeProperty:k=>values.delete(k)}};
 const doc=eventTarget({documentElement:root,activeElement:field});
 const viewport=eventTarget({height:490,offsetTop:22,scale:1});
 const media=eventTarget({matches:true});
 const win=eventTarget({visualViewport:viewport,innerHeight:844,matchMedia:()=>media,requestAnimationFrame:fn=>{frame.set(++frameId,fn);return frameId;},cancelAnimationFrame:id=>frame.delete(id)});
 const flush=()=>{for(const [id,fn] of [...frame]){frame.delete(id);fn();}};
 const instance=installMobileFormViewport(win,doc);
 viewport.fire('resize');viewport.fire('scroll');assert.equal(frame.size,1);
 flush();
 assert.equal(root.dataset.poKeyboard,'open');assert.equal(values.get('--po-keyboard-height'),'490px');assert.equal(scroller.scrollTop,32);
 viewport.fire('scroll');flush();assert.equal(scroller.scrollTop,32);
 doc.activeElement={tagName:'BUTTON'};doc.fire('focusout');flush();assert.equal(root.dataset.poKeyboard,undefined);assert.equal(values.size,0);
 instance.dispose();assert.equal(viewport.count,0);assert.equal(doc.count,0);assert.equal(win.count,0);assert.equal(media.count,0);
});
test('CSS and integration are mobile scoped with keyboard-only fixed controls and only the final court save bar sticky',()=>{
 const css=readFileSync(new URL('../styles/v3-native-workspace.css',import.meta.url),'utf8');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const court=readFileSync(new URL('../lib/court-scheduler-ui.js',import.meta.url),'utf8');
 assert.match(css,/@media screen and \(max-width:830px\)\{[\s\S]*\.cafe-scheduler-form>\.cafe-scheduler-save-actions\{[\s\S]*position:sticky/);
 assert.match(css,/\[data-po-keyboard="open"\][\s\S]*--po-keyboard-height/);
 assert.match(app,/installMobileFormViewport\(window,document\)/);
 assert.match(court,/class="cafe-scheduler-actions cafe-scheduler-save-actions"/);
 assert.match(court,/class="cafe-payment-presets" role="group" aria-label="Payment allocation shortcuts"/);
 // Sharing the save bar's class made these buttons float over the text below them.
 assert.equal(court.match(/class="cafe-scheduler-actions/g).length,1);
});
