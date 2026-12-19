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
  // A page cannot expose actions before its module is ready.
  if(typeof key==='string')return (...args)=>instance?.[key]?.(...args)??false;
 }});
}
