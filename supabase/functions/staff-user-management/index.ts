import { createClient } from "npm:@supabase/supabase-js@2.117.1";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const failure=(message:string,status=400)=>response({message},status);
const fields="id,email,role,display_name,is_owner,suspended,page_permissions,created_at";
const recoveryAlphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// 20 characters from 32 symbols = 100 random bits. Shown once; only the hash is kept.
const newRecoveryCode=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(b=>recoveryAlphabet[b%32]).join("");
const sha256=async(text:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,"0")).join("");
// The token was already verified by Auth; this only reads its login level.
const loginLevel=(jwt:string)=>{try{return JSON.parse(atob(jwt.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).aal;}catch{return null;}};
const usernamePattern=/^[a-zA-Z0-9._-]{1,64}$/;
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return failure("Method not allowed",405);
 try{
  const jwt=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if(!jwt)return failure("Sign in required",401);
  const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!secret)return failure("Account service unavailable",503);
  let admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:identity,error:authError}=await admin.auth.getUser(jwt);
  if(authError||!identity.user)return failure("Sign in required",401);
  const {data:actor,error:actorError}=await admin.from("staff_profiles").select(fields).eq("id",identity.user.id).maybeSingle();
  if(actorError||!actor||actor.suspended)return failure("Staff access required",403);
  const twoStep=(identity.user.factors||[]).some(f=>f.status==="verified");
  if(twoStep&&loginLevel(jwt)!=="aal2")return failure("Sign in again with your two-step code",403);
  admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{"x-padelon-audit-actor":actor.id}}});
  const input=await req.json();
  const samePassword=async(currentPassword:unknown)=>{
   const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
   if(!anonKey||typeof currentPassword!=="string"||!currentPassword||!identity.user.email)return false;
   const verifier=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data:verified,error}=await verifier.auth.signInWithPassword({email:identity.user.email,password:currentPassword});
   if(error||verified.user?.id!==actor.id)return false;
   // Revoke only the temporary reauthentication session, not the original session.
   await verifier.auth.signOut({scope:"local"});
   return true;
  };
  const audit=async(target:string,event:string)=>{const {error}=await admin.rpc("record_staff_account_event",{p_actor:actor.id,p_target:target,p_event:event});if(error)console.error("Account audit failed",event,error.code);};
  // Own-account actions, open to every active staff member.
  if(input.action==="my_account"){
   const {data,error}=await admin.from("staff_recovery_codes").select("created_at").eq("staff_id",actor.id).maybeSingle();
   if(error)return failure("Could not load your account",500);
   return response({two_step:twoStep,recovery_created_at:data?.created_at||null});
  }
  if(input.action==="own_password"){
   const next=typeof input.password==="string"?input.password:"";
   if(next.length<12||next.length>128)return failure("Password must contain 12 to 128 characters");
   if(!await samePassword(input.current_password))return failure("Current password is not correct",403);
   const {error}=await admin.auth.admin.updateUserById(actor.id,{password:next});
   if(error)return failure("The new password was not accepted. Choose a different one.",409);
   await audit(actor.id,"PASSWORD_CHANGED");
   return response({ok:true,reauthenticate:true});
  }
  if(input.action==="recovery_code"){
   if(!await samePassword(input.current_password))return failure("Current password is not correct",403);
   const code=newRecoveryCode();
   const {error}=await admin.from("staff_recovery_codes").upsert({staff_id:actor.id,code_hash:await sha256(code),created_at:new Date().toISOString()});
   if(error)return failure("Could not create a recovery code",500);
   await audit(actor.id,"RECOVERY_CODE_CREATED");
   return response({code:code.match(/.{5}/g)!.join("-")});
  }
  if(actor.role!=="admin")return failure("Administrator access required",403);
  if(input.action==="list"){
   const {data,error}=await admin.from("staff_profiles").select(fields).order("email");
   if(error)return failure("Could not load staff users",500);
   return response({users:data});
  }
  if(input.action==="permissions"){
   if(typeof input.id!=="string"||!input.permissions||typeof input.permissions!=="object"||Array.isArray(input.permissions))return failure("Invalid permissions");
   const keys=["court-timetable_view","court-timetable_manage","court-timetable_confirm","reminders_view","cafeteria-finances_view","cafeteria-finances_add","cafeteria-finances_edit","cafeteria-finances_delete","cafeteria-finances_confirm","debts_view","debts_add","debts_edit","debts_delete","private-clients_view","private-clients_add","private-clients_edit","private-clients_delete","private-clients_confirm","private-clients_freeze","team_view","team_add","team_delete","other_view","other_add","finance_view","finance_add","finance_edit","tournament_view","tournament_add","tournament_edit","tournament_confirm","consignment_view","order-counter_view","order-counter_add","reem-items_view","reem-items_add","cluba-usage_view","cluba-usage_add","dashboard_view","activity_view","reports_view","reports_export","settings_view"];
   if(Object.keys(input.permissions).some(k=>!keys.includes(k))||keys.some(k=>typeof input.permissions[k]!=="boolean")||keys.some(k=>!k.endsWith("_view")&&input.permissions[k]&&!input.permissions[k.replace(/_[^_]+$/,"_view")]))return failure("Invalid permissions");
   if(input.permissions.reminders_view&&!input.permissions['court-timetable_view'])return failure('Required parent permission missing');
   const {data:updated,error}=await admin.from("staff_profiles").update({page_permissions:input.permissions}).eq("id",input.id).eq("role","staff").eq("is_owner",false).select("id").maybeSingle();
   if(error||!updated)return failure("Only staff permissions can be changed here",403);
   return response({ok:true});
  }
  if(input.action==="suspend"){
   if(typeof input.id!=="string"||typeof input.suspended!=="boolean")return failure("Invalid suspension request");
   const {data:target,error}=await admin.from("staff_profiles").select(fields).eq("id",input.id).maybeSingle();
   if(error||!target)return failure("Account not found",404);
   if(target.is_owner||target.id===actor.id||(target.role!=="staff"&&!actor.is_owner))return failure("Only the Owner can suspend an administrator",403);
   const {data:updated,error:updateError}=await admin.from("staff_profiles").update({suspended:input.suspended}).eq("id",target.id).eq("is_owner",false).eq("role",target.role).select("id").maybeSingle();
   if(updateError||!updated)return failure("Could not change account status",409);
   return response({ok:true});
  }
  if(input.action==="role"){
   if(!actor.is_owner)return failure("Only the Owner can change roles",403);
   if(typeof input.id!=="string"||!["admin","staff"].includes(input.role))return failure("Invalid role request");
   const {data,error}=await admin.rpc("staff_owner_set_role",{p_actor:actor.id,p_target:input.id,p_role:input.role});
   if(error||data!==true)return failure("Role not changed. Refresh and check that the account is active.",409);
   return response({ok:true});
  }
  if(input.action==="transfer_ownership"){
   if(!actor.is_owner)return failure("Only the Owner can hand over ownership",403);
   if(typeof input.id!=="string")return failure("Invalid account");
   if(!await samePassword(input.current_password))return failure("Current password is not correct",403);
   const {data,error}=await admin.rpc("staff_owner_transfer",{p_actor:actor.id,p_target:input.id});
   if(error||data!==true)return failure("Ownership not changed. Choose an active administrator.",409);
   return response({ok:true});
  }
  if(input.action==="remove_two_step"){
   if(typeof input.id!=="string")return failure("Invalid account");
   const {data:target,error}=await admin.from("staff_profiles").select(fields).eq("id",input.id).maybeSingle();
   if(error||!target)return failure("Account not found",404);
   if(target.is_owner||target.id===actor.id||(target.role!=="staff"&&!actor.is_owner))return failure("This account is protected",403);
   const {data:list,error:listError}=await admin.auth.admin.mfa.listFactors({userId:target.id});
   if(listError)return failure("Could not read two-step login",500);
   for(const factor of list.factors){const {error:removeError}=await admin.auth.admin.mfa.deleteFactor({id:factor.id,userId:target.id});if(removeError)return failure("Could not remove two-step login",500);}
   if(list.factors.length)await audit(target.id,"TWO_STEP_REMOVED");
   return response({ok:true,removed:list.factors.length});
  }
  if(!["create","update"].includes(input.action))return failure("Invalid action");
  const username=typeof input.username==="string"?input.username.trim().toLowerCase():"";
  const displayName=typeof input.display_name==="string"?input.display_name.trim():"";
  const password=typeof input.password==="string"?input.password:"";
  if(!usernamePattern.test(username)||!displayName||displayName.length>80)return failure("Enter a valid username and display name");
  if((input.action==="create"||password)&&(password.length<12||password.length>128))return failure("Password must contain 12 to 128 characters");
  if(input.action==="create"){
   const email=username+"@padelon.com";
   const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});
   if(error||!data.user)return failure("Could not create login. The username may already exist.");
   const {error:profileError}=await admin.from("staff_profiles").insert({id:data.user.id,email,role:"staff",display_name:displayName,is_owner:false});
   if(profileError){
    const {error:cleanupError}=await admin.auth.admin.deleteUser(data.user.id);
    if(cleanupError)console.error("Staff creation cleanup failed",data.user.id);
    return failure("Could not create staff profile. Contact the owner if the username remains unavailable.",500);
   }
   return response({ok:true});
  }
  if(typeof input.id!=="string")return failure("Invalid staff account");
  const {data:target,error:targetError}=await admin.from("staff_profiles").select(fields).eq("id",input.id).maybeSingle();
  if(targetError||!target)return failure("Account not found",404);
  const ownerSelf=target.is_owner&&actor.is_owner&&target.id===actor.id;
  if(!ownerSelf&&(target.is_owner||target.id===actor.id||(target.role!=="staff"&&!actor.is_owner)))return failure("This account is protected",403);
  if(ownerSelf){
   if(!await samePassword(input.current_password))return failure("Current password verification failed",403);
  }
  const domain=target.email.split("@")[1];
  if(!domain)return failure("Invalid account email",500);
  const email=username+"@"+domain;
  // Keep the profile and login address in sync. Update the profile first;
  // restore it if Auth rejects the login change. Never return passwords.
  const writeProfile=async(expected:string,next:string,name:string|null)=>{
   if(ownerSelf){const {data,error}=await admin.rpc("staff_owner_self_profile",{p_actor:actor.id,p_expected_email:expected,p_email:next,p_display_name:name||target.email.split("@")[0]});return {data,error};}
   return await admin.from("staff_profiles").update({email:next,display_name:name}).eq("id",target.id).eq("is_owner",false).eq("email",expected).select("id").maybeSingle();
  };
  const {data:updated,error:profileError}=await writeProfile(target.email,email,displayName);
  if(profileError||!updated)return failure("Account changed or is protected. Refresh and retry.",409);
  if(email!==target.email||password){
   const changes:{email?:string;email_confirm?:boolean;password?:string}={};
   if(email!==target.email){changes.email=email;changes.email_confirm=true;}
   if(password)changes.password=password;
   const {error}=await admin.auth.admin.updateUserById(target.id,changes);
   if(error){
    const {error:restoreError}=await writeProfile(email,target.email,target.display_name);
    if(restoreError)console.error("Staff update rollback failed",target.id);
    return failure("Login update failed. Check the username or password.",409);
   }
  }
  if(password)await audit(target.id,"PASSWORD_CHANGED");
  return response({ok:true,reauthenticate:ownerSelf&&(email!==target.email||Boolean(password))});
 }catch{return failure("Account service could not complete the request",500);}
});
