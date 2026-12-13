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

const bundleSize=value=>[6,12].includes(Number(value))?Number(value):null;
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
  group.payments+=paid;
  if(!id&&(paid>0||entry.entry_type==='balance_close'))group.closed=true;
 });
 return groups.sort((a,b)=>b.lastIndex-a.lastIndex).map(g=>({...g,rows:g.rows.slice().reverse()}));
}

export function privateBundleOptions(groups,{kind='session',balance=0}={}){
 const latest=groups.find(g=>g.rows.some(r=>['session','deposit'].includes(r.entry.entry_type))),payment=kind==='payment',options=[];
 if(latest?.size&&(payment||latest.sessions<latest.size)){
  options.push({value:'continue',label:(payment?'Payment for ':'Continue ')+latest.size+'-session bundle ('+latest.sessions+'/'+latest.size+' completed)',id:latest.id,size:latest.size,priorIds:[]});
  if(latest.sessions<latest.size)return options;
 }
 if(!latest?.size&&latest&&!latest.closed&&latest.sessions>0){
  for(const size of [6,12]){
   if(latest.sessions+(payment?0:1)<=size)options.push({
    value:'classify:'+size,label:'Classify '+latest.sessions+' previous session'+(latest.sessions===1?'':'s')+' in a '+size+'-session bundle',
    id:null,size,priorIds:latest.rows.filter(r=>r.entry.entry_type==='session').map(r=>r.entry.id)
   });
  }
 }
 for(const size of [6,12])options.push({value:'start:'+size,label:'Start '+size+'-session bundle',id:null,size,priorIds:[]});
 if(payment&&!latest?.size&&balance<0)options.push({value:'unclassified',label:'Settle existing unclassified balance only',id:null,size:null,priorIds:[]});
 return options;
}

export function privateBundlePayload(options,value,newId){
 const choice=options.find(o=>o.value===value);
 if(!choice)throw Error('Choose a valid 6- or 12-session bundle.');
 return {p_bundle_id:choice.size?(choice.id||newId):null,p_bundle_size:choice.size,p_bundle_new:Boolean(choice.size&&!choice.id),p_prior_session_ids:choice.priorIds};
}
