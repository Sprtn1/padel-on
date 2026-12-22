// Session-scoped shared reminder name memory: only indexed lookups for relevant
// bookings, no reads on startup, no polling, no localStorage or realtime.
import {capitalizeFirstName,normalizeWhatsAppPhone,reminderFirstName,reminderArabicName,confirmManualReminder} from './whatsapp-reminders.js?v=20261222-reminder-names';
const clean=value=>String(value??'').trim().normalize('NFC');
export const nameKey=value=>{
 const first=reminderFirstName(clean(value));
 return /^[\p{Script=Latin}][\p{Script=Latin}\p{M}'’-]{0,59}$/u.test(first)?first.toLowerCase():'';
};
export function phoneKey(value){try{return normalizeWhatsAppPhone(value)}catch{return '';}}
const validArabic=value=>value.length<=60&&/\p{Script=Arabic}/u.test(value)&&!/[\r\n\t]/.test(value);
export function createReminderNameMemory(api,{ttl=300000,now=Date.now}={}){
 const contacts=new Map(),dictionary=new Map(),pending=new Map();
 let owner='',epoch=0;
 function reset(){epoch++;owner='';contacts.clear();dictionary.clear();pending.clear();}
 function session(){const id=api.getSession()?.user?.id||'';if(id!==owner){reset();owner=id;}return id;}
 function get(map,key){const entry=map.get(key);return entry&&entry.until>now()?entry.value:undefined;}
 function put(map,key,value){if(!key)return;map.delete(key);map.set(key,{value,until:now()+ttl});while(map.size>500)map.delete(map.keys().next().value);}
 function contact(phone){return get(contacts,phoneKey(phone));}
 function learned(name){return get(dictionary,nameKey(name));}
 function arabicFor(name){return learned(name)||reminderArabicName(name);}
 function resolve(draft){
  session();
  const known=contact(draft.phone),name=capitalizeFirstName(known?.english_name||draft.name);
  return {...draft,name,arabicName:known?.arabic_name||arabicFor(name)};
 }
 async function load(drafts){
  const id=session();if(!id)return;
  const phones=[...new Set(drafts.map(d=>phoneKey(d.phone)).filter(Boolean))].filter(k=>get(contacts,k)===undefined);
  const names=[...new Set(drafts.map(d=>nameKey(d.name)).filter(Boolean))].filter(k=>get(dictionary,k)===undefined);
  // For a cached phone, its English name can differ from the booking spelling.
  for(const d of drafts){const key=nameKey(contact(d.phone)?.english_name);if(key&&get(dictionary,key)===undefined&&!names.includes(key))names.push(key);}
  const ticket=epoch;
  for(let i=0;i<Math.max(phones.length,names.length);i+=150){
   const p=phones.slice(i,i+150).sort(),n=names.slice(i,i+150).sort(),key=JSON.stringify([p,n]);
   if(!pending.has(key)){
    const task=(async()=>{
     const data=await api.rpc('reminder_names_lookup',{p_phones:p,p_names:n});
     if(session()!==id||epoch!==ticket)return;
     if(!Array.isArray(data?.contacts)||!Array.isArray(data?.dictionary))throw Error('Saved names unavailable.');
     const found=new Map(data.contacts.map(c=>[c.phone,c]));
     const words=new Map(data.dictionary.map(c=>[c.english_key,c.arabic_name]));
     for(const k of p)put(contacts,k,found.get(k)||null);
     for(const k of new Set([...n,...data.contacts.map(c=>nameKey(c.english_name)),...words.keys()]))put(dictionary,k,words.get(k)||null);
    })().finally(()=>{if(pending.get(key)===task)pending.delete(key);});
    pending.set(key,task);
   }
   await pending.get(key);
   if(session()!==id||epoch!==ticket)return;
  }
 }
 // A staff-confirmed reservation may remember its English name and the explicitly
 // edited Arabic spelling. Generic transliterations never become dictionary entries.
 async function confirm(row,draft,editedArabic,fallback=confirmManualReminder){
  const id=session(),ticket=epoch;
  if(!id||draft?.type!=='reservation')return fallback(api,row);
  const phone=phoneKey(draft.phone),english=capitalizeFirstName(clean(draft.name).replace(/\s+/g,' ')),key=nameKey(english);
  if(english.length>60||!key)return fallback(api,row);
  const ar=clean(draft.arabicName);
  const correction=Boolean(editedArabic&&draft.language!=='en'&&validArabic(ar)&&key);
  const known=contact(phone);
  const saveContact=Boolean(phone&&key&&(capitalizeFirstName(known?.english_name)!==english||(correction&&known?.arabic_name!==ar)));
  const saveWord=correction&&learned(english)!==ar;
  if(!saveContact&&!saveWord)return fallback(api,row);
  const result=await api.rpc('confirm_manual_reminder_with_names',{
   p_reservation_id:row.id,p_booking_revision:row.revision,p_phone:saveContact?phone:null,
   p_english_name:english,p_arabic_name:correction?ar:null,p_learn:saveWord
  });
  if(!result?.confirmed_at||result.booking_revision!==row.revision)throw Error('Confirmation could not be verified. Refresh the reminders page.');
  if(session()===id&&epoch===ticket){
   if(saveContact)put(contacts,phone,{phone,english_name:english,arabic_name:correction?ar:(nameKey(known?.english_name)===key?known?.arabic_name||null:null)});
   if(saveWord)put(dictionary,key,ar);
  }
  return result;
 }
 return {load,resolve,arabicFor,confirm,reset};
}
