const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY}=await import('../config.js');
const topic='realtime:padelon-staff-sync';
export function createStaffRealtime({getSession,active,onInvalidate,onConnected=()=>{},getAccessToken=null,Socket=globalThis.WebSocket,now=Date.now}){
 let socket=null,joined=false,ref=0,joinRef=null,heartbeatRef=null;
 let openedAt=0,lastHeartbeat=0,nextAttempt=0,attempts=0,lastToken=null,connecting=false,connectionEpoch=0;
 function send(event,payload={},channel=topic,id=String(++ref)){
  if(socket?.readyState!==1)return;
  try{socket.send(JSON.stringify({topic:channel,event,payload,ref:id,join_ref:channel===topic?joinRef:null}));return id}catch{disconnect()}
 }
 function disconnect(retry=true){
  connectionEpoch++;connecting=false;
  const old=socket;socket=null;joined=false;heartbeatRef=null;lastToken=null;
  if(old){old.onopen=old.onmessage=old.onclose=old.onerror=null;try{old.close()}catch{}}
  if(retry){nextAttempt=now()+Math.min(300000,2000*2**Math.min(attempts++,8));}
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
    joined=true;attempts=0;lastHeartbeat=now();onConnected();return;
   }
   if(msg.event==='phx_close'||msg.event==='phx_error'||(msg.event==='system'&&msg.payload?.status==='error')){disconnect();return}
   if(joined&&msg.event==='postgres_changes'&&msg.payload?.data?.schema==='public'&&msg.payload?.data?.table==='staff_sync_events'&&msg.payload?.data?.type==='INSERT')onInvalidate(msg.payload.data.record?.source_table||null,msg.payload.data.record?.id??null);
  };
  ws.onerror=ws.onclose=()=>{if(socket===ws)disconnect()};
 }
 function tick(){
  const token=getSession()?.access_token;
  if(!active()||!token){if(socket||connecting)disconnect(false);return}
  const t=now();
  if(!socket){
   if(t>=nextAttempt&&!connecting){
    if(!getAccessToken){connect(token);return}
    connecting=true;const epoch=connectionEpoch;
    Promise.resolve().then(getAccessToken).then(jwt=>{if(epoch!==connectionEpoch)return;connecting=false;if(active()&&jwt)connect(jwt);else disconnect(false)}).catch(()=>{if(epoch===connectionEpoch)disconnect()});
   }return;
  }
  if(!joined){if(t-openedAt>12000)disconnect();return}
  if(t-lastHeartbeat>25000){disconnect();return}
  if(getAccessToken&&getSession()?.expires_at&&getSession().expires_at<t/1000+90&&!connecting){
   connecting=true;const epoch=connectionEpoch;
   Promise.resolve().then(getAccessToken).then(jwt=>{if(epoch!==connectionEpoch)return;connecting=false;if(joined&&jwt&&lastToken!==jwt){lastToken=jwt;send('access_token',{access_token:jwt})}}).catch(()=>{if(epoch===connectionEpoch)disconnect()});
  }else if(lastToken!==token){lastToken=token;send('access_token',{access_token:token})}
  if(t-lastHeartbeat>=15000){
   if(heartbeatRef){disconnect();return}
   lastHeartbeat=t;heartbeatRef=send('heartbeat',{},'phoenix');
  }
 }
 function resume(){tick()}
 return {tick,resume,stop:()=>disconnect(false),connected:()=>joined};
}
