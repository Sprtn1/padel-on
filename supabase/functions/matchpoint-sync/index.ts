// Supabase Cron endpoint. Credentials stay in Vault and this server runtime.
import {runMatchPointSync,matchpointLebanonSlot} from "../../../scripts/matchpoint-sync.mjs";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(value:object,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const root="https://qonscbdbawmvhcdfcvlo.supabase.co";
const syncEnv=(cfg:any,service:string)=>({MATCHPOINT_ENABLED:"true",MATCHPOINT_FEEDS:"bookings",MATCHPOINT_EXTENDED_SCAN:"false",
 MATCHPOINT_LOOKAHEAD_DAYS:"7",MATCHPOINT_HOST:"https://padelon-lb.matchpoint.com.es",
 MATCHPOINT_API_TOKEN:cfg.token,MATCHPOINT_COURT_MAP_JSON:JSON.stringify(cfg.map),
 MATCHPOINT_CENTER_CODE:cfg.center||"",SUPABASE_URL:root,SUPABASE_SERVICE_ROLE_KEY:service});
const syncLogger={log:(...args:unknown[])=>console.log(...args),warn:()=>console.warn("MatchPoint import warning")};

// Staff "Sync now": the signed-in user's own JWT reserves one of today's
// 10 manual syncs in the database (permission and limit enforced there).
async function manualSync(req:Request,jwt:string,service:string,headers:Record<string,string>){
 // Prefer the key the app itself uses; fall back to the runtime anon key.
 const anon=req.headers.get("apikey")||Deno.env.get("SUPABASE_ANON_KEY")||"";
 if(!anon)return json({message:"Sync service unavailable"},503);
 const reserve=await fetch(root+"/rest/v1/rpc/matchpoint_request_manual_sync",{
  method:"POST",headers:{apikey:anon,Authorization:"Bearer "+jwt,"Content-Type":"application/json"},body:"{}",redirect:"error"
 });
 const reserved=await reserve.json().catch(()=>null);
 if(reserve.status===401)return json({message:"Sign in required"},401);
 if(!reserve.ok)return json({message:reserved?.code==="42501"?"You do not have permission to sync MatchPoint.":"Could not start a MatchPoint sync"},reserve.status===403||reserved?.code==="42501"?403:503);
 if(!reserved?.ok)return json({message:"Today's 10 manual MatchPoint syncs are used up. Automatic syncs continue every 30 minutes.",used:reserved?.used??10,limit:reserved?.limit??10},429);
 const usage={used:reserved.used,limit:reserved.limit};
 const res=await fetch(root+"/rest/v1/rpc/matchpoint_get_manual_sync_config",{method:"POST",headers,body:JSON.stringify({p_request_id:reserved.request_id}),redirect:"error"});
 const cfg=res.ok?await res.json():null;
 if(!cfg)return json({message:"MatchPoint sync is not configured",...usage},503);
 if(cfg.paused!==false)return json({message:"MatchPoint sync is paused",...usage},409);
 const result=await runMatchPointSync({env:syncEnv(cfg,service),now:new Date(),logger:syncLogger,manualRequestId:reserved.request_id});
 return json({...result,...usage},result?.writeFailures?503:200);
}

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const timestamp=req.headers.get("X-Padelon-Cron-Time");
 const signature=req.headers.get("X-Padelon-Cron-Signature");
 const jwt=!timestamp&&!signature?req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1]:null;
 if(!jwt&&(!timestamp||!/^\d{10}$/.test(timestamp)||!signature||!(/^[0-9a-f]{64}$/.test(signature))))return json({error:"Unauthorized"},401);
 const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!service)return json({error:"Server credential unavailable"},503);
 const headers={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
 try{
  if(jwt)return await manualSync(req,jwt,service,headers);
  // Retry only transient configuration-fetch failures, BEFORE making any MatchPoint API request.
  // Retrying here never consumes another MatchPoint query claim or reservation write.
  let res:Response|null=null;
  for(let attempt=1;attempt<=3;attempt++){
    if(attempt>1)await new Promise<void>(resolve=>setTimeout(resolve,attempt===2?1000:3000));
    try{
      res=await fetch(root+"/rest/v1/rpc/matchpoint_get_cron_config",{
        method:"POST",headers,body:JSON.stringify({p_timestamp:timestamp,p_signature:signature}),redirect:"error"
      });
    }catch{
      res=null;
    }
    // Successful or non-transient responses (e.g. invalid authentication) are not retried.
    if(res?.ok||(res&&res.status<500))break;
    if(attempt<3)console.warn("MatchPoint sync configuration fetch retry",{
      attempt,status:res?.status??"network"
    });
  }
  if(!res?.ok)return json({error:"Server configuration unavailable"},503);
  const cfg=await res.json();
  if(!cfg)return json({error:"Unauthorized or not configured"},401);
  if(cfg.paused!==false)return json({skipped:true,reason:"paused"});
  const now=new Date();
  if(!matchpointLebanonSlot(now))return json({skipped:true,reason:"outside_venue_hours"});
  // Only schedule/court metadata; existing importer enforces quota and protects finance.
  const result=await runMatchPointSync({env:syncEnv(cfg,service),now,logger:syncLogger});
  return json(result,result?.writeFailures?503:200);
 }catch(err){
  // Never echo provider bodies, configuration credentials, or customer data.
  const detail=err instanceof Error?err.message:"";
  if(detail.includes("daily quota or local time-slot already used"))return json(jwt?{message:"This manual sync request already ran or expired. Try again."}:{skipped:true,reason:"quota_or_duplicate"},jwt?409:200);
  const statusMatch=detail.match(/MatchPoint bookings HTTP (\d{3})/);
  const safe=statusMatch?"MatchPoint provider HTTP "+statusMatch[1]:"MatchPoint synchronization failed; inspect backend logs";
  console.error(safe);
  // Preserve last successful sync timestamp and existing review issues.
  await fetch(root+"/rest/v1/matchpoint_sync_status?id=eq.1",{method:"PATCH",headers,body:JSON.stringify({last_error:safe})}).catch(()=>{});
  return json(jwt?{message:safe}:{error:safe},503);
 }
});
