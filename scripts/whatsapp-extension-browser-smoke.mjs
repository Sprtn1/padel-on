// Real Chromium, synthetic sites only. Never logs in to or sends WhatsApp messages.
import {chromium} from 'playwright';
import {mkdtemp,rm,copyFile,mkdir,writeFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const temp=await mkdtemp(join(tmpdir(),'padel-on-whatsapp-'));
let context;
// A synthetic WhatsApp-style UI: contacts, header, draft field and contact info.
// A named contact for 96171123456 has a verified number; 96181123456 deliberately
// returns the wrong phone in contact info to exercise the safe URL fallback.
const mockWhatsApp=`<!doctype html><meta charset="utf-8"><title>Synthetic WhatsApp Web</title>
<style>body{display:flex;gap:20px}#side,#main{width:360px;min-height:200px}footer [contenteditable]{min-height:80px;border:1px solid;white-space:pre-wrap}header span{cursor:pointer}</style>
<div id="side"><button aria-label="New chat">New chat</button></div>
<div id="main"><header><span title="+9613123456">+9613123456</span></header><footer><div contenteditable="true" role="textbox"></div><button aria-label="Send">Send</button></footer></div>
<script>
window.sessionMarker=crypto.randomUUID();window.sentCount=0;window.activePhone='9613123456';
const side=document.querySelector('#side'),title=document.querySelector('#main header span'),box=document.querySelector('footer [contenteditable]');
document.querySelector('button[aria-label=Send]').onclick=()=>window.sentCount++;
box.addEventListener('input',()=>window.reportDraft?.(window.activePhone,box.innerText));
title.onclick=()=>{
 const d=document.createElement('section');d.setAttribute('data-testid','contact-info-drawer');d.innerHTML='<h2>Contact info</h2><span data-testid="contact-info-phone-number">+'+window.activePhone+'</span><button aria-label="Close">Close</button>';d.querySelector('button').onclick=()=>d.remove();document.body.append(d);
};
side.querySelector('button').onclick=()=>{
 side.querySelector('[data-testid=new-chat-drawer]')?.remove();
 const d=document.createElement('section');d.setAttribute('data-testid','new-chat-drawer');
 d.innerHTML='<input aria-label="Search name or number" type="search"><div data-testid="contact-list"></div>';side.append(d);
 d.querySelector('input').oninput=e=>{
  const phone=e.target.value.replace(/\\D/g,'');const list=d.querySelector('[data-testid=contact-list]');list.replaceChildren();
  if(phone==='96179123456'&&e.target.value.startsWith('+'))return;
  const row=document.createElement('div');row.setAttribute('role','listitem');row.style.cursor='pointer';
  const name=phone==='96171123456'?'Test Contact':phone==='96181123456'?'Incorrect Result':'+'+phone;
  row.innerHTML='<span title="'+name+'">'+name+'</span>';
  row.onclick=()=>{window.activePhone=phone==='96181123456'?'9619999999':phone;title.title=name;title.textContent=name;box.textContent='';d.remove();};list.append(row);
 };
};
</script>`;
try{
 const ext=join(temp,'extension');await mkdir(ext);
 for(const [source,target] of [['manifest.chrome.json','manifest.json'],['background.js','background.js'],['content.js','content.js'],['whatsapp-page.js','whatsapp-page.js']])
  await copyFile(join(root,'extensions/whatsapp',source),join(ext,target));
 // Reproduce a tab opened before the helper attached: omit only the WhatsApp
 // declarative content script from the temporary test manifest. The production
 // manifest/package still includes it; the real background must inject it here.
 const manifest=JSON.parse(readFileSync(join(ext,'manifest.json'),'utf8'));
 manifest.content_scripts=manifest.content_scripts.filter(entry=>!entry.js.includes('whatsapp-page.js'));
 await writeFile(join(ext,'manifest.json'),JSON.stringify(manifest));
 context=await chromium.launchPersistentContext(join(temp,'profile'),{
  channel:'chromium',headless:true,ignoreDefaultArgs:['--disable-extensions'],
  args:['--no-sandbox','--disable-extensions-except='+ext,'--load-extension='+ext]
 });
 await context.route('**/*',route=>route.abort());
 await context.route('https://padelon.publicvm.com/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/lib/whatsapp-extension.js')return route.fulfill({status:200,contentType:'application/javascript',body:readFileSync(join(root,'lib/whatsapp-extension.js'),'utf8')});
  return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Synthetic Padel On</title><h1>Padel On test</h1>'});
 });
 await context.route('https://web.whatsapp.com/**',route=>route.fulfill({status:200,contentType:'text/html',body:mockWhatsApp}));
 const app=context.pages()[0]||await context.newPage();await app.goto('https://padelon.publicvm.com/');
 await app.waitForFunction(()=>document.documentElement.getAttribute('data-padel-on-whatsapp-extension')==='4',{}, {timeout:15000});
 const draftEvents=[];
 const wa=await context.newPage();
 await wa.exposeFunction('reportDraft',(phone,text)=>draftEvents.push({phone,text}));
 await wa.goto('https://web.whatsapp.com/');
 assert.equal(await wa.evaluate(()=>document.documentElement.getAttribute('data-padel-on-wa-ui')),null);
 const marker=await wa.evaluate(()=>window.sessionMarker);
 const send=(phone,text)=>app.evaluate(async ({phone,text})=>(await import('/lib/whatsapp-extension.js')).openWithWhatsAppExtension(phone?'https://web.whatsapp.com/send?phone='+phone+'&text='+encodeURIComponent(text):'https://web.whatsapp.com/'),{phone,text});
 const pages=()=>context.pages().filter(p=>p.url().startsWith('https://web.whatsapp.com/'));
 const samePage=async()=>{assert.equal(wa.url(),'https://web.whatsapp.com/');assert.equal(await wa.evaluate(()=>window.sessionMarker),marker);assert.equal(pages().length,1);};
 const box=wa.locator('footer [contenteditable]');
 const first='First reminder\nمرحبًا جاد';
 // Existing exact-number chat: prepare without any navigation.
 const direct=await send('9613123456',first);assert.equal(direct.mode,'in-page');await samePage();assert.equal(await box.innerText(),first);
 assert.equal(await wa.evaluate(()=>window.sentCount),0);
 assert.equal(await wa.evaluate(()=>document.documentElement.getAttribute('data-padel-on-wa-ui')),'4');
 const probe=await app.evaluate(async ()=> (await import('/lib/whatsapp-extension.js')).openWithWhatsAppExtension('https://web.whatsapp.com/',window,{probe:true}));
 assert.equal(probe.mode,'helper-ready');await samePage();assert.equal(await box.innerText(),first);
 // A different phone, unsaved: direct UI contact search and draft.
 await box.fill('');
 const second='Second reminder';
 const next=await send('96170123456',second);assert.equal(next.mode,'in-page');await samePage();assert.equal(await wa.evaluate(()=>window.activePhone),'96170123456');assert.equal(await box.innerText(),second);
 // Named result: require verified contact info before inserting.
 await box.fill('');
 const third='Named recipient reminder';
 await send('96171123456',third);await samePage();assert.equal(await wa.evaluate(()=>window.activePhone),'96171123456');assert.equal(await box.innerText(),third);
 await send(null);await samePage();assert.equal(await box.innerText(),third);
 await box.fill('');const retry=await send('96179123456','Number search retry');assert.equal(retry.mode,'in-page');await samePage();assert.equal(await box.innerText(),'Number search retry');
 // The current named draft is not overwritten. Verification reopens the named contact
 // in the synthetic UI, so use an exact-number chat to check unchanged draft behavior.
 await box.fill('');
 await send('96170123456','Existing draft');await samePage();
 await assert.rejects(send('96170123456','Do not overwrite'),/unsent draft/);
 await samePage();assert.equal(await box.innerText(),'Existing draft');
 await assert.rejects(send('96171123456','Do not switch away'),/unsent draft/);await samePage();assert.equal(await box.innerText(),'Existing draft');
 await box.fill('');
 // A named contact whose verified phone differs must never receive a draft.
 await wa.waitForTimeout(100);const eventCount=draftEvents.length;const fallback='https://web.whatsapp.com/send?phone=96181123456&text=Wrong%20recipient%20test';
 const failed=await send('96181123456','Wrong recipient test');await wa.waitForURL(fallback);assert.equal(failed.mode,'fallback');assert.equal(failed.reason,'recipient-unverified');
 assert.equal(pages().length,1);assert.notEqual(await wa.evaluate(()=>window.sessionMarker),marker);assert.equal(draftEvents.length,eventCount);
 await wa.close();
 const reopened=await send('9613123456','Reopen after close');assert.equal(reopened.mode,'new-tab');
 // Chromium may report a just-created tab before its destination is committed,
 // and can normalize URL escaping. Identify the page by decoded parameters.
 const destination=p=>{try{const u=new URL(p.url());return u.origin==='https://web.whatsapp.com'&&u.pathname==='/send'&&u.searchParams.get('phone')==='9613123456'&&u.searchParams.get('text')==='Reopen after close';}catch{return false;}};
 const end=Date.now()+15000;
 while(!context.pages().some(destination)&&Date.now()<end)await new Promise(resolve=>setTimeout(resolve,100));
 assert.ok(context.pages().some(destination),'Expected WhatsApp destination, got '+context.pages().map(p=>p.url()).join(', '));
 assert.equal(pages().length,1);
 console.log('PASS real Chromium: missing helper reattached to the existing page; actual helper handshake; direct in-page current/unsaved/named chats, multiline text, no refresh, no automatic Send; preserved draft and safe fallback.');
}finally{await context?.close();await rm(temp,{recursive:true,force:true});}
