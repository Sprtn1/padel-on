// UI-only keyboard handling. No database calls, refresh or form remount.
export function keyboardViewport({mobile,editing,layoutHeight,height,offsetTop=0,scale=1}){
 if(!mobile||!editing||![layoutHeight,height,offsetTop,scale].every(Number.isFinite)||layoutHeight<=0||height<=0||Math.abs(scale-1)>.02)return null;
 // Ignore browser chrome, small resizes and pinch zoom. The keyboard must
 // consume a meaningful part of a mobile layout viewport.
 if(layoutHeight-height<Math.max(120,layoutHeight*.18))return null;
 return {height:Math.round(height),top:Math.round(Math.max(0,offsetTop))};
}
export function isKeyboardField(field){
 if(!field||field.disabled||field.readOnly||field.getAttribute?.('inputmode')==='none')return false;
 if(field.isContentEditable||field.tagName==='TEXTAREA')return true;
 return field.tagName==='INPUT'&&['text','search','number','tel','email','url','password'].includes(field.type||'text');
}
export function inputScrollDelta(field,visible,{margin=12}={}){
 const top=visible.top+margin,bottom=visible.bottom-margin;
 if(bottom<=top)return 0;
 if(field.bottom-field.top>bottom-top)return Math.round(field.top-top);
 if(field.bottom>bottom)return Math.ceil(field.bottom-bottom);
 if(field.top<top)return Math.floor(field.top-top);
 return 0;
}
const scrollSelector='.modal-body,.cafe-scheduler-dialog,.ck-detail-body,.global-search-results';
export function installMobileFormViewport(win=globalThis.window,doc=globalThis.document){
 if(!win||!doc||!win.visualViewport||!win.requestAnimationFrame)return {refresh(){},dispose(){}};
 const viewport=win.visualViewport,root=doc.documentElement,media=win.matchMedia('(max-width: 830px)');
 let pending=null,last=null,disposed=false,lastField=null;
 function refresh(){
  if(disposed||pending!==null)return;
  pending=win.requestAnimationFrame(()=>{
   pending=null;
   const field=doc.activeElement;
   const next=keyboardViewport({mobile:media.matches,editing:isKeyboardField(field),layoutHeight:Math.max(root.clientHeight||0,win.innerHeight||0),height:viewport.height,offsetTop:viewport.offsetTop,scale:viewport.scale});
   const changed=next?.height!==last?.height||next?.top!==last?.top;
   const fieldChanged=field!==lastField;
   if(next&&changed){
    root.style.setProperty('--po-keyboard-height',next.height+'px');
    root.style.setProperty('--po-keyboard-top',next.top+'px');
    root.dataset.poKeyboard='open';
   }else if(!next&&last){
    root.style.removeProperty('--po-keyboard-height');root.style.removeProperty('--po-keyboard-top');delete root.dataset.poKeyboard;
   }
   last=next;lastField=field;
   // Move only the enclosing dialog scroller, never the page or timetable.
   // Avoid fighting an intentional manual scroll when viewport and focus are unchanged.
   if(!next||(!changed&&!fieldChanged))return;
   const scroller=field.closest?.(scrollSelector);
   if(!scroller||!field.getBoundingClientRect||!scroller.getBoundingClientRect)return;
   const bounds=scroller.getBoundingClientRect();
   const actions=scroller.querySelector?.('.modal-actions,.cafe-scheduler-save-actions');
   const footer=actions?.getBoundingClientRect();
   const top=Math.max(bounds.top,next.top),bottom=Math.min(bounds.bottom,next.top+next.height,footer&&footer.top>top&&footer.top<bounds.bottom?footer.top:Infinity);
   const delta=inputScrollDelta(field.getBoundingClientRect(),{top,bottom});
   if(delta)scroller.scrollTop+=delta;
  });
 }
 const sources=[[viewport,'resize'],[viewport,'scroll'],[win,'resize'],[doc,'focusin'],[doc,'focusout'],[media,'change']];
 for(const [target,type] of sources)target.addEventListener?.(type,refresh,{passive:true});
 refresh();
 return {refresh,dispose(){disposed=true;if(pending!==null)win.cancelAnimationFrame?.(pending);pending=null;for(const [target,type] of sources)target.removeEventListener?.(type,refresh);root.style.removeProperty('--po-keyboard-height');root.style.removeProperty('--po-keyboard-top');delete root.dataset.poKeyboard;}};
}
