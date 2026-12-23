// Starts the staging copy: the unchanged app, answered by a fake club that
// lives in this browser. Loaded instead of bootstrap.js (see build.mjs).
import {SUPABASE_URL} from '../config.js';
import {RELEASE} from './release.js';
import {ACCOUNTS} from './accounts.js';

const AUTH_KEY='padelon_auth_v1';
const worker=new Worker(new URL(`./worker.js?v=${RELEASE}`,import.meta.url),{type:'module'});
const waiting=new Map(),listeners=new Set();
let lastId=0;
const ask=message=>new Promise(resolve=>{const id=++lastId;waiting.set(id,resolve);worker.postMessage({id,...message});});
const splash=text=>{const line=document.querySelector('.startup-message');if(line)line.textContent=text;};

const started=new Promise((resolve,reject)=>{
 worker.onerror=event=>reject(Error(event.message||'The sample club could not start.'));
 worker.onmessage=({data})=>{
  if(data.progress)splash(data.progress);
  else if(data.ready)resolve();
  else if(data.failed)reject(Error(data.failed));
  else if(data.signals)for(const signal of data.signals)for(const listener of listeners)listener({new:signal});
  else{waiting.get(data.id)?.(data.result);waiting.delete(data.id);}
 };
});

// Requests the app addresses to its server are answered by the fake club.
// config.js holds an address that does not exist, so nothing can leave.
const realFetch=globalThis.fetch.bind(globalThis);
globalThis.fetch=async(input,options={})=>{
 const url=typeof input==='string'?input:input.url;
 if(!url.startsWith(SUPABASE_URL))return realFetch(input,options);
 const body=typeof options.body==='string'?JSON.parse(options.body):undefined;
 const result=await ask({request:{method:options.method||'GET',path:url.slice(SUPABASE_URL.length),headers:{...options.headers},body}});
 return new Response(result.status===204?null:result.body,{status:result.status,headers:{'Content-Type':'application/json'}});
};

// Live updates, without a connection: the worker reports each change.
globalThis.supabase={createClient:()=>({
 realtime:{setAuth:async()=>{},disconnect:async()=>{}},
 channel(){
  const channel={
   on(_event,_filter,listener){channel.listener=listener;return channel;},
   subscribe(callback){listeners.add(channel.listener);queueMicrotask(()=>callback('SUBSCRIBED'));return channel;}
  };
  return channel;
 },
 async removeChannel(channel){listeners.delete(channel.listener);}
})};

function addSignInButtons(){
 const form=document.getElementById('login-form');
 if(!form||document.querySelector('.staging-sign-in'))return;
 const box=document.createElement('div');
 box.className='staging-sign-in';
 box.innerHTML='<p>This is a test copy with invented data. Enter as:</p>'+
  ACCOUNTS.map((a,i)=>`<button type="button" class="btn btn-light" data-account="${i}">${a.label}</button>`).join('');
 box.onclick=event=>{
  const account=ACCOUNTS[event.target.closest('[data-account]')?.dataset.account];
  if(!account)return;
  form.elements.email.value=account.email;
  form.elements.password.value=account.password;
  form.requestSubmit();
 };
 form.before(box);
}
function addNotice(){
 const bar=document.createElement('aside');
 bar.className='staging-bar';
 bar.innerHTML='<span><b>Test copy.</b> Invented data, kept on this device.</span><button type="button">Start over</button>';
 const button=bar.querySelector('button');
 button.onclick=async()=>{
  // A second tap confirms, so a stray one does not erase someone's test.
  if(!button.dataset.sure){
   button.dataset.sure='1';button.textContent='Erase my changes?';
   setTimeout(()=>{delete button.dataset.sure;if(!button.disabled)button.textContent='Start over';},4000);
   return;
  }
  button.disabled=true;button.textContent='Starting over…';
  await ask({reset:true});
  localStorage.removeItem(AUTH_KEY);
  location.reload();
 };
 document.body.prepend(bar);
}

try{
 await started;
 addNotice();
 new MutationObserver(addSignInButtons).observe(document.getElementById('app'),{childList:true,subtree:true});
 await import(`../bootstrap.js?v=${RELEASE}`);
}catch(error){
 console.error('Staging copy:',error);
 splash('The test copy could not start on this browser. Reload the page, or try another browser.');
}
