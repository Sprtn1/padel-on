const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY}=await import(`../config.js?v=${new URL(import.meta.url).searchParams.get('v') || Date.now().toString(36)}`);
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
// Never substitute the public API key for the signed-in staff token.
import {usableStaffJWT,realtimeAuthFailure} from './realtime-auth.js';
export {syncStatusInfo} from './realtime-auth.js';
const AUTH_RETRY_MIN=60000,MAX_RETRY=300000,RENEW_INTERVAL=300000,RECOVERY_WINDOW=60000;
export function createStaffRealtime({getSession,active,onInvalidate,onConnected=()=>{},onStatus=()=>{},getAccessToken=null,refreshSession=null,loadSDK=loadOfficialSDK,now=Date.now}){
 let client=null,channel=null,owner=null,starting=false,joined=false,epoch=0,nextAttempt=0,attempts=0,lastStatus='DISCONNECTED';
 let retryOwner=null,lastRenew=-Infinity,renewOnRetry=false,recoverBy=0,joinedAt=null;
 const token=()=>getAccessToken?getAccessToken():Promise.resolve(getSession()?.access_token);
 const identity=()=>getSession()?.user?.id||null;
 function status(value){if(lastStatus!==value){lastStatus=value;onStatus(value)}}
 function discard(){
  const old=client,oldChannel=channel;
  epoch++;starting=false;client=null;channel=null;owner=null;joined=false;recoverBy=0;joinedAt=null;
  if(old){
   try{if(oldChannel)Promise.resolve(old.removeChannel(oldChannel)).catch(()=>{});}catch{}
   try{Promise.resolve(old.realtime.disconnect()).catch(()=>{});}catch{}
  }
 }
 function pause(){discard();status('DISCONNECTED')}
 function fail(auth=false){
  discard();
  nextAttempt=now()+Math.min(MAX_RETRY,Math.max(auth?AUTH_RETRY_MIN:2000,2000*2**Math.min(attempts++,8)));
  if(auth)renewOnRetry=true;
  status(auth?'AUTH_RETRY':'RETRYING');
 }
 function owns(generation,expected){return generation===epoch&&active()&&identity()===expected}
 async function validatedToken(generation,expected,{allowRenew=false}={}){
  if(!owns(generation,expected))throw Error('Staff session changed');
  let value=await token();
  if(!owns(generation,expected))throw Error('Staff session changed');
  if(allowRenew&&refreshSession&&getSession()?.refresh_token&&now()-lastRenew>=RENEW_INTERVAL&&(renewOnRetry||!usableStaffJWT(value,getSession(),now()))){
   lastRenew=now();renewOnRetry=false;
   await refreshSession();
   if(!owns(generation,expected))throw Error('Staff session changed');
   value=await token();
  }
  if(!owns(generation,expected)||!usableStaffJWT(value,getSession(),now()))throw Error('Invalid staff authentication token');
  return value;
 }
 async function start(){
  starting=true;const generation=++epoch;const expected=identity();status('CONNECTING');
  try{
   const [createClient,jwt]=await Promise.all([loadSDK(),validatedToken(generation,expected,{allowRenew:true})]);
   if(!owns(generation,expected)){if(generation===epoch)pause();return}
   const provider=async()=>{
    try{return await validatedToken(generation,expected)}
    catch(error){if(owns(generation,expected))fail(true);throw Error('Staff authentication unavailable')}
   };
   const instance=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
    accessToken:provider,
    // Override the SDK's default token callback too, so a missing staff session
    // cannot fall back to the publishable API key.
    realtime:{accessToken:provider,heartbeatIntervalMs:25000,reconnectAfterMs:tries=>Math.min(MAX_RETRY,2000*2**Math.min(Math.max(0,tries-1),8))}
   });
   if(!owns(generation,expected)){try{Promise.resolve(instance.realtime.disconnect()).catch(()=>{})}catch{}return}
   client=instance;owner=expected;
   await instance.realtime.setAuth(jwt);
   if(!owns(generation,expected)){if(generation===epoch)pause();return}
   const subscription=instance.channel('padelon-staff-sync');
   channel=subscription;
   subscription.on('postgres_changes',{event:'INSERT',schema:'public',table:'staff_sync_events'},payload=>{
    if(!owns(generation,expected)||!joined)return;
    onInvalidate(payload.new?.source_table||null,payload.new?.id??null);
   }).subscribe((value,error)=>{
    if(!owns(generation,expected))return;
    if(value==='SUBSCRIBED'){if(!joined)joinedAt=now();joined=true;recoverBy=0;renewOnRetry=false;status(value);onConnected()}
    else if(['CLOSED','CHANNEL_ERROR','TIMED_OUT'].includes(value)){
     const auth=realtimeAuthFailure(error);
     if(auth||value==='CLOSED'){fail(auth);return}
     // The SDK automatically rejoins errored/timed-out channels. Give it a
     // bounded recovery window before tearing down the entire client.
     joined=false;joinedAt=null;
     if(!recoverBy)recoverBy=now()+RECOVERY_WINDOW;
     status('RETRYING');
    }
   });
  }catch(error){if(generation===epoch)fail(realtimeAuthFailure(error)||!usableStaffJWT(getSession()?.access_token,getSession(),now()))}
  finally{if(generation===epoch)starting=false}
 }
 function tick(){
  const current=identity();
  if(retryOwner!==current){if(client||starting)pause();retryOwner=current;nextAttempt=0;attempts=0;lastRenew=-Infinity;renewOnRetry=false}
  if(!active()||!getSession()?.access_token||!current){if(client||starting||lastStatus!=='DISCONNECTED')pause();return}
  if(client&&owner!==current){pause();return}
  if(joined&&joinedAt!==null&&now()-joinedAt>=RECOVERY_WINDOW)attempts=0;
  if(client&&recoverBy&&now()>=recoverBy){fail(false);return}
  if(!client&&!starting&&now()>=nextAttempt)void start();
  else if(!client&&!starting&&lastStatus==='DISCONNECTED')status(renewOnRetry?'AUTH_RETRY':'RETRYING');
 }
 return {tick,resume:tick,stop:pause,connected:()=>joined,status:()=>lastStatus};
}
