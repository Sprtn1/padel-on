// Coach choices grouped by category, shared by every private session form.
// `label` can add a note to one coach, such as "(inactive)" on a past session.
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
export function groupedCoachOptions(coaches,selected='',label=coach=>coach.name){
 const groups=new Map();
 for(const coach of [...(coaches||[])].sort((a,b)=>String(a.category||'').localeCompare(String(b.category||''))||a.name.localeCompare(b.name))){
  const category=coach.category||'';
  groups.set(category,(groups.get(category)||'')+'<option value="'+escapeHtml(coach.id)+'"'+(coach.id===selected?' selected':'')+'>'+escapeHtml(label(coach))+'</option>');
 }
 return [...groups].map(([category,options])=>'<optgroup label="'+(category?'Category '+escapeHtml(category):'No category')+'">'+options+'</optgroup>').join('');
}
