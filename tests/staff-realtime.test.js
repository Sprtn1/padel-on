import test from 'node:test';
import assert from 'node:assert/strict';
import {createStaffRealtime} from '../lib/staff-realtime.js';
class Socket {
 static instances=[];
 constructor(){this.readyState=0;this.sent=[];Socket.instances.push(this)}
 send(raw){this.sent.push(JSON.parse(raw))}
 close(){this.readyState=3}
 open(){this.readyState=1;this.onopen()}
 receive(msg){this.onmessage({data:JSON.stringify(msg)})}
}
test('authenticated signal subscription receives changes, refreshes on join and reconnects after a missed heartbeat',()=>{
 let clock=0,enabled=true,count=0,joins=0,source=null,session={access_token:'staff-jwt'};
 const c=createStaffRealtime({getSession:()=>session,active:()=>enabled,onConnected:()=>joins++,onInvalidate:table=>{count++;source=table},Socket,now:()=>clock});
 c.tick();const ws=Socket.instances.at(-1);ws.open();
 const join=ws.sent[0];assert.deepEqual(join.payload.config.postgres_changes,[{event:'INSERT',schema:'public',table:'staff_sync_events'}]);assert.equal(join.payload.access_token,'staff-jwt');
 ws.receive({topic:join.topic,event:'phx_reply',ref:join.ref,payload:{status:'ok'}});
 assert.equal(count,0);assert.equal(joins,1);
 ws.receive({topic:join.topic,event:'postgres_changes',payload:{data:{schema:'public',table:'staff_sync_events',type:'INSERT',record:{source_table:'padel_court_reservations'}}}});
 assert.equal(count,1);assert.equal(source,'padel_court_reservations');
 session={access_token:'new-jwt'};clock=15000;c.tick();
 assert.ok(ws.sent.some(x=>x.event==='access_token'&&x.payload.access_token==='new-jwt'));
 assert.ok(ws.sent.some(x=>x.event==='heartbeat'));
 clock=45000;c.resume();clock=48000;c.tick();assert.notEqual(Socket.instances.at(-1),ws);
 enabled=false;c.tick();assert.equal(Socket.instances.at(-1).readyState,3);
});
