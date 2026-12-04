// Reconnects compare compact event IDs rather than downloading every page.
// Use an overlapping snapshot (not a max-ID cursor) because transactions can commit out of ID order.
export function createRevisionTracker({maxSeen=512}={}){
 let previous=null,seen=new Set();
 function remember(id){if(id==null)return;seen.add(String(id));while(seen.size>maxSeen)seen.delete(seen.values().next().value)}
 function event(table,id){
  if(id!=null&&seen.has(String(id)))return {changed:false,tables:[]};
  remember(id);
  return {changed:true,tables:table?[table]:null};
 }
 function reconcile(rows){
  if(!Array.isArray(rows)||rows.some(row=>row.id==null))throw Error('Invalid change metadata');
  const ids=new Set(rows.map(row=>String(row.id)));
  const initial=previous===null;
  const gap=previous!==null&&previous.size>0&&![...ids].some(id=>previous.has(id));
  const fresh=rows.filter(row=>!seen.has(String(row.id)));
  previous=ids;for(const row of rows)remember(row.id);
  if(initial||gap||fresh.some(row=>!row.source_table))return {changed:true,tables:null};
  const tables=[...new Set(fresh.map(row=>row.source_table))];
  return {changed:tables.length>0,tables};
 }
 return {event,reconcile,reset(){previous=null;seen.clear()}};
}
