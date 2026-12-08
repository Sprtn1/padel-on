import { createClient } from "npm:@supabase/supabase-js@2.117.1";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const failure=(message:string,status=400)=>response({message},status);
const fields="id,email,role,display_name,is_owner,suspended,created_at";
const usernamePattern=/^[a-zA-Z0-9._-]{1,64}$/;
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return failure("Method not allowed",405);
 try{
  const jwt=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if(!jwt)return failure("Sign in required",401);
  const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!secret)return failure("Account service unavailable",503);
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:identity,error:authError}=await admin.auth.getUser(jwt);
  if(authError||!identity.user)return failure("Sign in required",401);
  const {data:actor,error:actorError}=await admin.from("staff_profiles").select(fields).eq("id",identity.user.id).maybeSingle();
  if(actorError||actor?.role!=="admin"||actor.suspended)return failure("Administrator access required",403);
  const input=await req.json();
  if(input.action==="list"){
   const {data,error}=await admin.from("staff_profiles").select(fields).order("email");
   if(error)return failure("Could not load staff users",500);
   return response({users:data});
  }
  if(input.action==="suspend"){
   if(typeof input.id!=="string"||typeof input.suspended!=="boolean")return failure("Invalid suspension request");
   const {data:target,error}=await admin.from("staff_profiles").select(fields).eq("id",input.id).maybeSingle();
   if(error||!target)return failure("Account not found",404);
   if(target.is_owner||target.id===actor.id||target.role!=="staff")return failure("Only staff accounts can be suspended here",403);
   const {data:updated,error:updateError}=await admin.from("staff_profiles").update({suspended:input.suspended}).eq("id",target.id).eq("is_owner",false).eq("role","staff").select("id").maybeSingle();
   if(updateError||!updated)return failure("Could not change account status",409);
   return response({ok:true});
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
  if(target.is_owner||target.id===actor.id||(target.role!=="staff"&&!actor.is_owner))return failure("This account is protected",403);
  const domain=target.email.split("@")[1];
  if(!domain)return failure("Invalid account email",500);
  const email=username+"@"+domain;
  // Keep the profile and login address in sync. Update the profile first;
  // restore it if Auth rejects the login change. Never return passwords.
  const {data:updated,error:profileError}=await admin.from("staff_profiles").update({email,display_name:displayName}).eq("id",target.id).eq("is_owner",false).eq("email",target.email).select("id").maybeSingle();
  if(profileError||!updated)return failure("Account changed or is protected. Refresh and retry.",409);
  if(email!==target.email||password){
   const changes:{email?:string;email_confirm?:boolean;password?:string}={};
   if(email!==target.email){changes.email=email;changes.email_confirm=true;}
   if(password)changes.password=password;
   const {error}=await admin.auth.admin.updateUserById(target.id,changes);
   if(error){
    const {error:restoreError}=await admin.from("staff_profiles").update({email:target.email,display_name:target.display_name}).eq("id",target.id).eq("is_owner",false).eq("email",email);
    if(restoreError)console.error("Staff update rollback failed",target.id);
    return failure("Login update failed. Check the username or password.",409);
   }
  }
  return response({ok:true});
 }catch{return failure("Account service could not complete the request",500);}
});
