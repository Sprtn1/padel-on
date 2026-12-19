// Build once per immutable array snapshot, rather than filtering and sorting the
// entire ledger for every row, comparator, summary card and account selection.
export function createLedgerIndex({key,delta,compare}){
 let source=null,groups=new Map(),balances=new Map();
 function ensure(rows){
  if(source===rows)return;
  source=rows;groups=new Map();balances=new Map();
  for(const row of rows){
   if(row.voided_at)continue;
   const id=row[key];
   if(!groups.has(id))groups.set(id,[]);
   groups.get(id).push(row);
   balances.set(id,(balances.get(id)||0)+delta(row));
  }
  for(const group of groups.values())group.sort(compare);
 }
 return {
  balance(rows,id){ensure(rows);return balances.get(id)??0;},
  entries(rows,id){ensure(rows);return (groups.get(id)||[]).slice();}
 };
}
