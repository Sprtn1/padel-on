// Explicit form interactions only; no request, storage, or mutation side effects.
export function createFormMotionState(){
 let owner=null,dirty=false;
 return {
  begin(next){if(owner!==next){owner=next;dirty=false}},
  mark(next){if(next&&next===owner)dirty=true},
  needsDiscard(next){return Boolean(next&&next===owner&&dirty)},
  reset(){owner=null;dirty=false}
 };
}
export function disclosureFrames(open,allowed){return open&&allowed?[{opacity:.65,transform:'translateY(-5px)'},{opacity:1,transform:'none'}]:null;}
export function shouldDismiss({working=false,dirty=false,confirmDiscard=()=>false}={}){return !working&&(!dirty||confirmDiscard());}
