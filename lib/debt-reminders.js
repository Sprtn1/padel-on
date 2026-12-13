// Name-only suggestions. Settlement requires explicit staff verification and uses the existing debt payment RPC.
const generic=/^(?:padel\s*(?:on|one)|paddle\s*(?:on|one)|guest(?: account)?|walk[ -]?in|unknown(?: client)?|private client(?: training)?|reservation|booking|matchpoint(?: .*)?|maintenance|court blocked)$/iu;
export function debtNameKey(value){
 const key=String(value??'').normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
 return generic.test(key)?'':key;
}
// Exact names always take priority. Similar names are suggestions only.
// Require at least two name words and one unchanged word; never match a lone first name.
function nameWords(key){
 if(!key||/\p{N}/u.test(key))return [];
 return key.normalize('NFD').replace(/\p{M}/gu,'').match(/\p{L}+/gu)||[];
}
function nearbyWord(a,b){
 if(a===b)return true;
 if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>2)return false;
 // A clipped word is acceptable only with a substantial common prefix.
 if(a.startsWith(b)||b.startsWith(a))return true;
 if(a.length===b.length){
  const different=[];
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])different.push(i);
  return different.length===1||(different.length===2&&different[1]===different[0]+1&&a[different[0]]===b[different[1]]&&a[different[1]]===b[different[0]]);
 }
 if(Math.abs(a.length-b.length)!==1)return false;
 const [short,long]=a.length<b.length?[a,b]:[b,a];
 let i=0;while(i<short.length&&short[i]===long[i])i++;
 return short.slice(i)===long.slice(i+1);
}
function similarWords(a,b){
 if(a.length<2||b.length<2)return false;
 if(!a.some(w=>w.length>=3&&b.includes(w)))return false;
 // Allow an omitted middle name when first and last names are identical.
 if(a.length!==b.length){
  const [short,long]=a.length<b.length?[a,b]:[b,a];
  return short.length===2&&short[0].length>=3&&short[1].length>=3&&short[0]===long[0]&&short[1]===long[long.length-1];
 }
 // Compare unordered words, allowing at most one near-spelling difference.
 const remaining=[...b],unmatched=[];
 for(const w of a){const i=remaining.indexOf(w);if(i>=0)remaining.splice(i,1);else unmatched.push(w);}
 return !unmatched.length||(unmatched.length===1&&remaining.length===1&&nearbyWord(unmatched[0],remaining[0]));
}
const similarNameCaches=new WeakMap();
function similarNameGroups(index,key){
 if(!index||!key)return [];
 const words=nameWords(key);if(words.length<2)return [];
 let cache=similarNameCaches.get(index);
 if(!cache){
  cache={anchors:new Map(),results:new Map()};
  for(const [candidate,group] of index){
   const parts=nameWords(candidate);if(parts.length<2)continue;
   const item={parts,group};
   for(const anchor of new Set(parts.filter(w=>w.length>=3))){
    if(!cache.anchors.has(anchor))cache.anchors.set(anchor,[]);
    cache.anchors.get(anchor).push(item);
   }
  }
  similarNameCaches.set(index,cache);
 }
 if(cache.results.has(key))return cache.results.get(key);
 const candidates=new Set(words.flatMap(w=>cache.anchors.get(w)||[]));
 const groups=[...candidates].filter(item=>similarWords(words,item.parts)).map(item=>item.group);
 if(cache.results.size>=1024)cache.results.clear();
 cache.results.set(key,groups);
 return groups;
}
export function bookingDebtName(row){
 const name=String(row?.customer_name||row?.name||'');
 if(row?.external_source!=='matchpoint')return name;
 return name.replace(/\s*,?\s+(?:season|fixed|fix) booking from \d{1,2}\/\d{1,2}\/\d{4} to \d{1,2}\/\d{1,2}\/\d{4},?\s+(?:of\s+)?\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}\.?$/iu,'');
}
export function buildDebtReminderIndex(people,entries){
 const balances=new Map();
 for(const e of entries){
  if(e.voided_at||!['charge','payment'].includes(e.entry_type))continue;
  const n=Number(e.amount_cents);
  if(!Number.isSafeInteger(n)||n<=0)continue;
  balances.set(e.person_id,(balances.get(e.person_id)||0)+(e.entry_type==='charge'?n:-n));
 }
 const index=new Map();
 for(const p of people){
  if(p.deleted_at)continue;
  const key=debtNameKey(p.name);if(!key)continue;
  const group=index.get(key)||{count:0,positive:[],accounts:[]};
  group.count++;const cents=balances.get(p.id)||0;
  if(cents>0){group.positive.push(cents);group.accounts.push({id:p.id,name:p.name,cents,active:p.active===true});}
  index.set(key,group);
 }
 return index;
}
export function findDebtReminder(index,name){
 const key=debtNameKey(name),group=index?.get(key);
 if(group)return !group.positive.length?null:group.count===1?{cents:group.positive[0],ambiguous:false}:{cents:null,ambiguous:true};
 const similar=similarNameGroups(index,key);
 const owing=similar.flatMap(g=>g.accounts);
 if(!owing.length)return null;
 const count=similar.reduce((n,g)=>n+g.count,0);
 if(count!==1)return {cents:null,ambiguous:true,fuzzy:true};
 const account=owing[0];
 return {cents:account.cents,ambiguous:false,fuzzy:true,matchedName:account.name,accountId:account.id};
}
export function findDebtSettlementAccount(index,name){
 const group=index?.get(debtNameKey(name));
 if(group?.count!==1||group.accounts.length!==1||!group.accounts[0].active)return null;
 return {...group.accounts[0]};
}
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
export function quickDebtPaymentPayload(account,{amount,channel,verified,requestId,date}){
 if(!account?.id||account.active!==true||!Number.isSafeInteger(account.cents)||account.cents<=0)throw Error('No unique active debt account with an outstanding balance.');
 const raw=String(amount??'').trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Enter a valid USD amount with up to two decimals.');
 const [whole,fraction='']=raw.split('.');
 const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents<=0||cents>account.cents)throw Error('Enter an amount greater than zero and no more than the outstanding debt.');
 if(!verified)throw Error('Confirm that this is the correct customer and that payment was received.');
 if(!['cash','whish'].includes(channel))throw Error('Choose Cash or Whish.');
 return {p_entry_id:requestId,p_person_id:account.id,p_entry_type:'payment',p_amount_cents:cents,p_entry_date:date,p_notes:'Quick settlement from booking or client account',p_payment_channel:channel};
}
export function debtReminderHTML(match,compact=false,{name='',canSettle=false,canOpen=false}={}){
 if(!match)return '';
 if(compact)return '<span class="po-debt-chip" title="Possible cafeteria debt - verify in Cafeteria Debts" aria-label="Possible cafeteria debt">DEBT</span>';
 const detail=match.ambiguous?(match.fuzzy?'Multiple cafeteria accounts have similar names. Check Cafeteria Debts to identify the correct customer.':'Multiple debt accounts share this name. Check Cafeteria Debts before asking for payment.'):match.fuzzy?'Possible spelling match: <b>'+escapeHTML(match.matchedName)+'</b>. Verify the customer before asking for payment.':'A matching cafeteria account has an outstanding balance. Verify the customer before asking for payment.';
 const shortcut=match.fuzzy&&!match.ambiguous&&canOpen?'<button type="button" class="po-debt-settle-button" data-action="open-similar-debt-account" data-id="'+escapeHTML(match.accountId)+'" data-debt-name="'+escapeHTML(name)+'">Review matched cafeteria account</button>':!match.fuzzy&&!match.ambiguous&&canSettle?'<button type="button" class="po-debt-settle-button" data-action="quick-debt-settle" data-debt-name="'+escapeHTML(name)+'">Quick Settle</button>':'';
 return '<div class="po-debt-alert" role="note"><strong>Possible cafeteria debt</strong>'+(!match.ambiguous?'<span class="po-debt-alert-amount">$'+(match.cents/100).toFixed(2)+'</span>':'')+'<p>'+detail+' This does not change the session or court payment.</p>'+shortcut+'</div>';
}
export function createDebtReminderStore({api,allowed}){
 let owner=null,index=null,pending=null,epoch=0,status='idle';
 const identity=()=>allowed()?api.getSession()?.user?.id||null:null;
 function reset(){epoch++;owner=null;index=null;pending=null;status='idle';}
 function match(name){return owner&&owner===identity()&&status==='ready'?findDebtReminder(index,name):null;}
 function account(name){return owner&&owner===identity()&&status==='ready'?findDebtSettlementAccount(index,name):null;}
 function unavailable(){return Boolean(identity())&&(owner!==identity()||status!=='ready');}
 function load(){
  const id=identity();
  if(!id){reset();return Promise.resolve(false);}
  if(owner!==id){reset();owner=id;}
  if(pending)return pending;
  const generation=epoch;status='loading';
  const task=Promise.all([
   api.listAll('cafeteria_debt_people','deleted_at=is.null&order=id.asc',{select:'id,name,active,deleted_at'}),
   api.listAll('cafeteria_debt_entries','voided_at=is.null&order=id.asc',{select:'person_id,entry_type,amount_cents,voided_at'})
  ]).then(([people,entries])=>{
   if(generation!==epoch||identity()!==id)return false;
   if(!Array.isArray(people)||!Array.isArray(entries))throw Error('Invalid debt data');
   index=buildDebtReminderIndex(people,entries);status='ready';return true;
  }).catch(()=>{if(generation===epoch){index=null;status='error';}return false;})
  .finally(()=>{if(pending===task)pending=null;});
  pending=task;return task;
 }
 return {load,match,account,unavailable,reset};
}

// Private coaching uses signed credit: positive = prepaid money; negative = owed.
export function privateLedgerDelta(entry){
 return Number(entry.deposit_cents||0)+Number(entry.paid_cents||0)-Number(entry.session_fee_cents||0);
}
export function buildPrivateBalanceIndex(clients,entries){
 const deltas=new Map(),byId=new Map(),byName=new Map();
 for(const entry of entries){
  if(entry.voided_at)continue;
  deltas.set(entry.client_id,(deltas.get(entry.client_id)||0)+privateLedgerDelta(entry));
 }
 for(const client of clients){
  if(client.deleted_at)continue;
  const balance=Number(client.opening_balance_cents||0)+(deltas.get(client.id)||0);
  if(!Number.isSafeInteger(balance))continue;
  const account={id:client.id,name:client.name,clientCode:client.client_code||'',active:client.active===true,balance};
  byId.set(account.id,account);
  const key=debtNameKey(client.name);
  if(key){const group=byName.get(key)||[];group.push(account);byName.set(key,group);}
 }
 return {byId,byName};
}
export function findPrivateBalance(index,name,clientId=''){
 if(!index)return null;
 if(clientId){const account=index.byId.get(clientId);return account?{...account,verified:true,ambiguous:false}:null;}
 const key=debtNameKey(name),exact=index.byName.get(key);
 const group=exact||similarNameGroups(index.byName,key).flat();
 if(group.length===1)return {...group[0],verified:false,ambiguous:false,...(!exact?{fuzzy:true}:{})};
 if(group.length>1&&group.some(a=>a.balance<0))return {ambiguous:true,verified:false,balance:null,...(!exact?{fuzzy:true}:{})};
 return null;
}
export function privateBalanceText(balance){
 if(!Number.isSafeInteger(balance))return 'Balance unavailable';
 const money='$'+(Math.abs(balance)/100).toFixed(2);
 return balance<0?'Owes '+money:balance>0?'Credit '+money:'Settled · $0.00';
}
export function hasPrivateDebt(account){return Boolean(account&&(account.ambiguous||account.balance<0));}
export function privateBalanceHTML(account,{compact=false,showCredit=false,feeCents=null,recorded=false,canOpen=false,canSettle=false}={}){
 if(!account||(!showCredit&&!hasPrivateDebt(account)))return '';
 if(compact)return hasPrivateDebt(account)?'<span class="po-debt-chip po-private-debt-chip" title="Private Sessions outstanding balance" aria-label="Private Sessions debt">PT DEBT</span>':'';
 if(account.ambiguous)return '<div class="po-debt-alert" role="note"><strong>Possible private session debt</strong><p>'+(account.fuzzy?'Multiple private clients have similar names.':'Multiple private clients share this name.')+' Verify the correct account in Private Sessions.</p></div>';
 const label=account.verified?'Private client balance':account.fuzzy?'Possible private client spelling match':'Possible matching private client';
 const state=account.balance<0?'owing':account.balance>0?'credit':'clear';
 const after=!recorded&&Number.isSafeInteger(feeCents)&&feeCents>=0&&Number.isSafeInteger(account.balance-feeCents)?
  '<p class="po-private-balance-after">After this session if no additional payment is received: <b>'+privateBalanceText(account.balance-feeCents)+'</b>.</p>':'';
 const identity=escapeHTML(account.name)+(account.clientCode?' · ID '+escapeHTML(account.clientCode):'');
 const buttons=canOpen?'<button type="button" class="po-private-account-button" data-action="open-private-balance-account" data-id="'+escapeHTML(account.id)+'">Open private account</button>'+((!account.fuzzy&&account.active&&account.balance<0&&canSettle)?'<button type="button" class="po-debt-settle-button" data-action="open-private-balance-account" data-id="'+escapeHTML(account.id)+'" data-settle="true">Settle in Private Sessions</button>':''):'';
 return '<div class="po-private-balance po-private-balance-'+state+'" role="note"><strong>'+label+'</strong><small>'+identity+'</small><span class="po-private-balance-amount">'+privateBalanceText(account.balance)+'</span><p>'+(!account.verified?'Verify the client identity. ':'')+'Current recorded balance; scheduled sessions are not charged until completion.</p>'+after+buttons+'</div>';
}
export function createPrivateBalanceStore({api,allowed}){
 let owner=null,index=null,pending=null,epoch=0,status='idle';
 const identity=()=>allowed()?api.getSession()?.user?.id||null:null;
 function reset(){epoch++;owner=null;index=null;pending=null;status='idle';}
 function find(name,id=''){return owner&&owner===identity()&&status==='ready'?findPrivateBalance(index,name,id):null;}
 function unavailable(){return Boolean(identity())&&(owner!==identity()||status!=='ready');}
 function load(){
  const id=identity();if(!id){reset();return Promise.resolve(false);}
  if(owner!==id){reset();owner=id;}
  if(pending)return pending;
  const generation=epoch;status='loading';
  const task=Promise.all([
   api.listAll('private_clients','deleted_at=is.null&order=id.asc',{select:'id,name,client_code,active,opening_balance_cents,deleted_at'}),
   api.listAll('private_ledger_entries','voided_at=is.null&order=id.asc',{select:'client_id,deposit_cents,paid_cents,session_fee_cents,voided_at'})
  ]).then(([clients,entries])=>{
   if(generation!==epoch||identity()!==id)return false;
   if(!Array.isArray(clients)||!Array.isArray(entries))throw Error('Invalid private balance data');
   index=buildPrivateBalanceIndex(clients,entries);status='ready';return true;
  }).catch(()=>{if(generation===epoch){index=null;status='error';}return false;}).finally(()=>{if(pending===task)pending=null;});
  pending=task;return task;
 }
 return {load,find,unavailable,reset};
}
