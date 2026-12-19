// Local browser bridge. A normal website cannot enumerate independently opened tabs.
const APP_ORIGIN='https://padelon.publicvm.com';
const OLD_CHANNEL='padel-on-whatsapp-v1';
const CHANNEL='padel-on-whatsapp-v13';
const DIAGNOSTIC_KEY='po-whatsapp-last-handoff-v1';
const PROBE_KEY='po-whatsapp-last-probe-v1';
const reasons=Object.freeze({
 'page-script-unavailable':'WhatsApp helper was not responding. Reload WhatsApp Web once and retry.',
 'site-access-denied':'Allow the extension access to web.whatsapp.com in your browser extension settings.',
 'helper-injection-failed':'Could not attach the helper to WhatsApp Web. Check site access and extension permissions.',
 'helper-handshake-failed':'WhatsApp helper did not respond after reconnection.',
 'prepare-response-lost':'The draft response was lost. Check the WhatsApp message box before trying again; no automatic reload was performed.',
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
const safeMode=mode=>['in-page','fallback','new-tab','blocked','focused','helper-ready','helper-reconnected'].includes(mode)?mode:'unknown';
function readOutcome(win,key){
 try{const value=JSON.parse(win?.sessionStorage?.getItem(key)||'null');return value?{mode:safeMode(value.mode),reason:safeReason(value.reason)}:null;}catch{return null;}
}
export function whatsappExtensionOutcome(win=globalThis.window){return readOutcome(win,DIAGNOSTIC_KEY);}
export function whatsappConnectionOutcome(win=globalThis.window){return readOutcome(win,PROBE_KEY);}
function recordOutcome(win,outcome,key){try{win.sessionStorage.setItem(key,JSON.stringify(outcome));}catch{}}
export function whatsappConnectionNotice(result){
 if(result?.mode==='helper-ready')return 'WhatsApp helper is connected.';
 if(result?.mode==='helper-reconnected')return 'WhatsApp helper reconnected without refreshing the tab.';
 if(result?.mode==='new-tab')return 'WhatsApp Web opened. Sign in, then test again.';
 if(result?.mode==='blocked')return reasons[safeReason(result.reason)];
 return 'Update the extension to v1.3, then test again.';
}
export function whatsappHandoffNotice(result){
 if(result?.mode==='in-page')return 'Draft prepared without refreshing WhatsApp.';
 if(result?.mode==='fallback')return 'WhatsApp refreshed: '+reasons[safeReason(result.reason)];
 if(result?.mode==='new-tab')return 'Opened a new WhatsApp Web tab.';
 if(result?.mode==='unknown')return 'Draft opened. Update the extension to v1.3 for handoff diagnostics.';
 return '';
}
export function whatsappExtensionVersion(win=globalThis.window){
 if(win?.location?.origin!==APP_ORIGIN)return '';
 const marker=win.document?.documentElement?.getAttribute('data-padel-on-whatsapp-extension');
 return marker==='4'?'1.3':marker==='3'?'1.2':marker==='2'?'1.1':marker==='1'?'1.0':'';
}
export function whatsappExtensionDetected(win=globalThis.window){return Boolean(whatsappExtensionVersion(win));}
export function openWithWhatsAppExtension(url,win=globalThis.window,{timeout=20000,probe=false}={}){
 const version=whatsappExtensionVersion(win);
 if(!version)return null;
 if(probe&&version!=='1.3')return Promise.reject(Error('Update the extension to v1.3 to test the WhatsApp-side helper.'));
 const channel=version==='1.3'?CHANNEL:OLD_CHANNEL;
 const id=globalThis.crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  let timer;
  const reminder=new URL(url).pathname==='/send';
  const finish=(error,result)=>{
   win.removeEventListener('message',receive);clearTimeout(timer);
   if(result&&(reminder||probe))recordOutcome(win,result,probe?PROBE_KEY:DIAGNOSTIC_KEY);
   if(error)reject(Error(error));else resolve({url,mode:result?.mode||'unknown',reason:result?.reason||'unknown'});
  };
  const receive=event=>{
   const data=event.data;
   if(event.source!==win||event.origin!==APP_ORIGIN||data?.channel!==channel||data.direction!=='response'||data.id!==id)return;
   const outcome={mode:data.ok===true?safeMode(data.mode):'blocked',reason:safeReason(data.reason)};
   finish(data.ok===true?null:data.reason==='draft'?'This WhatsApp conversation already contains an unsent draft. Clear or send it yourself, then retry.':data.reason==='partial'?'Check the WhatsApp message box. The extension could not fully prepare the reminder.':Object.hasOwn(reasons,data.reason)?reasons[data.reason]:'Could not open WhatsApp Web with the extension. Reload Padel On and try again.',outcome);
  };
  win.addEventListener('message',receive);
  timer=setTimeout(()=>finish('The WhatsApp extension did not respond. Reload Padel On, then try again.',{mode:'blocked',reason:'timeout'}),timeout);
  try{win.postMessage({channel,direction:'request',id,url,probe},APP_ORIGIN);}
  catch{finish('Could not contact the WhatsApp extension. Reload Padel On.');}
 });
}
export function whatsappExtensionSettings({version=whatsappExtensionVersion(),detected=whatsappExtensionDetected(),outcome=whatsappExtensionOutcome(),connection=whatsappConnectionOutcome(),production=globalThis.location?.origin===APP_ORIGIN}={}){
 const status=!production?'Available on the live Padel On domain only.':detected?(version!=='1.3'?'Version '+(version||'unknown')+' detected. Download and reload version 1.3 to reconnect the WhatsApp helper.':'Version 1.3 detected — use Test connection to verify the WhatsApp helper.'):'Extension not detected. Install once on this PC, then refresh Padel On.';
 return `<article class="panel settings-box" id="po-settings-whatsapp"><h3>WhatsApp Web extension</h3>
 <p>Version 1.3: reconnect the WhatsApp helper automatically and prepare reminders in the existing WhatsApp Web tab without reloading when the recipient can be verified. If not, open the conversation using the regular link. Sending remains manual. If the last handoff reports a refresh, use Copy message (no refresh) in the reminder composer and paste it in the verified conversation instead.</p>
 <div class="notice" role="status">${status}</div>
 ${outcome?'<div class="notice" role="status"><strong>Last reminder handoff</strong><br>'+(outcome.mode==='blocked'?reasons[safeReason(outcome.reason)]:whatsappHandoffNotice(outcome)||'No in-page details reported.')+'</div>':''}
 ${connection?'<div class="notice" role="status"><strong>Last connection test</strong><br>'+whatsappConnectionNotice(connection)+'</div>':''}
 <div class="order-list-options">
  <section class="order-list-option"><h4>Google Chrome</h4>
   <a class="btn btn-primary" href="./downloads/padel-on-whatsapp-chrome.zip" download>Download Chrome extension</a>
   <ol class="po-extension-steps"><li>Extract the ZIP to a permanent folder.</li><li>Open <code>chrome://extensions</code> in Chrome.</li><li>Enable Developer mode, select Load unpacked, and choose the extracted folder containing manifest.json.</li><li>For updates, replace the old folder with the new files and click Reload on the extension card. Confirm the scripting permission or re-enable the extension if prompted. In Details → Site access, allow web.whatsapp.com. Refresh Padel On and use Test connection.</li></ol>
  </section>
  <section class="order-list-option"><h4>Mozilla Firefox</h4>
   <a class="btn btn-primary" href="./downloads/padel-on-whatsapp-firefox.zip" download>Download Firefox extension</a>
   <ol class="po-extension-steps"><li>Open <code>about:debugging#/runtime/this-firefox</code> in Firefox.</li><li>Click Load Temporary Add-on and select the downloaded ZIP.</li><li>For updates, remove the old temporary add-on and load the new ZIP. Refresh both Padel On and WhatsApp Web. Reload the add-on each time Firefox restarts.</li></ol>
   <p>Temporary installation: permanent use requires Mozilla signing.</p>
  </section>
 </div><button type="button" class="btn btn-light" data-action="whatsapp-extension-test"${detected&&production?'':' disabled'}>Test connection</button>
 <p class="hint">Open WhatsApp Web and sign in first. Private windows and other browser profiles are separate. The extension uses contact search, the verified recipient header and the draft box only. It does not read chat history or send messages.</p></article>`;
}

