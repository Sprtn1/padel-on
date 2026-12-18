// Real Chromium, synthetic sites only. Never logs in to or sends WhatsApp messages.
import {chromium} from 'playwright';
import {mkdtemp,rm,copyFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const temp=await mkdtemp(join(tmpdir(),'padel-on-whatsapp-'));
let context;
try{
 const ext=join(temp,'extension');
 const {mkdir}=await import('node:fs/promises');await mkdir(ext);
 for(const [source,target] of [['manifest.chrome.json','manifest.json'],['background.js','background.js'],['content.js','content.js']])
  await copyFile(join(root,'extensions/whatsapp',source),join(ext,target));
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
 await context.route('https://web.whatsapp.com/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Synthetic WhatsApp Web</title><h1>WhatsApp test</h1>'}));
 const app=context.pages()[0]||await context.newPage();await app.goto('https://padelon.publicvm.com/');
 await app.waitForFunction(()=>document.documentElement.getAttribute('data-padel-on-whatsapp-extension')==='1',{}, {timeout:15000});
 const wa=await context.newPage();await wa.goto('https://web.whatsapp.com/');
 const send=url=>app.evaluate(async u=>(await import('/lib/whatsapp-extension.js')).openWithWhatsAppExtension(u),url);
 const pages=()=>context.pages().filter(p=>p.url().startsWith('https://web.whatsapp.com/'));
 const first='https://web.whatsapp.com/send?phone=9613123456&text=First';
 const second='https://web.whatsapp.com/send?phone=96171123456&text=Second';
 await send(first);await wa.waitForURL(first);assert.equal(pages().length,1);assert.equal(pages()[0],wa);
 await send(second);await wa.waitForURL(second);assert.equal(pages().length,1);assert.equal(pages()[0],wa);
 await send('https://web.whatsapp.com/');assert.equal(wa.url(),second);assert.equal(pages().length,1);
 await wa.close();
 const opened=context.waitForEvent('page');await send(first);const newWa=await opened;await newWa.waitForURL(first);assert.equal(pages().length,1);
 await send(second);await newWa.waitForURL(second);assert.equal(pages().length,1);
 console.log('Real Chromium: existing WhatsApp tab reused twice; PDF focus preserves conversation; closed tab recreated once and reused.');
}finally{await context?.close();await rm(temp,{recursive:true,force:true});}
