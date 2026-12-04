const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY}=await import('../config.js');
const topic='realtime:padelon-staff-sync';
export function createStaffRealtime({getSession,active,onInvalidate,Socket=globalThis.WebSocket,now=Date.now}){
 let socket=null,joined=false,ref=0,joinRef=null,heartbeatRef=null;
 let openedAt=0,lastHeartbeat=0,nextAttempt=0,attempts=0,lastToken=null;
 function send(event,payload={},channel=topic,id=String(++ref)){
  if(socket?.readyState!==1)return;
  try{socket.send(JSON.stringify({topic:channel,event,payload,ref:id,join_ref:channel===topic?joinRef:null}));return id}catch{disconnect()}
 }
 function disconnect(retry=true){
  const old=socket;socket=null;joined=false;heartbeatRef=null;lastToken=null;
  if(old){old.onopen=old.onmessage=old.onclose=old.onerror=null;try{old.close()}catch{}}
  if(retry){nextAttempt=now()+Math.min(30000,1000*2**Math.min(attempts++,5));}
  else{nextAttempt=0;attempts=0;}
 }
 function connect(token){
  if(!Socket)return;
  const url=new URL('/realtime/v1/websocket',SUPABASE_URL);
  url.protocol='wss:';url.searchParams.set('apikey',SUPABASE_PUBLISHABLE_KEY);url.searchParams.set('vsn','1.0.0');
  let ws;try{ws=new Socket(url.toString())}catch{disconnect();return}
  socket=ws;openedAt=now();lastToken=token;
  ws.onopen=()=>{
   if(socket!==ws)return;
   joinRef=String(++ref);
   send('phx_join',{config:{private:false,broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[{event:'INSERT',schema:'public',table:'staff_sync_events'}]},access_token:lastToken},topic,joinRef);
  };
  ws.onmessage=event=>{
   if(socket!==ws)return;
   let msg;try{msg=JSON.parse(event.data)}catch{return}
   if(msg.event==='phx_reply'&&heartbeatRef&&msg.ref===heartbeatRef){heartbeatRef=null;return}
   if(msg.topic!==topic)return;
   if(msg.event==='phx_reply'&&msg.ref===joinRef){
    if(msg.payload?.status!=='ok'){disconnect();return}
    joined=true;attempts=0;lastHeartbeat=now();onInvalidate();return;
   }
   if(msg.event==='phx_close'||msg.event==='phx_error'||(msg.event==='system'&&msg.payload?.status==='error')){disconnect();return}
   if(joined&&msg.event==='postgres_changes'&&msg.payload?.data?.schema==='public'&&msg.payload?.data?.table==='staff_sync_events'&&msg.payload?.data?.type==='INSERT')onInvalidate(msg.payload.data.record?.source_table||null);
  };
  ws.onerror=ws.onclose=()=>{if(socket===ws)disconnect()};
 }
 function tick(){
  const token=getSession()?.access_token;
  if(!active()||!token){if(socket)disconnect(false);return}
  const t=now();
  if(!socket){if(t>=nextAttempt)connect(token);return}
  if(!joined){if(t-openedAt>12000)disconnect();return}
  if(t-lastHeartbeat>25000){disconnect();return}
  if(lastToken!==token){lastToken=token;send('access_token',{access_token:token})}
  if(t-lastHeartbeat>=15000){
   if(heartbeatRef){disconnect();return}
   lastHeartbeat=t;heartbeatRef=send('heartbeat',{},'phoenix');
  }
 }
 function resume(){if(socket&&(!joined||now()-lastHeartbeat>25000))disconnect(false);nextAttempt=0;tick()}
 return {tick,resume,stop:()=>disconnect(false)};
}
