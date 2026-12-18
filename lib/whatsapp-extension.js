// Local browser bridge. A normal website cannot enumerate independently opened tabs.
const APP_ORIGIN='https://padelon.publicvm.com';
const CHANNEL='padel-on-whatsapp-v1';
export function whatsappExtensionVersion(win=globalThis.window){
 if(win?.location?.origin!==APP_ORIGIN)return '';
 const marker=win.document?.documentElement?.getAttribute('data-padel-on-whatsapp-extension');
 return marker==='2'?'1.1':marker==='1'?'1.0':'';
}
export function whatsappExtensionDetected(win=globalThis.window){return Boolean(whatsappExtensionVersion(win));}
export function openWithWhatsAppExtension(url,win=globalThis.window,{timeout=20000}={}){
 if(!whatsappExtensionDetected(win))return null;
 const id=globalThis.crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  let timer;
  const finish=(error)=>{win.removeEventListener('message',receive);clearTimeout(timer);if(error)reject(Error(error));else resolve(url);};
  const receive=event=>{
   const data=event.data;
   if(event.source!==win||event.origin!==APP_ORIGIN||data?.channel!==CHANNEL||data.direction!=='response'||data.id!==id)return;
   finish(data.ok===true?null:data.reason==='draft'?'This WhatsApp conversation already contains an unsent draft. Clear or send it yourself, then retry.':data.reason==='partial'?'Check the WhatsApp message box. The extension could not fully prepare the reminder.':'Could not open WhatsApp Web with the extension. Reload Padel On and try again.');
  };
  win.addEventListener('message',receive);
  timer=setTimeout(()=>finish('The WhatsApp extension did not respond. Reload Padel On, then try again.'),timeout);
  try{win.postMessage({channel:CHANNEL,direction:'request',id,url},APP_ORIGIN);}
  catch{finish('Could not contact the WhatsApp extension. Reload Padel On.');}
 });
}
export function whatsappExtensionSettings({version=whatsappExtensionVersion(),detected=whatsappExtensionDetected(),production=globalThis.location?.origin===APP_ORIGIN}={}){
 const status=!production?'Available on the live Padel On domain only.':detected?(version==='1.0'?'Version 1.0 detected. Download and reload version 1.1 to avoid refreshing when possible.':'Extension detected — use Test connection to verify.'):'Extension not detected. Install once on this PC, then refresh Padel On.';
 return `<article class="panel settings-box" id="po-settings-whatsapp"><h3>WhatsApp Web extension</h3>
 <p>Version 1.1: prepare reminders in the existing WhatsApp Web tab without reloading when the recipient can be verified. If not, open the conversation using the regular link. Sending remains manual.</p>
 <div class="notice" role="status">${status}</div>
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
