// Pure local search helpers. No network or persistent customer history.
const arabic = {'ا':'a','ب':'b','ت':'t','ث':'th','ج':'j','ح':'h','خ':'kh','د':'d','ذ':'dh','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ة':'h','ء':'','ى':'a'};
export function normalizeSearch(value){
 return String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
 .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ـ/g,'')
 .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776))
 .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function consonants(value){return [...normalizeSearch(value)].map(c=>arabic[c]??c).join('').replace(/[aeiouy\s]/g,'').replace(/(.)\1+/g,'$1');}
function near(a,b){
 if(a.length<4||b.length<3||Math.abs(a.length-b.length)>1)return false;
 if(a.length===b.length){let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])d++;if(d<=1)return true;
  for(let i=0;i<a.length-1;i++)if(a.slice(0,i)+a[i+1]+a[i]+a.slice(i+2)===b)return true;return false;}
 if(a.length>b.length)[a,b]=[b,a];let i=0,j=0,miss=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;}else{j++;if(++miss>1)return false;}}return true;
}
export function searchScore(record,query){
 const q=normalizeSearch(query);if(!q)return 0;
 const title=normalizeSearch(record.title),all=normalizeSearch([record.title,record.sub,record.keywords].join(' '));
 const digits=q.replace(/\s/g,'');
 if(/^\d{3,}$/.test(digits)&&String(record.phone??'').replace(/\D/g,'').includes(digits))return 105;
 if(title===q)return 120;if(title.startsWith(q))return 100;if(title.includes(q))return 85;if(all.includes(q))return 70;
 const words=all.split(' '),nameWords=title.split(' ');let score=0;
 for(const token of q.split(' ')){
  if(words.some(w=>w.startsWith(token))){score+=12;continue;}
  if(words.some(w=>w.includes(token))){score+=9;continue;}
  if(nameWords.some(w=>near(token,w))){score+=5;continue;}
  const key=consonants(token);
  if(key.length>=3&&nameWords.some(w=>/[\u0600-\u06ff]/.test(w+token)&&consonants(w)===key)){score+=5;continue;}
  return -1;
 }
 return Math.min(65,score);
}
export const SEARCH_GROUPS=[['all','All'],['page','Pages'],['reservation','Reservations'],['private','Private sessions'],['debt','Debts'],['team','Team'],['other','Benefits'],['transaction','Transactions'],['payable','Payments'],['matchmaking','Matchmaking'],['action','Actions']];
export function rankSearch(records,query,kind='all',limit=40){
 return records.filter(r=>kind==='all'||r.kind===kind).map(r=>({r,score:searchScore(r,query)}))
 .filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||String(b.r.date??'').localeCompare(String(a.r.date??''))||a.r.title.localeCompare(b.r.title))
 .slice(0,limit).map(x=>x.r);
}
export function rememberSearch(list,value,limit=6){const v=String(value??'').trim().slice(0,100);return v?[v,...list.filter(x=>x!==v)].slice(0,limit):list;}
export function dateSearch(query,today,addDays){
 const q=normalizeSearch(query);
 return /\btomorrow\b/.test(q)?addDays(today,1):/\byesterday\b/.test(q)?addDays(today,-1):/\btoday\b|\btonight\b/.test(q)?today:(String(query).match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]||'');
}
export function expandSearch(query,today,addDays){
 const day=dateSearch(query,today,addDays);
 return String(query).replace(/\b(today|tonight|tomorrow|yesterday)\b/gi,day).replace(/\b(courts|bookings|games)\b/gi,'court').replace(/\b(reservations)\b/gi,'reservation').replace(/\b(sessions)\b/gi,'session').replace(/\b(payments)\b/gi,'payment').replace(/\b(clients)\b/gi,'client').replace(/\b(through|made|with|in|on|for|the)\b/gi,' ').trim();
}

export const HISTORY_PAGE_SIZE=20;
export const HISTORY_DEBOUNCE_MS=1000;
export const HISTORY_CACHE_TTL=300000;
export function historicalSearchScope(query,kind='all',everywhere=false){
 if(everywhere)return ['all'];
 if(kind!=='all')return [kind];
 const q=normalizeSearch(query),scopes=[];
 if(/\b(internet|wifi|wi fi|expense|expenses|payment|payments|paid|pay|whish|cash|invoice|bill|racket|rackets|rental|rentals|grips|balls|electricity|salary|salaries|stock)\b|انترنت|كهرباء|فاتورة|دفعة|مصاريف|ايجار/.test(q))scopes.push('transaction');
 if(/\b(reservation|reservations|booking|bookings|court|courts|pickleball|basketball)\b|حجز|ملعب/.test(q))scopes.push('reservation');
 if(/\b(private|client|clients|coaching|sessions|session|credit|unpaid|owing)\b|تدريب|رصيد/.test(q))scopes.push('private');
 if(/\b(debt|debts|unpaid|owing|credit)\b|دين|ديون/.test(q))scopes.push('debt');
 if(/\b(matchmaking|matchmaker|commission|commissions)\b/.test(q))scopes.push('matchmaking');
 if(scopes.includes('matchmaking')&&!/\b(internet|wifi|whish|invoice|bill|expense|expenses|cash)\b/.test(q)){
  const i=scopes.indexOf('transaction');if(i>=0)scopes.splice(i,1);
 }
 return scopes.length?scopes:['all'];
}
const HISTORY_SOURCES=[
 {kind:'transaction',table:'cafeteria_finance_entries',fields:'id,entry_date,category,name,amount_cents',text:['name','category'],day:'entry_date',active:'voided_at=is.null'},
 {kind:'transaction',table:'whish_ledger_entries',fields:'id,entry_date,entry_type,name,amount_cents',text:['name','entry_type'],day:'entry_date',active:'voided_at=is.null'},
 {kind:'reservation',table:'padel_court_reservations',fields:'id,business_date,customer_name,private_client_id,sport,court_number,booking_start_time,status,booking_type',text:['customer_name','notes','sport','court_number','status','booking_type'],day:'business_date',active:'status=neq.cancelled'},
 {kind:'private',table:'private_clients',fields:'id,name,arabic_name,client_code,contact,active',text:['name','arabic_name','client_code','contact'],active:'deleted_at=is.null'},
 {kind:'debt',table:'cafeteria_debt_people',fields:'id,name,active',text:['name'],active:'deleted_at=is.null'},
 {kind:'payable',table:'cafeteria_payables',fields:'id,title,payee,total_cents,created_at',text:['title','payee'],active:'voided_at=is.null',admin:true},
 {kind:'matchmaking',table:'nazih_games',fields:'id,played_on,players,notes,amount_cents,matchmaker_id',text:['players','notes'],day:'played_on',active:'deleted_at=is.null'},
 {kind:'matchmaking',table:'nazih_settlements',fields:'id,month_key,status,paid_on,amount_paid_cents,matchmaker_id,notes',text:['notes','status'],day:'paid_on',order:'month_key.desc,id.asc'}
];
export function historicalSearchRequests(query,kind,today,addDays,{role='staff',offset=0,privateLoaded=false,debtLoaded=false,everywhere=false,onlyTables=null,matchmakers=[]}={}){
 const day=dateSearch(query,today,addDays);
 const scopes=historicalSearchScope(query,kind,everywhere);
 const q=normalizeSearch(String(query).replace(/\b\d{4}-\d{2}-\d{2}\b/g,' '));
 const stop=new Set(['when','did','do','we','i','the','a','an','for','to','of','on','in','was','were','is','paid','pay','payment','payments','expense','expenses','transaction','transactions','reservation','reservations','booking','bookings','today','tomorrow','yesterday','tonight','made','make','show','find','all','matchmaking','matchmaker','commission','commissions']);
 const tokens=q.split(' ').filter(w=>w&&!stop.has(w)).map(w=>({rentals:'rental',rackets:'racket',clients:'client',sessions:'session',courts:'court',bills:'bill',invoices:'invoice'}[w]||w)).slice(0,5);
 // Balance status is calculated from ledger entries, not a searchable name field.
 // Do not return directory names as if they were confirmed unpaid accounts.
 const balanceQuery=/\b(unpaid|owing|credit|settled)\b/.test(q);
 const browseMatchmaking=scopes.includes('matchmaking')&&/\b(matchmaking|matchmaker|commission|commissions)\b/.test(q);
 if(!day&&!tokens.some(t=>t.length>=3)&&!browseMatchmaking)return [];
 return HISTORY_SOURCES.filter(s=>(scopes.includes('all')||scopes.includes(s.kind)||(scopes.includes('transaction')&&s.kind==='payable'))&&(!s.admin||role==='admin')&&(!day||s.day)&&!(s.kind==='private'&&privateLoaded)&&!(s.kind==='debt'&&debtLoaded)&&(!onlyTables||onlyTables.includes(s.table))&&!(balanceQuery&&['private','debt'].includes(s.kind))&&(!browseMatchmaking||tokens.length||s.kind==='matchmaking'||day)).map(s=>{
  const params=new URLSearchParams({select:s.fields,limit:String(HISTORY_PAGE_SIZE+1),offset:String(Math.max(0,offset)),order:s.order||(s.day?s.day+'.desc,id.asc':s.admin?'created_at.desc,id.asc':'name.asc,id.asc')});
  if(s.active){const [col,filter]=s.active.split('=');params.set(col,filter);}
  if(s.table==='whish_ledger_entries')params.set('source_cafeteria_debt_entry_id','is.null');
  if(day)params.set(s.day,'eq.'+day);
  const sourceTokens=tokens.filter(t=>!(s.kind==='reservation'&&t==='court')&&!(s.table==='whish_ledger_entries'&&t==='whish'));
  const groups=sourceTokens.map(t=>{
   const variants=['internet','wifi','انترنت','الانترنت'].includes(t)?['internet','wifi','wi-fi','انترنت','إنترنت','الإنترنت','الانترنت']: [t];
   const clauses=variants.flatMap(v=>s.text.map(c=>c+'.ilike.*'+v+'*'));
   if(s.kind==='matchmaking'){for(const person of matchmakers)if(/^[0-9a-f-]{36}$/i.test(person.id)&&normalizeSearch(person.name).split(' ').some(w=>w.startsWith(t)))clauses.push('matchmaker_id.eq.'+person.id);}
   return 'or('+clauses.join(',')+')';
  });
  if(groups.length)params.set('and','('+groups.join(',')+')');
  return {kind:s.kind,table:s.table,path:s.table+'?'+params.toString()};
 });
}
