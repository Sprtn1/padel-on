// "Forgot password" without email: a one-time recovery code created earlier by the
// account holder sets a new password and removes two-step login.
// Public endpoint (the caller cannot sign in). The code carries 100 random bits, so
// it cannot be guessed; every failure returns the same answer.
import { createClient } from "npm:@supabase/supabase-js@2.117.1";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const failure=(message:string,status=400)=>response({message},status);
const refused="This email and recovery code do not match an active account.";
const sha256=async(text:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,"0")).join("");
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return failure("Method not allowed",405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!secret)return failure("Account service unavailable",503);
  const input=await req.json();
  const email=typeof input.email==="string"?input.email.trim().toLowerCase():"";
  const code=typeof input.code==="string"?input.code.toUpperCase().replace(/[\s-]/g,""):"";
  const password=typeof input.password==="string"?input.password:"";
  if(password.length<12||password.length>128)return failure("Password must contain 12 to 128 characters");
  // Checked before any database read, so malformed guesses cost nothing.
  if(!email||email.length>254||!/^[A-HJ-NP-Z2-9]{20}$/.test(code))return failure(refused,403);
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:account,error}=await admin.from("staff_profiles").select("id").eq("email",email).eq("suspended",false).maybeSingle();
  if(error)return failure("Account service unavailable",503);
  if(!account)return failure(refused,403);
  // Deleting the row claims the code, so it works once even if submitted twice.
  const hash=await sha256(code);
  const {data:claimed,error:claimError}=await admin.from("staff_recovery_codes").delete().eq("staff_id",account.id).eq("code_hash",hash).select("staff_id,created_at").maybeSingle();
  if(claimError)return failure("Account service unavailable",503);
  if(!claimed)return failure(refused,403);
  const {error:updateError}=await admin.auth.admin.updateUserById(account.id,{password});
  if(updateError){
   const {error:restoreError}=await admin.from("staff_recovery_codes").insert({staff_id:account.id,code_hash:hash,created_at:claimed.created_at});
   if(restoreError)console.error("Recovery code restore failed",account.id);
   return failure("The new password was not accepted. Choose a different one.",409);
  }
  const {data:factors,error:factorError}=await admin.auth.admin.mfa.listFactors({userId:account.id});
  let twoStepRemoved=!factorError;
  for(const factor of factors?.factors||[]){
   const {error:removeError}=await admin.auth.admin.mfa.deleteFactor({id:factor.id,userId:account.id});
   if(removeError)twoStepRemoved=false;
  }
  if(!twoStepRemoved)console.error("Two-step removal failed",account.id);
  const {error:auditError}=await admin.rpc("record_staff_account_event",{p_actor:account.id,p_target:account.id,p_event:"RECOVERY_CODE_USED"});
  if(auditError)console.error("Recovery audit failed",auditError.code);
  return response({ok:true,two_step_removed:twoStepRemoved});
 }catch{return failure("Account service could not complete the request",500);}
});
