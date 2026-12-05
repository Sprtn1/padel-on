import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createStaffRealtime} from '../lib/staff-realtime.js';
import {usableStaffJWT,syncStatusInfo,realtimeAuthFailure} from '../lib/realtime-auth.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const jwt=(sub='a',exp=4102444800,role='authenticated',alg='HS256',sig='c2ln')=>[Buffer.from(JSON.stringify({alg,typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub,exp,role})).toString('base64url'),sig].join('.');
const session=(access_token=jwt(),id='a')=>({access_token,refresh_token:'refresh-test-only',user:{id}});
function mockSDK(){
 const clients=[];
 const createClient=(url,key,options)=>{
  const ch={on(kind,filter,callback){this.kind=kind;this.filter=filter;this.event=callback;return this},subscribe(callback){this.notify=callback;return this}};
  const client={options,channel:()=>ch,ch,auth:null,removed:false,closed:false,realtime:{async setAuth(jwt){client.auth=jwt},disconnect(){client.closed=true}},removeChannel(c){assert.equal(c,ch);client.removed=true;return Promise.resolve()}};
  clients.push(client);return client;
 };
 return {clients,loadSDK:async()=>createClient};
}
test('staff JWT guard rejects public keys, malformed payloads, expiry, wrong role and wrong user',()=>{
 const valid=jwt();
 assert.equal(usableStaffJWT(valid,session(valid),0),true);
 for(const value of ['sb_publishable_example','jwt','a.b.c',jwt('b'),jwt('a',10),jwt('a',4102444800,'anon'),jwt('a',4102444800,'authenticated','none'),jwt('a',4102444800,'authenticated','HS256','x'),null])
  assert.equal(usableStaffJWT(value,session(value),0),false,String(value));
 assert.equal(usableStaffJWT(valid,{access_token:valid},0),false);
 assert.equal(realtimeAuthFailure(new Error('MalformedJWT')),true);
 assert.equal(realtimeAuthFailure(new Error('network unavailable')),false);
});
test('official SDK subscribes once with the staff JWT, rotates it on demand and only invalidates on real events',async()=>{
 const sdk=mockSDK();let now=0,active=true,joins=0,auth=session(),events=[];
 const c=createStaffRealtime({getSession:()=>auth,getAccessToken:async()=>auth.access_token,active:()=>active,loadSDK:sdk.loadSDK,onConnected:()=>joins++,onInvalidate:(...a)=>events.push(a),now:()=>now});
 c.tick();c.tick();await flush();
 assert.equal(sdk.clients.length,1);const first=sdk.clients[0];assert.equal(first.auth,auth.access_token);
 assert.deepEqual(first.ch.filter,{event:'INSERT',schema:'public',table:'staff_sync_events'});
 first.ch.notify('SUBSCRIBED');assert.equal(joins,1);assert.equal(events.length,0);
 first.ch.event({new:{id:8,source_table:'padel_court_reservations'}});assert.deepEqual(events,[['padel_court_reservations',8]]);
 auth=session(jwt('a',4102444900));assert.equal(await first.options.accessToken(),auth.access_token);assert.equal(await first.options.realtime.accessToken(),auth.access_token);
 now=120000;c.tick();assert.equal(sdk.clients.length,1);assert.ok(c.connected());
 active=false;c.tick();assert.ok(first.removed&&first.closed);first.ch.event({new:{id:9}});assert.equal(events.length,1);
 await assert.rejects(first.options.accessToken(),/authentication unavailable/);
});
test('malformed credentials never open a socket; renewal is bounded even across visibility changes',async()=>{
 const sdk=mockSDK();let now=0,active=true,auth=session('sb_publishable_example'),renewals=0;
 const c=createStaffRealtime({getSession:()=>auth,active:()=>active,loadSDK:sdk.loadSDK,refreshSession:async()=>{renewals++},onInvalidate:()=>{},now:()=>now});
 c.tick();await flush();assert.equal(sdk.clients.length,0);assert.equal(renewals,1);assert.equal(c.status(),'AUTH_RETRY');
 for(now=1000;now<60000;now+=1000){c.tick();await flush()}
 active=false;c.tick();active=true;c.tick();await flush();assert.equal(renewals,1);assert.equal(sdk.clients.length,0);
 now=60001;c.tick();await flush();assert.equal(renewals,1);
 auth=session(jwt());now=120002;c.tick();await flush();assert.equal(sdk.clients.length,1);assert.equal(sdk.clients[0].auth,auth.access_token);
});
test('server authentication rejection closes SDK channel and waits before refreshing credentials',async()=>{
 const sdk=mockSDK();let now=0,auth=session(),renewals=0,connected=0;
 const c=createStaffRealtime({getSession:()=>auth,active:()=>true,loadSDK:sdk.loadSDK,refreshSession:async()=>{renewals++;auth=session(jwt('a',4102444900))},onConnected:()=>connected++,onInvalidate:()=>{},now:()=>now});
 c.tick();await flush();const first=sdk.clients[0];
 first.ch.notify('CHANNEL_ERROR',new Error('MalformedJWT'));assert.equal(c.status(),'AUTH_RETRY');assert.equal(first.closed,true);
 now=59999;c.tick();await flush();assert.equal(sdk.clients.length,1);
 now=60001;c.tick();await flush();assert.equal(renewals,1);assert.equal(sdk.clients.length,2);assert.equal(sdk.clients[1].auth,auth.access_token);
 sdk.clients[1].ch.notify('SUBSCRIBED');assert.equal(connected,1);assert.ok(c.connected());
});
test('generic channel failures back off and abandoned async startup cannot connect after logout',async()=>{
 const sdk=mockSDK();let now=0,enabled=true,auth=session();
 const c=createStaffRealtime({getSession:()=>auth,active:()=>enabled,loadSDK:sdk.loadSDK,onInvalidate:()=>{},now:()=>now});
 c.tick();await flush();sdk.clients[0].ch.notify('CLOSED');c.tick();await flush();assert.equal(sdk.clients.length,1);
 now=2001;c.tick();await flush();assert.equal(sdk.clients.length,2);
 c.stop();c.tick();enabled=false;auth=null;c.stop();await flush();assert.equal(sdk.clients.length,2);
});
test('SDK token callback rejects malformed replacement credentials and shuts down the old connection',async()=>{
 const sdk=mockSDK();let auth=session(),now=0;
 const c=createStaffRealtime({getSession:()=>auth,active:()=>true,loadSDK:sdk.loadSDK,onInvalidate:()=>{},now:()=>now});
 c.tick();await flush();let first=sdk.clients[0];first.ch.notify('SUBSCRIBED');auth=session('sb_publishable_example');
 await assert.rejects(first.options.realtime.accessToken(),/authentication unavailable/);assert.equal(first.closed,true);assert.equal(c.status(),'AUTH_RETRY');
});
test('connection indicator reports live, reconnecting, delayed authentication and offline without a network request',()=>{
 assert.equal(syncStatusInfo('SUBSCRIBED').tone,'live');
 assert.equal(syncStatusInfo('CONNECTING').label,'Connecting');
 assert.equal(syncStatusInfo('AUTH_RETRY').label,'Sync delayed');
 assert.equal(syncStatusInfo('SUBSCRIBED',false).label,'Offline');
});
test('actual vendored SDK sends a signed-in staff JWT in the WebSocket channel join, never the public key',async()=>{
 const sockets=[];
 class FakeSocket{
  constructor(url){this.url=url;this.readyState=0;this.bufferedAmount=0;this.sent=[];sockets.push(this)}
  send(raw){this.sent.push(JSON.parse(raw))}
  open(){this.readyState=1;this.onopen?.()}
  close(){this.readyState=3;this.onclose?.({code:1000,wasClean:true,reason:''})}
 }
 const sandbox={URL,URLSearchParams,Headers,Request,Response,AbortController,TextEncoder,TextDecoder,WebSocket:FakeSocket,console,setTimeout,clearTimeout,setInterval,clearInterval,atob,btoa,crypto:globalThis.crypto,fetch:()=>{throw Error('Unexpected network request')}};
 runInNewContext(readFileSync(new URL('../vendor/supabase-2.117.1.js',import.meta.url),'utf8'),sandbox);
 const auth=session();
 const c=createStaffRealtime({getSession:()=>auth,active:()=>true,loadSDK:async()=>sandbox.supabase.createClient,onInvalidate:()=>{},now:()=>0});
 try{
  c.tick();await flush();assert.equal(sockets.length,1);
  sockets[0].open();await flush();
  const frame=sockets[0].sent.find(row=>row[3]==='phx_join');
  assert.ok(frame,'Expected a channel join frame from the actual SDK');
  assert.equal(frame[4].access_token,auth.access_token);
  assert.equal(frame[4].config.postgres_changes[0].table,'staff_sync_events');
  assert.notEqual(frame[4].access_token,new URL(sockets[0].url).searchParams.get('apikey'));
 }finally{c.stop()}
});

test('Transient channel errors allow SDK recovery without creating another client',async()=>{
 const sdk=mockSDK();let now=0,auth=session(),joins=0;
 const c=createStaffRealtime({getSession:()=>auth,active:()=>true,loadSDK:sdk.loadSDK,onInvalidate:()=>{},onConnected:()=>joins++,now:()=>now});
 c.tick();await flush();const first=sdk.clients[0];first.ch.notify('SUBSCRIBED');
 first.ch.notify('TIMED_OUT');assert.equal(c.connected(),false);assert.equal(c.status(),'RETRYING');assert.equal(first.closed,false);
 now=30000;c.tick();await flush();assert.equal(sdk.clients.length,1);
 first.ch.notify('SUBSCRIBED');assert.equal(c.connected(),true);assert.equal(joins,2);
 now=90001;c.tick();await flush();assert.equal(sdk.clients.length,1);c.stop();
});
test('Unrecovered transient channel is replaced only after recovery window and backoff',async()=>{
 const sdk=mockSDK();let now=0,auth=session();
 const c=createStaffRealtime({getSession:()=>auth,active:()=>true,loadSDK:sdk.loadSDK,onInvalidate:()=>{},now:()=>now});
 c.tick();await flush();const first=sdk.clients[0];first.ch.notify('CHANNEL_ERROR',new Error('network unavailable'));
 now=59999;c.tick();await flush();assert.equal(first.closed,false);
 now=60000;c.tick();assert.equal(first.closed,true);
 now=61999;c.tick();await flush();assert.equal(sdk.clients.length,1);
 now=62000;c.tick();await flush();assert.equal(sdk.clients.length,2);c.stop();
});
