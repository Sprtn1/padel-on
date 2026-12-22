// Financial workflow safety without extra database reads or writes.
const normalized=value=>String(value??'').trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const comparable=(actual,expected)=>typeof expected==='number'?Number(actual??0)===expected:
 expected===null?actual==null:normalized(actual)===normalized(expected);
export function recentFinancialDuplicate(rows,fields,{now=Date.now(),windowMs=5*60*1000,excludeId=null}={}){
 let latest=null;
 for(const row of rows||[]){
  const ts=Date.parse(row.created_at||'');
  if(row.voided_at||row.id===excludeId||!Number.isFinite(ts)||ts>now+60000||now-ts>windowMs)continue;
  if(!Object.entries(fields).every(([key,value])=>comparable(row[key],value)))continue;
  if(!latest||ts>Date.parse(latest.created_at))latest=row;
 }
 return latest;
}
export function confirmFinancialDuplicate(row,description,confirm){
 if(!row||typeof confirm!=='function')return true;
 const time=new Date(row.created_at).toLocaleTimeString('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit'});
 const linked=row.source_private_entry_id||row.source_cafeteria_debt_entry_id||row.goods_from_debt_entry_id||row.source_court_split_id;
 return confirm.call(globalThis,'Possible duplicate: '+description+' was already recorded at '+time+' Beirut time. '+
  (linked?'The earlier Whish entry was created automatically from another workspace. ':'')+
  'Record another separate transaction only if this is intentional.');
}
export function projectedFinancialBalance(kind,current,{amount=0,fee=0,paid=0}={}){
 if(![current,amount,fee,paid].every(Number.isSafeInteger)||amount<0||fee<0||paid<0)throw Error('Enter valid amounts.');
 const result=kind==='debt-charge'?current+amount:kind==='debt-payment'?current-amount:
  kind==='private-session'?current+paid-fee:kind==='private-deposit'?current+amount:NaN;
 if(!Number.isSafeInteger(result))throw Error('Invalid balance.');
 return result;
}
// Definite HTTP client rejections have not posted a transaction. A timeout,
// conflict, network loss or server failure can leave the outcome uncertain.
export function uncertainFinancialFailure(error){
 const status=error?.status;
 return !Number.isInteger(status)||status<400||status>=500||[408,409,425,429].includes(status);
}
export function createFinancialAttemptRegistry({makeId=()=>globalThis.crypto.randomUUID()}={}){
 const attempts=new Map();
 return {
  current:scope=>attempts.get(scope)||null,
  begin(scope,payload,id=null){
   const fingerprint=JSON.stringify(payload),previous=attempts.get(scope);
   if(previous){
    if(previous.fingerprint!==fingerprint)throw Error('The previous save was not confirmed. Check the ledger and retry the original details before recording a different transaction.');
    return previous;
   }
   const attempt={scope,fingerprint,id:id||makeId(),uncertain:false};attempts.set(scope,attempt);return attempt;
  },
  success(attempt){if(attempts.get(attempt.scope)===attempt)attempts.delete(attempt.scope);},
  failure(attempt,error){if(attempts.get(attempt.scope)!==attempt)return;if(uncertainFinancialFailure(error))attempt.uncertain=true;else if(!attempt.uncertain)attempts.delete(attempt.scope);},
  reset(){attempts.clear();}
 };
}
