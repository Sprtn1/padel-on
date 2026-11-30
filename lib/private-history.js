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
