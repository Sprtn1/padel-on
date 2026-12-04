// Structural checks only: Supabase still verifies signatures and authorization.
function decodePart(part){
 if(!/^[A-Za-z0-9_-]+$/.test(part)||part.length%4===1)throw Error('Invalid JWT segment');
 return atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'='));
}
export function usableStaffJWT(value,session,now=Date.now()){
 if(typeof value!=='string'||value.length>16000||!session?.user?.id)return false;
 try{
  const parts=value.split('.');
  if(parts.length!==3)return false;
  const header=JSON.parse(decodePart(parts[0])),claims=JSON.parse(decodePart(parts[1]));
  if(!decodePart(parts[2])||typeof header.alg!=='string'||!header.alg||header.alg.toLowerCase()==='none')return false;
  return claims.sub===session.user.id&&claims.role==='authenticated'&&Number.isFinite(claims.exp)&&claims.exp>now/1000+15;
 }catch{return false}
}
export function realtimeAuthFailure(error){
 const msg=typeof error==='string'?error:String(error?.message||'');
 return /malformed.?jwt|invalid.?jwt|jwt.*(?:invalid|expired|malformed)|(?:invalid|expired|malformed).*token|unauthori[sz]ed|authentication|invalid.*signature/i.test(msg);
}
export function syncStatusInfo(status,online=true){
 if(!online)return {label:'Offline',tone:'offline',detail:'Internet unavailable. Live updates resume after reconnection.'};
 if(status==='SUBSCRIBED')return {label:'Live',tone:'live',detail:'Live database notifications connected.'};
 if(status==='AUTH_RETRY')return {label:'Sync delayed',tone:'warning',detail:'Live authentication is retrying. Periodic change checks remain available; use Refresh for immediate data.'};
 if(status==='CONNECTING'||status==='RETRYING')return {label:'Connecting',tone:'warning',detail:'Live updates are reconnecting. Lightweight change checks remain available.'};
 return {label:'Sync paused',tone:'offline',detail:'Live notifications are not connected. Use Refresh to retrieve current data.'};
}
