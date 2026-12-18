// Local browser bridge. A normal website cannot enumerate independently opened tabs.
const APP_ORIGIN='https://padelon.publicvm.com';
const CHANNEL='padel-on-whatsapp-v1';
const DIAGNOSTIC_KEY='po-whatsapp-last-handoff-v1';
const reasons=Object.freeze({
 'page-script-unavailable':'WhatsApp helper was not responding. Reload WhatsApp Web once and retry.',
 'not-ready':'WhatsApp Web was not ready.',
 'new-chat-control':'The New chat control was not found.',
 'search-control':'The contact search field was not found.',
 'search-input':'The phone number could not be entered in contact search.',
 'search-results':'No unique matching contact appeared in search.',
 'contact-click':'The selected contact could not be opened.',
 'composer-unverified':'The message box could not be safely identified.',
 'recipient-unverified':'The selected contact’s number could not be verified.',
 'draft-input':'The message box did not accept the draft.',
 'timeout':'WhatsApp took too long to respond.',
 'busy':'Another reminder was being prepared.',
 'draft':'An unsent draft already exists.',
 'partial':'The editor accepted only part of the message.',
 'unexpected':'WhatsApp’s interface did not behave as expected.',
 'unknown':'The in-page method could not verify the recipient.'
});
const safeReason=reason=>Object.hasOwn(reasons,reason)?reason:'unknown';
const safeMode=mode=>['in-page','fallback','new-tab','blocked','focused'].includes(mode)?mode:'unknown';
export function whatsappExtensionOutcome(win=globalThis.window){
 try{const value=JSON.parse(win?.sessionStorage?.getItem(DIAGNOSTIC_KEY)||'null');return value?{mode:safeMode(value.mode),reason:safeReason(value.reason)}:null;}catch{return null;}
}
function recordOutcome(win,outcome){try{win.sessionStorage.setItem(DIAGNOSTIC_KEY,JSON.stringify(outcome));}catch{}}
export function whatsappHandoffNotice(result){
 if(result?.mode==='in-page')return 'Draft prepared without refreshing WhatsApp.';
 if(result?.mode==='fallback')return 'WhatsApp refreshed: '+reasons[safeReason(result.reason)];
 if(result?.mode==='new-tab')return 'Opened a new WhatsApp Web tab.';
 if(result?.mode==='unknown')return 'Draft opened. Update the extension to v1.2 for handoff diagnostics.';
 return '';
}
export function whatsappExtensionVersion(win=globalThis.window){
 if(win?.location?.origin!==APP_ORIGIN)return '';
 const marker=win.document?.documentElement?.getAttribute('data-padel-on-whatsapp-extension');
 return marker==='3'?'1.2':marker==='2'?'1.1':marker==='1'?'1.0':'';
}
export function whatsappExtensionDetected(win=globalThis.window){return Boolean(whatsappExtensionVersion(win));}
export function openWithWhatsAppExtension(url,win=globalThis.window,{timeout=20000}={}){
 if(!whatsappExtensionDetected(win))return null;
 const id=globalThis.crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  let timer;
  const reminder=new URL(url).pathname==='/send';
  const finish=(error,result)=>{
   win.removeEventListener('message',receive);clearTimeout(timer);
   if(reminder&&result)recordOutcome(win,result);
   if(error)reject(Error(error));else resolve({url,mode:result?.mode||'unknown',reason:result?.reason||'unknown'});
  };
  const receive=event=>{
   const data=event.data;
   if(event.source!==win||event.origin!==APP_ORIGIN||data?.channel!==CHANNEL||data.direction!=='response'||data.id!==id)return;
   const outcome={mode:data.ok===true?safeMode(data.mode):'blocked',reason:safeReason(data.reason)};
   finish(data.ok===true?null:data.reason==='draft'?'This WhatsApp conversation already contains an unsent draft. Clear or send it yourself, then retry.':data.reason==='partial'?'Check the WhatsApp message box. The extension could not fully prepare the reminder.':'Could not open WhatsApp Web with the extension. Reload Padel On and try again.',outcome);
  };
  win.addEventListener('message',receive);
  timer=setTimeout(()=>finish('The WhatsApp extension did not respond. Reload Padel On, then try again.',{mode:'blocked',reason:'timeout'}),timeout);
  try{win.postMessage({channel:CHANNEL,direction:'request',id,url},APP_ORIGIN);}
  catch{finish('Could not contact the WhatsApp extension. Reload Padel On.');}
 });
}
export function whatsappExtensionSettings({version=whatsappExtensionVersion(),detected=whatsappExtensionDetected(),outcome=whatsappExtensionOutcome(),production=globalThis.location?.origin===APP_ORIGIN}={}){
 const status=!production?'Available on the live Padel On domain only.':detected?(version==='1.0'||version==='1.1'?'Version '+version+' detected. Download and reload version 1.2 for improved in-page matching and diagnostics.':'Version 1.2 detected — use Test connection to verify.'):'Extension not detected. Install once on this PC, then refresh Padel On.';
 return `<article class="panel settings-box" id="po-settings-whatsapp"><h3>WhatsApp Web extension</h3>
 <p>Version 1.2: prepare reminders in the existing WhatsApp Web tab without reloading when the recipient can be verified. If not, open the conversation using the regular link. Sending remains manual.</p>
 <div class="notice" role="status">${status}</div>
 ${outcome?'<div class="notice" role="status"><strong>Last reminder handoff</strong><br>'+(outcome.mode==='blocked'?reasons[safeReason(outcome.reason)]:whatsappHandoffNotice(outcome)||'No in-page details reported.')+'</div>':''}
 <div class="order-list-options">
  <section class="order-list-option"><h4>Google Chrome</h4>
   <a class="btn btn-primary" href="./downloads/padel-on-whatsapp-chrome.zip" download>Download Chrome extension</a>
   <ol class="po-extension-steps"><li>Extract the ZIP to a permanent folder.</li><li>Open <code>chrome://extensions</code> in Chrome.</li><li>Enable Developer mode, select Load unpacked, and choose the extracted folder containing manifest.json.</li><li>For updates, replace the old folder with the new files and click Reload on the extension card. Refresh both Padel On and WhatsApp Web.</li></ol>
  </section>
  <section class="order-list-option"><h4>Mozilla Firefox</h4>
   <a class="btn btn-primary" href="./downloads/padel-on-whatsapp-firefox.zip" download>Download Firefox extension</a>
   <ol class="po-extension-steps"><li>Open <code>about:debugging#/runtime/this-firefox</code> in Firefox.</li><li>Click Load Temporary Add-on and select the downloaded ZIP.</li><li>For updates, remove the old temporary add-on and load the new ZIP. Refresh both Padel On and WhatsApp Web. Reload the add-on each time Firefox restarts.</li></ol>
   <p>Temporary installation: permanent use requires Mozilla signing.</p>
  </section>
 </div><button type="button" class="btn btn-light" data-action="whatsapp-extension-test"${detected&&production?'':' disabled'}>Test connection</button>
 <p class="hint">Open WhatsApp Web and sign in first. Private windows and other browser profiles are separate. The extension uses contact search, the verified recipient header and the draft box only. It does not read chat history or send messages.</p></article>`;
}
