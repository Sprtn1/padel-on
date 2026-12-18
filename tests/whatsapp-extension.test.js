import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {whatsappExtensionDetected,openWithWhatsAppExtension,whatsappExtensionSettings,whatsappExtensionOutcome,whatsappHandoffNotice,whatsappConnectionOutcome} from '../lib/whatsapp-extension.js';
const source=readFileSync(new URL('../extensions/whatsapp/background.js',import.meta.url),'utf8');
const APP='https://padelon.publicvm.com';
const WA='https://web.whatsapp.com/';
const reminder=WA+'send?phone=9613123456&text='+encodeURIComponent('Hi Jad, مرحبًا');
const script=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
function extension({initial=[],pageResponse={status:'fallback',reason:'search-results'},helperReady=true,injectionFails=false,injectionAttaches=true,siteAccess=true}={}){
 let handler;
 const tabs=initial.map(t=>({...t})),calls=[];
 const api={runtime:{id:'extension-id',onMessage:{addListener:h=>handler=h}},
  permissions:{contains:async()=>siteAccess},
  scripting:{executeScript:async spec=>{calls.push(['inject',spec]);if(injectionFails)throw Error('Access denied');if(injectionAttaches)helperReady=true;}},
  tabs:{
   get:async id=>({...tabs.find(t=>t.id===id)}),
   query:async()=>tabs.map(t=>({...t})),
   sendMessage:async(id,msg)=>{if(msg.kind==='padel-on-whatsapp-ping-v3'){calls.push(['ping',id]);if(!helperReady)throw Error('Receiving end does not exist');return {status:'ready',version:'1.3'};}calls.push(['prepare',id,msg]);return pageResponse;},
   update:async(id,props)=>{calls.push(['update',id,props]);const tab=tabs.find(t=>t.id===id);Object.assign(tab,props);return {...tab};},
   create:async props=>{calls.push(['create',props]);const tab={id:100+tabs.length,...props};tabs.push(tab);return {...tab};}
  },
  windows:{update:async(...args)=>{calls.push(['focus',...args]);}}
 };
 vm.runInNewContext(source,{browser:api,URL,Error,Number,Promise,setTimeout});
 const sender={id:'extension-id',frameId:0,url:APP+'/#reminders',tab:{id:1,windowId:2,incognito:false}};
 const send=(url,{from=sender,kind='padel-on-whatsapp-open-v1',probe=false}={})=>new Promise(resolve=>{const ret=handler({kind,url,probe},from,resolve);if(ret===false&&kind!=='padel-on-whatsapp-open-v1')resolve(null);});
 return {send,calls,tabs,sender};
}
test('Existing tab is activated and navigated; PDF sharing focuses without replacing the conversation',async()=>{
 const e=extension({initial:[{id:5,windowId:3,url:WA,active:false},{id:8,windowId:2,url:'https://unrelated.test/',active:true}]});
 assert.equal((await e.send(reminder)).reused,true);
 assert.equal(e.tabs.length,2);assert.equal(e.tabs[0].url,reminder);
 assert.equal((await e.send(WA)).reused,true);
 assert.equal(e.calls.filter(x=>x[0]==='create').length,0);
 assert.equal(e.calls.at(-2)[2].url,undefined);
 assert.equal(e.tabs[0].url,reminder);
 assert.equal(e.calls.at(-1)[0],'focus');
});
test('No WhatsApp tab starts one; rapid requests cannot create two',async()=>{
 const e=extension();
 const result=await Promise.all([e.send(reminder),e.send(WA),e.send(reminder)]);
 assert.deepEqual(result.map(r=>r.reused),[false,true,true]);
 assert.equal(e.tabs.length,1);
 assert.equal(e.calls.filter(x=>x[0]==='create').length,1);
});
test('Matching current-window tabs are preferred; private windows are excluded',async()=>{
 const e=extension({initial:[{id:6,windowId:2,url:WA,incognito:true},{id:7,windowId:3,url:WA,active:true},{id:9,windowId:2,url:WA,active:false}]});
 await e.send(reminder);assert.equal(e.calls[0][1],9);
});
test('Rejects arbitrary paths, origins and invalid senders without opening tabs',async()=>{
 const e=extension();
 for(const url of ['https://evil.example/','https://web.whatsapp.com.evil.example/','http://web.whatsapp.com/','https://web.whatsapp.com/settings','https://web.whatsapp.com/send?phone=123&text=a',WA+'send?phone=9613123456&text=a&next=x',WA+'#evil']){
  assert.equal((await e.send(url)).ok,false);
 }
 for(const from of [{...e.sender,url:'https://evil.example/'},{...e.sender,frameId:1},{...e.sender,id:'other'},{...e.sender,tab:{...e.sender.tab,incognito:true}}]){
  assert.equal((await e.send(WA,{from})).ok,false);
 }
 assert.deepEqual(e.calls,[]);
});
function fakeWindow({detected=true,origin=APP,marker='1'}={}){
 const listeners=new Set(),posts=[],storage=new Map();
 const win={location:{origin},sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)||null},document:{documentElement:{getAttribute:()=>detected?marker:null}},
  addEventListener:(type,h)=>listeners.add(h),removeEventListener:(type,h)=>listeners.delete(h),
  postMessage:(payload,target)=>posts.push({payload,target}),
  emit(data,source=win,from=origin){for(const h of [...listeners])h({data,source,origin:from});}
 };
 return {win,posts,listeners,storage};
}
test('Web bridge does nothing unless extension detected; accepts only correlated acknowledgement',async()=>{
 const missing=fakeWindow({detected:false});assert.equal(openWithWhatsAppExtension(WA,missing.win),null);assert.equal(missing.posts.length,0);
 const other=fakeWindow({origin:'https://preview.example'});assert.equal(whatsappExtensionDetected(other.win),false);
 const f=fakeWindow();const opening=openWithWhatsAppExtension(reminder,f.win,{timeout:1000});
 const {payload,target}=f.posts[0];assert.equal(target,APP);assert.equal(payload.url,reminder);
 const reply={channel:payload.channel,direction:'response',id:payload.id,ok:true};
 f.win.emit(reply,{},APP);f.win.emit(reply,f.win,'https://other.test');f.win.emit({...reply,id:'wrong'});
 assert.equal(f.listeners.size,1);
 f.win.emit(reply);assert.equal((await opening).url,reminder);assert.equal(f.listeners.size,0);
});
test('Unresponsive or failed extension rejects instead of creating a duplicate fallback tab',async()=>{
 const a=fakeWindow();await assert.rejects(openWithWhatsAppExtension(WA,a.win,{timeout:5}),/did not respond/);assert.equal(a.listeners.size,0);
 const b=fakeWindow(),pending=openWithWhatsAppExtension(WA,b.win,{timeout:1000});const request=b.posts[0].payload;
 b.win.emit({...request,direction:'response',ok:false});await assert.rejects(pending,/Could not open/);
});
test('Settings links to actual browser-specific packages and discloses unsigned Firefox setup',()=>{
 const html=whatsappExtensionSettings({detected:false,production:true});
 assert.match(html,/Download Chrome extension/);assert.match(html,/Download Firefox extension/);
 assert.match(html,/Firefox restarts/);assert.match(html,/Mozilla signing/);assert.match(html,/whatsapp-extension-test" disabled/);
 assert.doesNotMatch(whatsappExtensionSettings({detected:true,production:true}),/whatsapp-extension-test" disabled/);
 for(const browser of ['chrome','firefox']){
  const manifest=JSON.parse(script('../extensions/whatsapp/manifest.'+browser+'.json'));
  assert.deepEqual(manifest.host_permissions,['https://web.whatsapp.com/*']);
  assert.deepEqual(manifest.content_scripts[0].matches,[APP+'/*']);
  assert.deepEqual(manifest.content_scripts[1].matches,[WA+'*']);
  assert.deepEqual(manifest.content_scripts[1].js,['whatsapp-page.js']);
  assert.equal(manifest.version,'1.3.0');
  assert.equal(manifest.incognito,'not_allowed');assert.deepEqual(manifest.permissions,['scripting']);
  assert.match(html,new RegExp('downloads/padel-on-whatsapp-'+browser+'\\.zip'));
  const packed=execFileSync('python3',['-c','import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(z.read("manifest.json").decode())',new URL('../downloads/padel-on-whatsapp-'+browser+'.zip',import.meta.url).pathname],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(packed),manifest);
  for(const file of ['background.js','content.js','whatsapp-page.js']){
   const archived=execFileSync('python3',['-c','import sys,zipfile; print(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]).decode(),end="")',new URL('../downloads/padel-on-whatsapp-'+browser+'.zip',import.meta.url).pathname,file],{encoding:'utf8'});
   assert.equal(archived,script('../extensions/whatsapp/'+file));
  }
 }
});

test('Verified in-page handoff focuses but never navigates the existing WhatsApp tab',async()=>{
 const e=extension({initial:[{id:5,windowId:2,url:WA,active:false}],pageResponse:{status:'prepared'}});
 const result=await e.send(reminder);
 assert.equal(result.ok,true);assert.equal(result.mode,'in-page');
 assert.equal(e.tabs[0].url,WA);
 assert.equal(e.calls.some(c=>c[0]==='update'&&c[2].url),false);
 const handoff=e.calls.find(c=>c[0]==='prepare');
 assert.equal(handoff[2].phone,'9613123456');assert.equal(handoff[2].text,'Hi Jad, مرحبًا');
 assert.equal(handoff[2].kind,'padel-on-whatsapp-prepare-v3');
});
test('Existing or partial drafts never trigger a destructive fallback navigation',async()=>{
 for(const reason of ['draft','partial']){
  const e=extension({initial:[{id:5,windowId:2,url:WA,active:false}],pageResponse:{status:'blocked',reason}});
  const result=await e.send(reminder);
  assert.equal(result.ok,false);assert.equal(result.reason,reason);
  assert.equal(e.calls.some(c=>c[0]==='update'&&c[2].url),false);
 }
});
test('Version 1.0 is explicitly flagged for upgrade and draft conflicts are reported',async()=>{
 assert.match(whatsappExtensionSettings({detected:true,production:true,version:'1.0'}),/Version 1.0 detected/);
 assert.match(whatsappExtensionSettings({detected:true,production:true,version:'1.1'}),/Version 1.1 detected/);
 const f=fakeWindow(),pending=openWithWhatsAppExtension(reminder,f.win,{timeout:1000}),request=f.posts[0].payload;
 f.win.emit({...request,direction:'response',ok:false,reason:'draft'});await assert.rejects(pending,/unsent draft/);
});

test('Fallback diagnoses the exact step, while a missing page helper is distinct',async()=>{
 const e=extension({initial:[{id:5,windowId:2,url:WA,active:false}],pageResponse:{status:'fallback',reason:'recipient-unverified'}});
 const result=await e.send(reminder);
 assert.equal(result.mode,'fallback');assert.equal(result.reason,'recipient-unverified');
 assert.equal(e.tabs[0].url,reminder);
 const missing=extension({initial:[{id:5,windowId:2,url:WA,active:false}],pageResponse:null});
 assert.equal((await missing.send(reminder)).reason,'prepare-response-lost');
 assert.equal(missing.tabs[0].url,WA);
});
test('Only allowlisted handoff mode/reason is retained in local session diagnostics',async()=>{
 const f=fakeWindow(),pending=openWithWhatsAppExtension(reminder,f.win,{timeout:1000}),request=f.posts[0].payload;
 f.win.emit({...request,direction:'response',ok:true,mode:'fallback',reason:'search-results'});
 const result=await pending;
 assert.equal(result.mode,'fallback');assert.match(whatsappHandoffNotice(result),/No unique matching contact/);
 assert.deepEqual(whatsappExtensionOutcome(f.win),{mode:'fallback',reason:'search-results'});
 const stored=[...f.storage.values()].join('');
 assert.doesNotMatch(stored,/9613123456|Hi Jad|https|phone|text=/);
 const html=whatsappExtensionSettings({production:true,detected:true,version:'1.3',outcome:whatsappExtensionOutcome(f.win)});
 assert.match(html,/Version 1.3 detected/);assert.match(html,/Last reminder handoff/);assert.match(html,/No unique matching contact/);
 const evil=fakeWindow(),op=openWithWhatsAppExtension(reminder,evil.win,{timeout:1000}),req=evil.posts[0].payload;
 evil.win.emit({...req,direction:'response',ok:true,mode:'fallback',reason:'<img onerror=alert(1)>'});await op;
 assert.equal(whatsappExtensionOutcome(evil.win).reason,'unknown');
});

test('An existing tab without a helper is repaired before any reminder is prepared or refreshed',async()=>{
 const e=extension({initial:[{id:5,windowId:2,url:WA}],helperReady:false,pageResponse:{status:'prepared'}});
 assert.equal((await e.send(reminder)).mode,'in-page');
 assert.deepEqual(e.calls.map(c=>c[0]),['update','ping','inject','ping','prepare']);
 const spec=e.calls.find(c=>c[0]==='inject')[1];
 assert.equal(spec.target.tabId,5);assert.equal(spec.target.frameIds[0],0);assert.equal(spec.files[0],'whatsapp-page.js');
 assert.equal(e.tabs[0].url,WA);
 assert.equal((await e.send(reminder)).mode,'in-page');
 assert.equal(e.calls.filter(c=>c[0]==='inject').length,1);
});
test('A real connection test repairs the helper without preparing a message or navigating',async()=>{
 const e=extension({initial:[{id:5,windowId:2,url:WA}],helperReady:false});
 assert.equal((await e.send(WA,{probe:true})).mode,'helper-reconnected');
 assert.equal((await e.send(WA,{probe:true})).mode,'helper-ready');
 assert.equal(e.calls.some(c=>c[0]==='prepare'||c[0]==='update'&&c[2].url),false);
 assert.equal(e.calls.filter(c=>c[0]==='inject').length,1);
});
test('Only an explicitly failed reconnection permits fallback; probe itself never reloads',async()=>{
 for(const [options,reason] of [[{injectionFails:true},'helper-injection-failed'],[{injectionAttaches:false},'helper-handshake-failed']]){
  const e=extension({initial:[{id:5,windowId:2,url:WA}],helperReady:false,...options});
  const probe=await e.send(WA,{probe:true});
  assert.equal(probe.ok,false);assert.equal(probe.reason,reason);assert.equal(e.tabs[0].url,WA);
  const result=await e.send(reminder);assert.equal(result.mode,'fallback');assert.equal(result.reason,reason);
  assert.equal(e.tabs[0].url,reminder);
 }
 const denied=extension({initial:[{id:5,windowId:2,url:WA}],siteAccess:false});
 assert.equal((await denied.send(reminder)).reason,'site-access-denied');assert.equal(denied.calls.length,0);
});
test('Version 1.3 probes use their own channel and store no reminder content',async()=>{
 const f=fakeWindow({marker:'4'}),pending=openWithWhatsAppExtension(WA,f.win,{probe:true,timeout:1000}),request=f.posts[0].payload;
 assert.equal(request.channel,'padel-on-whatsapp-v13');assert.equal(request.probe,true);
 f.win.emit({...request,channel:'padel-on-whatsapp-v1',direction:'response',ok:true,mode:'focused'});
 assert.equal(f.listeners.size,1);
 f.win.emit({...request,direction:'response',ok:true,mode:'helper-reconnected'});
 assert.equal((await pending).mode,'helper-reconnected');
 assert.equal(whatsappExtensionOutcome(f.win),null);
 assert.equal(whatsappConnectionOutcome(f.win).mode,'helper-reconnected');
 assert.match(whatsappExtensionSettings({version:'1.3',detected:true,production:true,connection:whatsappConnectionOutcome(f.win)}),/helper reconnected without refreshing/);
 await assert.rejects(openWithWhatsAppExtension(WA,fakeWindow().win,{probe:true}),/Update the extension/);
});
