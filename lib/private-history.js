import {clubSetup} from './club-config.js';
export function privateHistoryEntries(entries,{mode='all',day='',clientId='',type='session'}={}){
 const rows=entries.filter(e=>!e.voided_at&&e.entry_type===type&&(!clientId||e.client_id===clientId)&&
  (mode==='all'||(mode==='month'?String(e.entry_date).slice(0,7)===day.slice(0,7):e.entry_date===day)));
 return rows.sort((a,b)=>mode==='day'?
  String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)):
  String(b.entry_date).localeCompare(String(a.entry_date))||String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id).localeCompare(String(a.id)));
}
export function privateHistoryMonths(entries,clientId='',selected='',current=''){
 const months=new Set(entries.filter(e=>!e.voided_at&&(!clientId||e.client_id===clientId)&&['session','deposit'].includes(e.entry_type)).map(e=>String(e.entry_date).slice(0,7)));
 if(selected)months.add(selected);
 if(current)months.add(current);
 return [...months].filter(m=>/^\d{4}-\d{2}$/.test(m)&&(!current||m<=current)).sort().reverse();
}

// Any recorded size stays readable after the club changes the sizes it offers.
const bundleSize=value=>Number.isInteger(Number(value))&&Number(value)>=2&&Number(value)<=50?Number(value):null;
const cents=value=>Number(value||0);

// Financial balance is calculated exactly as before. Bundle membership is
// explicit metadata, not a price calculation or an inference from payment size.
export function privateBundleGroups(entries,openingBalance=0){
 const ordered=entries.filter(e=>!e.voided_at).slice().sort((a,b)=>
  String(a.entry_date||'').localeCompare(String(b.entry_date||''))||
  String(a.created_at||'').localeCompare(String(b.created_at||''))||
  String(a.id||'').localeCompare(String(b.id||'')));
 const groups=[],classified=new Map();
 let legacy=null,running=cents(openingBalance);
 const make=(id,size)=>{const g={id,size,rows:[],sessions:0,charges:0,payments:0,closed:false,lastIndex:-1};groups.push(g);return g;};
 ordered.forEach((entry,index)=>{
  const size=bundleSize(entry.bundle_size),id=size&&entry.bundle_id?String(entry.bundle_id):null;
  let group;
  if(id){
   legacy=null;
   group=classified.get(id);
   if(!group){group=make(id,size);classified.set(id,group);}
  }else{
   if(!legacy||legacy.closed)legacy=make(null,null);
   group=legacy;
  }
  const charge=cents(entry.session_fee_cents),paid=cents(entry.paid_cents)+cents(entry.deposit_cents);
  running+=paid-charge;
  group.rows.push({entry,remaining:running});
  group.lastIndex=index;
  if(entry.entry_type==='session'){group.sessions++;group.charges+=charge;}
  // A cleared debt changes the balance but is not money received.
  if(entry.entry_type!=='balance_clear')group.payments+=paid;
  if(entry.entry_type==='bundle_expire'||entry.entry_type==='balance_close'||(entry.entry_type==='balance_clear'&&charge>0)||(!id&&paid>0))group.closed=true;
 });
 return groups.sort((a,b)=>b.lastIndex-a.lastIndex).map(g=>({...g,rows:g.rows.slice().reverse()}));
}

// The latest period alone is eligible for continuation. An explicit closure ends it.
export function activePrivateBundle(groups){
 const g=groups[0];
 return g?.size&&!g.closed&&g.sessions<g.size?g:null;
}

export function privateBundleOptions(groups,{kind='session',balance=0}={}){
 const active=activePrivateBundle(groups),latest=groups[0],payment=kind==='payment';
 const continuation=g=>({value:'continue',label:g.size+'-session bundle · '+g.sessions+'/'+g.size+' completed',id:g.id,size:g.size,priorIds:[]});
 if(active)return [continuation(active)];
 if(payment&&balance<0&&latest?.size&&!latest.closed)return [continuation(latest)];
 const other={value:'other',label:'Other · regular credit / pay as you go',id:null,size:null,priorIds:[]};
 // Existing unclassified nonzero accounts stay regular until the next zero-balance cycle.
 // Never infer historical bundle membership from prices or update old financial records.
 if(Number(balance)!==0)return [other];
 return clubSetup().bundle_sizes.map(size=>({value:'start:'+size,label:'Start '+size+'-session bundle',id:null,size,priorIds:[]})).concat(other);
}
export function privateBundlePayload(options,value,newId){
 const choice=options.find(o=>o.value===value)||(!value&&options.length===1?options[0]:null);
 if(!choice)throw Error('Choose a bundle or Other.');
 return {p_bundle_id:choice.size?(choice.id||newId):null,p_bundle_size:choice.size,p_bundle_new:Boolean(choice.size&&!choice.id),p_prior_session_ids:[]};
}
const dayMs=86400000;
const iso=date=>date.toISOString().slice(0,10);
const utcDay=date=>new Date(date+'T00:00:00Z');
export function privateBundleFreezeInfo(history,bundleId,today){
 const periods=Array.isArray(history)?history.filter(p=>p.bundle_id===bundleId):[];
 const valid=periods.filter(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.frozen_on||''));
 const active=valid.find(p=>!p.resumed_on)||null;
 const days=valid.reduce((sum,p)=>sum+Math.max(0,Math.round((utcDay(p.resumed_on||today)-utcDay(p.frozen_on))/dayMs)),0);
 return {periods:valid,active,days};
}
export function privateBundleExpiry(group,today,history=[]){
 if(!group?.size||group.closed||group.sessions>=group.size)return null;
 const start=group.rows.map(r=>r.entry).filter(e=>['session','deposit'].includes(e.entry_type)).map(e=>e.entry_date).sort()[0];
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(today||''))return null;
 const d=utcDay(start),end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+2,1));
 const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();
 end.setUTCDate(Math.min(d.getUTCDate(),last));
 const freeze=privateBundleFreezeInfo(history,group.id,today);
 end.setUTCDate(end.getUTCDate()+freeze.days);
 const expires=iso(end),graceEnds=iso(new Date(end.getTime()+10*dayMs));
 const daysLeft=Math.round((end.getTime()-utcDay(today).getTime())/dayMs);
 const graceDaysLeft=daysLeft+10;
 const status=freeze.active?'frozen':daysLeft>10?'active':daysLeft>0?'expiring':graceDaysLeft>=0?'grace':'review';
 return {start,expires,graceEnds,daysLeft,graceDaysLeft,status,...(freeze.periods.length?{freeze}:{})};
}
