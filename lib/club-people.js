// Coaches and matchmakers: administrator directory shown in Settings.
// Rendering and input checks only. Permissions are enforced again by the database.
export const COACH_CATEGORIES=Object.freeze(['A','B','C']);

const cleanName=value=>String(value??'').trim().replace(/\s+/g,' ');
function checkedName(value,people,id){
 const name=cleanName(value);
 if(name.length<2||name.length>100)throw Error('Enter a name between 2 and 100 characters.');
 const same=people.find(p=>p.id!==id&&cleanName(p.name).toLowerCase()===name.toLowerCase());
 if(same)throw Error(same.name+' is already in the list'+(same.active?'.':' as inactive. Edit that entry to make them active again.'));
 return name;
}
export function coachPayload(data,coaches,id,create){
 if(!COACH_CATEGORIES.includes(data.category))throw Error('Choose a category.');
 return {p_id:id,p_create:create,p_name:checkedName(data.name,coaches,id),p_category:data.category,p_active:data.active!=='false'};
}
export function matchmakerPayload(data,matchmakers,id,create){
 const rate=Number(data.commission_rate);
 if(!['streak','fixed'].includes(data.commission_mode)||String(data.commission_rate??'').trim()===''||!Number.isFinite(rate)||rate<0||rate>100)
  throw Error('Enter a valid commission type and percentage (0–100).');
 return {p_id:id,p_create:create,p_name:checkedName(data.name,matchmakers,id),p_active:data.active!=='false',
  p_commission_mode:data.commission_mode,p_commission_bps:Math.round(rate*100)};
}
// Oldest first, so a new matchmaker is added after the existing ones.
export function sortMatchmakers(list){
 return [...list].sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
}
export function replacePerson(list,row){
 return list.some(p=>p.id===row.id)?list.map(p=>p.id===row.id?row:p):[...list,row];
}
// Inactive matchmakers stay reachable while they are selected or still owed money.
export function visibleMatchmakers(list,selectedId,outstanding){
 return list.filter(p=>p.active||p.id===selectedId||outstanding(p)>0);
}
export function upcomingCoachSessions(bookings,coachId,today){
 return bookings.filter(b=>b.private_coach_id===coachId&&b.status!=='cancelled'&&!b.private_session_entry_id&&b.business_date>=today).length;
}
const directoryOrder=(a,b)=>Number(b.active)-Number(a.active)||a.name.localeCompare(b.name);
function rows(list,detail,action,{esc,btn,tag}){
 return '<div class="people-list">'+[...list].sort(directoryOrder).map(p=>
  '<div class="people-row'+(p.active?'':' inactive')+'"><div><strong>'+esc(p.name)+'</strong><small>'+esc(detail(p))+'</small></div>'+
  (p.active?'':tag('Inactive','gray'))+
  btn('Edit',action,'btn-light btn-xs','data-id="'+esc(p.id)+'" aria-label="Edit '+esc(p.name)+'"')+'</div>').join('')+'</div>';
}
export function peopleSettings({coaches,coachesReady,coachesError,matchmakers,commissionLabel},ui){
 const {btn}=ui;
 const coachList=coachesReady?(coaches.length?rows(coaches,c=>'Category '+c.category,'edit-coach',ui):'<div class="notice">No coaches yet.</div>')
  :'<div class="notice">'+(coachesError?'Unable to load coaches. Refresh to try again.':'Loading coaches…')+'</div>';
 return '<div class="settings-grid people-settings">'+
  '<article id="po-settings-coaches" class="panel settings-box"><h3>Coaches</h3><p>Active coaches can be chosen for private sessions, court bookings and reminders.</p>'+
   coachList+(coachesReady?btn('Add Coach','new-coach','btn-primary'):'')+'</article>'+
  '<article id="po-settings-commissions" class="panel settings-box"><h3>Matchmakers</h3><p>Each matchmaker has their own commission. Changes apply to newly recorded games.</p>'+
   (matchmakers.length?rows(matchmakers,commissionLabel,'edit-matchmaker',ui)+btn('Add Matchmaker','new-matchmaker','btn-primary'):'<div class="notice">No matchmakers loaded.</div>')+
   '<div class="notice">Streak: 15% · 15% · 20% · 20% · 25% · 25% · 30%. Fixed: the same chosen percentage for each new game.</div></article></div>';
}
const STATUS=[['true','Active'],['false','Inactive']];
const renameNotice=what=>'<div class="notice">Changing the name also changes it on past '+what+'. To replace someone, make them inactive and add the new person.</div>';
export function coachForm(coach,upcoming,{field,selectField,formActions}){
 return '<form id="modal-form" data-save="save-coach">'+field('name','Full name',coach?.name||'','text','required minlength="2" maxlength="100" autocomplete="off"')+
  selectField('category','Category',[...(coach?[]:[['','Choose category']]),...COACH_CATEGORIES.map(c=>[c,'Category '+c])],coach?.category||'')+
  (coach?selectField('active','Status',STATUS,String(coach.active!==false))+
   (upcoming?'<div class="notice warn">'+upcoming+' upcoming '+(upcoming===1?'session is':'sessions are')+' booked with this coach. If you make them inactive, choose another coach for '+(upcoming===1?'it':'them')+'.</div>':'')+
   renameNotice('sessions and reports'):'')+
  formActions(coach?'Save Coach':'Add Coach')+'</form>';
}
export function matchmakerForm(person,{field,selectField,formActions}){
 return '<form id="modal-form" data-save="save-matchmaker">'+field('name','Full name',person?.name||'','text','required minlength="2" maxlength="100" autocomplete="off"')+
  selectField('commission_mode','Commission type',[['streak','Streak'],['fixed','Fixed percentage']],person?.commission_mode||'fixed')+
  field('commission_rate','Fixed percentage (used only in fixed mode)',Number(person?.commission_bps??2000)/100,'number','required min="0" max="100" step="0.01"')+
  (person?selectField('active','Status',STATUS,String(person.active!==false))+
   '<div class="notice">Existing games keep their commission. Switching to streak starts a new streak.</div>'+renameNotice('games and reports'):'')+
  formActions(person?'Save Matchmaker':'Add Matchmaker')+'</form>';
}
