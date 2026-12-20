// Shared club templates. Read only on explicit reminder/settings access.
export const DEFAULT_REMINDER_TEMPLATES=Object.freeze({en:'Hi {{name}},\n\nJust a friendly reminder of your reservation {{date}} at {{time}}.\n\nPlease make sure to confirm your booking at least 6 hours before the scheduled session.\n\nKindly note that once confirmed, the full court fee will be charged if you fail to show up or cancel your reservation less than 6 hours before the session.\n\nThank you for your understanding and cooperation!\n\n— The Padel On Team 🎾',ar:'مرحبًا {{name}}،\n\nنود تذكيرك بموعد حجزك {{date}} الساعة {{time}}.\n\nيرجى التأكد من تأكيد الحجز قبل 6 ساعات على الأقل من موعد الجلسة.\n\nيرجى العلم أنه بعد تأكيد الحجز، سيتم استيفاء رسوم الملعب كاملةً في حال عدم الحضور أو إلغاء الحجز قبل أقل من 6 ساعات من موعد الحجز.\n\nشكرًا لتفهمك وتعاونك!\n\n— فريق Padel On 🎾',private:'⏰ Reminder ⏰\n\nYou have a session with Coach {{coach}} {{date}} at {{time}}.\nSee you on court! 🎾\n\n— The Padel On Team',debt_en:'Hi {{name}},\n\nThis is a friendly reminder that your Padel On account has an outstanding balance of {{amount}}.\n\nYou can settle it at the front desk by cash or Whish on your next visit.\n\nThank you!\n\n— The Padel On Team 🎾',debt_ar:'مرحبًا {{name}}،\n\nنود تذكيرك بأن حسابك لدى Padel On عليه مبلغ مستحق قدره {{amount}}.\n\nيمكنك تسديده في مكتب الاستقبال نقدًا أو عبر Whish في زيارتك القادمة.\n\nشكرًا لك!\n\n— فريق Padel On 🎾',bundle_en:'Hi {{name}},\n\nA quick update on your private coaching bundle: {{details}}\n\nMessage us or your coach to book your next session.\n\n— The Padel On Team 🎾',bundle_ar:'مرحبًا {{name}}،\n\nتحديث سريع حول باقة التدريب الخاصة بك: {{details}}\n\nتواصل معنا أو مع مدربك لحجز جلستك القادمة.\n\n— فريق Padel On 🎾'});
const required={en:['name','date','time'],ar:['name','date','time'],private:['coach','date','time']};
// Debt and bundle messages were added later: rows saved before then omit them and use the defaults.
const optional={debt_en:['name','amount'],debt_ar:['name','amount'],bundle_en:['name','details'],bundle_ar:['name','details']};
export const REMINDER_TEMPLATE_FIELDS=Object.freeze({...required,...optional});
export function validateReminderTemplates(value){
 const result={};
 for(const [key,fields] of Object.entries(REMINDER_TEMPLATE_FIELDS)){
  const text=String((Object.hasOwn(optional,key)&&value?.[key]==null?DEFAULT_REMINDER_TEMPLATES[key]:value?.[key])||'').trim();
  if(!text||text.length>2000)throw Error('Each message must contain 1–2000 characters.');
  const tokens=[...text.matchAll(/\{\{([a-z]+)\}\}/g)].map(m=>m[1]);
  if(fields.some(f=>!tokens.includes(f))||tokens.some(f=>!fields.includes(f))||/[{}]/.test(text.replace(/\{\{[a-z]+\}\}/g,'')))throw Error('Keep the required placeholders for '+key+': '+fields.map(x=>'{{'+x+'}}').join(', '));
  result[key]=text;
 }
 return result;
}
export function renderReminderTemplate(template,values){return template.replace(/\{\{([a-z]+)\}\}/g,(_,key)=>String(values[key]??''));}
export function createReminderTemplateStore(api,{ttl=300000,now=Date.now}={}){
 let owner='',cached=null,expires=0,pending=null;
 function reset(){owner='';cached=null;expires=0;pending=null;}
 function session(){const id=api.getSession()?.user?.id||'';if(id!==owner){reset();owner=id;}if(!id)throw Error('Sign in to access reminder templates.');return id;}
 async function load(force=false){
  const id=session();if(!force&&cached&&expires>now())return cached;if(pending)return pending;
  const task=(async()=>{const rows=await api.listAll('manual_whatsapp_templates','id=eq.1',{select:'id,templates,revision',cache:false});if(session()!==id)throw Error('Session changed.');const row=rows?.[0];if(!row||!Number.isInteger(row.revision))throw Error('Reminder templates are not available.');cached={templates:row.templates===null?DEFAULT_REMINDER_TEMPLATES:validateReminderTemplates(row.templates),revision:row.revision};expires=now()+ttl;return cached;})();
  pending=task;try{return await task;}finally{if(pending===task)pending=null;}
 }
 async function save(value,revision){const id=session(),templates=validateReminderTemplates(value);
  const rows=await api.request('PATCH','manual_whatsapp_templates?id=eq.1&revision=eq.'+encodeURIComponent(revision),{templates,revision:revision+1});
  if(session()!==id)throw Error('Session changed.');
  if(!Array.isArray(rows)||rows.length!==1||rows[0].revision!==revision+1){cached=null;expires=0;throw Error('Templates changed or could not be saved. Reload before editing again.');}
  cached={templates,revision:revision+1};expires=now()+ttl;return cached;
 }
 return {load,save,reset};
}
