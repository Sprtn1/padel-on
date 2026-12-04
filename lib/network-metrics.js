// In-memory counters only. Never store credentials, query parameters or response bodies.
export function createNetworkMetrics({now=Date.now}={}){
 let started=now(),calls=0,reads=0,errors=0,bytes=0,hits=0,invalidations=0,checks=0,status='DISCONNECTED',reconnects=0;
 const routes=new Map();
 function record(url,method,body,ok){
  calls++;if(method==='GET')reads++;if(!ok)errors++;
  const size=typeof body==='string'?new TextEncoder().encode(body).byteLength:0;bytes+=size;
  let key='other';
  try{const parts=new URL(url).pathname.split('/').filter(Boolean);key=parts[0]==='rest'?(parts[2]==='rpc'?'rpc/'+(parts[3]||'unknown'):'table/'+(parts[2]||'unknown')):parts[0]||'other'}catch{}
  if(!routes.has(key)&&routes.size>=80)key='other';
  const r=routes.get(key)||{route:key,requests:0,bytes:0};r.requests++;r.bytes+=size;routes.set(key,r);
  if(key==='table/staff_sync_events')checks++;
 }
 function realtime(value){if(value==='SUBSCRIBED'&&status!=='SUBSCRIBED')reconnects++;status=value}
 return {record,realtime,cacheHit(){hits++},invalidate(){invalidations++},
  reset(){started=now();calls=reads=errors=bytes=hits=invalidations=checks=reconnects=0;status='DISCONNECTED';routes.clear()},
  snapshot(){return {started,elapsedMs:Math.max(0,now()-started),calls,reads,errors,bytes,hits,invalidations,checks,status,reconnects,topRoutes:[...routes.values()].sort((a,b)=>b.bytes-a.bytes).slice(0,5).map(r=>({...r}))}}};
}
