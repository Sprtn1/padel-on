// Local browser bridge. A normal website cannot enumerate independently opened tabs.
const APP_ORIGIN='https://padelon.publicvm.com';
const CHANNEL='padel-on-whatsapp-v1';
export function whatsappExtensionDetected(win=globalThis.window){
 return win?.location?.origin===APP_ORIGIN&&win.document?.documentElement?.getAttribute('data-padel-on-whatsapp-extension')==='1';
}
export function openWithWhatsAppExtension(url,win=globalThis.window,{timeout=10000}={}){
 if(!whatsappExtensionDetected(win))return null;
 const id=globalThis.crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  let timer;
  const finish=(error)=>{win.removeEventListener('message',receive);clearTimeout(timer);if(error)reject(Error(error));else resolve(url);};
  const receive=event=>{
   const data=event.data;
   if(event.source!==win||event.origin!==APP_ORIGIN||data?.channel!==CHANNEL||data.direction!=='response'||data.id!==id)return;
   finish(data.ok===true?null:'Could not open WhatsApp Web with the extension. Reload Padel On and try again.');
  };
  win.addEventListener('message',receive);
  timer=setTimeout(()=>finish('The WhatsApp extension did not respond. Reload Padel On, then try again.'),timeout);
  try{win.postMessage({channel:CHANNEL,direction:'request',id,url},APP_ORIGIN);}
  catch{finish('Could not contact the WhatsApp extension. Reload Padel On.');}
 });
}
export function whatsappExtensionSettings({detected=whatsappExtensionDetected(),production=globalThis.location?.origin===APP_ORIGIN}={}){
 const status=!production?'Available on the live Padel On domain only.':detected?'Extension detected — use Test connection to verify.':'Extension not detected. Install once on this PC, then refresh Padel On.';
 return `<article class="panel settings-box" id="po-settings-whatsapp"><h3>WhatsApp Web extension</h3>
 <p>Reuse the reception PC’s existing WhatsApp Web tab for reminders and PDF sharing. Sending remains manual; no paid API or database activity.</p>
 <div class="notice" role="status">${status}</div>
 <div class="order-list-options">
  <section class="order-list-option"><h4>Google Chrome</h4>
   <a class="btn btn-primary" href="./downloads/padel-on-whatsapp-chrome.zip" download>Download Chrome extension</a>
   <ol class="po-extension-steps"><li>Extract the ZIP to a permanent folder.</li><li>Open <code>chrome://extensions</code> in Chrome.</li><li>Enable Developer mode, select Load unpacked, and choose the extracted folder containing manifest.json.</li><li>Keep the folder and refresh Padel On.</li></ol>
  </section>
  <section class="order-list-option"><h4>Mozilla Firefox</h4>
   <a class="btn btn-primary" href="./downloads/padel-on-whatsapp-firefox.zip" download>Download Firefox extension</a>
   <ol class="po-extension-steps"><li>Open <code>about:debugging#/runtime/this-firefox</code> in Firefox.</li><li>Click Load Temporary Add-on and select the downloaded ZIP.</li><li>Refresh Padel On. Reload the add-on each time Firefox restarts.</li></ol>
   <p>Temporary installation: permanent use requires Mozilla signing.</p>
  </section>
 </div><button type="button" class="btn btn-light" data-action="whatsapp-extension-test"${detected&&production?'':' disabled'}>Test connection</button>
 <p class="hint">Open WhatsApp Web and sign in first. Private windows and other browser profiles are separate. The extension does not read chat content or send messages.</p></article>`;
}
