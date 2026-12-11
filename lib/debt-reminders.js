// Name-only suggestions. Never link accounts or write to either ledger.
const generic=/^(?:padel\s*(?:on|one)|paddle\s*(?:on|one)|guest(?: account)?|walk[ -]?in|unknown(?: client)?|private client(?: training)?|reservation|booking|matchpoint(?: .*)?|maintenance|court blocked)$/iu;
export function debtNameKey(value){
 const key=String(value??'').normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
 return generic.test(key)?'':key;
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
  const group=index.get(key)||{count:0,positive:[]};
  group.count++;const cents=balances.get(p.id)||0;
  if(cents>0)group.positive.push(cents);
  index.set(key,group);
 }
 return index;
}
export function findDebtReminder(index,name){
 const group=index?.get(debtNameKey(name));
 if(!group?.positive.length)return null;
 return group.count===1?{cents:group.positive[0],ambiguous:false}:{cents:null,ambiguous:true};
}
export function debtReminderHTML(match,compact=false){
 if(!match)return '';
 if(compact)return '<span title="Possible cafeteria debt - verify in Cafeteria Debts" aria-label="Possible cafeteria debt"> ⚠</span>';
 const detail=match.ambiguous?'Multiple debt accounts share this name. Check Cafeteria Debts before asking for payment.':'Matching name has an outstanding balance of $'+(match.cents/100).toFixed(2)+'. Verify the customer in Cafeteria Debts before asking for payment.';
 return '<div class="notice warn" role="note"><strong>Possible cafeteria debt</strong><p>'+detail+' This does not change the session or court payment.</p></div>';
}
export function createDebtReminderStore({api,allowed}){
 let owner=null,index=null,pending=null,epoch=0,status='idle';
 const identity=()=>allowed()?api.getSession()?.user?.id||null:null;
 function reset(){epoch++;owner=null;index=null;pending=null;status='idle';}
 function match(name){return owner&&owner===identity()&&status==='ready'?findDebtReminder(index,name):null;}
 function unavailable(){return Boolean(identity())&&(owner!==identity()||status!=='ready');}
 function load(){
  const id=identity();
  if(!id){reset();return Promise.resolve(false);}
  if(owner!==id){reset();owner=id;}
  if(pending)return pending;
  const generation=epoch;status='loading';
  const task=Promise.all([
   api.listAll('cafeteria_debt_people','deleted_at=is.null&order=id.asc',{select:'id,name,deleted_at'}),
   api.listAll('cafeteria_debt_entries','voided_at=is.null&order=id.asc',{select:'person_id,entry_type,amount_cents,voided_at'})
  ]).then(([people,entries])=>{
   if(generation!==epoch||identity()!==id)return false;
   if(!Array.isArray(people)||!Array.isArray(entries))throw Error('Invalid debt data');
   index=buildDebtReminderIndex(people,entries);status='ready';return true;
  }).catch(()=>{if(generation===epoch){index=null;status='error';}return false;})
  .finally(()=>{if(pending===task)pending=null;});
  pending=task;return task;
 }
 return {load,match,unavailable,reset};
}
