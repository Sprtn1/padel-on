// The content script runs only on the Padel On production site.
(() => {
 'use strict';
 const api = globalThis.browser || globalThis.chrome;
 const APP = 'https://padelon.publicvm.com';
 const CHANNEL = 'padel-on-whatsapp-v13';
 if (window.top !== window || location.origin !== APP) return;
 window.addEventListener('message', async event => {
  const data = event.data;
  if (event.source !== window || event.origin !== APP || data?.channel !== CHANNEL ||
      data.direction !== 'request' || typeof data.id !== 'string' ||
      !/^[a-zA-Z0-9-]{1,80}$/.test(data.id) || typeof data.url !== 'string' ||
      data.url.length > 16000) return;
  let result;
  try {
   result = await api.runtime.sendMessage({kind:'padel-on-whatsapp-open-v1',url:data.url,probe:data.probe===true});
  } catch {
   result = {ok:false,error:'The WhatsApp extension is unavailable. Reload Padel On and try again.'};
  }
  window.postMessage({channel:CHANNEL,direction:'response',id:data.id,
   ok:result?.ok === true,reused:result?.reused === true,mode:result?.mode,reason:result?.reason,error:result?.ok ? undefined : (result?.error || 'Could not open WhatsApp Web.')},APP);
 });
 document.documentElement.setAttribute('data-padel-on-whatsapp-extension','4');
})();
