// Shared Manifest V3 background: Chrome service worker / Firefox background script.
// No chat history access, automatic sending, stored messages, or broad tabs permission.
(() => {
 'use strict';
 const api = globalThis.browser || globalThis.chrome;
 const APP = 'https://padelon.publicvm.com';
 const WA = 'https://web.whatsapp.com';
 const KIND = 'padel-on-whatsapp-open-v1';
 const PING = 'padel-on-whatsapp-ping-v3';
 const PREPARE = 'padel-on-whatsapp-prepare-v3';
 const WA_HOST = WA + '/*';
 const isWhatsApp = value => {
  try { return new URL(value).origin === WA; } catch { return false; }
 };
 function destination(value) {
  if (typeof value !== 'string' || value.length > 16000) throw Error('Invalid WhatsApp destination.');
  const url = new URL(value);
  if (url.origin !== WA || url.username || url.password || url.hash) throw Error('Invalid WhatsApp destination.');
  if (url.pathname === '/' && !url.search) return WA + '/';
  const p = url.searchParams;
  if (url.pathname !== '/send' || [...p.keys()].length !== 2 ||
      p.getAll('phone').length !== 1 || p.getAll('text').length !== 1 ||
      !/^[1-9]\d{6,14}$/.test(p.get('phone') || '') ||
      !p.get('text')?.trim()) throw Error('Invalid WhatsApp reminder.');
  return WA + '/send?phone=' + p.get('phone') + '&text=' + encodeURIComponent(p.get('text'));
 }
 function authorized(sender) {
  try {
   return sender.id === api.runtime.id && sender.frameId === 0 &&
    new URL(sender.url).origin === APP && Number.isInteger(sender.tab?.id) &&
    !sender.tab.incognito;
  } catch { return false; }
 }
 async function hasSiteAccess(){
  // Do not request additional host access or open duplicates if access is withheld.
  try{return !api.permissions?.contains||await api.permissions.contains({origins:[WA_HOST]});}catch{return false;}
 }
 async function connectHelper(tabId){
  const ping=async()=>{
   try{
    const result=await api.tabs.sendMessage(tabId,{kind:PING},{frameId:0});
    return result?.status==='ready'&&result.version==='1.3';
   }catch{return false;}
  };
  if(await ping())return {ready:true,mode:'helper-ready'};
  if(!await hasSiteAccess())return {ready:false,reason:'site-access-denied'};
  // Content scripts are not necessarily present in tabs opened before installation
  // or after a service worker/extension reload. Attach to the existing document.
  try{
   const current=await api.tabs.get(tabId);
   if(!isWhatsApp(current.url)||(current.pendingUrl&&!isWhatsApp(current.pendingUrl)))return {ready:false,reason:'not-ready'};
   await api.scripting.executeScript({target:{tabId,frameIds:[0]},files:['whatsapp-page.js']});
  }catch{return {ready:false,reason:'helper-injection-failed'};}
  for(let attempt=0;attempt<3;attempt++){
   if(await ping())return {ready:true,mode:'helper-reconnected'};
   if(attempt<2)await new Promise(resolve=>setTimeout(resolve,150));
  }
  return {ready:false,reason:'helper-handshake-failed'};
 }
 async function openTab(url, source, probe=false) {
  if(!await hasSiteAccess())return {ok:false,reason:'site-access-denied'};
  // Only the WhatsApp host permission reveals matching URLs. Ignore any
  // unrelated tab metadata, private windows, and distinguish containers when exposed.
  const tabs = (await api.tabs.query({})).filter(tab =>
   Number.isInteger(tab.id) && !tab.incognito &&
   (!source.cookieStoreId || source.cookieStoreId === tab.cookieStoreId) &&
   (isWhatsApp(tab.pendingUrl) || (!tab.pendingUrl && isWhatsApp(tab.url))));
  tabs.sort((a,b) => Number(b.windowId === source.windowId) - Number(a.windowId === source.windowId) ||
   Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
  const existing = tabs[0];
  let tab;
  if (existing) {
   // Focus first, without changing the loaded page. For a reminder, try the
   // visible WhatsApp UI; navigate only if the recipient cannot be verified.
   tab = await api.tabs.update(existing.id,{active:true});
   if(Number.isInteger(tab?.windowId)&&tab.windowId!==source.windowId)await api.windows.update(tab.windowId,{focused:true});
   if(probe||url!==WA+'/'){
    const connection=await connectHelper(existing.id);
    if(probe)return connection.ready?{ok:true,reused:true,mode:connection.mode}:{ok:false,reason:connection.reason};
    let reason=connection.reason;
    if(connection.ready){
     const p=new URL(url).searchParams;
     let result;const expiresAt=Date.now()+12500;
     try{result=await api.tabs.sendMessage(existing.id,{kind:PREPARE,phone:p.get('phone'),text:p.get('text'),expiresAt},{frameId:0});}catch{}
     if(result?.status==='prepared')return {ok:true,reused:true,mode:'in-page'};
     if(result?.status==='blocked')return {ok:false,reason:result.reason==='draft'?'draft':'partial'};
     // A lost response does not prove that no draft was created.
     if(result?.status!=='fallback')return {ok:false,reason:'prepare-response-lost'};
     if(Date.now()>expiresAt+2500)return {ok:false,reason:'timeout'};
     reason=result.reason;
    }
    // Confirm this is still the same WhatsApp tab before navigating.
    const current=await api.tabs.get(existing.id);
    if(!isWhatsApp(current.url)||(current.pendingUrl&&!isWhatsApp(current.pendingUrl)))return {ok:false,reason:'not-ready'};
    tab=await api.tabs.update(existing.id,{active:true,url});
    return {ok:true,reused:true,mode:'fallback',reason:reason||'unknown'};
   }
  } else {
   tab = await api.tabs.create({windowId:source.windowId, active:true, url});
  }
  if (!existing && Number.isInteger(tab?.windowId) && tab.windowId !== source.windowId)
   await api.windows.update(tab.windowId,{focused:true});
  return {ok:true,reused:!!existing,mode:existing?'focused':'new-tab'};
 }
 // Serialize requests so rapid clicks cannot race to create two new tabs.
 let queue = Promise.resolve();
 api.runtime.onMessage.addListener((message,sender,respond) => {
  if (message?.kind !== KIND) return false;
  if (!authorized(sender)) { respond({ok:false,error:'Unauthorized Padel On page.'}); return false; }
  let url;
  try { url = destination(message.url); }
  catch { respond({ok:false,error:'Invalid WhatsApp destination.'}); return false; }
  const request = queue.then(() => openTab(url,sender.tab,message.probe===true&&url===WA+'/'));
  queue = request.catch(() => {});
  request.then(respond, () => respond({ok:false,error:'Could not open WhatsApp Web. Check the extension and try again.'}));
  return true;
 });
})();
