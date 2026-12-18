// Shared Manifest V3 background: Chrome service worker / Firefox background script.
// No chat history access, automatic sending, stored messages, or broad tabs permission.
(() => {
 'use strict';
 const api = globalThis.browser || globalThis.chrome;
 const APP = 'https://padelon.publicvm.com';
 const WA = 'https://web.whatsapp.com';
 const KIND = 'padel-on-whatsapp-open-v1';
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
 async function openTab(url, source) {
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
   if(url!==WA+'/'){
    const p=new URL(url).searchParams;
    let result;const expiresAt=Date.now()+12500;
    try{result=await api.tabs.sendMessage(existing.id,{kind:'padel-on-whatsapp-prepare-v2',phone:p.get('phone'),text:p.get('text'),expiresAt},{frameId:0});}catch{}
    if(result?.status==='prepared')return {ok:true,reused:true,mode:'in-page'};
    if(result?.status==='blocked')return {ok:false,reason:result.reason==='draft'?'draft':'partial'};
    if(Date.now()>expiresAt+2500)return {ok:false,error:'WhatsApp took too long to respond.'};
    const reason=result?.status==='fallback'&&typeof result.reason==='string'?result.reason:'page-script-unavailable';
    tab=await api.tabs.update(existing.id,{active:true,url});
    return {ok:true,reused:true,mode:'fallback',reason};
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
  const request = queue.then(() => openTab(url,sender.tab));
  queue = request.catch(() => {});
  request.then(respond, () => respond({ok:false,error:'Could not open WhatsApp Web. Check the extension and try again.'}));
  return true;
 });
})();
