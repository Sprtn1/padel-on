import {DEFAULT_REMINDER_TEMPLATES,renderReminderTemplate} from './reminder-templates.js';
import {capitalizeFirstName,capitalizeNameField,normalizeWhatsAppPhone,reminderFirstName,reminderArabicName,beirutDay,openWhatsAppDraft,whatsappOpenLabel,whatsappHandoffNotice} from './whatsapp-reminders.js?v=20261222-reminder-names';
import {privateBundleGroups,activePrivateBundle,privateBundleExpiry} from './private-history.js';

// Debt and coaching-bundle reminders. Staff open each WhatsApp draft and press Send themselves;
// nothing is sent automatically. Lists are built from debt/private data the app already loads.
export const DEBT_DUE_DAYS=14;
export const BUNDLE_LOW_SESSIONS=2;
export const REMINDER_COOLDOWN_DAYS=7;
export const ACCOUNT_REMINDER_KINDS=Object.freeze(['debt','pt_debt','bundle']);
const isDebt=kind=>kind==='debt'||kind==='pt_debt';

const dayMs=86400000;
const validDay=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value??''));
export function daysBetween(later,earlier){
 if(!validDay(later)||!validDay(earlier))return null;
 return Math.round((Date.parse(later+'T00:00:00Z')-Date.parse(earlier+'T00:00:00Z'))/dayMs);
}
const monthsEn=['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthsAr=['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];
export function reminderDateText(date,language='en'){
 if(!validDay(date))return '';
 const [y,m,d]=date.split('-').map(Number);
 return d+' '+(language==='ar'?monthsAr:monthsEn)[m-1]+' '+y;
}
export const reminderAmount=cents=>'$'+(Number(cents)/100).toFixed(2);

// The latest send for one account. A bundle cooldown applies only to the same bundle.
export function reminderLogIndex(rows){
 const index=new Map();
 for(const row of Array.isArray(rows)?rows:[])if(row?.account_id&&row.sent_at)index.set(row.account_id,row);
 return index;
}
export function reminderCooldown(entry,cycleKey,today){
 if(!entry?.sent_at||String(entry.cycle_key??'')!==String(cycleKey??''))return {lastSent:null,coolingDown:false};
 const sentDay=beirutDay(new Date(entry.sent_at)),ago=daysBetween(today,sentDay);
 return {lastSent:entry.sent_at,sentDaysAgo:ago,coolingDown:ago!==null&&ago<REMINDER_COOLDOWN_DAYS};
}

// Cafeteria accounts that still owe money DEBT_DUE_DAYS or more after their latest charge.
export function debtReminderCandidates(people,entries,log,today){
 const totals=new Map();
 for(const e of Array.isArray(entries)?entries:[]){
  if(e.voided_at||!['charge','payment'].includes(e.entry_type))continue;
  const n=Number(e.amount_cents);if(!Number.isSafeInteger(n)||n<=0)continue;
  const t=totals.get(e.person_id)||{cents:0,lastCharge:''};
  t.cents+=e.entry_type==='charge'?n:-n;
  if(e.entry_type==='charge'&&validDay(e.entry_date)&&e.entry_date>t.lastCharge)t.lastCharge=e.entry_date;
  totals.set(e.person_id,t);
 }
 const sent=reminderLogIndex(log),out=[];
 for(const p of Array.isArray(people)?people:[]){
  if(p.deleted_at)continue;
  const t=totals.get(p.id);if(!t||t.cents<=0||!t.lastCharge)continue;
  const daysSince=daysBetween(today,t.lastCharge);if(daysSince===null||daysSince<DEBT_DUE_DAYS)continue;
  out.push({kind:'debt',id:p.id,name:p.name,contact:p.contact||'',cycleKey:'',cents:t.cents,lastCharge:t.lastCharge,daysSince,...reminderCooldown(sent.get(p.id),'',today)});
 }
 return out.sort((a,b)=>b.daysSince-a.daysSince||b.cents-a.cents||String(a.name).localeCompare(String(b.name)));
}

// Private coaching accounts with a negative balance (signed credit: opening + deposits + payments
// - session fees) DEBT_DUE_DAYS or more after their latest session charge.
export function ptDebtReminderCandidates(clients,entries,log,today){
 const totals=new Map();
 for(const e of Array.isArray(entries)?entries:[]){
  if(e.voided_at)continue;
  const delta=Number(e.deposit_cents||0)+Number(e.paid_cents||0)-Number(e.session_fee_cents||0);
  if(!Number.isSafeInteger(delta))continue;
  const t=totals.get(e.client_id)||{delta:0,lastCharge:''};
  t.delta+=delta;
  if(Number(e.session_fee_cents)>0&&validDay(e.entry_date)&&e.entry_date>t.lastCharge)t.lastCharge=e.entry_date;
  totals.set(e.client_id,t);
 }
 const sent=reminderLogIndex(log),out=[];
 for(const c of Array.isArray(clients)?clients:[]){
  if(c.deleted_at)continue;
  const t=totals.get(c.id)||{delta:0,lastCharge:''},balance=Number(c.opening_balance_cents||0)+t.delta;
  if(!Number.isSafeInteger(balance)||balance>=0)continue;
  // An opening debt with no recorded session since is already overdue.
  const daysSince=t.lastCharge?daysBetween(today,t.lastCharge):null;
  if(daysSince!==null&&daysSince<DEBT_DUE_DAYS)continue;
  out.push({kind:'pt_debt',id:c.id,name:c.name,contact:c.contact||'',cycleKey:'',cents:-balance,lastCharge:t.lastCharge,daysSince,...reminderCooldown(sent.get(c.id),'',today)});
 }
 return out.sort((a,b)=>(b.daysSince??1e6)-(a.daysSince??1e6)||b.cents-a.cents||String(a.name).localeCompare(String(b.name)));
}

// Active 6/12-session bundles that are nearly used up or within the existing expiry warning
// (expiring or grace). Frozen bundles and bundles past grace (admin review) are left out.
export function bundleReminderCandidates(clients,entries,log,today){
 const byClient=new Map();
 for(const e of Array.isArray(entries)?entries:[]){
  if(e.voided_at||String(e.entry_date)>today)continue;
  if(!byClient.has(e.client_id))byClient.set(e.client_id,[]);
  byClient.get(e.client_id).push(e);
 }
 const sent=reminderLogIndex(log),out=[];
 for(const c of Array.isArray(clients)?clients:[]){
  if(c.deleted_at||c.active===false)continue;
  const group=activePrivateBundle(privateBundleGroups(byClient.get(c.id)||[],c.opening_balance_cents));
  if(!group?.id)continue;
  const expiry=privateBundleExpiry(group,today,c.bundle_freeze_history);
  if(!expiry||expiry.status==='frozen'||expiry.status==='review')continue;
  const remaining=group.size-group.sessions,low=remaining<=BUNDLE_LOW_SESSIONS,expiring=['expiring','grace'].includes(expiry.status);
  if(!low&&!expiring)continue;
  out.push({kind:'bundle',id:c.id,name:c.name,contact:c.contact||'',cycleKey:String(group.id),remaining,size:group.size,sessions:group.sessions,expires:expiry.expires,status:expiry.status,daysLeft:expiry.daysLeft,low,expiring,...reminderCooldown(sent.get(c.id),String(group.id),today)});
 }
 return out.sort((a,b)=>(a.expiring?a.daysLeft:99)-(b.expiring?b.daysLeft:99)||a.remaining-b.remaining||String(a.name).localeCompare(String(b.name)));
}

const sessionsEn=n=>n===1?'session':'sessions';
export function bundleDetails(candidate,language='en'){
 const {remaining:n,size,status,expires}=candidate;
 if(language==='ar'){
  const date=reminderDateText(expires,'ar');
  if(status==='grace')return 'انتهت صلاحية باقتك في '+date+'، ولا يزال لديك '+n+' من أصل '+size+' جلسات غير مستخدمة.';
  if(status==='expiring')return 'تنتهي صلاحية باقتك في '+date+'، ولا يزال لديك '+n+' من أصل '+size+' جلسات.';
  return 'تبقّى لك '+n+' من أصل '+size+' جلسات.';
 }
 const date=reminderDateText(expires,'en');
 if(status==='grace')return 'your bundle expired on '+date+', and you still have '+n+' of '+size+' '+sessionsEn(size)+' unused.';
 if(status==='expiring')return 'your bundle expires on '+date+', and you still have '+n+' of '+size+' '+sessionsEn(size)+' left.';
 return 'you have '+n+' '+sessionsEn(n)+' left out of '+size+'.';
}
function cleanName(value,label,ar=false){const s=String(value??'').trim();if(!s||s.length>60||/[\r\n\t]/.test(s)||!/\p{L}/u.test(s)||(ar&&!/[\u0600-\u06ff]/.test(s)))throw Error('Enter '+label+'.');return s;}
export function buildAccountReminder(candidate,{language='both',name='',arabicName='',templates=DEFAULT_REMINDER_TEMPLATES}={}){
 if(!ACCOUNT_REMINDER_KINDS.includes(candidate?.kind))throw Error('Choose a debt or bundle reminder.');
 if(!['en','ar','both'].includes(language))throw Error('Select a language.');
 const t={...DEFAULT_REMINDER_TEMPLATES,...templates};
 const en=language!=='ar'?capitalizeFirstName(cleanName(name,'the customer’s English first name')):'',ar=language!=='en'?cleanName(arabicName,'the customer’s Arabic first name',true):'';
 const render=lang=>{
  const values={name:lang==='ar'?ar:en};
  if(isDebt(candidate.kind)){
   if(!Number.isSafeInteger(candidate.cents)||candidate.cents<=0)throw Error('This account no longer owes money. Refresh.');
   values.amount=reminderAmount(candidate.cents);
  }else values.details=bundleDetails(candidate,lang);
  return renderReminderTemplate(t[(isDebt(candidate.kind)?'debt':'bundle')+'_'+lang],values);
 };
 return language==='both'?render('en')+'\n\n'+render('ar'):render(language);
}

// Save a typed number only when the account has none, or holds a different valid phone.
// Free-text contacts (emails, notes) are never overwritten.
export function shouldSaveContact(existing,typed){
 let next;try{next=normalizeWhatsAppPhone(typed);}catch{return false;}
 const current=String(existing??'').trim();
 if(!current)return true;
 try{return normalizeWhatsAppPhone(current)!==next;}catch{return false;}
}
export function contactPhone(contact){try{return normalizeWhatsAppPhone(contact);}catch{return '';}}

export async function confirmAccountReminder(api,candidate,{phone='',saveContact=false}={}){
 if(!ACCOUNT_REMINDER_KINDS.includes(candidate?.kind)||!candidate.id)throw Error('Refresh the reminders list before confirming.');
 const digits=saveContact?normalizeWhatsAppPhone(phone):'';
 const result=await api.rpc('confirm_account_whatsapp_reminder',{p_kind:candidate.kind,p_account_id:candidate.id,p_cycle_key:candidate.cycleKey||'',p_phone:digits?'+'+digits:'',p_save_contact:Boolean(digits)});
 if(!result?.sent_at)throw Error('Confirmation could not be verified. Refresh the reminders page.');
 return result;
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LABELS={debt:{title:'Unpaid cafeteria balances',item:'account',noun:'Debts'},pt_debt:{title:'Unpaid private session balances',item:'client',noun:'PT debts'},bundle:{title:'Coaching bundles',item:'bundle',noun:'Bundles'}};

// The Debts / Bundles views of the Reminders page. `source(kind)` returns already-loaded
// {people,entries} or {clients,entries}, or null while loading; `ensure(kind)` loads them once.
export function createAccountReminders({api,today,allowedKind,source,ensure,rerender,toast=()=>{},loadTemplates=null,openDraft=openWhatsAppDraft,confirm=confirmAccountReminder,approveResend=message=>globalThis.confirm?.(message)??true}){
 const state={debt:null,pt_debt:null,bundle:null};
 let selected=null,seq=0;
 const blank=()=>({log:null,loading:false,error:'',filter:'due',saved:new Map()});
 function reset(){seq++;state.debt=null;state.pt_debt=null;state.bundle=null;selected=null;}
 const active=kind=>Boolean(allowedKind(kind)&&api.getSession()?.access_token);
 async function load(kind,force=false){
  if(!active(kind))return;
  const s=state[kind]||(state[kind]=blank());
  if(s.loading||(s.log&&!force))return;
  const ticket=++seq;s.loading=true;s.error='';selected=null;rerender();
  try{
   // A tiny, uncached read of the send log (one row per reminded account) plus the
   // debt/private datasets the app already shares and keeps fresh.
   const [log]=await Promise.all([
    api.listAll('account_whatsapp_reminders','kind=eq.'+kind,{select:'account_id,cycle_key,sent_at',cache:false}),
    ensure(kind,force)
   ]);
   if(ticket!==seq||!active(kind))return;
   if(!Array.isArray(log))throw Error('Reminder history unavailable.');
   if(!source(kind))throw Error(kind==='debt'?'Cafeteria debts are unavailable.':'Private sessions are unavailable.');
   s.log=log;
  }catch(e){if(ticket===seq)s.error=e.message||'Could not load reminders.';}
  finally{if(ticket===seq){s.loading=false;rerender();}}
 }
 function candidates(kind){
  const s=state[kind],data=source(kind);
  if(!s?.log||!data)return null;
  const day=today();
  const list=kind==='debt'?debtReminderCandidates(data.people,data.entries,s.log,day):kind==='pt_debt'?ptDebtReminderCandidates(data.clients,data.entries,s.log,day):bundleReminderCandidates(data.clients,data.entries,s.log,day);
  return list.map(c=>s.saved.has(c.id)?{...c,contact:s.saved.get(c.id)}:c);
 }
 function open(kind,id){
  const c=(candidates(kind)||[]).find(x=>x.id===id);
  if(!c)throw Error('This account no longer needs a reminder. Refresh.');
  const name=reminderFirstName(c.name);
  const current={candidate:c,draft:{language:'both',name,arabicName:reminderArabicName(name),phone:contactPhone(c.contact)?c.contact:''},saveContact:true,opened:false,opening:false,saving:false,busy:Boolean(loadTemplates),notice:'',templates:DEFAULT_REMINDER_TEMPLATES};
  selected=current;rerender();
  if(loadTemplates)loadTemplates().then(v=>{current.templates=v.templates;}).catch(()=>{current.notice='Shared templates unavailable. Default wording is shown.';}).finally(()=>{current.busy=false;if(selected===current)rerender();});
 }
 function preview(current){try{return buildAccountReminder(current.candidate,{...current.draft,templates:current.templates});}catch{return '';}}
 function summary(c){
  if(isDebt(c.kind))return 'Owes '+reminderAmount(c.cents)+(c.daysSince===null?' · no session since the opening balance':' · last charge '+c.daysSince+' days ago');
  const left=c.remaining+' of '+c.size+' sessions left';
  return c.status==='grace'?left+' · expired '+reminderDateText(c.expires):c.expiring?left+' · expires '+reminderDateText(c.expires)+' ('+c.daysLeft+' days)':left;
 }
 function composer(c){
  if(selected?.candidate.id!==c.id||selected.candidate.kind!==c.kind)return '';
  const {draft,busy,opened,notice}=selected,saveable=shouldSaveContact(c.contact,draft.phone);
  const opt=(v,label)=>'<option value="'+v+'"'+(draft.language===v?' selected':'')+'>'+label+'</option>';
  return '<section class="ck-detail-box ck-whatsapp-reminder reminders-composer" data-account-composer aria-label="Prepare WhatsApp reminder">'+
   '<div class="reminders-composer-head"><strong>Review reminder</strong><button type="button" class="btn btn-light" data-action="reminders-acct-close"'+(selected.saving?' disabled':'')+'>Close</button></div>'+
   (busy?'<p role="status">Loading message templates…</p>':'<div class="reminders-fields">'+
   '<label>Language<select name="language">'+opt('both','English + العربية')+opt('en','English')+opt('ar','العربية')+'</select></label>'+
   '<label data-reminders-first'+(draft.language==='ar'?' hidden':'')+'>English first name<input name="name" maxlength="60" autocomplete="off" autocapitalize="words" value="'+esc(draft.name)+'"></label>'+
   '<label data-reminders-arabic'+(draft.language==='en'?' hidden':'')+'>Arabic first name<input name="arabicName" dir="rtl" maxlength="60" autocomplete="off" value="'+esc(draft.arabicName)+'"></label>'+
   '<label>WhatsApp number<input name="phone" type="tel" maxlength="64" autocomplete="off" placeholder="+961 or local number" value="'+esc(draft.phone)+'"></label>'+
   '<label class="reminders-save-contact" data-reminders-save'+(saveable?'':' hidden')+'><input type="checkbox" name="saveContact"'+(selected.saveContact?' checked':'')+'> Save this number to the account when marked as sent</label></div>'+
   '<label>Message preview<textarea name="preview" rows="'+(draft.language==='both'?14:7)+'" readonly dir="auto">'+esc(preview(selected))+'</textarea></label>'+
   '<div class="reminders-actions"><button type="button" class="btn btn-primary" data-action="reminders-acct-send"'+(selected.saving||selected.opening?' disabled':'')+'>'+whatsappOpenLabel()+'</button><button type="button" class="btn btn-light" data-action="reminders-acct-copy"'+(selected.saving?' disabled':'')+'>Copy message</button>'+
   (opened?'<button type="button" class="btn btn-light" data-action="reminders-acct-confirm"'+(selected.saving?' disabled':'')+'>Mark as sent</button>':'')+'</div>'+
   '<p role="status" data-reminders-notice>'+esc(notice||'Press Send in WhatsApp, then return here and mark as sent.')+'</p>')+'</section>';
 }
 function view(kind){
  if(!active(kind))return '<section class="panel reminders-message" role="status">'+(kind==='debt'?'Cafeteria Debts':'Private Sessions')+' access is required for these reminders.</section>';
  const s=state[kind],list=s?.error?null:candidates(kind);
  if(!list)return '<section class="panel reminders-message" role="status">'+esc(s?.error||'Loading reminders…')+'</section>';
  const due=list.filter(c=>!c.coolingDown),recent=list.filter(c=>c.coolingDown),missing=list.filter(c=>!contactPhone(c.contact)).length;
  const rule=isDebt(kind)?'Still owing '+DEBT_DUE_DAYS+'+ days after the last charge':'≤'+BUNDLE_LOW_SESSIONS+' sessions left, or expiring within 10 days';
  const stats='<div class="reminders-stats reminders-stats-three">'+[['Due now',due.length],['Reminded in last '+REMINDER_COOLDOWN_DAYS+' days',recent.length],['No saved number',missing]].map(([label,n])=>'<article class="ck-detail-box"><span>'+label+'</span><strong>'+n+'</strong></article>').join('')+'</div>';
  const filters='<div class="reminders-filters" role="group" aria-label="Filter reminders">'+[['due','Due now'],['recent','Recently reminded'],['all','All']].map(([v,label])=>'<button type="button" class="btn '+(s.filter===v?'btn-primary':'btn-light')+'" aria-pressed="'+(s.filter===v)+'" data-action="reminders-acct-filter" data-kind="'+kind+'" data-filter="'+v+'"'+(selected?.saving?' disabled':'')+'>'+label+'</button>').join('')+'</div>';
  const items=s.filter==='due'?due:s.filter==='recent'?recent:list;
  const fmt=at=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',dateStyle:'short',timeStyle:'short'}).format(new Date(at));
  const rows=items.map(c=>'<article class="reminders-row"><div class="reminders-row-main"><div class="reminders-time">'+esc(isDebt(c.kind)?reminderAmount(c.cents):c.remaining+'/'+c.size+' left')+'<small>'+esc(isDebt(c.kind)?(c.daysSince===null?'opening':c.daysSince+' days'):c.expiring?(c.status==='grace'?'Expired':c.daysLeft+' days'):'sessions')+'</small></div><div class="reminders-info"><strong>'+esc(capitalizeFirstName(c.name))+'</strong><small>'+esc(summary(c))+'</small><small>'+(contactPhone(c.contact)?'Phone saved':'No saved number')+'</small></div><div class="reminders-state"><span class="reminders-status" data-sent="'+Boolean(c.coolingDown)+'">'+(c.coolingDown?'Reminded':c.lastSent?'Due again':'Not reminded')+'</span>'+(c.lastSent?'<small>'+esc(fmt(c.lastSent))+'</small>':'')+'</div><button type="button" class="btn '+(c.coolingDown?'btn-light':'btn-primary')+'" data-action="reminders-acct-open" data-kind="'+kind+'" data-id="'+esc(c.id)+'"'+(selected?.saving?' disabled':'')+'>'+(c.coolingDown?'Review / resend':'Send Reminder')+'</button></div>'+composer(c)+'</article>').join('');
  return stats+filters+'<section class="panel reminders-day"><div class="panel-head"><div><h2>'+LABELS[kind].title+'</h2><p>'+esc(rule)+' · '+items.length+' '+LABELS[kind].item+(items.length===1?'':'s')+'</p></div></div><div class="reminders-list">'+(rows||'<div class="reminders-message">No '+LABELS[kind].noun.toLowerCase()+' match this filter.</div>')+'</div></section>';
 }
 function input(target){
  const panel=target.closest?.('[data-account-composer]');
  if(!panel||!selected||selected.busy||selected.saving)return false;
  if(target.name==='saveContact'){selected.saveContact=target.checked;return true;}
  if(!Object.hasOwn(selected.draft,target.name))return false;
  if(target.name==='name')capitalizeNameField(target);
  const draft=selected.draft;
  if(draft[target.name]!==target.value){selected.opened=false;panel.querySelector('[data-action="reminders-acct-confirm"]')?.setAttribute('disabled','');}
  if(target.name==='name'&&!selected.editedArabic){draft.arabicName=reminderArabicName(target.value);const ar=panel.querySelector('[name="arabicName"]');if(ar)ar.value=draft.arabicName;}
  if(target.name==='arabicName')selected.editedArabic=true;
  draft[target.name]=target.value;
  for(const [selector,hide] of [['[data-reminders-first]',draft.language==='ar'],['[data-reminders-arabic]',draft.language==='en'],['[data-reminders-save]',!shouldSaveContact(selected.candidate.contact,draft.phone)]]){const node=panel.querySelector(selector);if(node)node.hidden=hide;}
  const field=panel.querySelector('[name="preview"]');if(field){field.rows=draft.language==='both'?14:7;field.value=preview(selected);}
  return true;
 }
 async function action(target){
  const a=target.dataset.action,kind=target.dataset.kind||selected?.candidate.kind;
  if(a==='reminders-acct-filter'){if(!active(kind)||!state[kind])return true;if(['due','recent','all'].includes(target.dataset.filter)){state[kind].filter=target.dataset.filter;selected=null;rerender();}return true;}
  if(selected?.saving)return true;
  if(a==='reminders-acct-close'){selected=null;rerender();return true;}
  if(a==='reminders-acct-open'){if(!active(kind))throw Error('Access required.');open(kind,target.dataset.id);return true;}
  if(!selected||selected.busy)throw Error('Open a reminder first.');
  if(!active(selected.candidate.kind))throw Error('Access required.');
  const current=selected,panel=target.closest?.('[data-account-composer]');
  if(a==='reminders-acct-copy'){
   const message=panel?.querySelector('[name="preview"]')?.value;
   if(!message||!globalThis.navigator?.clipboard?.writeText)throw Error('Select and copy the message preview manually.');
   await globalThis.navigator.clipboard.writeText(message);
   if(selected===current){current.opened=true;current.notice='Copied. Paste and send it in the right WhatsApp chat, then mark as sent.';rerender();}
   toast('Reminder copied. Copying does not mark it sent.');return true;
  }
  if(a==='reminders-acct-send'){
   if(current.opening)return true;
   const message=buildAccountReminder(current.candidate,{...current.draft,templates:current.templates});
   if(panel&&message!==panel.querySelector('[name="preview"]')?.value){current.opened=false;rerender();throw Error('Review the updated preview before opening WhatsApp.');}
   normalizeWhatsAppPhone(current.draft.phone);
   if((current.candidate.coolingDown||current.opened)&&!approveResend('This customer was reminded recently. Open another draft only if you intend to resend.'))return true;
   current.opened=false;current.opening=true;
   try{const handoff=await openDraft(current.draft.phone,message);if(selected===current){current.opened=true;current.notice=[whatsappHandoffNotice(handoff),'After pressing Send in WhatsApp, click Mark as sent.'].filter(Boolean).join(' ');}}
   finally{current.opening=false;if(selected===current)rerender();}
   return true;
  }
  if(a==='reminders-acct-confirm'){
   if(!current.opened)throw Error('Send the draft in WhatsApp first.');
   const save=current.saveContact&&shouldSaveContact(current.candidate.contact,current.draft.phone);
   current.saving=true;rerender();
   try{
    const result=await confirm(api,current.candidate,{phone:current.draft.phone,saveContact:save});
    const s=state[current.candidate.kind];
    if(s?.log){s.log=s.log.filter(r=>r.account_id!==current.candidate.id).concat({account_id:current.candidate.id,cycle_key:result.cycle_key??current.candidate.cycleKey,sent_at:result.sent_at});if(save&&result.contact_saved)s.saved.set(current.candidate.id,'+'+normalizeWhatsAppPhone(current.draft.phone));}
    if(selected===current){selected=null;toast(!save?'Reminder marked as sent.':result.contact_saved?'Reminder marked as sent. Number saved.':'Reminder marked as sent. The number could not be saved to the account.');}
   }finally{current.saving=false;rerender();}
   return true;
  }
  return false;
 }
 return {view,load,reset,input,action,candidates};
}
