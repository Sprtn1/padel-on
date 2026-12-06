// Navigation continuity uses only existing DOM geometry; never requests data.
const RAILS=['.sidebar .menu','.mobile-drawer-links'];
const ACTIVE='.nav-item.active';
function geometry(rail){
 const active=rail.querySelector(ACTIVE);
 if(!active||!rail.getClientRects().length)return null;
 const r=rail.getBoundingClientRect(),a=active.getBoundingClientRect();
 if(!r.width||!r.height||!a.height||a.bottom<=r.top||a.top>=r.bottom)return null;
 return {center:a.top+a.height/2-r.top,left:a.left-r.left,width:a.width};
}
export function markerOffset(previous,next){
 if(!previous||!next||Math.abs(previous.left-next.left)>4||Math.abs(previous.width-next.width)>8)return null;
 const delta=previous.center-next.center;
 return Number.isFinite(delta)&&Math.abs(delta)>=4&&Math.abs(delta)<=420?delta:null;
}
export function captureNavigation(root){
 return RAILS.map(selector=>{
  const rail=root.querySelector(selector);
  return rail?{selector,top:rail.scrollTop,left:rail.scrollLeft,active:geometry(rail)}:null;
 }).filter(Boolean);
}
export function restoreNavigation(root,snapshot,{animate=false}={}){
 for(const item of snapshot){
  const rail=root.querySelector(item.selector);
  if(!rail)continue;
  rail.scrollTop=item.top;
  rail.scrollLeft=item.left;
  // Hidden drawer and background refreshes get scroll restoration only.
  if(!animate||item.selector!==RAILS[0])continue;
  const offset=markerOffset(item.active,geometry(rail));
  if(offset===null)continue;
  const active=rail.querySelector(ACTIVE);
  if(!active)continue;
  active.style.setProperty('--po-nav-travel',offset+'px');
  active.classList.add('po-fluid-nav-travel');
 }
}
