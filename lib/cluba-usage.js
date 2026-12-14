// ClubA quantities are whole cases; money is integer USD cents.
export function summarizeClubA(rows,rate){
 const large=rows.reduce((n,r)=>n+Number(r.large_cases),0),small=rows.reduce((n,r)=>n+Number(r.small_cases),0);
 const largeCost=rate?large*rate.large_cents:null,smallCost=rate?small*rate.small_cents:null;
 return {large,small,largeCost,smallCost,total:rate?largeCost+smallCost:null};
}
export function validateClubAEntry(date,large,small,month,today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(0,7)!==month||date>today||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Choose a valid date in the selected month, not in the future.');
 if(![large,small].every(n=>Number.isInteger(n)&&n>=0&&n<=10000)||large+small===0)throw Error('Enter at least one whole water case (maximum 10,000 per size).');
}

export function summarizeClubAItems(rows,rate){
 const water=rows.filter(r=>!r.item_name);
 const base=summarizeClubA(water,rate);
 const groups=new Map();
 let otherQuantity=0,otherCost=0;
 for(const row of rows){
  if(!row.item_name)continue;
  const name=String(row.item_name).trim(),quantity=Number(row.item_quantity),unitCents=Number(row.item_unit_cents);
  const key=JSON.stringify([name.toLowerCase(),unitCents]);
  const g=groups.get(key)||{name,quantity:0,unitCents,cost:0};
  g.quantity+=quantity;g.cost+=quantity*unitCents;groups.set(key,g);
  otherQuantity+=quantity;otherCost+=quantity*unitCents;
 }
 const total=base.total===null&&base.large+base.small>0?null:(base.total??0)+otherCost;
 return {...base,otherQuantity,otherCost,otherGroups:[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.unitCents-b.unitCents),total};
}
export function validateClubAOther(date,name,quantity,cents,month,today){
 validateClubAEntry(date,1,0,month,today);
 if(typeof name!=='string'||!name.trim()||name.trim().length>120)throw Error('Enter an item name (up to 120 characters).');
 if(!Number.isInteger(quantity)||quantity<1||quantity>10000)throw Error('Enter a whole quantity between 1 and 10,000.');
 if(!Number.isInteger(cents)||cents<0||cents>100000000)throw Error('Enter a valid unit cost.');
}

export function mergeClubASavedRow(rows,saved){
 return [saved,...rows.filter(row=>row.id!==saved.id)].sort((a,b)=>
  String(b.taken_on).localeCompare(String(a.taken_on))||
  String(b.created_at).localeCompare(String(a.created_at))||
  String(b.id).localeCompare(String(a.id)));
}
