// V3.3 motion coordinator. Rendering and business state remain synchronous.
export const MOTION=Object.freeze({page:340,title:240,marker:280,stagger:22,staggerCap:110,filter:200,overlay:350,press:120});
export const MOTION_EASE='cubic-bezier(.22,1,.36,1)';
export function staggerDelay(index){return Math.min(Math.max(0,index)*MOTION.stagger,MOTION.staggerCap);}
export function routeMotionAllowed({changed,refresh,reduced,initial=false}){return Boolean(changed&&!refresh&&!reduced&&!initial);}
export function entryFrames({stationary=false,title=false}={}){
 if(stationary)return [{opacity:.78},{opacity:1}];
 if(title)return [{opacity:.68,transform:'translateY(7px)',filter:'blur(2px)'},{opacity:1,transform:'translateY(0)',filter:'blur(0)'}];
 return [{opacity:.72,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}];
}
export function createMotionEngine({reduced=()=>false}={}){
 const running=new Map();
 let route=null,epoch=0;
 function cancel(node){const entry=running.get(node);if(!entry)return;running.delete(node);entry.animation.cancel();}
 function cancelAll(){for(const node of [...running.keys()])cancel(node);}
 function sweep(){for(const node of [...running.keys()])if(node.isConnected===false)cancel(node);}
 function beginRoute(next){if(next===route)return false;cancelAll();route=next;epoch++;return true;}
 function play(node,frames,duration=MOTION.page,delay=0){
  if(!node||node.isConnected===false||typeof node.animate!=='function'||reduced())return;
  cancel(node);
  let animation;
  try{animation=node.animate(frames,{duration,delay,easing:MOTION_EASE,fill:'backwards'});}catch{return;}
  const entry={animation,epoch};running.set(node,entry);
  const clean=()=>{if(running.get(node)===entry)running.delete(node);};
  Promise.resolve(animation.finished).then(clean,clean);
  return animation;
 }
 function cancelWithin(root){if(!root)return;for(const node of [...running.keys()])if(root===node||root.contains(node))cancel(node);}
 function reset(){cancelAll();route=null;epoch++;}
 return {play,cancel,cancelAll,cancelWithin,beginRoute,sweep,reset,activeCount:()=>running.size};
}
// A single DOM marker stays in the rail. CSS interpolates from its current
// visual position, so a new target never restarts from the previous route.
export function updateRailMarker(root){
 const rail=root.querySelector('.sidebar .menu'),marker=rail?.querySelector('.po-v3-rail-marker'),active=rail?.querySelector('.nav-item.active');
 if(!rail||!marker||!active){if(marker)marker.removeAttribute('data-ready');return false;}
 const r=rail.getBoundingClientRect(),a=active.getBoundingClientRect();
 if(!r.width||!r.height||!a.height||!a.width){marker.removeAttribute('data-ready');return false;}
 const y=a.top-r.top+rail.scrollTop-rail.clientTop;
 const x=a.left-r.left+rail.scrollLeft-rail.clientLeft;
 marker.style.setProperty('--po-marker-y',Math.round(y+6)+'px');
 marker.style.setProperty('--po-marker-x',Math.round(x+2)+'px');
 marker.style.setProperty('--po-marker-h',Math.max(10,Math.round(a.height-12))+'px');
 marker.setAttribute('data-ready','true');return true;
}
