import {createClient} from "npm:@supabase/supabase-js@2";
import {normalizeReminderPhone,reminderFirstName,reminderSchedule,buildReminder,TEMPLATE_NAMES,beirutDay,summarizeReminderHistory} from "./message.js";
const env=(k:string)=>(Deno.env.get(k)||"").trim();
const origin="https://padelon.publicvm.com";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json"}});
const uuid=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const entity="whatsapp_reminder";
const key=(legacy:string,modern:string)=>{const old=env(legacy);if(old)return old;try{const v=JSON.parse(env(modern)).default;return env(v)||v;}catch{return "";}};
Deno.serve(async req=>{
 if(req.headers.get("Origin")&&req.headers.get("Origin")!==origin)return reply({error:"Origin not allowed."},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"POST only."},405);
 try{
  const auth=req.headers.get("Authorization")||"",jwt=auth.replace(/^Bearer\s+/i,"");
  if(!/^Bearer\s+\S+$/i.test(auth))return reply({error:"Staff login required."},401);
  const url=env("SUPABASE_URL"),anon=key("SUPABASE_ANON_KEY","SUPABASE_PUBLISHABLE_KEYS"),secret=key("SUPABASE_SERVICE_ROLE_KEY","SUPABASE_SECRET_KEYS");
  if(!url||!anon||!secret)return reply({error:"Reminder service configuration incomplete."},503);
  const options={auth:{persistSession:false,autoRefreshToken:false}};
  const staff=createClient(url,anon,{...options,global:{headers:{Authorization:auth}}});
  const {data:identity,error:authError}=await staff.auth.getUser(jwt);
  if(authError||!identity.user)return reply({error:"Staff login required."},401);
  const {data:allowed,error:permissionError}=await staff.rpc("staff_has_permission",{p_permission:"court-timetable_view"});
  if(permissionError||allowed!==true)return reply({error:"Court Timetable access required."},403);
  const b=await req.json().catch(()=>null);
  if(!b||!["list","prepare","send"].includes(b.action))return reply({error:"Invalid reminder request."},400);
  if(b.action==="list"){
   const today=beirutDay(),next=new Date(today+"T12:00:00Z");next.setUTCDate(next.getUTCDate()+1);const tomorrow=next.toISOString().slice(0,10);
   // Only the two Beirut business days, read with staff RLS. Never load all historical bookings.
   const rows:any[]=[];
   for(let offset=0;;offset+=500){
    const {data,error}=await staff.from("padel_court_reservations").select("id,business_date,booking_start_time,booking_end_time,revision,status,booking_type,sport,court_number,customer_name,private_client_id,private_coach_id,external_phone,external_source,external_kind,external_alert,remote_customer_name:external_remote_snapshot->>customer_name").gte("business_date",today).lte("business_date",tomorrow).neq("status","cancelled").neq("booking_type","block").order("business_date").order("booking_start_time").order("id").range(offset,offset+499);
    if(error)return reply({error:"Reservation list unavailable."},503);
    rows.push(...data);if(data.length<500)break;
   }
   const admin=createClient(url,secret,options),byId=new Map<string,any[]>();
   // Server-only audit lookup. Never return phone, message body or unrelated log rows.
   for(let i=0;i<rows.length;i+=100){
    const ids=rows.slice(i,i+100).map(r=>r.id);
    for(let offset=0;;offset+=500){
     const {data,error}=await admin.from("audit_logs").select("entity_id,happened_at,actor_name,status:after_data->>status").eq("entity",entity).in("entity_id",ids).order("happened_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499);
     if(error)return reply({error:"Reminder history unavailable; sending is disabled until refreshed."},503);
     for(const h of data){const existing=byId.get(h.entity_id)||[];existing.push(h);byId.set(h.entity_id,existing);}
     if(data.length<500)break;
    }
   }
   const configured=!!env("WHATSAPP_ACCESS_TOKEN")&&/^\d{8,30}$/.test(env("WHATSAPP_PHONE_NUMBER_ID"))&&/^v\d{1,3}\.\d{1,2}$/.test(env("WHATSAPP_GRAPH_VERSION")||"v24.0");
   return reply({today,tomorrow,configured,rows:rows.map(r=>{
    const {remote_customer_name,external_source,external_kind,external_alert,...safe}=r;
    const fixedContact=r.external_source==="matchpoint"&&r.external_kind==="bookings"&&!r.external_alert&&r.booking_type==="reservation"&&/^.+\s+(?:season|fixed|fix) booking from \d{1,2}\/\d{1,2}\/\d{4} to \d{1,2}\/\d{1,2}\/\d{4},?\s+(?:of\s+)?\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}\.?$/iu.test(String(remote_customer_name||""));
    return {...safe,fixedContact,reminder:summarizeReminderHistory(byId.get(r.id)||[])};
   })});
  }
  if(!uuid(b.reservationId))return reply({error:"Invalid reservation."},400);
  // Reservation reads use the caller's RLS, never the elevated client.
  const {data:row,error:bookingError}=await staff.from("padel_court_reservations").select("id,business_date,booking_start_time,revision,status,booking_type,sport,customer_name,private_coach_id").eq("id",b.reservationId).maybeSingle();
  if(bookingError||!row||row.status==="cancelled"||row.booking_type==="block")return reply({error:"Reservation unavailable."},404);
  const admin=createClient(url,secret,options);
  // Only a narrow coach directory and reminder metadata are read with the service key.
  const {data:history,error:historyError}=await admin.from("audit_logs").select("id,happened_at,actor_name,status:after_data->>status").eq("entity",entity).eq("entity_id",row.id).order("happened_at",{ascending:false}).limit(20);
  if(historyError)return reply({error:"Reminder history unavailable."},503);
  const token=env("WHATSAPP_ACCESS_TOKEN"),phoneId=env("WHATSAPP_PHONE_NUMBER_ID"),version=env("WHATSAPP_GRAPH_VERSION")||"v24.0";
  const configured=!!token&&/^\d{8,30}$/.test(phoneId)&&/^v\d{1,3}\.\d{1,2}$/.test(version);
  const summary=history.map(h=>({at:h.happened_at,actor:h.actor_name,status:h.status||"unknown"}));
  if(b.action==="prepare"){
   if(row.sport!=="padel"||b.includeCoaches===false)return reply({configured,history:summary});
   const {data:coaches,error}=await admin.from("private_coaches").select("id,name").eq("active",true).order("name");
   if(error)return reply({error:"Coach directory unavailable."},503);
   return reply({configured,coaches,history:summary});
  }
  if(!configured)return reply({error:"WhatsApp is not configured yet."},503);
  if(!uuid(b.requestId)||typeof b.preview!=="string"||b.preview.length>2500)return reply({error:"Preview the reminder before sending."},400);
  const previous=history.find(h=>h.id===b.requestId);
  if(previous){if(previous.status==="accepted")return reply({accepted:true,reminder:{status:"accepted",accepted:true,at:previous.happened_at,actor:previous.actor_name}});return reply({error:"This submission was already attempted. Review history before sending again."},409);}
  if(history.some(h=>h.status==="pending"))return reply({error:"A reminder is already pending. Ask an administrator to review its status before retrying."},409);
  if(history.some(h=>["accepted","unknown"].includes(h.status))&&b.resend!==true)return reply({error:"A reminder was already submitted. Reopen the reminder and confirm an intentional resend."},409);
  const start=String(row.booking_start_time).slice(0,5);
  if(b.revision!==row.revision||b.date!==row.business_date||b.start!==start)return reply({error:"Booking changed. Reopen and preview again."},409);
  let coach="";
  if(b.kind==="private"){
   if(row.sport!=="padel"||!uuid(b.coachId))return reply({error:"Choose a valid Padel coach."},400);
   const {data:c,error}=await admin.from("private_coaches").select("name").eq("id",b.coachId).eq("active",true).maybeSingle();
   if(error||!c)return reply({error:"Coach unavailable."},400);
   coach=reminderFirstName(c.name);
  }
  let phone:string,built;
  try{phone=normalizeReminderPhone(b.phone);built=buildReminder({...b,coach},reminderSchedule(row.business_date,start));}
  catch(e){return reply({error:e instanceof Error?e.message:"Invalid reminder."},400);}
  if(built.text!==b.preview)return reply({error:"Message preview changed. Review it again."},409);
  const template=TEMPLATE_NAMES[built.key as keyof typeof TEMPLATE_NAMES];
  if(!template)return reply({error:"Template unavailable."},400);
  const {data:profile}=await admin.from("staff_profiles").select("display_name,email").eq("id",identity.user.id).maybeSingle();
  const actor=profile?.display_name||profile?.email?.split("@")[0]||"Staff";
  const meta={name:row.customer_name,business_date:row.business_date,start,reminder_type:built.key,status:"pending"};
  // Insert BEFORE sending: primary-key uniqueness prevents replay of the same confirmation.
  // Full phone number and body are never persisted in audit history.
  const {data:claim,error:claimError}=await admin.rpc("reserve_whatsapp_reminder",{p_request_id:b.requestId,p_reservation_id:row.id,p_actor:identity.user.id,p_actor_name:actor,p_data:meta,p_resend:b.resend===true});
  if(claimError)return reply({error:"Reminder safety check unavailable. Do not resend until setup is verified."},503);
  if(claim==="accepted")return reply({accepted:true});
  if(claim!=="reserved")return reply({error:"Another reminder was attempted. Reopen and review history before resending."},409);
  let status="unknown",messageId="";
  try{
   const response=await fetch("https://graph.facebook.com/"+version+"/"+phoneId+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:phone,type:"template",template:{name:template,language:{code:built.language},components:[{type:"body",parameters:built.params.map(text=>({type:"text",text}))}]}}),signal:AbortSignal.timeout(20000)});
   const result=await response.json().catch(()=>null);
   if(response.ok&&result?.messages?.[0]?.id){status="accepted";messageId=String(result.messages[0].id);}
   else if(response.status>=400&&response.status<500&&result?.error)status="failed";
  }catch{/* Network uncertainty: do not automatically retry. */}
  const {data:recorded,error:finishError}=await admin.from("audit_logs").update({action:"WHATSAPP_REMINDER_"+status.toUpperCase(),after_data:{...meta,status,...(messageId?{message_id:messageId}:{})}}).eq("id",b.requestId).select("happened_at").single();
  if(finishError||!recorded)return reply({error:"Submission outcome could not be recorded. Do not resend until an administrator reviews it."},503);
  if(status==="accepted")return reply({accepted:true,reminder:{status:"accepted",accepted:true,at:recorded.happened_at,actor}});
  return reply({error:status==="failed"?"Meta rejected the template. Check approval, language and recipient settings.":"Delivery submission is uncertain. Review history before an intentional resend."},502);
 }catch{return reply({error:"Reminder service unavailable."},500);}
});
