// Records a team match or a special-benefit game from the reservation it was played in.
// It saves on its own button and redraws only its own box, so unsaved reservation edits stay.
import {weekStart,weekEnd} from './date.js';
// The weekly and benefit rules come from the team pages' own modules through `rules`.
const esc=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const plain=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
const words=value=>plain(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const others=count=>count===1?'1 other':count+' others';

// Same rule as Quick Match: two or more other players make it free, otherwise it is half price.
export function teamMatchBenefit(teamCount){
 return teamCount<1||teamCount>4?null:4-teamCount>=2?'free':'half';
}
// The game types the database accepts next for this player; the first one is preselected.
export function benefitGameTypes(player,status){
 if(player.status==='alternating_free_paid')return [status.ready?'free':'paid'];
 if(player.status==='counting')return ['paid'];
 if(player.status==='one_free_per_week')return status.ready?['free','paid']:['paid'];
 return player.status==='next_free'?['free','paid']:['paid','free'];
}
// People whose full name is on the booking come first.
export function namedOnBooking(person,bookingName){
 const booked=new Set(words(bookingName)),name=words(person?.name);
 return name.length>0&&name.every(word=>booked.has(word));
}
const sortPeople=(people,bookingName)=>people.filter(p=>p.active).sort((a,b)=>
 namedOnBooking(b,bookingName)-namedOnBooking(a,bookingName)||a.name.localeCompare(b.name));

export function createReservationBenefits({api,today,addDays,toast,teamAllowed=()=>false,otherAllowed=()=>false,onRecorded=()=>{},rules}){
 let view=null;
 const statusOf=player=>rules.otherBenefitStatus(player,view.other.games,weekStart(view.row.business_date),weekEnd(view.row.business_date));
 const fresh=row=>({row,open:null,team:null,other:null,selected:new Set(),player:null,type:null,busy:false,error:'',teamId:crypto.randomUUID(),gameId:crypto.randomUUID()});
 const eligible=row=>Boolean(row&&(row.sport||'padel')==='padel'&&(row.booking_type||'reservation')==='reservation'&&!row.private_client_id&&
  row.status!=='cancelled'&&row.business_date<=today()&&row.business_date>=addDays(today(),-30)&&(teamAllowed()||otherAllowed()));
 // The same queries as the team pages, so an already loaded list costs no request.
 async function load(kind){
  const since=addDays(today(),-30);
  if(kind==='team'){
   const [members,balances,matches,games,resets]=await Promise.all([api.listAll('team_members',''),api.listAll('initial_balances',''),
    api.listAll('team_matches','played_on=gte.'+since),api.listAll('team_games','played_on=gte.'+since),api.listAll('reset_events','week_start=gte.'+since)]);
   return {members,balances,matches,games,resets};
  }
  const [players,games]=await Promise.all([api.listAll('other_players',''),api.listAll('other_games','played_on=gte.'+addDays(today(),-36))]);
  return {players,games};
 }
 const recordedTeam=()=>view.team?.matches.find(m=>m.reservation_id===view.row.id&&!m.voided_at);
 const recordedGame=id=>view.other?.games.find(g=>g.reservation_id===view.row.id&&g.player_id===id);
 const remaining=member=>member.unlimited?Infinity:rules.getWeeklyStatus(member,view.row.business_date,view.team.balances,view.team.games,view.team.resets).remain;
 const option=(action,person,{pressed,disabled,detail,tag})=>'<button type="button" class="cafe-client-option" data-action="'+action+'" data-id="'+esc(person.id)+
  '" aria-pressed="'+Boolean(pressed)+'"'+(disabled?' disabled':'')+'><span class="cafe-client-name"><strong>'+esc(person.name)+'</strong>'+
  (detail?'<small>'+esc(detail)+'</small>':'')+'</span><span class="cafe-client-balance">'+esc(tag)+'</span></button>';
 function teamHTML(){
  if(!view.team)return '';
  const saved=recordedTeam();
  if(saved){
   const names=view.team.games.filter(g=>g.match_id===saved.id&&!g.voided_at).map(g=>view.team.members.find(m=>m.id===g.member_id)?.name).filter(Boolean);
   return '<p class="cafe-benefit-saved" role="status">✓ Team match recorded: '+esc(names.join(', '))+(saved.non_team_count?' + '+others(saved.non_team_count):'')+
    ' · '+(saved.benefit_type==='free'?'Free':'Half price')+'</p>';
  }
  const people=sortPeople(view.team.members,view.row.customer_name),count=view.selected.size,benefit=teamMatchBenefit(count);
  return '<div class="cafe-client-list" role="group" aria-label="Team players in this match">'+people.map(member=>{
    const left=remaining(member),pressed=view.selected.has(member.id);
    return option('cafe-schedule-benefit-member',member,{pressed,disabled:view.busy||(!pressed&&(left<1||count>=4)),
     detail:namedOnBooking(member,view.row.customer_name)?'Name on this booking':'',tag:pressed?'✓ Playing':left===Infinity?'Unlimited':left<1?'None left':left+' left'});
   }).join('')+'</div>'+
   '<p class="cafe-client-note" role="status">'+(benefit?count+' team + '+others(4-count)+' · '+(benefit==='free'?'Free game':'Half price')+'. Uses one weekly game for each team player.':'Tap the team players who played.')+'</p>'+
   '<button type="button" class="btn btn-primary" data-action="cafe-schedule-benefit-save-team"'+(!benefit||view.busy?' disabled':'')+'>'+(view.busy?'Recording…':'Record team match')+'</button>';
 }
 function otherHTML(){
  if(!view.other)return '';
  const people=sortPeople(view.other.players,view.row.customer_name);
  if(!people.length)return '<p class="cafe-client-note">No active benefit players.</p>';
  const chosen=people.find(p=>p.id===view.player),types=chosen?benefitGameTypes(chosen,statusOf(chosen)):[];
  return '<div class="cafe-client-list" role="group" aria-label="Benefit player in this match">'+people.map(player=>{
    const saved=recordedGame(player.id),status=statusOf(player);
    return option('cafe-schedule-benefit-player',player,{pressed:view.player===player.id,disabled:view.busy||Boolean(saved),
     detail:rules.benefitRuleLabel(player),tag:saved?'✓ Recorded · '+(saved.game_type==='free'?'Free':'Paid'):status.label});
   }).join('')+'</div>'+
   (chosen?'<div class="cafe-benefit-types" role="group" aria-label="Game type">'+types.map(type=>'<button type="button" class="btn btn-light" data-action="cafe-schedule-benefit-type" data-type="'+type+
     '" aria-pressed="'+(view.type===type)+'"'+(view.busy?' disabled':'')+'>'+(type==='free'?'Free game':'Paid game')+'</button>').join('')+'</div>':
    '<p class="cafe-client-note">Tap the player who played.</p>')+
   '<button type="button" class="btn btn-primary" data-action="cafe-schedule-benefit-save-other"'+(!chosen||view.busy?' disabled':'')+'>'+
   (view.busy?'Recording…':chosen?'Record '+(view.type==='free'?'free':'paid')+' game for '+esc(chosen.name):'Record benefit game')+'</button>';
 }
 function body(){
  const tab=(kind,label)=>'<button type="button" class="btn btn-light" data-action="cafe-schedule-benefit-open" data-kind="'+kind+'" aria-expanded="'+(view.open===kind)+'"'+(view.busy?' disabled':'')+'>'+label+'</button>';
  return '<legend>Team &amp; benefit players</legend><div class="cafe-benefit-tabs">'+(teamAllowed()?tab('team','Team match'):'')+(otherAllowed()?tab('other','Benefit player'):'')+'</div>'+
   (view.error?'<p class="cafe-scheduler-warning" role="alert">'+esc(view.error)+'</p>':'')+
   (view.open&&!view[view.open]&&!view.error?'<p class="cafe-client-note" role="status">Loading players…</p>':'')+
   (view.open==='team'?teamHTML():view.open==='other'?otherHTML():'');
 }
 function html(row,hidden=false){
  if(!eligible(row)){view=null;return '';}
  if(view?.row.id!==row.id)view=fresh(row);
  view.row=row;
  return '<fieldset class="cafe-scheduler-payment-fieldset cafe-benefit-fieldset" data-reservation-benefits'+(hidden?' hidden':'')+'>'+body()+'</fieldset>';
 }
 function draw(){
  const node=typeof document==='undefined'?null:document.querySelector('[data-reservation-benefits]');
  if(!node||!view)return;
  const top=node.querySelector('.cafe-client-list')?.scrollTop||0,focused=node.contains(document.activeElement)?document.activeElement.dataset:null;
  node.innerHTML=body();
  const list=node.querySelector('.cafe-client-list');if(list)list.scrollTop=top;
  if(focused)[...node.querySelectorAll('button')].find(b=>['action','id','kind','type'].every(key=>b.dataset[key]===focused[key]))?.focus({preventScroll:true});
 }
 async function show(kind){
  const current=view;
  current.error='';draw();
  try{const data=await load(kind);if(view===current)current[kind]=data;}
  catch(error){if(view===current)current.error=error.message||'Unable to load players.';}
  if(view===current)draw();
 }
 async function save(kind){
  const current=view,team=kind==='team';
  if(current.busy||(team?!teamAllowed():!otherAllowed()))return;
  current.busy=true;current.error='';draw();
  try{
   if(team)await api.rpc('club_reservation_team_match',{p_reservation_id:current.row.id,p_match_id:current.teamId,p_member_ids:[...current.selected]});
   else await api.rpc('club_reservation_benefit_game',{p_reservation_id:current.row.id,p_game_id:current.gameId,p_player_id:current.player,p_game_type:current.type});
   // A new reference only after success: retrying an uncertain save cannot count twice.
   if(team){current.teamId=crypto.randomUUID();current.selected.clear();}
   else{current.gameId=crypto.randomUUID();current.player=null;current.type=null;}
   toast(team?'Team match recorded on the Team Members page.':'Game recorded on the Other Benefits page.');
   onRecorded(team?['team_matches','team_games']:['other_games','other_players']);
  }catch(error){current.error=error.message||'Could not record. Try again.';}
  finally{current.busy=false;}
  if(view!==current)return;
  if(current.error)draw();else await show(kind);
 }
 async function action(target){
  const act=target.dataset.action.slice('cafe-schedule-benefit-'.length),id=target.dataset.id;
  if(!view||view.busy)return true;
  if(act==='open'){
   const kind=target.dataset.kind==='other'?'other':'team';
   if(kind==='team'?!teamAllowed():!otherAllowed())throw Error('Recording these games is not permitted.');
   view.open=view.open===kind?null:kind;view.error='';
   if(view.open)await show(kind);else draw();
  }else if(act==='member'){
   if(!view.selected.delete(id)&&view.selected.size<4)view.selected.add(id);
   draw();
  }else if(act==='player'){
   const player=view.other?.players.find(p=>p.id===id);
   if(player){view.player=view.player===id?null:id;view.type=view.player?benefitGameTypes(player,statusOf(player))[0]:null;view.gameId=crypto.randomUUID();}
   draw();
  }else if(act==='type'){view.type=target.dataset.type;view.gameId=crypto.randomUUID();draw();}
  else if(act==='save-team'){if(teamMatchBenefit(view.selected.size))await save('team');}
  else if(act==='save-other'){if(view.player&&view.type)await save('other');}
  return true;
 }
 return {html,action,reset(){view=null;}};
}
