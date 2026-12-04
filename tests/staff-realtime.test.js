import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createStaffRealtime} from '../lib/staff-realtime.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function mockSDK(){
 const clients=[];
 const createClient=(url,key,options)=>{
  const ch={on(kind,filter,callback){this.kind=kind;this.filter=filter;this.event=callback;return this},subscribe(callback){this.notify=callback;return this}};
  const client={options,channel:()=>ch,ch,auth:null,removed:false,closed:false,realtime:{async setAuth(jwt){client.auth=jwt},disconnect(){client.closed=true}},removeChannel(c){assert.equal(c,ch);client.removed=true;return Promise.resolve()}};
  clients.push(client);return client;
 };
 return {clients,loadSDK:async()=>createClient};
}
test('official SDK gets signed staff JWT, subscribes once and invalidates only on an actual event',async()=>{
 const sdk=mockSDK();let now=0,active=true,joins=0,session={access_token:'jwt',user:{id:'a'}},events=[];
 const c=createStaffRealtime({getSession:()=>session,getAccessToken:async()=>session.access_token,active:()=>active,loadSDK:sdk.loadSDK,onConnected:()=>joins++,onInvalidate:(...a)=>events.push(a),now:()=>now});
 c.tick();c.tick();await flush();
 assert.equal(sdk.clients.length,1);const first=sdk.clients[0];assert.equal(first.auth,'jwt');
 assert.deepEqual(first.ch.filter,{event:'INSERT',schema:'public',table:'staff_sync_events'});
 first.ch.notify('SUBSCRIBED');assert.equal(joins,1);assert.equal(events.length,0);
 first.ch.event({new:{id:8,source_table:'padel_court_reservations'}});assert.deepEqual(events,[['padel_court_reservations',8]]);
 session={access_token:'new-jwt',user:{id:'a'}};assert.equal(await first.options.accessToken(),'new-jwt');
 now=120000;c.tick();assert.equal(sdk.clients.length,1);assert.ok(c.connected());
 first.ch.notify('CHANNEL_ERROR');assert.equal(c.connected(),false);c.tick();assert.equal(sdk.clients.length,1);
 first.ch.notify('SUBSCRIBED');assert.equal(joins,2);assert.equal(events.length,1);
 active=false;c.tick();assert.ok(first.removed&&first.closed);first.ch.event({new:{id:9}});assert.equal(events.length,1);
});
test('closed subscriptions back off and stale asynchronous SDK startup is ignored',async()=>{
 const sdk=mockSDK();let now=0,enabled=true;
 const c=createStaffRealtime({getSession:()=>({access_token:'jwt',user:{id:'a'}}),active:()=>enabled,loadSDK:sdk.loadSDK,onInvalidate:()=>{},now:()=>now});
 c.tick();await flush();sdk.clients[0].ch.notify('CLOSED');c.tick();await flush();assert.equal(sdk.clients.length,1);
 now=2001;c.tick();await flush();assert.equal(sdk.clients.length,2);
 c.stop();c.tick();enabled=false;c.stop();await flush();assert.equal(sdk.clients.length,2);
});

test('vendored SDK exposes the supported client and token callback without opening a network connection',async()=>{
 const sandbox={URL,URLSearchParams,Headers,Request,Response,AbortController,TextEncoder,TextDecoder,WebSocket:globalThis.WebSocket,console,setTimeout,clearTimeout,setInterval,clearInterval,atob,btoa,crypto:globalThis.crypto,fetch:()=>{throw Error('Unexpected network request')}};
 runInNewContext(readFileSync(new URL('../vendor/supabase-2.117.1.js',import.meta.url),'utf8'),sandbox);
 assert.equal(typeof sandbox.supabase?.createClient,'function');
 const jwt='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYXV0aGVudGljYXRlZCIsImV4cCI6NDEwMjQ0NDgwMH0.signature';
 const client=sandbox.supabase.createClient('https://example.supabase.co','test-public-key',{accessToken:async()=>jwt});
 assert.equal(typeof client.realtime.setAuth,'function');
 await client.realtime.setAuth(jwt);
 const channel=client.channel('test');
 assert.equal(typeof channel.on,'function');
 assert.equal(typeof channel.subscribe,'function');
 client.realtime.disconnect();
});
