// Load independent page assets only when the approved workspace is entered.
// Link placeholders are inserted by bootstrap in the original cascade order.
export const DEFERRED_STYLES=Object.freeze({
 tournament:['./styles/tournament.css','./styles/tournament-workspace.css','./styles/tournament-advanced.css'],
 'cafeteria-payments':['./styles/cafeteria-payments.css'],
 consignment:['./styles/consignment.css'],
 'cafeteria-finances':['./styles/cafeteria-shifts.css']
});
export function isDeferredStyle(path){return Object.values(DEFERRED_STYLES).some(paths=>paths.includes(path));}
const pendingStyles=new WeakMap();
function loadStyle(link,version){
 if(link.dataset.poLoaded==='true')return Promise.resolve();
 if(pendingStyles.has(link))return pendingStyles.get(link);
 const task=new Promise((resolve,reject)=>{
  const cleanup=()=>{link.removeEventListener('load',loaded);link.removeEventListener('error',failed);};
  const loaded=()=>{cleanup();link.dataset.poLoaded='true';resolve();};
  const failed=()=>{cleanup();link.removeAttribute('href');reject(Error('Workspace stylesheet unavailable'));};
  link.addEventListener('load',loaded);link.addEventListener('error',failed);
  link.href=link.dataset.poLazyStyle+'?v='+version;
 }).finally(()=>pendingStyles.delete(link));
 pendingStyles.set(link,task);return task;
}
export function loadWorkspaceStyles(tab,version,doc=globalThis.document){
 const paths=DEFERRED_STYLES[tab]||[];
 if(!doc||!paths.length)return Promise.resolve();
 const links=[...doc.querySelectorAll('link[data-po-lazy-style]')];
 return Promise.all(paths.map(path=>{
  const link=links.find(node=>node.dataset.poLazyStyle===path);
  // Direct module/test imports may not have passed through bootstrap.
  return link?loadStyle(link,version):Promise.resolve();
 }));
}
// The page-specific constructor is deferred; reset and inactive events must not
// import a bundle or issue a request. A delayed import cannot load after logout.
export function createDeferredWorkspace({create,identity,active,rerender,placeholder}){
 let instance=null,initializing=null,generation=0,error='';
 async function ensure(){
  if(instance)return instance;
  if(!initializing){
   const task=Promise.resolve().then(create).then(value=>{instance=value;return value;})
    .finally(()=>{if(initializing===task)initializing=null;});
   initializing=task;
  }
  return initializing;
 }
 const api={
  page(...args){return error?placeholder(error):instance?instance.page(...args):placeholder(error);},
  reset(){generation++;error='';instance?.reset?.();},
  async load(...args){
   const owner=identity(),ticket=generation;
   if(!owner||!active())return;
   try{
    const value=await ensure();
    if(ticket!==generation||identity()!==owner||!active())return;
    error='';const result=await value.load(...args);
    if(ticket===generation&&identity()===owner&&active())rerender();
    return result;
   }catch(err){
    if(ticket===generation&&identity()===owner&&active()){
     error='Unable to load this workspace. Use Refresh to retry.';
     rerender();
    }
   }
  }
 };
 return new Proxy(api,{get(target,key){
  if(key in target)return target[key];
  if(key==='then')return undefined;
  // A page cannot expose actions before its module and styles are ready.
  if(typeof key==='string')return (...args)=>instance?.[key]?.(...args)??false;
 }});
}
