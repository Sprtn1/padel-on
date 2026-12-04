const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY}=await import('../config.js');
let sdkPromise;
function loadOfficialSDK(){
 if(globalThis.supabase?.createClient)return Promise.resolve(globalThis.supabase.createClient);
 if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=new URL('../vendor/supabase-2.117.1.js',import.meta.url).href;
  script.async=true;
  script.onload=()=>{if(globalThis.supabase?.createClient)resolve(globalThis.supabase.createClient);else{script.remove();reject(Error('Supabase SDK unavailable'))}};
  script.onerror=()=>{script.remove();reject(Error('Supabase SDK could not load'))};
  document.head.appendChild(script);
 }).catch(error=>{sdkPromise=null;throw error});
 return sdkPromise;
}
// Keep the established staff REST authentication. The SDK owns heartbeats,
// channel subscriptions and transport recovery, using only the signed-in JWT.
export function createStaffRealtime({getSession,active,onInvalidate,onConnected=()=>{},onStatus=()=>{},getAccessToken=null,loadSDK=loadOfficialSDK,now=Date.now}){
 let client=null,channel=null,owner=null,starting=false,joined=false,epoch=0,nextAttempt=0,attempts=0,lastStatus='DISCONNECTED';
 const token=()=>getAccessToken?getAccessToken():Promise.resolve(getSession()?.access_token);
 const identity=()=>getSession()?.user?.id||getSession()?.access_token||null;
 function status(value){if(lastStatus!==value){lastStatus=value;onStatus(value)}}
 function stop(retry=false){
  const old=client,oldChannel=channel;
  epoch++;starting=false;client=null;channel=null;owner=null;joined=false;
  if(old){try{if(oldChannel)Promise.resolve(old.removeChannel(oldChannel)).catch(()=>{});old.realtime.disconnect()}catch{}}
  if(retry){nextAttempt=now()+Math.min(300000,2000*2**Math.min(attempts++,8));status('RETRYING')}
  else{nextAttempt=0;attempts=0;status('DISCONNECTED')}
 }
 async function start(){
  starting=true;const generation=++epoch;const expected=identity();status('CONNECTING');
  try{
   const [createClient,jwt]=await Promise.all([loadSDK(),token()]);
   if(generation!==epoch)return;
   if(!active()||!jwt||!getSession()?.access_token){stop();return}
   const current=identity();
   if(getSession()?.user?.id&&expected!==current){stop();return}
   const instance=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
    accessToken:async()=>{if(generation!==epoch||!active()||identity()!==current)throw Error('Staff session changed');const value=await token();if(!value||generation!==epoch||identity()!==current)throw Error('Staff sign-in required');return value},
    realtime:{heartbeatIntervalMs:25000,reconnectAfterMs:tries=>Math.min(300000,2000*2**Math.min(Math.max(0,tries-1),8))}
   });
   client=instance;owner=current;
   await instance.realtime.setAuth(jwt);
   if(generation!==epoch||!active()){if(generation===epoch)stop();return}
   const subscription=instance.channel('padelon-staff-sync');
   channel=subscription;
   subscription.on('postgres_changes',{event:'INSERT',schema:'public',table:'staff_sync_events'},payload=>{
    if(generation!==epoch||!active()||!joined)return;
    onInvalidate(payload.new?.source_table||null,payload.new?.id??null);
   }).subscribe(value=>{
    if(generation!==epoch)return;
    if(value==='SUBSCRIBED'){joined=true;attempts=0;status(value);onConnected()}
    else{joined=false;status(value);if(value==='CLOSED')stop(true)}
   });
  }catch{if(generation===epoch)stop(true)}
  finally{if(generation===epoch)starting=false}
 }
 function tick(){
  if(!active()||!getSession()?.access_token){if(client||starting)stop();return}
  if(client&&getSession()?.user?.id&&owner!==identity()){stop();return}
  if(!client&&!starting&&now()>=nextAttempt)void start();
 }
 return {tick,resume:tick,stop:()=>stop(),connected:()=>joined,status:()=>lastStatus};
}
