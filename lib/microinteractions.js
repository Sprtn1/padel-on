// V3.6: animate changed visual state, never fabricate an intermediate ledger value.
export const MICRO=Object.freeze({value:200,chart:320,pill:220,account:280,status:200});
const groups=[
 ['.po-workspace-tabs','button[aria-pressed="true"]'],
 ['.po-account-view-switch','button[aria-pressed="true"]'],
 ['.po-order-view-switch','button[aria-pressed="true"]'],
 ['.po-schedule-view-switch','button[aria-pressed="true"]'],
 ['.cafe-view-toggle','button[aria-pressed="true"]'],
 ['.matchmaker-tabs','button[aria-pressed="true"]'],
 ['.tm-workspace-tabs','button[aria-selected="true"]'],
 ['.order-filters','button.active']
];
const numberText=/^(?:[-−]?\$?[-−]?\d[\d,]*(?:\.\d+)?%?|\d+\s*\/\s*\d+)$/;
const text=node=>node?.textContent?.trim()||'';
export function changedValue(before,after){return before!==undefined&&before!==after&&numberText.test(before)&&numberText.test(after);}
export function chartFrames(before,after){
 if(!Number.isFinite(before)||!Number.isFinite(after)||before===after||after<=0)return null;
 const ratio=before/after;
 // Avoid drawing far outside the chart when a tiny value replaces a large one.
 return [{scale:'1 '+Math.min(4,Math.max(0,ratio)),opacity:before===0?.35:1},{scale:'1 1',opacity:1}];
}
export function selectionFrames(before,after){
 if(!before||!after||!after.width||!after.height)return null;
 const x=before.left-after.left,y=before.top-after.top,w=before.width/after.width,h=before.height/after.height;
 if(Math.abs(x)<.5&&Math.abs(y)<.5&&Math.abs(w-1)<.01&&Math.abs(h-1)<.01)return null;
 return [{transform:'translate('+x+'px,'+y+'px) scale('+w+','+h+')'},{transform:'none'}];
}
function visible(node){return Boolean(node?.isConnected&&node.getClientRects().length);}
function inViewport(node){if(!visible(node))return false;const r=node.getBoundingClientRect(),view=node.ownerDocument?.defaultView;return !view||(r.bottom>=0&&r.top<=view.innerHeight&&r.right>=0&&r.left<=view.innerWidth);}
function keyOf(node){return [node.dataset.action,node.dataset.view,node.dataset.id,node.dataset.section,node.dataset.filter,node.textContent.trim()].join('|');}
function groupList(root){
 const out=[];
 for(const [selector,activeSelector] of groups){
  [...root.querySelectorAll(selector)].forEach((group,index)=>{
   const active=group.querySelector(activeSelector);
   if(visible(group)&&visible(active))out.push({key:selector+':'+index,group,active});
  });
 }
 return out;
}
function metrics(root){
 const out=new Map(),seen=new Map();
 function add(key,node){if(!node)return;const index=seen.get(key)||0;seen.set(key,index+1);out.set(key+':'+index,{node,value:text(node)});}
 for(const card of root.querySelectorAll('.summary-card'))add('summary:'+text(card.querySelector('.label')),card.querySelector('.metric'));
 for(const card of root.querySelectorAll('.club-cash-overview .club-insight-metrics article,.cafe-summary>article'))add('cash:'+text(card.querySelector('small,span')),card.querySelector('strong'));
 add('recorded-income',root.querySelector('.po-v3-income strong'));
 add('occupancy',root.querySelector('.po-v3-ring strong'));
 add('benefit-percent',root.querySelector('.po-benefit-percent'));
 for(const item of root.querySelectorAll('[data-motion-day]'))add('activity:'+item.dataset.motionDay,item.querySelector('.po-chart-count'));
 return out;
}
function charts(root){
 const out=new Map();
 for(const item of root.querySelectorAll('[data-motion-day]')){
  const node=item.querySelector('.po-chart-bar');if(node)out.set('activity:'+item.dataset.motionDay,{node,value:parseFloat(node.style.height)});
 }
 for(const item of root.querySelectorAll('[data-motion-court]')){
  const node=item.querySelector('.po-v3-court-track i');if(node)out.set('court:'+item.dataset.motionCourt,{node,value:parseFloat(node.style.width),horizontal:true});
 }
 const progress=root.querySelector('.po-benefit-fill');if(progress)out.set('weekly-progress',{node:progress,value:parseFloat(progress.style.width),horizontal:true});
 return out;
}
export function captureMicroState(root){
 if(!root)return null;
 return {page:root.dataset.page,values:new Map([...metrics(root)].map(([key,item])=>[key,item.value])),
  charts:new Map([...charts(root)].map(([key,item])=>[key,item.value])),
  selections:new Map(groupList(root).map(({key,group,active})=>{
   const marker=group.querySelector(':scope > .po-v3-selection-marker');
   return [key,{selected:keyOf(active),rect:(marker||active).getBoundingClientRect()}];
  }))};
}
export function syncSelectionMarkers(root,before,{play,enabled=true}={}){
 if(!root)return;
 for(const {key,group,active} of groupList(root)){
  let marker=group.querySelector(':scope > .po-v3-selection-marker');
  if(!marker){marker=root.ownerDocument.createElement('span');marker.className='po-v3-selection-marker';marker.setAttribute('aria-hidden','true');group.prepend(marker);}
  group.classList.add('po-v3-selection-group');
  const old=before?.selections.get(key),box=group.getBoundingClientRect(),a=active.getBoundingClientRect();
  marker.style.left=(a.left-box.left+group.scrollLeft-group.clientLeft)+'px';
  marker.style.top=(a.top-box.top+group.scrollTop-group.clientTop)+'px';
  marker.style.width=a.width+'px';marker.style.height=a.height+'px';
  if(enabled&&old&&old.selected!==keyOf(active)&&inViewport(active)){
   const frames=selectionFrames(old.rect,marker.getBoundingClientRect());if(frames)play?.(marker,frames,MICRO.pill);
  }
 }
}
export function applyMicroChanges(root,before,{play,enabled=true,animateSelection=true}={}){
 if(!root)return;
 const same=before?.page===root.dataset.page;
 syncSelectionMarkers(root,same?before:null,{play,enabled:enabled&&animateSelection});
 if(!enabled||!same)return;
 for(const [key,{node,value}] of metrics(root)){
  if(changedValue(before.values.get(key),value)&&inViewport(node))play?.(node,[{opacity:.55,translate:'0 4px'},{opacity:1,translate:'0 0'}],MICRO.value);
 }
 for(const [key,{node,value,horizontal}] of charts(root)){
  const frames=chartFrames(before.charts.get(key),value);
  if(frames&&inViewport(node))play?.(node,horizontal?frames.map(f=>({...f,scale:f.scale.split(' ').reverse().join(' ')})):frames,MICRO.chart);
 }
}
export function statusChanged(before,after){return Boolean(before&&after&&before!==after);}
