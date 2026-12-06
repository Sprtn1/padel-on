// Presentation-only dashboard motion. Amounts remain exact at every frame.
export function metricKind(value){
 const text=String(value??'').trim();
 if(/^\$-?\d{1,3}(?:,\d{3})*(?:\.\d{2})?$|^\$-?\d+(?:\.\d{2})?$/.test(text))return 'money';
 if(/^\d+(?:,\d{3})*$/.test(text))return 'count';
 return null;
}
export function benefitUsage(used,remaining){
 if(!Number.isSafeInteger(used)||!Number.isSafeInteger(remaining)||used<0||remaining<0)return null;
 const total=used+remaining;
 return total&&Number.isSafeInteger(total)?Math.round(100*used/total):null;
}
export function createDashboardMotion({observer=globalThis.IntersectionObserver,play}={}){
 let seen=new Set(),watch=null;
 function disconnect(){watch?.disconnect();watch=null;}
 function reset(){disconnect();seen=new Set();}
 function observe(root,{enabled=true}={}){
  disconnect();
  if(!root||!enabled)return;
  const candidates=new Map();
  for(const card of root.querySelectorAll('.summary-card')){
   const metric=card.querySelector('.metric'),label=card.querySelector('.label')?.textContent.trim();
   if(metric&&label&&metricKind(metric.textContent))candidates.set(metric,'summary:'+label);
  }
  for(const card of root.querySelectorAll('.club-cash-overview .club-insight-metrics article')){
   const metric=card.querySelector('strong'),label=card.querySelector('small')?.textContent.trim();
   if(metric&&label&&metricKind(metric.textContent))candidates.set(metric,'cash:'+label);
  }
  const progress=root.querySelector('.po-benefit-fill');
  if(progress)candidates.set(progress,'weekly-progress');
  const reveal=node=>{
   const key=candidates.get(node);
   if(!key||seen.has(key)||!node.isConnected)return;
   seen.add(key);
   if(key==='weekly-progress')play?.(node,[{scale:'0 1'},{scale:'1 1'}],480);
   else play?.(node,[{opacity:.72,translate:'0 5px'},{opacity:1,translate:'none'}],320);
  };
  if(typeof observer!=='function'){
   for(const node of candidates.keys())reveal(node);
   return;
  }
  const current=new observer(entries=>{
   if(watch!==current)return;
   for(const entry of entries)if(entry.isIntersecting){reveal(entry.target);current.unobserve(entry.target);}
  },{threshold:.25});
  watch=current;
  for(const [node,key] of candidates)if(!seen.has(key))current.observe(node);
 }
 return {observe,reset,disconnect};
}
