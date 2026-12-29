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
// How closely one typed word matches one word of a name: exact, start, spelling, Arabic sound.
export function nameWordScore(word,name){
 if(word===name)return 10;
 if(word.length>=3&&name.startsWith(word))return 7;
 if(near(word,name))return 5;
 const key=consonants(word);
 return key.length>=3&&/[\u0600-\u06ff]/.test(word+name)&&consonants(name)===key?5:0;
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

// Structured searches remain bounded and use only existing indexed/date-ordered reads.
export function searchIntent(query){
 const raw=String(query||'').trim().slice(0,160);
 const amount=raw.match(/^(?:amount\s*:\s*|\$\s*)(\d{1,8}(?:\.\d{1,2})?)$/i)||raw.match(/^(\d{1,8}(?:\.\d{1,2})?)\s*USD$/i);
 if(amount)return {amountCents:Math.round(Number(amount[1])*100)};
 const id=raw.match(/^(?:client\s*)?id\s*:\s*(\d{1,12})$/i);
 if(id)return {clientId:id[1]};
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return {};
 const digits=raw.replace(/\D/g,'');
 if(digits.length>=6&&digits.length<=15&&/^[+\d ().-]+$/.test(raw))return {phone:digits.replace(/^00/,'')};
 return {};
}
export function searchDateRange(from='',to=''){
 const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 if((from&&!valid(from))||(to&&!valid(to))||(from&&to&&from>to))throw Error('Select a valid date range.');
 return {from,to};
}
export function matchesSearchFilters(record,query,range={}){
 const {amountCents,clientId,phone}=searchIntent(query);
 if((range.from||range.to)&&(!record.date||(range.from&&record.date<range.from)||(range.to&&record.date>range.to)))return false;
 if(amountCents!==undefined)return record.amountCents===amountCents;
 if(clientId!==undefined)return record.clientId===clientId;
 if(phone){const digits=String(record.phone||'').replace(/\D/g,'');return digits.includes(phone)|| (phone.startsWith('961')&&digits.endsWith(phone.slice(3)))||(phone.startsWith('0')&&digits.endsWith(phone.slice(1)));}
 return true;
}
export const SEARCH_TABS={reservation:'court-timetable',private:'private-clients',debt:'debts',team:'team',other:'other',transaction:'cafeteria-finances',payable:'cafeteria-payments',matchmaking:'finance'};
export const HISTORY_PAGE_SIZE=20;
export const HISTORY_DEBOUNCE_MS=1000;
export const HISTORY_CACHE_TTL=300000;
export function historicalSearchScope(query,kind='all',everywhere=false){
 if(everywhere)return ['all'];
 const intent=searchIntent(query);if(kind==='all'&&intent.amountCents!==undefined)return ['transaction','matchmaking'];if(kind==='all'&&intent.clientId)return ['private'];if(kind==='all'&&intent.phone)return ['private','reservation'];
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
 {kind:'transaction',table:'cafeteria_finance_entries',fields:'id,entry_date,category,name,amount_cents',text:['name','category','court_notes'],day:'entry_date',active:'voided_at=is.null'},
 {kind:'transaction',table:'whish_ledger_entries',fields:'id,entry_date,entry_type,name,amount_cents',text:['name','entry_type'],day:'entry_date',active:'voided_at=is.null'},
 {kind:'reservation',table:'padel_court_reservations',fields:'id,business_date,customer_name,external_phone,private_client_id,sport,court_number,booking_start_time,status,booking_type',text:['customer_name','notes','external_phone','sport','court_number','status','booking_type'],day:'business_date',active:'status=neq.cancelled'},
 {kind:'private',table:'private_clients',fields:'id,name,arabic_name,client_code,contact,active',text:['name','arabic_name','client_code','contact'],active:'deleted_at=is.null'},
 {kind:'debt',table:'cafeteria_debt_people',fields:'id,name,active',text:['name'],active:'deleted_at=is.null'},
 {kind:'payable',table:'cafeteria_payables',fields:'id,title,payee,total_cents,created_at',text:['title','payee'],active:'voided_at=is.null',admin:true},
 {kind:'matchmaking',table:'nazih_games',fields:'id,played_on,players,notes,amount_cents,matchmaker_id',text:['players','notes'],day:'played_on',active:'deleted_at=is.null'},
 {kind:'matchmaking',table:'nazih_settlements',fields:'id,month_key,status,paid_on,amount_paid_cents,matchmaker_id,notes',text:['notes','status'],day:'paid_on',order:'month_key.desc,id.asc'}
];
export function historicalSearchRequests(query,kind,today,addDays,{role='staff',offset=0,privateLoaded=false,debtLoaded=false,everywhere=false,onlyTables=null,matchmakers=[],allowedKinds=null,range={}}={}){
 const day=dateSearch(query,today,addDays),intent=searchIntent(query),dates=searchDateRange(range.from,range.to);
 const scopes=historicalSearchScope(query,kind,everywhere);
 const q=normalizeSearch(String(query).replace(/\b\d{4}-\d{2}-\d{2}\b/g,' '));
 const stop=new Set(['when','did','do','we','i','the','a','an','for','to','of','on','in','was','were','is','paid','pay','payment','payments','expense','expenses','transaction','transactions','reservation','reservations','booking','bookings','today','tomorrow','yesterday','tonight','made','make','show','find','all','matchmaking','matchmaker','commission','commissions']);
 const tokens=q.split(' ').filter(w=>w&&!stop.has(w)).map(w=>({rentals:'rental',rackets:'racket',clients:'client',sessions:'session',courts:'court',bills:'bill',invoices:'invoice'}[w]||w)).slice(0,5);
 // Balance status is calculated from ledger entries, not a searchable name field.
 // Do not return directory names as if they were confirmed unpaid accounts.
 const balanceQuery=/\b(unpaid|owing|credit|settled)\b/.test(q);
 const browseMatchmaking=scopes.includes('matchmaking')&&/\b(matchmaking|matchmaker|commission|commissions)\b/.test(q);
 if(!day&&!dates.from&&!dates.to&&!Object.keys(intent).length&&!tokens.some(t=>t.length>=3)&&!browseMatchmaking)return [];
 if(!day&&!tokens.length&&!Object.keys(intent).length&&!browseMatchmaking&&kind==='all')return [];
 return HISTORY_SOURCES.filter(s=>(!allowedKinds||allowedKinds.includes(s.kind))&&(!intent.phone||['private','reservation'].includes(s.kind))&&(!intent.clientId||s.kind==='private')&&(intent.amountCents===undefined||['transaction','payable','matchmaking'].includes(s.kind))&&(!(dates.from||dates.to)||s.day)&& (scopes.includes('all')||scopes.includes(s.kind)||(scopes.includes('transaction')&&s.kind==='payable'))&&(!s.admin||role==='admin')&&(!day||s.day)&&!(s.kind==='private'&&privateLoaded)&&!(s.kind==='debt'&&debtLoaded)&&(!onlyTables||onlyTables.includes(s.table))&&!(balanceQuery&&['private','debt'].includes(s.kind))&&(!browseMatchmaking||tokens.length||s.kind==='matchmaking'||day)).map(s=>{
  const params=new URLSearchParams({select:s.fields,limit:String(HISTORY_PAGE_SIZE+1),offset:String(Math.max(0,offset)),order:s.order||(s.day?s.day+'.desc,id.asc':s.admin?'created_at.desc,id.asc':'name.asc,id.asc')});
  if(s.active){const [col,filter]=s.active.split('=');params.set(col,filter);}
  if(s.table==='whish_ledger_entries')params.set('source_cafeteria_debt_entry_id','is.null');
  if(day)params.set(s.day,'eq.'+day);
  if(dates.from)params.append(s.day,'gte.'+dates.from);
  if(dates.to)params.append(s.day,'lte.'+dates.to);
  if(intent.amountCents!==undefined){params.set(s.kind==='payable'?'total_cents':s.table==='nazih_settlements'?'amount_paid_cents':'amount_cents','eq.'+intent.amountCents);return {kind:s.kind,table:s.table,path:s.table+'?'+params.toString()};}
  if(intent.clientId){params.set('client_code','eq.'+intent.clientId);return {kind:s.kind,table:s.table,path:s.table+'?'+params.toString()};}
  if(intent.phone){
   const col=s.kind==='private'?'contact':'external_phone',number=intent.phone,local=number.replace(/^961|^0/,'');
   const choices=[number,...(local!==number&&local.length>=6?[local]:[])];
   params.set('or','('+choices.map(n=>col+'.ilike.*'+n.split('').join('*')+'*').join(',')+')');
   return {kind:s.kind,table:s.table,path:s.table+'?'+params.toString()};
  }
  const sourceTokens=tokens.filter(t=>!(s.kind==='reservation'&&t==='court')&&!(s.table==='whish_ledger_entries'&&t==='whish'));
  const groups=sourceTokens.map(t=>{
   const variants=['internet','wifi','انترنت','الانترنت'].includes(t)?['internet','wifi','wi-fi','انترنت','إنترنت','الإنترنت','الانترنت']: [t];
   const clauses=variants.flatMap(v=>s.text.map(c=>c+'.ilike.*'+v+'*'));
   if(['private','debt','reservation'].includes(s.kind)&&/^[a-z]{5,24}$/.test(t)){
    const col=s.kind==='reservation'?'customer_name':'name';
    // Use one bounded prefix for common surname spelling errors; local ranking
    // and the date/category filters distinguish likely matches.
    clauses.push(col+'.ilike.*'+t.slice(0,Math.max(4,t.length-2))+'*');
   }
   if(s.kind==='matchmaking'){for(const person of matchmakers)if(/^[0-9a-f-]{36}$/i.test(person.id)&&normalizeSearch(person.name).split(' ').some(w=>w.startsWith(t)))clauses.push('matchmaker_id.eq.'+person.id);}
   return 'or('+clauses.join(',')+')';
  });
  if(groups.length)params.set('and','('+groups.join(',')+')');
  return {kind:s.kind,table:s.table,path:s.table+'?'+params.toString()};
 });
}

