// Court planner: reservation payments use source-linked Cash/Whish receipts, while
// financial ledger entries retain their IDs and accounting. Never count both.
import {courtPriceCents,rentalPriceCents,reservationRentalPriceCents,COURT_MAX_DURATION_MINUTES} from './court-bookings.js';
import {courtAllocation,courtSplitAmountText,applyCourtPaymentPreset,FREE_PRICE_ADMIN_ONLY} from './court-payment-splits.js?v=20261230-free-price';
import {createReservationBenefits} from './reservation-benefits.js';
import {sportInfo,COURT_SPORTS,normalizedCourt,calendarOccupancy,courtTitle} from './club-court-sports.js';
import {openingHours,courtName} from './club-config.js';
import {padelCourtTimeGrid,COURT_GRID_HOURS,COURT_GRID_HEIGHT,COURT_GRID_HOUR_HEIGHT,
 COURT_GRID_START_MINUTES,COURT_GRID_END_MINUTES} from './court-timetable.js';

import {scheduleAgendaItems} from './operational-layout.js';

import {isUnlinkedMatchpointPrivate,matchpointCoachLabel,matchpointCoachId} from './matchpoint-private.js';
import {groupedCoachOptions} from './coach-options.js';
import {bookingDebtName,debtReminderHTML,privateBalanceHTML,hasPrivateDebt,privateBalanceText} from './debt-reminders.js';
import {capitalizeNameField,buildWhatsAppReminder,reminderFirstName,reminderArabicName,openWhatsAppDraft,whatsappOpenLabel,whatsappHandoffNotice,confirmManualReminder,reminderConfirmationCurrent,loadReminderCoaches,reminderCoachOptions,requireReminderCoach} from './whatsapp-reminders.js?v=20261222-reminder-names';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const timeMinute=value=>{
 const s=String(value??'').slice(0,5);
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))return null;
 const minute=Number(s.slice(0,2))*60+Number(s.slice(3));
 return minute<=60?minute+1440:minute;
};
const clock=minute=>String(Math.floor(minute/60)%24).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const snap=(minute,duration=60)=>Math.min(COURT_GRID_END_MINUTES-duration,
 Math.max(COURT_GRID_START_MINUTES,Math.round(minute/30)*30));
const durationOf=row=>{
 if(row.duration_minutes)return Number(row.duration_minutes);
 const a=timeMinute(row.booking_start_time),b=timeMinute(row.booking_end_time);
 if(a===null||b===null)return 60;
 let result=b-a;
 if(result<=0)result+=1440;
 return result;
};
const durationChoices=[30,60,90,120,150,180,240,300,360,480,600,720,750,780,810,840,870,900,930,960];
// Read the existing court tariff table; no duplicated prices in the scheduler.
export function timetableCourtPriceCents(sport,start,duration,players=4,local=false){
 try{
  const minutes=timeMinute(start),span=Number(duration);
  if(minutes===null||!Number.isInteger(span)||span<1||span>COURT_MAX_DURATION_MINUTES||(!local&&minutes+span>COURT_GRID_END_MINUTES))return null;
  return courtPriceCents(sportInfo(sport).category,start,clock(minutes+span),players);
 }catch{return null;}
}
export function courtSchedulerMove(start,duration,deltaPixels){
 const value=timeMinute(start);
 if(value===null)return null;
 return clock(snap(value+deltaPixels*60/COURT_GRID_HOUR_HEIGHT,duration));
}


/* Presentation-only indicator. The schedule is a Beirut business day (opening hours).
   00:00–00:59 belongs to the preceding date; past/future dates show no live line. */
export function courtCurrentTimeBeirut(selectedDate,shiftDate,instant=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).formatToParts(instant);
 const part=type=>parts.find(value=>value.type===type)?.value;
 const day=part('year')+'-'+part('month')+'-'+part('day');
 const hour=Number(part('hour')),minute=Number(part('minute'));
 if(!Number.isFinite(hour)||!Number.isFinite(minute))return null;
 const late=hour===0;
 if(!late&&hour*60<COURT_GRID_START_MINUTES)return null;
 const businessDate=late?shiftDate(day,-1):day;
 if(businessDate!==selectedDate)return null;
 const absolute=late?1440+minute:hour*60+minute;
 if(absolute>COURT_GRID_END_MINUTES)return null;
 return {topPx:Math.round((absolute-COURT_GRID_START_MINUTES)*COURT_GRID_HOUR_HEIGHT/60),
  label:String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')};
}
const sportIconPaths={
 padel:'<rect x="6.5" y="2.5" width="11" height="14" rx="5.5" transform="rotate(32 12 9.5)"/><path d="m7.5 17.5-3 4"/><path d="M9 6.5h.01M13 8h.01M10 11h.01M14 12h.01" stroke-width="2.6" stroke-linecap="round"/>',
 pickleball:'<circle cx="12" cy="12" r="9"/><circle cx="9" cy="7.5" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="11" cy="16" r="1" fill="currentColor" stroke="none"/><circle cx="6.5" cy="13" r="1" fill="currentColor" stroke="none"/><circle cx="17" cy="16.5" r="1" fill="currentColor" stroke="none"/>',
 basketball:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.5 6c6.5 4 6.5 8 0 12M18.5 6c-6.5 4-6.5 8 0 12"/>'
};
const sportTabIcon=key=>'<svg class="ck-sport-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(sportIconPaths[key]||'')+'</svg>';


// The sport tabs sit outside the calendar that background syncs patch in place.
export function patchSportCounts(mounted,fresh){
 const tabs='.cafe-scheduler-sports [data-sport]';
 const updated=new Map([...fresh.querySelectorAll(tabs)].map(tab=>[tab.dataset.sport,tab]));
 for(const tab of mounted.querySelectorAll(tabs)){
  const next=updated.get(tab.dataset.sport);
  if(!next||next.innerHTML===tab.innerHTML)continue;
  tab.innerHTML=next.innerHTML;
  tab.setAttribute('aria-label',next.getAttribute('aria-label'));
 }
}

/* Display-only slot selection. Both edges snap to the existing 30-minute grid. */
export function courtSchedulerSelection(anchorMinute,focusMinute,extended=false){
 const slot=raw=>Math.max(COURT_GRID_START_MINUTES,Math.min(COURT_GRID_END_MINUTES-30,
  Math.floor(Number(raw)/30)*30));
 const anchor=slot(anchorMinute),focus=slot(focusMinute);
 let startMinute=Math.min(anchor,focus),endMinute=extended?Math.max(anchor,focus)+30:
  Math.min(COURT_GRID_END_MINUTES,startMinute+60);
 // Allow dragging across the full opening hours (960 min by default).
 // Retain a duration guard for any future grid range changes.
 if(endMinute-startMinute>COURT_MAX_DURATION_MINUTES){
  if(focus<anchor)startMinute=endMinute-COURT_MAX_DURATION_MINUTES;
  else endMinute=startMinute+COURT_MAX_DURATION_MINUTES;
 }
 return {startMinute,endMinute,durationMinutes:endMinute-startMinute,
  topPx:Math.round((startMinute-COURT_GRID_START_MINUTES)*COURT_GRID_HOUR_HEIGHT/60),
  heightPx:Math.round((endMinute-startMinute)*COURT_GRID_HOUR_HEIGHT/60)};
}
// Match either part of a client's name or their visible Private Sessions ID.
export function filterPrivateTrainingClients(clients,query=''){
 const normalize=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f]/g,'').toLocaleLowerCase().trim();
 const terms=normalize(query).split(/\s+/).filter(Boolean);
 if(!terms.length)return clients;
 return clients.filter(client=>{
  // The internal UUID is not searchable: its digits and letters matched unrelated clients.
  const searchable=normalize([client.name,client.client_code].join(' '));
  return terms.every(term=>searchable.includes(term));
 });
}
// Same rule as the Private Sessions directory: a zero balance is inactive. The account
// stays bookable, so inactive matches are counted and can be revealed for a returning client.
// An unknown balance (still loading or restricted) never hides an account.
export function privateTrainingClientMatches(clients,query='',balanceOf=()=>undefined,includeInactive=false){
 const matches=filterPrivateTrainingClients(clients,query);
 const active=matches.filter(client=>balanceOf(client.id)!==0);
 const revealed=includeInactive&&Boolean(String(query).trim());
 return {clients:revealed?matches:active,inactive:revealed?0:matches.length-active.length};
}
// Paid means every visible player checkbox is explicitly ticked, not an allocation total.
export function courtBookingAllPlayersMarked(row,sport='padel',{ledger=false}={}){
 const marks=row?.checkmarks;
 if(!Array.isArray(marks))return false;
 const players=sport==='basketball'?6:sport==='pickleball'?
  (Number(row.pickleball_player_count)===2||(ledger&&row.pickleball_player_count==null&&marks.length===2)?2:4):4;
 return marks.length>=players&&Array.from({length:players},(_,index)=>marks[index]===true).every(Boolean);
}
// One tap ticks every visible player; when all are ticked it clears them instead.
// It only fills the form: nothing is sent until the reservation is saved.
export const markAllLabel=marks=>marks.length&&marks.every(Boolean)?'Clear all':'Mark all paid';
const visibleMarks=form=>[...form.querySelectorAll('.cafe-scheduler-player-marks .cafe-marks label')].filter(label=>!label.hidden).map(label=>label.querySelector('input'));
export function syncMarkAllButton(form){
 const button=form?.querySelector?.('[data-action="cafe-schedule-mark-all"]');
 if(button)button.textContent=markAllLabel(visibleMarks(form).map(input=>input.checked));
}
export function toggleAllMarks(form){
 const inputs=visibleMarks(form),paid=!inputs.every(input=>input.checked);
 for(const input of inputs)input.checked=paid;
 syncMarkAllButton(form);
}
// Recognize only complete recurring titles from the original provider snapshot.
export function isFixedMatchpointReservation(row){
 return row?.external_source==='matchpoint'&&row.external_kind==='bookings'&&row.status!=='cancelled'&&!row.external_alert&&row.booking_type==='reservation'&&
 /^.+\s+(?:season|fixed|fix) booking from \d{1,2}\/\d{1,2}\/\d{4} to \d{1,2}\/\d{1,2}\/\d{4},?\s+(?:of\s+)?\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}\.?$/iu.test(String(row.external_remote_snapshot?.customer_name||''));
}
export function validateFixedBookingPhone(value){
 const phone=String(value??'').trim();
 if(!phone)return null;
 if(phone.length>64||!/^\+?[0-9 ().-]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15)throw Error('Enter a valid phone number (7 to 15 digits).');
 return phone;
}
export function fixedBookingPhoneCard(row,contact,loading=false,error=false,writing=false){
 if(!isFixedMatchpointReservation(row))return '';
 const shared=contact?.scope==='name';
 const value=contact?.review_required?null:contact?.phone||row.external_phone;
 return '<div class="ck-detail-box"><span class="ck-detail-label">Fixed booking contact</span>'+
  (value?'<div class="ck-detail-value">'+escapeHtml(value)+'</div><small>'+ (contact?.phone?(shared?'Saved by staff for this fixed-booking name':'Saved by staff for this recurring booking'):'Imported from MatchPoint')+'</small>':'<small>No phone number saved.</small>')+
  (contact?.review_required?'<small>Different numbers were previously saved for this name. Confirm the correct number before sharing it across bookings.</small>':'')+
  (loading?'<small>Loading saved contact…</small>':error?'<small>Unable to load contact. Close and reopen this booking to retry.</small>':contact?.eligible&&contact.can_edit?
   '<small>'+(shared?'Changes apply to all fixed bookings with this exact customer name, including future seasons.':'Changes apply to this recurring booking only.')+'</small><div><button type="button" class="btn btn-light" data-action="cafe-schedule-fixed-phone"'+(writing?' disabled':'')+'>'+(contact.review_required?'Confirm phone number':contact.phone?'Edit saved phone':'Add phone number')+'</button></div>':'')+
  '</div>';
}
export function createCourtScheduler({api,today,addDays,rerender,toast,onLedgerChanged,onReservationChanged=async()=>{},onLedgerPaymentEdit=async()=>{},isAdmin=()=>false,reminderAllowed=isAdmin,lockedDate=()=>null,debtReminderFor=()=>null,debtReminderUnavailable=()=>false,canSettleDebt=()=>false,privateBalanceFor=()=>null,privateBalanceAllowed=()=>false,privateSettlementAllowed=()=>false,privateBalanceUnavailable=()=>false,reminderContacts=()=>({}),loadReminderTemplates=null,loadReminderStatus=null,reminderNameMemory=null,reservationBenefits={}}){
 const benefits=createReservationBenefits({api,today,addDays,toast,...reservationBenefits});
 let businessDate=today(),sport='padel',reservations=[],ledgerRows=[],paymentSplits=[],closingStatus='open',
  matchpointPrimaryActive=false,
  loadedDate='',loading=false,error='',requestNumber=0,editor=null,writing=false,drag=null,skipClickUntil=0,
  trainingOptions=null,trainingOptionsPromise=null,matchmakers=null,matchmakersPromise=null,optionsEpoch=0,details=null,mobileCourt='C1',scheduleView='grid',hoverSlot=null,slotSelection=null,showInactiveClients=false;
 const knownPrivateBalances=new Map();
 const maxDate=()=>addDays(today(),365);
 const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='2025-01-01'&&s<=maxDate();
 const active=()=>api.getSession()?.access_token;
 const storeEmptySplits=()=>[];
 const find=id=>reservations.find(row=>row.id===id&&row.status!=='cancelled');
 const findLedger=id=>ledgerRows.find(row=>row.id===id&&row.category===sportInfo(sport).category&&!row.voided_at);
 const findSplit=(kind,id)=>paymentSplits.find(p=>p.source_kind===kind&&p.source_id===id)||null;
 const getSuggestedPrice=(start,duration,players=4)=>timetableCourtPriceCents(sport,start,duration,players)??0;
 const paymentText=cents=>courtSplitAmountText(cents);
 const eligibleDebtRow=row=>row&&row.booking_type!=='block'&&row.status!=='cancelled';
 const debtMatch=row=>eligibleDebtRow(row)?debtReminderFor(bookingDebtName(row)):null;
 const privateMatch=row=>eligibleDebtRow(row)?privateBalanceFor(bookingDebtName(row),row.private_client_id||''):null;
 const anyDebt=row=>Boolean(debtMatch(row)||hasPrivateDebt(privateMatch(row)));
 const cafeteriaMarkup=(row,compact=false)=>debtReminderHTML(debtMatch(row),compact,{name:bookingDebtName(row),canSettle:!compact&&!writing&&canSettleDebt(bookingDebtName(row)),canOpen:!compact&&!writing});
 const debtMarkup=(row,compact=false,includePrivate=true)=>cafeteriaMarkup(row,compact)+(includePrivate?privateBalanceHTML(privateMatch(row),{compact,showCredit:!compact&&Boolean(row?.private_client_id),canOpen:!compact&&privateBalanceAllowed(),canSettle:!compact&&privateSettlementAllowed()}):'');
 const debtCheckNotice=()=>(debtReminderUnavailable()?'<p class="cafe-scheduler-warning">Cafeteria debt check unavailable. Check Cafeteria Debts separately.</p>':'')+(privateBalanceUnavailable()?'<p class="cafe-scheduler-warning">Private balance check unavailable. Check Private Sessions separately.</p>':'');
 async function ensureTrainingOptions(){
  if(trainingOptions)return trainingOptions;
  if(!trainingOptionsPromise){
   const epoch=optionsEpoch;
   const task=Promise.all([api.listAll('private_clients'),api.listAll('private_coaches')]).then(([clients,coaches])=>{
    if(epoch!==optionsEpoch||!active())return null;
    trainingOptions={
     clients:clients.filter(c=>c.active&&!c.deleted_at).sort((a,b)=>a.name.localeCompare(b.name)),
     coaches:coaches.filter(c=>c.active).sort((a,b)=>a.name.localeCompare(b.name))
    };return trainingOptions;
   }).finally(()=>{if(trainingOptionsPromise===task)trainingOptionsPromise=null;});
   trainingOptionsPromise=task;
  }
  return trainingOptionsPromise;
 }
 function selectedBalanceMarkup(clientId,fee,recorded=false){
  if(!clientId)return '<p class="po-private-balance-placeholder">Select a private client to see their current account balance.</p>';
  if(!privateBalanceAllowed())return '<p class="po-private-balance-placeholder">Private balance access is restricted.</p>';
  const account=privateBalanceFor('',clientId);
  if(!account)return '<p class="po-private-balance-placeholder">Private account balance unavailable. Refresh or check Private Sessions.</p>';
  let feeCents=null;try{if(String(fee??'').trim()!=='')feeCents=moneyCents(fee);}catch{}
  return privateBalanceHTML(account,{showCredit:true,feeCents,recorded,canOpen:false})+
   debtReminderHTML(debtReminderFor(account.name),false,{name:account.name,canSettle:false});
 }
 function updateSelectedPrivateBalance(form){
  const node=form?.querySelector('[data-private-balance-preview]');
  if(!node)return false;
  const id=form.querySelector('[name="private_client_id"]')?.value||'';
  const fee=form.querySelector('[name="private_session_fee"]')?.value;
  const html=selectedBalanceMarkup(id,fee,Boolean(editor?.privateRecorded));
  if(node.innerHTML!==html)node.innerHTML=html;
  return true;
 }
 function refreshPrivateBalancePreview(){
  if(typeof document==='undefined'||!editor)return false;
  const form=document.querySelector('.cafe-scheduler-dialog form[data-cafe-save="schedule-reservation"]');
  renderPrivateClientPicker(form);
  return updateSelectedPrivateBalance(form);
 }
 // Keep the last loaded balance so the list does not grow and shrink during a background refresh.
 function privateBalanceCents(id){
  const account=privateBalanceFor('',id);
  if(account)knownPrivateBalances.set(id,account.balance);
  return knownPrivateBalances.get(id);
 }
 const privateClientBalanceTag=id=>{
  const balance=privateBalanceCents(id);
  return balance===undefined?'':'<span class="cafe-client-balance'+(balance<0?' is-owing':balance>0?' is-credit':'')+'">'+escapeHtml(privateBalanceText(balance))+'</span>';
 };
 const privateClientIdentity=(name,code)=>'<span class="cafe-client-name"><strong>'+escapeHtml(name)+'</strong>'+(code?'<small>ID '+escapeHtml(code)+'</small>':'')+'</span>';
 // The booked client always shows, even when the account has since become inactive.
 function selectedPrivateClientHTML(id){
  if(!id)return '';
  const client=trainingOptions?.clients.find(c=>c.id===id),account=client?null:privateBalanceFor('',id);
  return '<div class="cafe-client-selected">'+
   privateClientIdentity(client?.name||account?.name||editor?.name||'Selected client',client?.client_code||account?.clientCode)+
   (editor?.privateRecorded?'':'<button type="button" class="btn btn-light" data-action="cafe-schedule-client-change">Change</button>')+'</div>';
 }
 function privateClientResultsHTML(query=''){
  if(!trainingOptions)return '<p class="cafe-client-note">Loading private clients…</p>';
  const {clients,inactive}=privateTrainingClientMatches(trainingOptions.clients,query,privateBalanceCents,showInactiveClients);
  const searching=Boolean(query.trim());
  return (clients.length?'<div class="cafe-client-list" role="group" aria-label="Private clients">'+clients.map(c=>
    '<button type="button" class="cafe-client-option" data-action="cafe-schedule-client-pick" data-id="'+escapeHtml(c.id)+'">'+
    privateClientIdentity(c.name,c.client_code)+privateClientBalanceTag(c.id)+'</button>').join('')+'</div>':'')+
   '<p class="cafe-client-note" role="status">'+(clients.length?clients.length+(showInactiveClients&&searching?'':' active')+' client'+(clients.length===1?'':'s'):
    searching?'No active client matches. Try another name or ID.':'No active clients.')+'</p>'+
   (searching&&inactive?'<button type="button" class="btn btn-light cafe-client-inactive" data-action="cafe-schedule-client-inactive">Show '+inactive+' inactive match'+(inactive===1?'':'es')+'</button>':'');
 }
 // One field: the search and the client list are replaced by the chosen client.
 function renderPrivateClientPicker(form){
  const input=form?.querySelector('[name="private_client_id"]'),search=form?.querySelector('[name="private_client_search"]');
  const results=form?.querySelector('[data-cafe-private-client-results]'),selected=form?.querySelector('[data-cafe-private-client-selected]');
  if(!input||!search||!results||!selected)return false;
  const id=editor?.privateClientId||'';
  input.value=id;
  const set=(node,html)=>{if(node.innerHTML!==html)node.innerHTML=html;};
  search.hidden=Boolean(id);results.hidden=Boolean(id);selected.hidden=!id;
  set(selected,selectedPrivateClientHTML(id));
  set(results,id?'':privateClientResultsHTML(search.value));
  return true;
 }
 function choosePrivateClient(form,id){
  if(!editor||editor.privateRecorded)return;
  editor.privateClientId=id;showInactiveClients=false;
  // Counts as an unsaved edit, like typing in any other field of this form.
  if(form?.dataset)form.dataset.debtDraft='true';
  const search=form?.querySelector('[name="private_client_search"]');if(search)search.value='';
  renderPrivateClientPicker(form);updateSelectedPrivateBalance(form);
  if(id)form?.querySelector('[data-action="cafe-schedule-client-change"]')?.focus({preventScroll:true});
  else search?.focus();
 }
 // Enter picks the only match instead of saving the booking; arrows move through the list.
 function keyDown(event){
  const target=event.target,form=target.closest?.('form[data-cafe-save="schedule-reservation"]');
  if(!form||!editor)return false;
  const searching=target.name==='private_client_search',option=target.closest('.cafe-client-option');
  if(!searching&&!option)return false;
  const options=[...form.querySelectorAll('.cafe-client-option')];
  if(searching&&event.key==='Enter'){
   event.preventDefault();
   if(options.length===1)choosePrivateClient(form,options[0].dataset.id);
   return true;
  }
  if(!['ArrowDown','ArrowUp'].includes(event.key))return false;
  event.preventDefault();
  const next=options.indexOf(option)+(event.key==='ArrowDown'?1:-1);
  if(next<0){if(!searching)form.querySelector('[name="private_client_search"]')?.focus();}
  else options[next]?.focus();
  return true;
 }
 function privateCoachOptions(){
  return '<option value="">Assign coach later</option>'+
   groupedCoachOptions(trainingOptions?.coaches);
 }
 function hydrateTrainingOptions(){
  if(typeof document==='undefined'||!editor||editor.kind!=='reservation')return;
  const root=document.querySelector('.cafe-scheduler-dialog');
  if(!root)return;
  const form=root.querySelector('form');
  renderPrivateClientPicker(form);updateSelectedPrivateBalance(form);
  const select=root.querySelector('[name="private_coach_id"]');
  if(select){
   const previous=select.value||editor.privateCoachId||matchpointCoachId(trainingOptions?.coaches,editor.matchpointCoach);
   select.innerHTML=privateCoachOptions();select.value=previous;
  }
 }
 function requestTrainingOptions(){
  void ensureTrainingOptions().then(options=>{if(options)hydrateTrainingOptions();}).catch(error=>toast(error.message||'Unable to load private clients',true));
 }
 async function ensureMatchmakers(){
  if(matchmakers)return matchmakers;
  if(!matchmakersPromise){
   const epoch=optionsEpoch;
   const task=api.listAll('matchmakers').then(rows=>{
    if(epoch!==optionsEpoch||!active())return null;
    matchmakers=rows.filter(row=>row.active).sort((a,b)=>a.name.localeCompare(b.name));
    // Replace only the options, never the editor or its unsaved customer/price/notes.
    if(editor?.kind==='reservation'&&sport==='padel'&&typeof document!=='undefined'){
     const select=document.querySelector('.cafe-scheduler-dialog [name="matchmaker_id"]');
     if(select){const selected=select.value||editor.matchmakerId;select.innerHTML=matchmakerOptions(selected);select.value=selected||'';}
    }else if(!editor&&isGridMounted())patchMountedBookings();
    return matchmakers;
   }).finally(()=>{if(matchmakersPromise===task)matchmakersPromise=null;});
   matchmakersPromise=task;
  }
  return matchmakersPromise;
 }
 function requestMatchmakers(){
  void ensureMatchmakers().catch(error=>toast(error.message||'Unable to load matchmakers',true));
 }
 // Drop the remembered coach and matchmaker lists after either changes. They are read again
 // only when next needed; an open booking form keeps the choices it already shows.
 function forgetPeople(){
  if(editor||details)return;
  optionsEpoch++;trainingOptions=null;trainingOptionsPromise=null;matchmakers=null;matchmakersPromise=null;
  if(isGridMounted()&&reservations.some(row=>row.matchmaker_id))requestMatchmakers();
 }
 const matchmakerName=id=>matchmakers?.find(person=>person.id===id)?.name||'Assigned matchmaker';
 function matchmakerOptions(selected){
  return '<option value="">'+(matchmakers?'Select matchmaker':'Loading matchmakers…')+'</option>'+
   (selected&&!matchmakers?.some(person=>person.id===selected)?'<option value="'+escapeHtml(selected)+'" selected>Assigned matchmaker</option>':'')+
   (matchmakers||[]).map(person=>'<option value="'+escapeHtml(person.id)+'"'+
    (person.id===selected?' selected':'')+'>'+escapeHtml(person.name)+'</option>').join('');
 }
 const moneyCents=raw=>{
  const value=String(raw??'').trim();
  if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value))throw Error('Enter valid USD amounts with up to two decimal places.');
  const cents=Math.round(Number(value)*100);
  if(!Number.isSafeInteger(cents)||cents>100000000000)throw Error('Payment amount is out of range');
  return cents;
 };
 function reset(){
  benefits.reset();cancelDrag();requestNumber++;optionsEpoch++;businessDate=today();sport='padel';reservations=[];ledgerRows=[];paymentSplits=[];closingStatus='open';
  loadedDate='';loading=false;error='';editor=null;details=null;mobileCourt='C1';scheduleView='grid';writing=false;drag=null;trainingOptions=null;trainingOptionsPromise=null;matchmakers=null;matchmakersPromise=null;showInactiveClients=false;knownPrivateBalances.clear();
 }
 function setDate(value,{loadNow=false,render=true}={}){
  const locked=lockedDate();if(locked&&value!==locked)throw Error('Use the Courts page to view other reservation dates.');
  if(!validDate(value))throw Error('Select a valid reservation date within the next year.');
  if(value!==businessDate){
   cancelDrag();businessDate=value;loadedDate='';error='';editor=null;details=null;requestNumber++;loading=false;
   if(render)rerender();
  }
  if(loadNow)void load(true);
 }
 function syncLockedDate(){const locked=lockedDate();if(locked&&locked!==businessDate)setDate(locked,{render:false});}
 async function load(force=false){
  if(!active())return;
  syncLockedDate();
  if(loadedDate===businessDate&&!force)return;
  const day=businessDate,seq=++requestNumber;
  const soft=force&&loadedDate===day;
  loading=true;error='';if(!soft)rerender();
  else if(typeof document!=='undefined'){
   const status=document.querySelector('.cafe-scheduler[data-schedule-date="'+day+'"] [data-cafe-schedule-sync]');
   if(status)status.textContent='Syncing…';
  }
  try{
   const historical=day<=today();
   const [planned,finance,closings,matchpointStatus]=await Promise.all([
    api.listAll('padel_court_reservations','business_date=eq.'+day+'&order=booking_start_time.asc'),
    historical?api.listAll('cafeteria_finance_entries','entry_date=eq.'+day):Promise.resolve([]),
    historical?api.listAll('cafeteria_day_closings','day_date=eq.'+day):Promise.resolve([]),
    api.listAll('matchpoint_sync_status').catch(()=>[])
   ]);
   if(seq!==requestNumber||day!==businessDate||!active())return;
   const ids=[...planned.map(p=>p.id),...finance.filter(f=>Object.values(COURT_SPORTS).some(info=>info.category===f.category)&&!f.voided_at).map(p=>p.id)];
   const paymentRows=ids.length?await api.listAll('court_payment_splits','source_id=in.('+ids.join(',')+')'):storeEmptySplits();
   if(seq!==requestNumber||day!==businessDate||!active())return;
   reservations=planned;ledgerRows=finance;paymentSplits=paymentRows.filter(split=>!split.voided_at);
   if(sport==='padel'&&planned.some(row=>row.matchmaker_id)&&!matchmakers)requestMatchmakers();
   closingStatus=closings[0]?.status||'open';
   matchpointPrimaryActive=Boolean(matchpointStatus[0]?.last_bookings_at);
   loadedDate=day;
  }catch(e){
   if(seq===requestNumber){error=e.message||'Could not read reservations';loadedDate='';}
  }finally{
   if(seq===requestNumber){loading=false;if(!soft||!patchMountedBookings())rerender();}
  }
 }
 const ledgerEditable=()=>businessDate<=today()&&!['closed','approved'].includes(closingStatus);
 function projectedGrid(key=sport){
  const info=sportInfo(key);
  const financial=ledgerRows.filter(row=>row.category===info.category&&!row.voided_at)
   .map(row=>({...row,source:'ledger',court_number:normalizedCourt(row,key)}));
  const upcoming=reservations.filter(row=>row.status!=='cancelled'&&(row.sport||'padel')===key)
   .filter(row=>{
    if(row.external_source||row.private_client_id||row.booking_type!=='reservation')return true;
    const start=timeMinute(row.booking_start_time);
    return start===null||!(start>=COURT_GRID_END_MINUTES||start+durationOf(row)<=COURT_GRID_START_MINUTES);
   }).map(row=>({
   id:row.id,category:info.category,court_number:row.court_number,booking_type:row.private_client_id?'private_training':row.booking_type||'reservation',
   booking_start_time:row.booking_start_time,booking_end_time:row.booking_end_time,
   name:row.customer_name,notes:row.notes,source:'reservation',
   reservationStatus:row.status,revision:row.revision,duration_minutes:row.duration_minutes,
   privateSessionFeeCents:Number(row.private_session_fee_cents||0)
  }));
  return padelCourtTimeGrid([...financial,...upcoming],key);
 }
 // All sports of the day are already loaded, so the tab counts need no extra request.
 // Blocked time is not a reservation; null means the day is not loaded yet.
 function reservationCount(key){
  if(loadedDate!==businessDate)return null;
  const grid=projectedGrid(key);
  return [...grid.columns.flatMap(lane=>lane.bookings),...grid.unplaced].filter(item=>item.bookingType!=='block').length;
 }
 function sportTab(info){
  const count=reservationCount(info.key);
  const label=info.label+(count===null?'':', '+count+' reservation'+(count===1?'':'s'));
  return '<button type="button" data-action="cafe-schedule-sport" data-sport="'+info.key+
   '" aria-label="'+escapeHtml(label)+'" aria-pressed="'+(sport===info.key)+'" class="'+(sport===info.key?'active':'')+'">'+
   sportTabIcon(info.key)+'<span class="ck-sport-label">'+escapeHtml(info.label)+'</span><span class="ck-sport-count'+
   (count?' has-reservations':'')+'" data-sport-count="'+info.key+'">'+(count??'–')+'</span></button>';
 }
 function openEditor(kind,id=null,court=null,start='18:00',selectedDuration=null,requestedType=null){
  benefits.reset();
  showInactiveClients=false;
  if(kind==='reservation'&&!id&&matchpointPrimaryActive&&requestedType!=='block'&&requestedType!=='private_training')
   throw Error('New court reservations must be created in MatchPoint. Only maintenance blocks and private training can be created here.');
  court=court||sportInfo(sport).courts[0];
  if(!loadedDate||loading)throw Error('Load the schedule first.');
  if(kind==='reservation'){
   const row=id?find(id):null;
   if(id&&!row)throw Error('Reservation not found. Reload the date.');
   // Imported bookings use this editor; the database records protected local overrides.
   const duration=row?.duration_minutes||selectedDuration||60,initialStart=row?.booking_start_time?.slice(0,5)||start;
   const split=row?findSplit('reservation',row.id):null;
   const bookingType=requestedType||(row?.private_client_id?'private_training':row?.booking_type||'reservation');
   const playerCount=sport==='pickleball'?(row?.pickleball_player_count===2?2:4):sport==='basketball'?6:4;
   const fee=bookingType!=='reservation'?0:Number(split?.amount_cents??(row?.external_source==='matchpoint'?0:(timetableCourtPriceCents(sport,initialStart,duration,playerCount,true)??0)));
   editor={kind,id:id||null,sport,court:row?.court_number||court,bookingType,start:initialStart,playerCount,
    isMatchmaking:!!row?.matchmaker_id,matchmakerId:row?.matchmaker_id||'',
     rentalPrice:reservationRentalPriceCents(row),rentalQuantity:Number(row?.racket_rental_quantity||0),originalRentalQuantity:Number(row?.racket_rental_quantity||0),
      ballQuantity:Number(row?.ball_can_quantity||0),ballPrice:Number(row?.ball_can_unit_price_cents||0),originalBallQuantity:Number(row?.ball_can_quantity||0),originalBallPrice:Number(row?.ball_can_unit_price_cents||0),
    externalSource:row?.external_source||null,externalLocalOverride:!!row?.external_local_override,
    duration,name:row?.customer_name||'',status:row?.status||'confirmed',
    clientSearch:isUnlinkedMatchpointPrivate(row)?bookingDebtName(row).trim():'',matchpointCoach:isUnlinkedMatchpointPrivate(row)?row.external_coach_name||'':'',
    privateClientId:row?.private_client_id||'',privateCoachId:row?.private_coach_id||'',
    privateFee:Number(row?.private_session_fee_cents||0),privateRecorded:!!row?.private_session_entry_id,
    notes:row?.notes||'',revision:row?.revision||null,splitRevision:split?.revision||null,
    fee,cash:split?Number(split.cash_cents)+Number(split.unpaid_cents||0):fee,
    whish:Number(split?.whish_cents||0),
    markers:Array.from({length:6},(_,i)=>Boolean(row?.checkmarks?.[i]))};
  }else if(kind==='ledger'){
   const row=findLedger(id);
   if(!row)throw Error('Recorded booking is no longer available.');
   editor={kind,id,sport,court:normalizedCourt(row,sport),bookingType:'ledger',start:row.booking_start_time?.slice(0,5)||'',
    duration:durationOf(row),name:row.name,status:'recorded',notes:row.court_notes||'',revision:null,expectedAmount:Number(row.amount_cents),expectedEnd:row.booking_end_time?.slice(0,5)||null};
  }else throw Error('Unknown booking type.');
  rerender();
  if(editor?.bookingType==='private_training')requestTrainingOptions();
  if(sport==='padel'&&editor?.isMatchmaking)requestMatchmakers();
 }
 function editorHTML(){
  if(!editor)return '';
  const isLedger=editor.kind==='ledger',info=sportInfo(sport),isBlocked=editor.bookingType==='block',isTraining=editor.bookingType==='private_training';
  const readOnly=isLedger&&!ledgerEditable();
  const markerCount=sport==='basketball'?6:sport==='pickleball'?editor.playerCount:4;
  const localOrdinary=!isLedger&&!editor.externalSource&&!isBlocked&&!isTraining;
  const suggested=timetableCourtPriceCents(sport,editor.start,editor.duration,editor.playerCount,localOrdinary);
  const priceHint=suggested===null?'No fixed price for this duration. Enter the court price manually.':
   'Suggested '+paymentText(suggested)+' USD'+(sport==='pickleball'? ' · '+editor.playerCount+' players × '+paymentText(suggested/editor.playerCount)+' USD each (rackets included)':sport==='basketball'?' · 6 players':'')+'. You can override the amount.';
  const options=(items,current)=>items.map(x=>'<option value="'+escapeHtml(x)+'"'+(String(current)===String(x)?' selected':'')+'>'+escapeHtml(x)+'</option>').join('');
  const extensionOptions=editor.externalSource==='matchpoint'?[editor.duration,editor.duration+15,editor.duration+30,editor.duration+60].filter(n=>n>0&&n<=960):[editor.duration];
  const durationOptions=[...new Set([...durationChoices,...extensionOptions])].sort((a,b)=>a-b);
  // The grid keeps the opening hours; the local booking form offers all 48 half-hour starts.
  const times=Array.from({length:!isLedger&&!editor.externalSource?48:(COURT_GRID_END_MINUTES-COURT_GRID_START_MINUTES)/30},(_,i)=>clock(COURT_GRID_START_MINUTES+i*30));
  const start=times.includes(editor.start)?times:[editor.start,...times];
  const dur=timeMinute(editor.start)===null?60:editor.duration;
  const end=timeMinute(editor.start)===null?'—':clock(timeMinute(editor.start)+dur);
  return '<div class="cafe-scheduler-overlay" role="presentation">'+
   '<div class="cafe-scheduler-backdrop" data-action="cafe-schedule-close"></div>'+
   '<section class="cafe-scheduler-dialog" role="dialog" aria-modal="true" aria-label="'+
    (isLedger?'Change recorded booking':'Court reservation')+'">'+
    '<div class="cafe-scheduler-dialog-head"><div><h3>'+
    (isLedger?'Move recorded booking':editor.id?'Edit reservation':'New reservation')+
    '</h3><p>'+escapeHtml(businessDate)+' · '+(isLedger?'Cashbook entry':'Scheduling plus Cash/Whish receipts')+
    '</p></div><button type="button" class="btn btn-light btn-icon" data-action="cafe-schedule-close" aria-label="Close">×</button></div>'+
    (readOnly?'<p class="cafe-scheduler-warning">This financial day is closed or approved. An administrator must reopen it before editing the recorded booking.</p>':'')+
    (isLedger?'<button type="button" class="btn btn-light cafe-scheduler-payment-link" data-action="cafe-schedule-payment-editor"'+
      (readOnly?' disabled':'')+'>Edit Cash / Whish payment breakdown</button>':'')+
    '<form data-cafe-save="schedule-reservation" class="cafe-scheduler-form">'+
     (editor.externalSource==='matchpoint'?'<p class="cafe-scheduler-warning">Synced from MatchPoint. All edits here stay in Padel On, including court, time and type. They do not change MatchPoint; update MatchPoint separately when needed to avoid conflicting bookings.</p>':matchpointPrimaryActive?'<p class="cafe-scheduler-warning">This local block or training does not update MatchPoint. Local reservations are also recorded only in Padel On; record them in MatchPoint separately if needed to avoid double booking.</p>':'')+
     (!isBlocked&&editor.id?'<div data-booking-debt-reminders'+(isTraining?' hidden':'')+'>'+debtMarkup(editor.kind==='ledger'?findLedger(editor.id):find(editor.id))+debtCheckNotice()+'</div>':'')+
     '<div class="cafe-editor-context"><span>'+escapeHtml(info.label)+'</span><span>'+escapeHtml(businessDate)+'</span></div>'+
     (isLedger?'':'<label class="cafe-booking-type-label">Booking type<select name="booking_type"'+(editor.id&&!editor.externalSource&&(isBlocked||isTraining)?' disabled':'')+'>'+
      '<option value="reservation"'+(!isBlocked&&!isTraining&&!editor.isMatchmaking&&(!matchpointPrimaryActive||editor.externalSource)?' selected':'')+
       (matchpointPrimaryActive&&!editor.externalSource?' disabled':'')+'>'+
       (matchpointPrimaryActive&&!editor.externalSource?'Reservation · Managed in MatchPoint':'Reservation')+'</option>'+
      (matchpointPrimaryActive&&!editor.externalSource?'<option value="local_reservation"'+(!isBlocked&&!isTraining&&!editor.isMatchmaking?' selected':'')+'>Local Reservation</option>':'')+
       (sport==='padel'?'<option value="matchmaking"'+(editor.isMatchmaking?' selected':'')+'>Matchmaking Match</option>':'')+
      '<option value="block"'+(isBlocked?' selected':'')+(editor.id&&!editor.externalSource&&!isBlocked?' disabled':'')+'>Block Court · Unavailable</option>'+
       (sport==='padel'?'<option value="private_training"'+(isTraining?' selected':'')+(editor.id&&!editor.externalSource&&!isTraining?' disabled':'')+'>Private Client Training</option>':'')+'</select></label>')+
     (isLedger||sport!=='padel'?'':'<label class="cafe-matchmaker-field"'+(editor.isMatchmaking?'':' hidden')+'>Matchmaker<select name="matchmaker_id"'+(editor.isMatchmaking?' required':'')+'>'+matchmakerOptions(editor.matchmakerId)+'</select><small>Turquoise timetable label. Cash/Whish and commissions remain separately accounted for.</small></label>')+
     '<label class="cafe-customer-field"'+(isTraining?' hidden':'')+'><span data-cafe-customer-label>'+(isBlocked?'Block reason / event':'Customer / booking name')+'</span><input name="customer_name" maxlength="120" minlength="2" '+(isTraining?'':'required ')+'value="'+escapeHtml(editor.name)+'"'+(isLedger?' readonly':'')+'></label>'+
     (isLedger||sport!=='padel'?'':'<div class="cafe-private-training-fields"'+(isTraining?'':' hidden')+'>'+
       '<p class="cafe-private-training-note">Select a client from Private Sessions. Scheduled sessions appear in their account without prematurely affecting their balance.</p>'+
       '<div class="cafe-client-picker"><label for="cafe-private-client-search">Private client</label>'+
       '<input type="hidden" name="private_client_id" value="'+escapeHtml(editor.privateClientId)+'">'+
       '<div data-cafe-private-client-selected'+(editor.privateClientId?'':' hidden')+'>'+selectedPrivateClientHTML(editor.privateClientId)+'</div>'+
       '<input type="search" id="cafe-private-client-search" name="private_client_search" placeholder="Type a name or client ID" autocomplete="off" spellcheck="false" value="'+escapeHtml(editor.clientSearch)+'"'+(editor.privateClientId?' hidden':'')+'>'+
       '<div data-cafe-private-client-results'+(editor.privateClientId?' hidden':'')+'>'+(editor.privateClientId?'':privateClientResultsHTML(editor.clientSearch))+'</div></div>'+
       '<div data-private-balance-preview aria-live="polite">'+selectedBalanceMarkup(editor.privateClientId,paymentText(editor.privateFee||0),Boolean(editor.privateRecorded))+'</div>'+
       '<label>Coach (optional until completion)<select name="private_coach_id">'+privateCoachOptions()+'</select></label>'+
       '<label>Session fee ($)<input type="number" inputmode="decimal" name="private_session_fee" min="0" step="0.01" max="1000000000" '+
         (isTraining?'required ':'')+'value="'+paymentText(editor.privateFee||0)+'"></label>'+
       (editor.privateRecorded?'<p class="cafe-scheduler-warning">This session is recorded. Edit the coach or fee in Private Sessions, or undo confirmation to change the booking details.</p>':'')+
       '</div>')+
     '<div class="cafe-scheduler-two"><label>Court<select name="court_number"'+(readOnly?' disabled':'')+'>'+
      options([...new Set([...info.courts,editor.court].filter(Boolean))],editor.court)+'</select></label>'+
     '<label>Start time<select name="start_time"'+(readOnly?' disabled':'')+'>'+
      options(start,editor.start)+'</select></label></div>'+
     '<label>Duration<select name="duration_minutes"'+(isLedger?' disabled':'')+'>'+
      durationOptions.map(n=>'<option value="'+n+'"'+(n===editor.duration?' selected':'')+'>'+n+' min</option>').join('')+
     '</select></label>'+ 
     (isLedger||sport!=='pickleball'?'':'<label class="cafe-scheduler-pickleball-players"'+(isBlocked?' hidden':'')+'>Players<select name="pickleball_player_count">'+
      '<option value="2"'+(editor.playerCount===2?' selected':'')+'>2 players (singles)</option>'+
      '<option value="4"'+(editor.playerCount===4?' selected':'')+'>4 players (doubles)</option></select></label>')+
     '<p class="cafe-scheduler-end-note">End time: '+escapeHtml(end)+(timeMinute(editor.start)+dur>=1440?' (next day)':'')+'</p>'+
     (!isLedger&&!editor.externalSource?'<small>Local reservation times: 00:00–01:00 are the following morning of the selected business date; later times use the selected calendar date. The timetable shows '+openingHours()+'.</small>':'')+
     (isLedger?'<p class="cafe-scheduler-warning">Moving this recorded booking updates its court and time only. Payments, price and date will not change.</p>':
       '<label>Reservation status<select name="status">'+
       '<option value="confirmed"'+(editor.status==='confirmed'?' selected':'')+'>Confirmed</option>'+
       '<option value="tentative"'+(editor.status==='tentative'?' selected':'')+'>Tentative</option>'+
       (editor.id&&(!editor.privateRecorded||isAdmin())?'<option value="cancelled">Cancelled</option>':'')+
       '</select></label>'+
       '<label>Notes<textarea name="notes" rows="2" maxlength="500">'+escapeHtml(editor.notes)+'</textarea></label>'+
       '<fieldset class="cafe-scheduler-payment-fieldset"'+(isBlocked||isTraining?' hidden':'')+'><legend>Payment breakdown</legend>'+
       '<p>The full court price starts as Cash. Change Whish when needed; Cash adjusts automatically.</p>'+
       '<div class="cafe-scheduler-payment-grid cafe-payment-amounts">'+
       [
        ['total_amount','Court price ($)',editor.fee],
        ['cash_amount','Cash ($)',editor.cash],
        ['whish_amount','Whish ($)',editor.whish]
       ].map(([key,label,value])=>'<label>'+label+'<input type="number" inputmode="decimal" name="'+key+'" step="0.01" min="0" max="1000000000" '+(isBlocked||isTraining?'':'required ')+'value="'+paymentText(value)+'"></label>').join('')+
       '</div><div class="cafe-payment-presets" role="group" aria-label="Payment allocation shortcuts">'+
       [['cash','All cash'],['whish','All Whish'],['half','50/50'],...(isAdmin()?[['free','Free ($0)']]:[])].map(([mode,label])=>'<button type="button" class="btn btn-light btn-xs" data-action="cafe-schedule-payment-preset" data-mode="'+mode+'">'+label+'</button>').join('')+'</div><small data-court-price-hint>'+escapeHtml(priceHint)+'</small><small data-court-payment-preview aria-live="polite">Whish payments automatically go into Whish → '+escapeHtml(info.label)+' Courts.</small>'+
       '</fieldset>')+
     (isLedger||sport!=='padel'||businessDate>today()?'':'<fieldset class="cafe-scheduler-payment-fieldset cafe-rental-fieldset"'+(isBlocked||isTraining?' hidden':'')+'><legend>Racket rental</legend><label>Number of rackets ($'+paymentText(editor.rentalPrice)+' each)<input type="number" inputmode="numeric" name="racket_rental_quantity" min="0" max="9999" step="1" value="'+editor.rentalQuantity+'"></label><small data-racket-rental-preview>Rental: $'+paymentText(editor.rentalQuantity*editor.rentalPrice)+' · Court + rental: $'+paymentText(editor.fee+editor.rentalQuantity*editor.rentalPrice)+'</small><small>Recorded separately as cash in Products &amp; rentals.</small></fieldset>')+
      (isLedger||sport!=='padel'||businessDate>today()?'':'<fieldset class="cafe-scheduler-payment-fieldset cafe-ball-fieldset"'+(isBlocked||isTraining?' hidden':'')+'><legend>Ball cans</legend><div class="cafe-scheduler-payment-grid"><label>Number of cans<input type="number" inputmode="numeric" name="ball_can_quantity" min="0" max="9999" step="1" value="'+editor.ballQuantity+'"></label><label>Price per can ($)<input type="number" inputmode="decimal" name="ball_can_unit_price" min="0" max="1000000000" step="0.01" value="'+(editor.ballPrice?paymentText(editor.ballPrice):'')+'"></label></div><small data-ball-preview>Balls: $'+paymentText(editor.ballQuantity*editor.ballPrice)+' · Court + extras: $'+paymentText(editor.fee+editor.rentalQuantity*editor.rentalPrice+editor.ballQuantity*editor.ballPrice)+'</small><small>Recorded separately as cash in Products &amp; rentals → Balls.</small></fieldset>')+
     (isLedger||!editor.id?'':benefits.html(find(editor.id),isBlocked||isTraining))+
     (isLedger?'':'<div class="cafe-new-marks cafe-scheduler-player-marks"'+(isBlocked||isTraining?' hidden':'')+'><span>Players paid ('+markerCount+')</span>'+
      '<button type="button" class="btn btn-light btn-xs cafe-mark-all" data-action="cafe-schedule-mark-all">'+markAllLabel(Array.from({length:markerCount},(_,i)=>Boolean(editor.markers?.[i])))+'</button><div class="cafe-marks" role="group" aria-label="Reservation players paid">'+
      Array.from({length:sport==='basketball'?6:4},(_,i)=>'<label title="Player '+(i+1)+' paid"'+(i>=markerCount?' hidden':'')+'><input type="checkbox" name="check'+i+'" '+(editor.markers?.[i]&&i<markerCount?'checked ':'')+'aria-label="Player '+(i+1)+' paid"><span>P'+(i+1)+'</span></label>').join('')+'</div></div>')+
     '<div class="cafe-scheduler-actions cafe-scheduler-save-actions"><button type="button" class="btn btn-light" data-action="cafe-schedule-close">Cancel</button>'+
      (editor.privateRecorded&&isAdmin()?'<button type="button" class="btn btn-light" data-action="cafe-schedule-undo-training"'+(writing?' disabled':'')+'>Undo session confirmation</button>':'')+
     (readOnly?'':'<button class="btn btn-primary" type="submit"'+(writing?' disabled':'')+'>'+
      (writing?'Saving…':isLedger?'Save new position':isBlocked?'Save blocked time':isTraining?'Save private training':editor.id?'Save changes':'Confirm reservation')+'</button>')+
     '</div></form></section></div>';
 }
 // Patch event nodes only. Leave the calendar, axes, controls, and scroll containers mounted.
 function patchMountedBookings(){
  if(typeof document==='undefined')return false;
  const root=document.querySelector('.cafe-scheduler[data-schedule-date="'+businessDate+'"][data-schedule-sport="'+sport+'"]');
  if(!root)return false;
  const sync=root.querySelector('[data-cafe-schedule-sync]');
  if(error){if(sync)sync.textContent='Sync failed · retry';return true;}
  if(editor||drag||details||slotSelection){if(sync)sync.textContent='Updates available';return true;}
  const template=document.createElement('template');template.innerHTML=page();
  const next=template.content.querySelector('.cafe-scheduler');
  if(!next)return false;
  const oldLanes=[...root.querySelectorAll('.cafe-scheduler-lane')];
  const newLanes=[...next.querySelectorAll('.cafe-scheduler-lane')];
  if(oldLanes.length!==newLanes.length||newLanes.some((node,i)=>node.dataset.court!==oldLanes[i].dataset.court))return false;
  for(let i=0;i<oldLanes.length;i++){
   const old=oldLanes[i],fresh=newLanes[i];
   const saved=new Map([...old.querySelectorAll(':scope > .cafe-scheduler-event')].map(node=>[node.dataset.cafeScheduleSource+':'+node.dataset.cafeScheduleId,node]));
   for(const incoming of [...fresh.querySelectorAll(':scope > .cafe-scheduler-event')]){
    const key=incoming.dataset.cafeScheduleSource+':'+incoming.dataset.cafeScheduleId;
    const previous=saved.get(key);
    if(!previous)old.appendChild(incoming.cloneNode(true));
    else if(previous.outerHTML!==incoming.outerHTML)previous.replaceWith(incoming.cloneNode(true));
    saved.delete(key);
   }
   for(const stale of saved.values())stale.remove();
  }
  const freshWarnings=next.querySelector('.ck-conflict-list'),oldWarnings=root.querySelector('.ck-conflict-list');
  if(freshWarnings&&oldWarnings&&freshWarnings.outerHTML!==oldWarnings.outerHTML)
   oldWarnings.replaceWith(freshWarnings.cloneNode(true));
  for(const selector of ['.cafe-scheduler-stats','.cafe-scheduler-unplaced','.po-schedule-agenda-list']){
   const fresh=next.querySelector(selector),prior=root.querySelector(selector);
   if(fresh&&prior&&fresh.innerHTML!==prior.innerHTML)prior.innerHTML=fresh.innerHTML;
  }
  patchSportCounts(document,template.content);
  if(sync)sync.textContent='Updated';
  return true;
 }
 function isGridMounted(){
  return typeof document!=='undefined'&&!!document.querySelector('.cafe-scheduler[data-schedule-date="'+businessDate+'"][data-schedule-sport="'+sport+'"]');
 }
 // Reminder preparation uses cached contacts, with a lightweight coach-directory read only when needed.
 function canPrepareReminder(row){
  return Boolean(reminderAllowed()&&row&&details?.kind==='reservation'&&row.booking_type!=='block'&&row.status!=='cancelled'&&!row.private_session_entry_id);
 }
 function reminderContactOptions(){
  const cached=reminderContacts()||{};
  const clients=[...(trainingOptions?.clients||[]),...(cached.clients||[])];
  const coaches=cached.coaches??trainingOptions?.coaches;
  return {clients,coaches};
 }
 function prepareReminder(row){
  const {clients}=reminderContactOptions();
  const privateSession=Boolean(row.private_client_id||row.booking_type==='private_training');
  const client=privateSession?clients.find(c=>c.id===row.private_client_id):null;
  const contact=details.contact;
  // Never autofill a recurring number that staff have been asked to review.
  const bookingPhone=contact?.review_required?'':contact?.phone||row.external_phone||'';
  const name=reminderFirstName(client?.name||row.customer_name);
  return {type:privateSession?'private':'reservation',language:'both',name,arabicName:reminderArabicName(name),phone:client?.contact||client?.phone||bookingPhone,coach:''};
 }
 async function ensureReminderCoaches(current,row){
  if(!active()||!reminderAllowed()||['loading','ready'].includes(current.reminderCoachStatus))return;
  const ticket={};current.reminderCoachRequest=ticket;
  current.reminderCoachStatus='loading';rerender();
  try{
   const coaches=await loadReminderCoaches(api,reminderContactOptions().coaches,privateBalanceAllowed());
   if(current.reminderCoachRequest!==ticket||!current.reminderDraft)return;
   const draft=current.reminderDraft;
   current.reminderCoaches=coaches;current.reminderCoachStatus='ready';
   if(!coaches.some(c=>c.name===draft.coach))draft.coach=coaches.find(c=>c.id===row.private_coach_id)?.name||'';
  }catch{
   if(current.reminderCoachRequest!==ticket||!current.reminderDraft)return;
   current.reminderCoaches=[];current.reminderCoachStatus='error';current.reminderDraft.coach='';
  }
  if(details===current&&active())rerender();
 }
 function reminderMessage(row,draft){
  return buildWhatsAppReminder({...draft,templates:details?.reminderTemplates,sport:sportInfo(sport).label,businessDate,start:row.booking_start_time});
 }
 function reminderPreview(row,draft){
  try{return reminderMessage(row,draft)}catch{return '';}
 }
 function reminderHTML(row){
  if(!canPrepareReminder(row))return '';
  if(!details.reminderDraft)return '<div class="ck-detail-box"><button type="button" class="btn btn-light" data-action="cafe-schedule-reminder-open"'+(details.contactLoading?' disabled':'')+'>Send Reminder</button></div>';
  const draft=details.reminderDraft,coaches=details.reminderCoaches||[],coachStatus=details.reminderCoachStatus;
  const option=(key,label,selected)=>'<option value="'+key+'"'+(selected?' selected':'')+'>'+label+'</option>';
  return '<section class="ck-detail-box ck-whatsapp-reminder" data-whatsapp-reminder aria-label="WhatsApp reminder">'+
   '<strong>WhatsApp reminder</strong><small>Review the recipient and message. WhatsApp opens with a draft; press Send there.</small>'+
   '<label>Reminder type<select name="wa_type">'+option('reservation','Reservation',draft.type==='reservation')+option('private','Private session',draft.type==='private')+'</select></label>'+
   '<label data-wa-language'+(draft.type==='private'?' hidden':'')+'>Language<select name="wa_language">'+option('both','English + العربية',draft.language==='both')+option('en','English',draft.language==='en')+option('ar','العربية',draft.language==='ar')+'</select></label>'+
   '<label data-wa-first'+(draft.type==='private'||draft.language==='ar'?' hidden':'')+'>English first name<input name="wa_name" autocomplete="off" autocapitalize="words" value="'+escapeHtml(draft.name)+'" maxlength="60"></label>'+
   '<label data-wa-arabic'+(draft.type==='private'||draft.language==='en'?' hidden':'')+'>Arabic first name<input name="wa_arabic" dir="rtl" autocomplete="off" value="'+escapeHtml(draft.arabicName)+'" maxlength="60"></label>'+
   (reminderNameMemory&&draft.type==='reservation'?'<small>Corrected names are remembered when you mark the reminder as sent.</small>':'')+
   '<label>WhatsApp number<input name="wa_phone" type="tel" autocomplete="off" value="'+escapeHtml(draft.phone)+'" placeholder="+961 or local number" maxlength="64"></label>'+
   '<label data-wa-coach'+(draft.type!=='private'?' hidden':'')+'>Coach<select name="wa_coach"'+(coachStatus!=='ready'?' disabled':'')+'>'+reminderCoachOptions(coaches,draft.coach,coachStatus)+'</select>'+(coachStatus==='error'?'<small>Unable to load coaches. Check access or reopen the reminder to retry.</small>':'')+'</label>'+
   '<label>Message preview<textarea name="wa_preview" rows="'+(draft.type==='reservation'&&draft.language==='both'?14:7)+'" readonly dir="auto">'+escapeHtml(reminderPreview(row,draft))+'</textarea></label>'+
   '<div class="ck-whatsapp-reminder-actions"><button type="button" class="btn btn-light" data-action="cafe-schedule-reminder-cancel">Cancel</button><button type="button" class="btn btn-primary" data-action="cafe-schedule-reminder-send"'+(details.reminderOpening||details.reminderPolicyLoading||details.reminderPolicyError?' disabled':'')+'>'+whatsappOpenLabel()+'</button><button type="button" class="btn btn-light" data-action="cafe-schedule-reminder-copy"'+(details.reminderPolicyLoading||details.reminderPolicyError?' disabled':'')+'>Copy message (no refresh)</button></div>'+(details.reminderOpened?'<p role="status">After pressing Send in WhatsApp, confirm below.</p><button type="button" class="btn btn-light" data-action="cafe-schedule-reminder-confirm"'+(details.reminderConfirming?' disabled':'')+'>Mark as sent</button>':'')+(details.reminderConfirmed?'<p role="status">Marked as sent by staff.</p>':'')+'</section>';
 }
 function updateReminderDraft(target,eventType){
  const panel=target.closest?.('[data-whatsapp-reminder]');
  if(!active()||!reminderAllowed()||!panel||!details?.reminderDraft)return false;
  const key={wa_type:'type',wa_language:'language',wa_name:'name',wa_arabic:'arabicName',wa_phone:'phone',wa_coach:'coach'}[target.name];
  if(!key)return false;
  if(key==='name')capitalizeNameField(target);
  if(details.reminderDraft[key]!==target.value){if(key==='arabicName')details.reminderEditedArabic=true;if(key==='name')details.reminderEditedEnglish=true;details.reminderOpened=false;panel.querySelector('[data-action="cafe-schedule-reminder-confirm"]')?.setAttribute('disabled','');}
  const draft=details.reminderDraft;
  if(key==='name'&&(!details.reminderEditedArabic||!draft.arabicName)){
   draft.arabicName=reminderNameMemory?.arabicFor(target.value)??reminderArabicName(target.value);
   const ar=panel.querySelector('[name="wa_arabic"]');if(ar)ar.value=draft.arabicName;
  }
  draft[key]=target.value;
  for(const [selector,hide] of [['[data-wa-language]',draft.type==='private'],['[data-wa-first]',draft.type==='private'||draft.language==='ar'],['[data-wa-arabic]',draft.type==='private'||draft.language==='en']]){
   const node=panel.querySelector(selector);if(node)node.hidden=hide;
  }
  const coach=panel.querySelector('[data-wa-coach]');
  if(coach)coach.hidden=details.reminderDraft.type!=='private';
  const preview=panel.querySelector('[name="wa_preview"]'),row=find(details.id);
  if(preview&&row){preview.rows=draft.type==='reservation'&&draft.language==='both'?14:7;preview.value=reminderPreview(row,draft);}
  if(eventType==='change'&&reminderNameMemory&&draft.type==='reservation'&&['name','phone'].includes(key)){
   const current=details,snapshot=JSON.stringify(draft);
   void reminderNameMemory.load([draft]).then(()=>{
    if(details!==current||current.reminderDraft!==draft||!active()||!reminderAllowed()||snapshot!==JSON.stringify(draft)||current.reminderOpened||current.reminderOpening||current.reminderConfirming||panel.isConnected===false)return;
    const suggestion=reminderNameMemory.resolve(draft);
    if(key==='phone'&&!current.reminderEditedEnglish)draft.name=suggestion.name;
    if(!current.reminderEditedArabic)draft.arabicName=current.reminderEditedEnglish?reminderNameMemory.arabicFor(draft.name):suggestion.arabicName;
    const name=panel.querySelector('[name="wa_name"]'),ar=panel.querySelector('[name="wa_arabic"]');if(name)name.value=draft.name;if(ar)ar.value=draft.arabicName;
    if(preview&&row)preview.value=reminderPreview(row,draft);
   }).catch(()=>{});
  }
  if(key==='type'&&draft.type==='private'&&row)void ensureReminderCoaches(details,row);
  return true;
 }
 function matchpointPrivateHTML(row,{canEdit,split}){
  if(!isUnlinkedMatchpointPrivate(row))return '';
  return '<div class="ck-detail-box ck-matchpoint-private"><span class="ck-detail-label">Private session in MatchPoint</span>'+
   '<strong>'+escapeHtml(matchpointCoachLabel(row))+'</strong>'+
   (sport!=='padel'?'':split?'<small>A court payment is recorded. Correct it before changing this to Private Client Training.</small>':
    '<small>Not linked to a private client yet.</small>'+
    (canEdit?'<button type="button" class="btn btn-primary" data-action="cafe-schedule-details-training">Set private client</button>':''))+'</div>';
 }
 function detailsHTML(){
  if(!details)return '';
  const kind=details.kind,row=kind==='reservation'?find(details.id):findLedger(details.id);
  if(!row)return '';
  const split=findSplit(kind,row.id);
  const type=row.private_client_id||row.booking_type==='private_training'?'Private Client Training':
    row.booking_type==='block'?'Blocked court':row.matchmaker_id?'Matchmaking Match':isUnlinkedMatchpointPrivate(row)?'Private session':'Reservation';
  const blocked=type==='Blocked court',training=type==='Private Client Training';
  const total=blocked||training?0:Number(split?.amount_cents??(kind==='ledger'?row.amount_cents:0));
  const cash=split?Number(split.cash_cents)+Number(split.unpaid_cents||0):kind==='ledger'?total:0;
  const whish=Number(split?.whish_cents||0);
  const court=kind==='ledger'?normalizedCourt(row,sport):row.court_number;
  const name=row.customer_name||row.name||(training?'Private client training':blocked?'Court blocked':'Reservation');
  const start=String(row.booking_start_time||'').slice(0,5),end=String(row.booking_end_time||'').slice(0,5);
  const notes=String(row.notes||row.court_notes||'');
  const canEdit=kind==='reservation'?(businessDate>today()||ledgerEditable()):ledgerEditable();
  const status=kind==='reservation'?(row.external_alert?'MatchPoint · review required':row.external_source==='matchpoint'?(row.external_local_override?'MatchPoint · edited locally':'MatchPoint · synced'):(row.status||'confirmed')):'Recorded booking';
  const payment=blocked?'<p class="ck-detail-note">Blocked time does not generate court revenue.</p>':
   training?'<div class="ck-detail-box"><span class="ck-detail-label">Scheduled private session fee</span><strong class="ck-detail-money">$'+paymentText(Number(row.private_session_fee_cents||0))+'</strong><small>The session is not charged until the Private Sessions workflow records completion.</small></div>':
   '<div class="ck-detail-box"><span class="ck-detail-label">Total court allocation</span><strong class="ck-detail-money">'+(split&&total===0?'Free':'$'+paymentText(total))+'</strong>'+
   '<div class="ck-detail-split"><span>Cash allocation</span><b>$'+paymentText(cash)+'</b></div>'+
   '<div class="ck-detail-split"><span>Whish allocation</span><b>$'+paymentText(whish)+'</b></div>'+
   '<small>'+(split&&total===0?'Set as free by an administrator. No payment is expected.':split?'Payment recorded on '+escapeHtml(split.payment_date||'the financial date'):
     kind==='reservation'?'No payment allocation found. Edit the reservation to set its amount.':'Legacy finance booking treated as Cash.')+'</small></div>';
  const rental=kind==='reservation'&&!blocked&&!training&&sport==='padel'?Number(row.racket_rental_quantity||0):0;
   const rentalDetails=rental?'<div class="ck-detail-box"><span class="ck-detail-label">Racket rental · '+rental+' × $'+paymentText(reservationRentalPriceCents(row))+'</span><strong>$'+paymentText(rental*reservationRentalPriceCents(row))+'</strong><small>Court + rental: $'+paymentText(total+rental*reservationRentalPriceCents(row))+'</small></div>':'';
   const ballQty=kind==='reservation'&&!blocked&&!training&&sport==='padel'?Number(row.ball_can_quantity||0):0;
    const ballPrice=Number(row.ball_can_unit_price_cents||0);
    const ballDetails=ballQty?'<div class="ck-detail-box"><span class="ck-detail-label">Ball cans · '+ballQty+' × $'+paymentText(ballPrice)+'</span><strong>$'+paymentText(ballQty*ballPrice)+'</strong><small>Court + extras: $'+paymentText(total+rental*reservationRentalPriceCents(row)+ballQty*ballPrice)+'</small></div>':'';
    const count=sport==='basketball'?6:sport==='pickleball'?Number(row.pickleball_player_count||4):4;
  const marker=kind==='reservation'&&!blocked&&!training&&Array.isArray(row.checkmarks)?
    '<div class="ck-detail-box"><span class="ck-detail-label">Players marked paid</span><span class="ck-detail-value">'+
      row.checkmarks.slice(0,count).filter(Boolean).length+' of '+count+'</span></div>':'';
  return '<div class="ck-detail-overlay">'+
   '<button type="button" class="ck-detail-scrim" data-action="cafe-schedule-details-close" aria-label="Close reservation details"></button>'+
   '<aside class="ck-detail-drawer" role="dialog" aria-modal="true" aria-label="Reservation details">'+
    '<div class="ck-detail-head"><div><span class="ck-detail-pill">'+escapeHtml(status)+'</span><h3>Reservation details</h3>'+
     '<p>'+escapeHtml(businessDate)+' · '+escapeHtml(sportInfo(sport).label)+'</p></div>'+
     '<button type="button" class="ck-detail-close" data-action="cafe-schedule-details-close" aria-label="Close details">×</button></div>'+
    '<div class="ck-detail-body" data-preserve-scroll="reservation-details-body">'+
     '<div class="ck-detail-box"><span class="ck-detail-label">Name / reservation</span><h4>'+escapeHtml(name)+'</h4>'+
      '<span class="ck-detail-value">'+escapeHtml(sportInfo(sport).label)+' · '+escapeHtml(court||'Unassigned')+'</span></div>'+
     '<div class="ck-detail-grid"><div class="ck-detail-box"><span class="ck-detail-label">Time</span>'+
       '<span class="ck-detail-value">'+escapeHtml(start||'Not recorded')+' – '+escapeHtml(end||'Not recorded')+'</span></div>'+
      '<div class="ck-detail-box"><span class="ck-detail-label">Type</span><span class="ck-detail-value">'+escapeHtml(type)+'</span></div></div>'+
     matchpointPrivateHTML(row,{canEdit,split})+
     reminderHTML(row)+
     (row.matchmaker_id?'<div class="ck-detail-box"><span class="ck-detail-label">Matchmaker</span><strong>'+escapeHtml(matchmakerName(row.matchmaker_id))+'</strong></div>':'')+
     (row.external_alert?'<p class="cafe-scheduler-warning">'+escapeHtml(row.external_alert)+'</p>':'')+(!blocked?debtMarkup(row)+debtCheckNotice():'')+payment+rentalDetails+ballDetails+marker+
     (isFixedMatchpointReservation(row)?fixedBookingPhoneCard(row,details.contact,details.contactLoading,details.contactError,writing):
       row.external_source==='matchpoint'&&row.external_phone?'<div class="ck-detail-box"><span class="ck-detail-label">MatchPoint phone</span><div class="ck-detail-value">'+escapeHtml(row.external_phone)+'</div></div>':'')+
     (notes?'<div class="ck-detail-box"><span class="ck-detail-label">Padel On notes</span><div class="ck-detail-note">'+escapeHtml(notes)+'</div></div>':'')+
    '</div><div class="ck-detail-footer">'+
     '<button type="button" class="btn btn-light" data-action="cafe-schedule-details-close">Close</button>'+
     (canEdit?'<button type="button" class="btn btn-primary" data-action="cafe-schedule-details-edit">Edit booking</button>':'')+
    '</div></aside></div>';
 }
 function page(){
  syncLockedDate();
  const selected=businessDate,locked=Boolean(lockedDate());
  const header='<div class="cafe-scheduler-toolbar"><div><strong>Reservations calendar</strong>'+
   '<div class="cafe-scheduler-sports" role="group" aria-label="Choose court sport">'+
   Object.values(COURT_SPORTS).map(sportTab).join('')+'</div>'+
   (locked?'<small>Showing the selected financial day. Use Courts to view other dates.</small>':'<small>Choose a date to plan ahead. This does not change the cashbook date.</small>')+'</div>'+
   '<div class="cafe-scheduler-date-controls">'+
    (locked?'<span class="cafe-scheduler-fixed-date" aria-label="Selected financial day">'+escapeHtml(selected)+'</span>':'<button type="button" data-action="cafe-schedule-prev" aria-label="Previous reservation day">‹</button>'+
    '<input id="cafe-schedule-date" aria-label="Reservation calendar date" type="date" value="'+escapeHtml(selected)+
    '" min="2025-01-01" max="'+maxDate()+'">'+
    '<button type="button" data-action="cafe-schedule-next" aria-label="Next reservation day"'+(selected>=maxDate()?' disabled':'')+'>›</button>'+
    '<button type="button" data-action="cafe-schedule-today">Today</button>')+
    '<button type="button" data-action="cafe-schedule-reload">Refresh</button>'+
    '<button type="button" class="btn btn-primary" data-action="cafe-schedule-create">'+(matchpointPrimaryActive?'+ Local Reservation / Block':'+ Reservation')+'</button>'+
   '</div></div>';
  if(loadedDate!==selected)return header+
   '<p class="cafe-scheduler-notice">'+escapeHtml(error?'Could not load reservations: '+error:
    'Loading court reservations for '+selected+'…')+'</p>'+editorHTML();
  const grid=projectedGrid(),stats=calendarOccupancy(grid),info=sportInfo(sport);
  // Payment totals are attached to displayed bookings, not necessarily this calendar day.
  const paidForBookings=[...grid.columns.flatMap(lane=>lane.bookings),...grid.unplaced]
   .reduce((total,item)=>{
    const split=findSplit(item.source,item.id);
    return total+(split?Number(split.cash_cents)+Number(split.whish_cents):
     item.source==='ledger'?Number(item.amountCents)||0:0);
   },0);
  const shownCourts=grid.courts;if(!shownCourts.includes(mobileCourt))mobileCourt=shownCourts[0];
  const courtTabs=shownCourts.length>1?'<div class="ck-court-tabs" role="group" aria-label="Choose the visible court">'+
   shownCourts.map(court=>'<button type="button" class="ck-court-tab" data-action="cafe-schedule-court" data-court="'+court+
    '" aria-pressed="'+(court===mobileCourt)+'">'+escapeHtml(courtTitle(court))+'</button>').join('')+'</div>':'';
  const axis='<div class="cafe-timeboard-axis" aria-label="Hour labels">'+
   COURT_GRID_HOURS.map(hour=>'<span class="cafe-timeboard-hour" style="top:'+hour.topPx+'px">'+
     escapeHtml(hour.label)+'</span>').join('')+'</div>';
  const conflictIds=new Set(grid.conflicts.flatMap(pair=>[pair.first.id,pair.second.id]));
  const conflictAlert='<div class="ck-conflict-list" '+(grid.conflicts.length?'role="status"':'hidden')+'>'+
   (grid.conflicts.length?'<strong>Existing court double bookings ('+grid.conflicts.length+')</strong><p>These older entries overlap. Choose a different time or court to resolve them; new overlaps are blocked.</p>'+
    grid.conflicts.map(pair=>'<p>'+escapeHtml(pair.court+' · '+pair.first.name+' ('+pair.first.start+'–'+pair.first.end+') and '+pair.second.name+' ('+pair.second.start+'–'+pair.second.end+')')+'</p>').join(''):'')+'</div>';
  const courtHeaders=grid.columns.map(lane=>'<div class="cafe-timeboard-court-head" data-court="'+lane.court+'">'+
   '<span class="ck-court-token">'+escapeHtml(lane.court)+'</span><span class="ck-court-heading"><strong>'+
   escapeHtml(courtTitle(lane.court))+
   '</strong><small><span data-cafe-court-count="'+lane.court+'">'+lane.bookings.length+
   ' booked</span></small></span></div>').join('');
  const lanes=grid.columns.map(lane=>'<div class="cafe-timeboard-court cafe-scheduler-lane" data-action="cafe-schedule-new-at" data-court="'+lane.court+
   '" role="group" aria-label="Court '+lane.court+', click empty space to make reservation">'+
    lane.bookings.map(item=>{
     const planned=item.source==='reservation';
     const row=planned?find(item.id):findLedger(item.id);
     if(!row)return '';
     const isTraining=item.bookingType==='private_training',isBlock=item.bookingType==='block';
     const isMatchmaking=planned&&!!row.matchmaker_id&&!isTraining&&!isBlock;
     const isPrivate=planned&&!isTraining&&!isBlock&&!isMatchmaking&&isUnlinkedMatchpointPrivate(row);
     const allMarked=!isTraining&&!isBlock&&courtBookingAllPlayersMarked(row,sport,{ledger:!planned});
     const label=isTraining?'Private Client Training':isBlock?'Court blocked':isMatchmaking?'Matchmaking match · '+matchmakerName(row.matchmaker_id)+(allMarked?' · All players marked paid':''):isPrivate?'Private session · '+matchpointCoachLabel(row)+(allMarked?' · All players marked paid':''):planned?(item.reservationStatus==='tentative'?'Tentative reservation':'Confirmed reservation')+(allMarked?' · All players marked paid':''):
       allMarked?'All players marked paid':item.paymentState==='some'||item.paymentState==='all'?'Partially marked paid':item.paymentState==='none'?'None marked paid':'Payment markers unavailable';
     const split=findSplit(item.source,item.id);
     const total=split?Number(split.amount_cents||0):planned?null:Number(item.amountCents||0);
     const cash=split?Number(split.cash_cents||0)+Number(split.unpaid_cents||0):planned?null:Number(item.amountCents||0);
     const whish=split?Number(split.whish_cents||0):0;
     const moneyLabel=split?' · Cash '+paymentText(cash)+' / Whish '+paymentText(whish):'';
     const color=isTraining?'schedule-training':isBlock?'schedule-block':isMatchmaking?'schedule-matchmaking':allMarked?'schedule-paid':isPrivate?'schedule-mp-private':planned?'schedule-'+item.reservationStatus:'status-'+(item.paymentState==='all'?'some':item.paymentState);
     const badge=planned&&row.external_alert?'REVIEW':isTraining?'PRIVATE TRAINING':isBlock?'BLOCK COURT':isMatchmaking?'MATCHMAKING':isPrivate?'PRIVATE SESSION':planned&&row.external_source==='matchpoint'?'MATCHPOINT':planned&&item.reservationStatus==='tentative'?'TENTATIVE':'STANDARD';
     const fee=isTraining?Number(row.private_session_fee_cents||0):total;
     const rental=planned&&sport==='padel'&&!isTraining&&!isBlock?Number(row.racket_rental_quantity||0):0;
      const ballQty=planned&&sport==='padel'&&!isTraining&&!isBlock?Number(row.ball_can_quantity||0):0;
       const ballTotal=ballQty*Number(row.ball_can_unit_price_cents||0);
       const priceLabel=isBlock?'Unavailable':isTraining?'Session $'+paymentText(fee):fee===null?(row.external_source==='matchpoint'?'Amount not recorded':'Reservation saved'):!isTraining&&fee===0?'Free':'$'+paymentText(fee);
     // Court + rackets + balls. Left out while the court amount is still unknown.
     const extras=rental*reservationRentalPriceCents(row)+ballTotal;
     const totalLabel=extras&&fee!==null?'<b class="ck-booking-total">Total $'+paymentText(fee+extras)+'</b>':'';
     const paymentLabel=!isBlock&&!isTraining&&fee!==0?(split?
      '<span class="ck-booking-payment">Cash: $'+paymentText(cash)+' · Whish: $'+paymentText(whish)+'</span>':
      !planned?'<span class="ck-booking-payment">Cash: $'+paymentText(cash)+'</span>':''):'';
     const size='top:'+item.topPx+'px;height:'+item.heightPx+'px;left:calc('+(item.track/item.tracks*100).toFixed(5)+
      '% + 3px);width:calc('+(100/item.tracks).toFixed(5)+'% - 6px)';
     return '<button type="button" class="cafe-timeboard-booking cafe-scheduler-event '+color+
      (item.heightPx<51?' ck-short-event':'')+(conflictIds.has(item.id)?' ck-overlap':'')+(!isBlock&&anyDebt(row)?' po-debt-booking':'')+
      '" data-action="cafe-schedule-open" data-cafe-schedule-source="'+item.source+
      '" data-cafe-schedule-id="'+escapeHtml(item.id)+'" style="'+size+'"'+
      (item.source==='ledger'&&!ledgerEditable()?' data-schedule-locked="true"':'')+
      ' title="'+escapeHtml(courtTitle(lane.court)+' · '+item.start+'–'+item.end+' · ' +item.name+' · '+label+moneyLabel+(rental?' · '+rental+' rackets: $'+paymentText(rental*reservationRentalPriceCents(row)):'')+(ballQty?' · '+ballQty+' ball cans: $'+paymentText(ballTotal):'')+(totalLabel?' · Total $'+paymentText(fee+extras):''))+
      '"><span class="ck-booking-top"><span class="cafe-timeboard-booking-time">'+escapeHtml(item.start+' – '+item.end)+
      '</span><span class="ck-booking-badge">'+badge+'</span></span>'+
      '<strong>'+escapeHtml(item.name)+(!isBlock?debtMarkup(row,true):'')+'</strong>'+
      (isMatchmaking?'<span class="ck-booking-matchmaker">'+escapeHtml(matchmakerName(row.matchmaker_id))+'</span>':isPrivate?'<span class="ck-booking-matchmaker">'+escapeHtml(matchpointCoachLabel(row))+'</span>':'')+
      '<small class="ck-booking-bottom">'+totalLabel+'<span class="ck-booking-price">'+
      escapeHtml(priceLabel+(rental?' + $'+paymentText(rental*reservationRentalPriceCents(row))+' rental ('+rental+')':'')+(ballQty?' + $'+paymentText(ballTotal)+' balls ('+ballQty+')':''))+'</span>'+paymentLabel+'</small></button>';
    }).join('')+'</div>').join('');
  const agendaItems=scheduleAgendaItems(grid);
  const agenda='<div class="po-schedule-agenda-list">'+(agendaItems.length?agendaItems.map(item=>{
   const row=item.source==='reservation'?find(item.id):findLedger(item.id);
   if(!row)return '';
   const kind=item.bookingType==='block'?'Court block':item.bookingType==='private_training'?'Private training':row.matchmaker_id?'Matchmaking':isUnlinkedMatchpointPrivate(row)?'Private session · '+matchpointCoachLabel(row):item.reservationStatus==='tentative'?'Tentative':item.source==='ledger'?'Recorded booking':'Reservation';
   return '<button type="button" class="po-schedule-agenda-row'+(item.bookingType!=='block'&&anyDebt(row)?' po-debt-booking':'')+'" data-action="cafe-schedule-open" data-cafe-schedule-source="'+escapeHtml(item.source)+'" data-cafe-schedule-id="'+escapeHtml(item.id)+'"><span class="po-schedule-agenda-time"><strong>'+escapeHtml(item.start)+'</strong><small>'+escapeHtml(item.end)+'</small></span><span class="po-schedule-agenda-copy"><strong>'+escapeHtml(item.name||'Booking')+(item.bookingType!=='block'?debtMarkup(row,true):'')+'</strong><small>'+escapeHtml(item.court+' · '+kind)+'</small>'+'</span><span aria-hidden="true">›</span></button>';
  }).join(''):'<p class="po-schedule-agenda-empty">No bookings in this sport and date.</p>')+'</div>';
  const agendaToggle='<div class="po-schedule-view-switch" role="group" aria-label="Reservation display"><button type="button" data-action="cafe-schedule-view" data-view="grid" aria-pressed="'+(scheduleView==='grid')+'">Calendar</button><button type="button" data-action="cafe-schedule-view" data-view="agenda" aria-pressed="'+(scheduleView==='agenda')+'">Agenda</button></div>';
  const unplaced=grid.unplaced.length?
   '<details class="cafe-scheduler-unplaced"><summary>Other saved entries ('+grid.unplaced.length+')</summary>'+
    grid.unplaced.map(item=>'<div>'+escapeHtml(item.court+' · '+item.name)+
     ' — '+escapeHtml(item.reason||'Time not available')+'</div>').join('')+'</details>':'';
  const legend='<div class="cafe-scheduler-legend"><span class="schedule-confirmed">Confirmed reservation</span>'+ 
   '<span class="schedule-block">Blocked / unavailable</span>'+
    (sport==='padel'?'<span class="schedule-training">Private client training</span><span class="schedule-mp-private">Private session, client not set</span><span class="schedule-matchmaking">Matchmaking match</span>':'')+
    '<span class="schedule-tentative">Tentative reservation</span>'+
    '<span class="schedule-paid">All players marked paid</span>'+
    '<span class="status-some">Partially marked</span>'+
    '<span class="status-none">None marked</span><span class="po-debt-legend">Possible cafeteria / private debt</span></div>';
  return header+'<section class="cafe-timetable cafe-timetable-hours cafe-scheduler '+(info.courts.length===1?'cafe-single-court':'')+
   '" data-schedule-sport="'+sport+'" data-schedule-date="'+selected+'" data-selected-court="'+mobileCourt+'" data-schedule-view="'+scheduleView+'">'+
    '<div class="cafe-timetable-summary"><div><h3>'+escapeHtml(info.label)+' schedule · '+openingHours()+'</h3>'+
    '<p>'+grid.allCount+' saved booking'+(grid.allCount===1?'':'s')+' · '+escapeHtml(selected)+
    ' · after-midnight slots belong to this business date</p></div>'+
    '<span class="cafe-scheduler-sync" data-cafe-schedule-sync aria-live="polite">'+
    (loading?'Updating…':error?'Sync issue':'Up to date')+'</span></div>'+
    '<div class="cafe-scheduler-stats"><div><b>'+stats.bookings+'</b><span>Bookings</span></div>'+
    '<div><b>'+stats.courtHours.toFixed(1)+' h</b><span>Court-hours</span></div>'+
    '<div><b>'+stats.occupancy+'%</b><span>Occupancy</span></div>'+
    '<div title="Cash plus Whish allocated to displayed bookings; may have been received on another date"><b>$'+
     paymentText(paidForBookings)+'</b><span>Payment allocations</span></div></div>'+
    agendaToggle+agenda+courtTabs+conflictAlert+'<p class="cafe-scheduler-hint"><span class="scheduler-pointer-help">Hover over an empty slot to see its time. Click to book 60 minutes, or drag vertically to choose a time range (30-minute steps). Drag existing bookings to move them.</span><span class="scheduler-touch-help">Tap an empty time to book 60 minutes. Open a booking to review or edit its court, time, payment and notes.</span></p>'+
    '<div class="cafe-timeboard-scroll" data-preserve-scroll="court-reservation-scroll" tabindex="0" aria-label="Scroll the court schedules sideways">'+
     '<div class="cafe-timeboard" style="--courts:'+grid.columns.length+';--board-height:'+COURT_GRID_HEIGHT+'px"><div class="cafe-timeboard-corner">TIME<br>BEIRUT</div>'+courtHeaders+axis+lanes+
     '<div class="ck-schedule-now" aria-hidden="true"'+(courtCurrentTimeBeirut(selected,addDays)?'':' hidden')+
     ' style="top:'+(courtCurrentTimeBeirut(selected,addDays)?.topPx??0)+'px"><span>'+
     (courtCurrentTimeBeirut(selected,addDays)?.label||'')+'</span></div></div></div>'+
    legend+unplaced+'<p class="cafe-timeboard-disclaimer">Reservations are kept separate from court finance charges. Bookings default to Cash; staff can switch any portion to Whish. Allocations are recorded on the entry date; do not enter the same receipt twice. Closed financial days cannot be moved.</p>'+
    '</section>'+editorHTML()+detailsHTML();
 }
 function tickBeirutNowLine(){
  if(typeof document==='undefined')return;
  const root=document.querySelector('.cafe-scheduler[data-schedule-date="'+businessDate+'"][data-schedule-sport="'+sport+'"]');
  const line=root?.querySelector('.ck-schedule-now');
  if(!line)return;
  const time=courtCurrentTimeBeirut(businessDate,addDays);
  line.hidden=!time;
  if(time){line.style.top=time.topPx+'px';line.querySelector('span').textContent=time.label;}
 }
 // Update the indicator alone; do not rerender bookings, reset scroll or disrupt a drawer.
 if(typeof window!=='undefined')window.setInterval(tickBeirutNowLine,30000);
 function closeDetails(){
  const overlay=typeof document==='undefined'?null:document.querySelector('.ck-detail-overlay');
  const reduced=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(!overlay||reduced){details=null;rerender();return;}
  overlay.classList.add('is-closing');
  globalThis.setTimeout(()=>{details=null;rerender();},100);
 }
 async function correctRecordedTraining(row,mode){
   if(!isAdmin())throw Error('Only administrators can correct completed sessions.');
   if(!row?.private_session_entry_id)throw Error('Session is no longer recorded. Refresh first.');
   const promptText=mode==='cancel'?'Cancel this reservation and reverse the unpaid session charge? Enter a correction reason (4+ characters).':'Undo confirmation and reverse the unpaid session charge? Enter a correction reason (4+ characters).';
   const reason=globalThis.prompt?.(promptText);
   if(reason==null)return false;
   if(reason.trim().length<4)throw Error('Provide a correction reason.');
   await api.rpc('club_private_training_correct',{p_booking_id:row.id,p_expected_revision:editor.revision,p_expected_entry_id:row.private_session_entry_id,p_action:mode,p_reason:reason.trim()});
   return true;
 }
 async function action(target,event){
  const act=target.dataset.action;
  if(act?.startsWith('cafe-schedule-reminder-')&&(!active()||!reminderAllowed()))throw Error('Reminders access required.');
  if(act==='cafe-schedule-close'){if(writing)return true;editor=null;rerender();return true;}
  if(act?.startsWith('cafe-schedule-client-')){
   if(!editor||writing)return true;
   const form=target.closest('form[data-cafe-save="schedule-reservation"]');
   if(act==='cafe-schedule-client-inactive'){showInactiveClients=true;renderPrivateClientPicker(form);form.querySelector('.cafe-client-option')?.focus({preventScroll:true});}
   else choosePrivateClient(form,act==='cafe-schedule-client-pick'?target.dataset.id:'');
   return true;
  }
  if(act==='cafe-schedule-payment-preset'){
   if(!editor||writing||editor.bookingType!=='reservation')return true;
   if(target.dataset.mode==='free'&&!isAdmin())throw Error(FREE_PRICE_ADMIN_ONLY);
   const form=target.closest?.('form[data-cafe-save="schedule-reservation"]');
   const changed=applyCourtPaymentPreset(form,target.dataset.mode,moneyCents);
   if(target.dataset.mode==='free')form.dataset.priceManuallyEdited='true';
   previewEnd(changed);
   return true;
  }
  if(act==='cafe-schedule-mark-all'){
   const form=target.closest?.('form[data-cafe-save="schedule-reservation"]');
   if(editor&&!writing&&form)toggleAllMarks(form);
   return true;
  }
  if(act?.startsWith('cafe-schedule-benefit-'))return editor&&!writing?benefits.action(target):true;
  if(act==='cafe-schedule-undo-training'){
   if(!editor||writing)throw Error('Open the recorded training first.');
   writing=true;
   try{
    if(!await correctRecordedTraining(find(editor.id),'undo'))return true;
    editor=null;rerender();await load(true);await onReservationChanged();toast('Session confirmation undone. Edit and confirm again when ready.');
   }finally{writing=false;rerender();}
   return true;
  }
  if(act==='cafe-schedule-details-close'){closeDetails();return true;}
  if(act==='cafe-schedule-reminder-open'){
   const row=details?.kind==='reservation'?find(details.id):null;
   if(!active()||!canPrepareReminder(row)||details.contactLoading)throw Error('Open a saved reservation first.');
   details.reminderDraft=prepareReminder(row);details.reminderEditedArabic=false;details.reminderEditedEnglish=false;details.reminderOpened=false;details.reminderConfirmed=false;details.reminderCoaches=[];details.reminderCoachStatus='idle';details.reminderCoachRequest=null;
   const current=details;
   current.reminderPolicyLoading=Boolean(loadReminderTemplates||loadReminderStatus||reminderNameMemory);current.reminderPolicyError=false;rerender();
   const tasks=[];
   if(loadReminderTemplates)tasks.push(loadReminderTemplates().then(value=>{current.reminderTemplates=value.templates;}));
   if(loadReminderStatus)tasks.push(loadReminderStatus(row).then(value=>{current.reminderConfirmed=reminderConfirmationCurrent(value,row);}));
   if(current.reminderDraft.type==='private')tasks.push(ensureReminderCoaches(current,row));
   else if(reminderNameMemory){
    const draft=current.reminderDraft,snapshot=JSON.stringify(draft);
    tasks.push(reminderNameMemory.load([draft,...reservations.filter(r=>r.booking_type==='reservation'&&r.status!=='cancelled').map(r=>({name:reminderFirstName(r.customer_name),phone:isFixedMatchpointReservation(r)?'':r.external_phone}))]).then(()=>{
     if(details===current&&active()&&reminderAllowed()&&current.reminderDraft===draft&&JSON.stringify(draft)===snapshot)current.reminderDraft=reminderNameMemory.resolve(draft);
    }).catch(()=>{if(details===current)toast('Saved names unavailable. Review names manually.',true);}));
   }
   try{await Promise.all(tasks);}catch{current.reminderPolicyError=true;toast('Reminder templates or sent status unavailable. Close and reopen the reminder.',true);}
   finally{current.reminderPolicyLoading=false;if(details===current&&active())rerender();}return true;
  }
  if(act==='cafe-schedule-reminder-cancel'){
   if(details){delete details.reminderDraft;details.reminderCoachRequest=null;details.reminderOpened=false;details.reminderConfirmed=false;}
   rerender();return true;
  }
  if(act==='cafe-schedule-reminder-copy'){
   const row=details?.kind==='reservation'?find(details.id):null;
   if(!canPrepareReminder(row)||details.reminderPolicyLoading||details.reminderPolicyError)throw Error('Open a ready reminder first.');
   const message=target.closest?.('[data-whatsapp-reminder]')?.querySelector('[name="wa_preview"]')?.value;
   if(!message||!globalThis.navigator?.clipboard?.writeText)throw Error('Select and copy the message preview manually.');
   const current=details,snapshot=JSON.stringify(current.reminderDraft);
   await globalThis.navigator.clipboard.writeText(message);
   if(details===current&&active()&&reminderAllowed()&&snapshot===JSON.stringify(current.reminderDraft)){current.reminderOpened=true;rerender();}
   toast('Reminder copied. Paste and send in the verified WhatsApp conversation, then mark as sent.');return true;
  }
  if(act==='cafe-schedule-reminder-send'){
   const row=details?.kind==='reservation'?find(details.id):null;
   if(!active()||!canPrepareReminder(row)||!details.reminderDraft)throw Error('Open a saved reservation first.');
   if(details.reminderOpening||details.reminderPolicyLoading)return true;
   if(details.reminderPolicyError)throw Error('Reopen the reminder to check its settings.');
   const panel=target.closest?.('[data-whatsapp-reminder]');
   if(!panel)throw Error('Open the reminder first.');
   // Read the current controls at the click, even if autofill did not emit an input event.
   const value=name=>panel.querySelector('[name="'+name+'"]')?.value||'';
   const draft={type:value('wa_type'),language:value('wa_language'),name:value('wa_name'),arabicName:value('wa_arabic'),phone:value('wa_phone'),coach:value('wa_coach')};
   requireReminderCoach(draft,details.reminderCoaches||[],details.reminderCoachStatus);
   const message=reminderMessage(row,draft);
   if(message!==value('wa_preview')){
    details.reminderDraft=draft;rerender();
    throw Error('Booking or message changed. Review the updated preview and open WhatsApp again.');
   }
   if((details.reminderConfirmed||details.reminderOpened)&&globalThis.confirm?.('This reservation already has a sent or opened reminder. Open another draft only if you intend to resend.')===false)return true;
   const current=details,snapshot=JSON.stringify(draft);
   current.reminderDraft=draft;current.reminderOpened=false;current.reminderOpening=true;
   try{
    const opening=openWhatsAppDraft(draft.phone,message);rerender();const handoff=await opening;
    if(details===current&&active()&&reminderAllowed()&&current.reminderDraft===draft&&JSON.stringify(current.reminderDraft)===snapshot){
     current.reminderOpened=true;toast((whatsappHandoffNotice(handoff)||'WhatsApp draft opened.')+' Press Send in WhatsApp to deliver it.');
    }
   }finally{current.reminderOpening=false;if(details===current)rerender();}
   return true;
  }

  if(act==='cafe-schedule-reminder-confirm'){
   const selected=details,row=selected?.kind==='reservation'?find(selected.id):null;
   if(!active()||!canPrepareReminder(row)||!selected.reminderOpened||selected.reminderConfirming)throw Error('Open the reminder and send it in WhatsApp first.');
   selected.reminderConfirming=true;rerender();
   try{await (reminderNameMemory?reminderNameMemory.confirm(row,selected.reminderDraft,selected.reminderEditedArabic):confirmManualReminder(api,row));if(details===selected){selected.reminderOpened=false;selected.reminderConfirmed=true;toast('Reminder marked as sent.');}}
   finally{if(details===selected){selected.reminderConfirming=false;rerender();}}
   return true;
  }

  if(act==='cafe-schedule-fixed-phone'){
   const selected=details,row=selected?.kind==='reservation'?find(selected.id):null;
   if(writing||!isFixedMatchpointReservation(row)||!selected?.contact?.eligible||!selected.contact.can_edit)throw Error('Open an editable fixed booking first.');
   const raw=globalThis.prompt?.(selected.contact.scope==='name'?'Enter the phone number for all fixed bookings with this exact customer name, including future seasons (leave blank to remove the shared number).':'Enter the phone number for this recurring booking (leave blank to remove the staff-saved number).',selected.contact.phone||(!selected.contact.review_required?row.external_phone:'')||'');
   if(raw==null)return true;
   const phone=validateFixedBookingPhone(raw);
   writing=true;rerender();
   try{
    const result=await api.rpc('fixed_booking_contact_save',{p_reservation_id:row.id,p_series:selected.contact.series,p_expected_revision:selected.contact.revision,p_phone:phone});
    if(details===selected)selected.contact=result;
    toast(phone?(selected.contact.scope==='name'?'Phone saved for all fixed bookings with this name.':'Phone saved for this recurring booking.'):'Staff-saved phone removed.');
   }catch(error){
    if(details===selected){selected.contact=null;selected.contactError=true;}
    throw error;
   }finally{writing=false;rerender();}
   return true;
  }
  if(act==='cafe-schedule-details-training'){
   const row=details?.kind==='reservation'?find(details.id):null;
   if(!isUnlinkedMatchpointPrivate(row)||sport!=='padel')return true;
   details=null;openEditor('reservation',row.id,null,'18:00',null,'private_training');
   return true;
  }
  if(act==='cafe-schedule-details-edit'){
   if(!details)return true;
   const selected=details;details=null;
   openEditor(selected.kind,selected.id);
   rerender();return true;
  }
  if(act==='cafe-schedule-view'){
   if(!['grid','agenda'].includes(target.dataset.view))return true;
   scheduleView=target.dataset.view;rerender();return true;
  }
  if(act==='cafe-schedule-court'){
   const next=target.dataset.court;
   if(!sportInfo(sport).allCourts.includes(next))throw Error('Unknown court');
   mobileCourt=next;rerender();return true;
  }
  if(act==='cafe-schedule-payment-editor'){
   if(!editor||editor.kind!=='ledger'||!ledgerEditable())throw Error('Open an editable financial booking first.');
   const id=editor.id;editor=null;await onLedgerPaymentEdit(id);return true;
  }
  if(act==='cafe-schedule-sport'){
   const next=target.dataset.sport;sportInfo(next);
   if(next!==sport){cancelDrag();sport=next;editor=null;details=null;mobileCourt=sportInfo(next).courts[0];rerender();}
   return true;
  }
  if(act==='cafe-schedule-today'){setDate(today(),{loadNow:true});return true;}
  if(act==='cafe-schedule-prev'){setDate(addDays(businessDate,-1),{loadNow:true});return true;}
  if(act==='cafe-schedule-next'){setDate(addDays(businessDate,1),{loadNow:true});return true;}
  if(act==='cafe-schedule-reload'){await load(true);return true;}
  if(act==='cafe-schedule-create'){openEditor('reservation',null,null,'18:00',null,matchpointPrimaryActive?'block':null);return true;}
  if(act==='cafe-schedule-open'){
   if(Date.now()<skipClickUntil)return true;
   const kind=target.dataset.cafeScheduleSource==='reservation'?'reservation':'ledger';
   const selected={kind,id:target.dataset.cafeScheduleId};
   details=selected;
   const row=kind==='reservation'?find(selected.id):null;
   if(!isFixedMatchpointReservation(row)){rerender();return true;}
   selected.contactLoading=true;rerender();
   try{
    const result=await api.rpc('fixed_booking_contact_get',{p_reservation_id:row.id});
    if(details===selected)selected.contact=result;
   }catch{if(details===selected)selected.contactError=true;}
   finally{if(details===selected){selected.contactLoading=false;rerender();}}
   return true;
  }
  if(act==='cafe-schedule-new-at'){
   if(Date.now()<skipClickUntil)return true;
   if(!event||!target.getBoundingClientRect)return true;
   const time=pointerMinute(target,event.clientY);
   openEditor('reservation',null,target.dataset.court,clock(time),null,matchpointPrimaryActive?'block':null);
   if(editor){editor.duration=time>=1470?30:60;editor.fee=getSuggestedPrice(clock(time),editor.duration,editor.playerCount);editor.cash=editor.fee;editor.whish=0;}
   rerender();return true;
  }
  return false;
 }
 async function change(target){
  if(target.id!=='cafe-schedule-date')return false;
  setDate(target.value,{loadNow:true});return true;
 }
 async function submit(form){
  if(!editor||writing)throw Error('No booking is being edited');
  const data=Object.fromEntries(new FormData(form).entries());
  const start=String(data.start_time||'').slice(0,5),duration=editor.kind==='ledger'?editor.duration:Number(data.duration_minutes);
  const localOrdinary=editor.kind==='reservation'&&!editor.externalSource&&editor.bookingType==='reservation';
  if(timeMinute(start)===null||!Number.isInteger(duration)||duration<1||duration>COURT_MAX_DURATION_MINUTES||
     (!localOrdinary&&(timeMinute(start)<COURT_GRID_START_MINUTES||timeMinute(start)+duration>COURT_GRID_END_MINUTES)))throw Error('Choose a valid time; blocks, training and synced bookings must fit inside '+openingHours());
  if(!sportInfo(sport).courts.includes(data.court_number)&&data.court_number!==editor.court)throw Error('Select a valid court');
  const editing=editor,button=form.querySelector?.('button[type="submit"]'),buttonLabel=button?.textContent;
  writing=true;if(button){button.disabled=true;button.textContent='Saving…';}
  try{
   if(editor.kind==='ledger'){
    if(!ledgerEditable())throw Error('This financial day is closed. Ask an administrator to reopen it');
    const row=findLedger(editor.id);
    if(!row)throw Error('Financial booking no longer exists');
    if(normalizedCourt(row,sport)!==editor.court||row.booking_start_time?.slice(0,5)!==editor.start||
       (row.booking_end_time?.slice(0,5)||null)!==editor.expectedEnd||Number(row.amount_cents)!==editor.expectedAmount)
     throw Error('This booking changed while you were editing. Close and reopen it before saving.');
    if(data.court_number===editor.court&&start===editor.start){editor=null;toast('Booking unchanged.');return;}
    await api.rpc('club_ledger_reposition',{
     p_entry_id:row.id,p_sport:sport,p_court:data.court_number,p_start:start,
     p_expected_court:row.court_number,p_expected_start:row.booking_start_time?.slice(0,5)||null,
     p_expected_end:row.booking_end_time?.slice(0,5)||null,
     p_expected_amount_cents:Number(row.amount_cents)
    });
    editor=null;
    await Promise.all([load(true),onLedgerChanged()]);
    toast('Financial booking moved; amount and payment markers preserved.');
   }else{
    const row=editor.id?find(editor.id):null;
    if(editor.id&&!row)throw Error('Reservation changed elsewhere. Refresh first.');
    if(row&&String(row.revision??'')!==String(editor.revision??''))
     throw Error('This reservation changed while you were editing. Close and reopen it before saving.');
    const bookingType=editor.bookingType==='block'?'block':editor.bookingType==='private_training'?'private_training':'reservation';
    const matchmakerId=sport==='padel'&&bookingType==='reservation'&&data.booking_type==='matchmaking'?String(data.matchmaker_id||'').trim():null;
    if(data.booking_type==='matchmaking'&&!matchmakerId)throw Error('Select a matchmaker for this matchmaking match.');
   if(bookingType==='private_training'&&sport!=='padel')throw Error('Private training is available for Padel only.');
   const playerCount=sport==='pickleball'?Number(data.pickleball_player_count||editor.playerCount):4;
   if(sport==='pickleball'&&bookingType==='reservation'&&![2,4].includes(playerCount))throw Error('Choose 2 or 4 Pickleball players.');
    const isWithoutCourtPayment=bookingType!=='reservation';
    const total=isWithoutCourtPayment?0:moneyCents(data.total_amount);
    const cash=isWithoutCourtPayment?0:moneyCents(data.cash_amount);
    const whish=isWithoutCourtPayment?0:moneyCents(data.whish_amount);
    const unpaid=0;
    const existing=editor.id?findSplit('reservation',editor.id):null;
    if(row&&String(existing?.revision??'')!==String(editor.splitRevision??''))
     throw Error('The payment breakdown changed while you were editing. Close and reopen the reservation.');
    const localSyncedWithoutPayment=row?.external_source==='matchpoint'&&!existing;
    // A 0 that nobody entered still means "amount not recorded"; a 0 that was entered means free.
    const freeEntered=bookingType==='reservation'&&total===0&&data.status!=='cancelled'&&(existing?Number(existing.amount_cents)>0:form.dataset?.priceManuallyEdited==='true');
    if(freeEntered&&!isAdmin())throw Error(FREE_PRICE_ADMIN_ONLY);
    if(bookingType==='reservation'&&total<1&&!existing&&!freeEntered&&!localSyncedWithoutPayment)throw Error('Enter a valid court price; bookings without a fixed tariff need a manual amount.');
   if(total>0)courtAllocation(total,cash,whish,0);
    else if(cash!==0||whish!==0)throw Error('Cash + Whish must equal the court price.');
    if(existing&&bookingType!=='reservation')throw Error('This reservation has allocated court payments. Reverse or correct the payment before changing to a block or private training.');
    const updatePayments=!existing?total>0||freeEntered:
     total!==Number(existing.amount_cents)||cash!==Number(existing.cash_cents)||
     whish!==Number(existing.whish_cents)||Number(existing.unpaid_cents||0)!==0;
    if(row&&data.status==='cancelled'&&!row.private_session_entry_id&&typeof globalThis.confirm==='function'&&
       !globalThis.confirm('Cancel this reservation? Any same-day recorded court payments will be reversed. This does not cancel the booking in MatchPoint.'))return;
    if(row?.private_session_entry_id&&data.status==='cancelled'){
     if(!await correctRecordedTraining(row,'cancel'))return;
    }else if(bookingType==='private_training'){
     const clientId=String(data.private_client_id||'').trim();
     if(!clientId)throw Error('Choose a private client from the list.');
     const fee=moneyCents(data.private_session_fee);
     if(row&&row.private_client_id===clientId&&(row.private_coach_id||'')===(data.private_coach_id||'')&&
       Number(row.private_session_fee_cents||0)===fee&&row.court_number===data.court_number&&
       row.booking_start_time?.slice(0,5)===start&&durationOf(row)===duration&&
       (row.notes||'')===(data.notes||'')&&row.status===(data.status||'confirmed')){
      editor=null;toast('Private training unchanged.');return;
     }
     await api.rpc('club_private_training_save',{
      p_id:editor.id||null,p_business_date:businessDate,p_sport:sport,
      p_court:data.court_number,p_start:start,p_duration:duration,
      p_client_id:clientId,p_coach_id:data.private_coach_id||null,
      p_session_fee_cents:fee,
      p_notes:data.notes||'',p_status:data.status||'confirmed',
      p_expected_revision:row?.revision||null
     });
    }else {
     const rentalQuantity=sport==='padel'&&bookingType==='reservation'&&data.status!=='cancelled'?Number(data.racket_rental_quantity??0):0;
      if(!Number.isInteger(rentalQuantity)||rentalQuantity<0||rentalQuantity>9999)throw Error('Enter a whole number of rackets (0–9999).');
      const ballQuantity=sport==='padel'&&bookingType==='reservation'&&data.status!=='cancelled'?Number(data.ball_can_quantity??0):0;
       if(!Number.isInteger(ballQuantity)||ballQuantity<0||ballQuantity>9999)throw Error('Enter a whole number of ball cans (0–9999).');
       const ballPrice=ballQuantity?moneyCents(data.ball_can_unit_price):0;
       if(ballQuantity&&(ballPrice<=0||ballQuantity*ballPrice>100000000000))throw Error('Enter a valid positive price per ball can.');
       const markers=Array.from({length:6},(_,i)=>bookingType==='block'||(sport==='pickleball'&&i>=playerCount)?false:data['check'+i]==='on');
       if(row&&bookingType===(row.booking_type||'reservation')&&!row.private_client_id&&!updatePayments&&
         (row.matchmaker_id||null)===matchmakerId&&row.court_number===data.court_number&&row.booking_start_time?.slice(0,5)===start&&
         durationOf(row)===duration&&(row.customer_name||'')===(data.customer_name||'')&&(row.notes||'')===(data.notes||'')&&
         row.status===(data.status||'confirmed')&&(sport!=='pickleball'||Number(row.pickleball_player_count||4)===playerCount)&&
         Number(row.racket_rental_quantity||0)===rentalQuantity&&Number(row.ball_can_quantity||0)===ballQuantity&&
         Number(row.ball_can_unit_price_cents||0)===ballPrice&&markers.every((v,i)=>v===Boolean(row.checkmarks?.[i]))){
        editor=null;toast('Reservation unchanged.');return;
       }
       const savedId=await api.rpc('club_court_reservation_extras_save',{
     p_id:editor.id||null,p_business_date:businessDate,p_sport:sport,p_booking_type:bookingType,
     p_court:data.court_number,p_start:start,p_duration:duration,
     p_customer:data.customer_name,p_notes:data.notes||'',p_status:data.status||'confirmed',
     p_expected_revision:row?.revision||null,
     p_payment_total_cents:total,p_cash_cents:cash,p_whish_cents:whish,p_unpaid_cents:unpaid,
     p_split_revision:existing?.revision||null,p_update_payments:bookingType==='block'?false:updatePayments,
     p_checkmarks:markers,
     p_expected_checkmarks:editor.id?editor.markers:null,
     p_pickleball_player_count:playerCount,
      p_racket_rental_quantity:rentalQuantity,p_expected_racket_rental_quantity:row?editor.originalRentalQuantity:null,
       p_ball_can_quantity:ballQuantity,p_ball_can_unit_price_cents:ballPrice,p_expected_ball_can_quantity:row?editor.originalBallQuantity:null,p_expected_ball_can_unit_price_cents:row?editor.originalBallPrice:null
    });
     if(sport==='padel'&&bookingType==='reservation'&&(row?.matchmaker_id||null)!==matchmakerId){
      try{
       await api.rpc('club_court_reservation_matchmaker_set',{p_id:savedId,p_matchmaker_id:matchmakerId});
      }catch(error){
       editor=null;await load(true);await onReservationChanged();
       throw Error('Reservation saved, but matchmaker assignment failed: '+(error.message||'Unknown error')+'. Reopen the booking to retry.');
      }
     }
    }
    // Close the modal immediately after a successful write, before any async
    // calendar/cashbook refresh can patch only the bookings and leave an old overlay.
    editor=null;
    if(typeof document!=='undefined')document.querySelector('.cafe-scheduler-overlay')?.remove();
    rerender();
    await load(true);await onReservationChanged();
    toast(data.status==='cancelled'?(row?.external_source==='matchpoint'?'Reservation cancelled locally. Cancel it in MatchPoint too if needed.':'Reservation cancelled. Same-day payments reversed.'):bookingType==='private_training'?'Private client training linked (not charged until completion).':bookingType==='block'?'Court blocked locally.':'Reservation saved.');
   }
  }finally{
   writing=false;
   // Failed validation/network writes must not replace the form or lose the draft.
   if(editor!==editing)rerender();
   else if(button?.isConnected!==false&&button){button.disabled=false;button.textContent=buttonLabel;}
  }
 }
 async function move(source,id,court,start){
  if(!sportInfo(sport).courts.includes(court)||timeMinute(start)===null)throw Error('Invalid destination');
  if(source==='reservation'){
   const row=find(id);
   if(!row)throw Error('Reservation no longer exists');
   await api.rpc('club_court_reservation_save',{
    p_id:row.id,p_business_date:businessDate,p_sport:sport,p_court:court,p_start:start,
    p_duration:Number(row.duration_minutes),p_customer:row.customer_name,
    p_notes:row.notes||'',p_status:row.status,p_booking_type:row.booking_type||'reservation',
    p_expected_revision:Number(row.revision),p_payment_total_cents:null,p_cash_cents:null,
    p_whish_cents:null,p_unpaid_cents:null,p_split_revision:null,p_update_payments:false
   });
   await load(true);await onReservationChanged();
  }else{
   if(!ledgerEditable())throw Error('This financial day is closed');
   const row=findLedger(id);
   if(!row)throw Error('Recorded booking no longer exists');
   await api.rpc('club_ledger_reposition',{
    p_entry_id:id,p_sport:sport,p_court:court,p_start:start,p_expected_court:row.court_number,
    p_expected_start:row.booking_start_time?.slice(0,5)||null,
    p_expected_end:row.booking_end_time?.slice(0,5)||null,
    p_expected_amount_cents:Number(row.amount_cents)
   });
   await Promise.all([load(true),onLedgerChanged()]);
  }
  toast('Booking moved to '+court+' at '+start+'.');
 }
 function previewEnd(target,eventType){
  if(updateReminderDraft(target,eventType))return true;
  const form=target.closest?.('form[data-cafe-save="schedule-reservation"]');
  if(!form)return false;
  const field=name=>form.querySelector('[name="'+name+'"]');
  // Ignore the blur "change": redrawing the list then would swallow the click on a client.
  if(target.name==='private_client_search'){if(eventType!=='change'){showInactiveClients=false;renderPrivateClientPicker(form);}return true;}
  if(target.name==='private_session_fee')return updateSelectedPrivateBalance(form);
  const paymentPreview=form.querySelector('[data-court-payment-preview]');
   const updateRentalPreview=()=>{const input=field('racket_rental_quantity'),preview=form.querySelector('[data-racket-rental-preview]');if(!input||!preview)return;const quantity=Number(input.value);if(!Number.isInteger(quantity)||quantity<0||quantity>9999){preview.textContent='Enter a whole number of rackets.';return;}if(editor)editor.rentalQuantity=quantity;try{const court=moneyCents(field('total_amount').value);preview.textContent='Rental: $'+paymentText(quantity*(editor?.rentalPrice??rentalPriceCents()))+' · Court + rental: $'+paymentText(court+quantity*(editor?.rentalPrice??rentalPriceCents()));}catch{preview.textContent='Rental: $'+paymentText(quantity*(editor?.rentalPrice??rentalPriceCents()));}};
   const updateBallPreview=()=>{const qty=field('ball_can_quantity'),price=field('ball_can_unit_price'),preview=form.querySelector('[data-ball-preview]');if(!qty||!price||!preview)return;try{const n=Number(qty.value);if(!Number.isInteger(n)||n<0||n>9999)throw Error('Enter a whole number of ball cans.');const cents=price.value===''?0:moneyCents(price.value);if(editor){editor.ballQuantity=n;editor.ballPrice=cents;}if(n>0&&(cents<=0||n*cents>100000000000))throw Error('Enter a valid positive price per can.');const court=moneyCents(field('total_amount').value),rackets=Number(field('racket_rental_quantity')?.value||0);preview.textContent='Balls: $'+paymentText(n*cents)+' · Court + extras: $'+paymentText(court+rackets*(editor?.rentalPrice??rentalPriceCents())+n*cents);}catch(e){preview.textContent=e.message;}};
    if(target.name==='racket_rental_quantity'){updateRentalPreview();updateBallPreview();return true;}
    if(['ball_can_quantity','ball_can_unit_price'].includes(target.name)){updateBallPreview();return true;}
  if(['total_amount','cash_amount','whish_amount'].includes(target.name)){
   if(!field('total_amount')||!field('cash_amount')||!field('whish_amount'))return false;
   try{
    const total=moneyCents(field('total_amount').value);
    if(target.name==='total_amount')form.dataset.priceManuallyEdited='true';
    if(target.name==='cash_amount'){
     const cash=moneyCents(field('cash_amount').value);
     if(cash>total)throw Error('Cash cannot exceed the court price.');
     field('whish_amount').value=paymentText(total-cash);
    }else{
     const whish=moneyCents(field('whish_amount').value);
     if(whish>total)throw Error('Whish cannot exceed the court price.');
     field('cash_amount').value=paymentText(total-whish);
    }
    const cash=moneyCents(field('cash_amount').value),whish=moneyCents(field('whish_amount').value);
    if(paymentPreview)paymentPreview.textContent='Cash '+paymentText(cash)+' + Whish '+paymentText(whish)+
     ' = '+paymentText(total)+'. Whish goes to the court wallet.';
   }catch(e){if(paymentPreview)paymentPreview.textContent=e.message;}
   updateRentalPreview();updateBallPreview();return true;
  }
  if(/^check\d$/.test(target.name)){syncMarkAllButton(form);return true;}
  if(target.name==='matchmaker_id'){if(editor)editor.matchmakerId=target.value;return true;}
  if(target.name==='booking_type'){
   if((editor?.id&&!editor?.externalSource&&editor?.bookingType!=='reservation')||editor?.kind==='ledger')return false;
   // The managed option remains disabled; explicit Local Reservation maps to a local ordinary booking.
   if(matchpointPrimaryActive&&!editor?.id&&target.value==='reservation'){
    target.value='block';
    toast('Select Local Reservation for manual bookings, or create the regular booking in MatchPoint.',true);
    return true;
   }
   editor.bookingType=target.value==='block'?'block':
    target.value==='private_training'&&sport==='padel'?'private_training':'reservation';
   editor.isMatchmaking=target.value==='matchmaking'&&sport==='padel';
   const matchmakerField=form.querySelector('.cafe-matchmaker-field');
   if(matchmakerField){matchmakerField.hidden=!editor.isMatchmaking;const selector=matchmakerField.querySelector('select');if(selector)selector.required=editor.isMatchmaking;}
   if(editor.isMatchmaking)requestMatchmakers();
   const blocked=editor.bookingType==='block',training=editor.bookingType==='private_training';
   const rentalFields=form.querySelector('.cafe-rental-fieldset');if(rentalFields)rentalFields.hidden=blocked||training;
   const ballFields=form.querySelector('.cafe-ball-fieldset');if(ballFields)ballFields.hidden=blocked||training;
   const benefitFields=form.querySelector('.cafe-benefit-fieldset');if(benefitFields)benefitFields.hidden=blocked||training;
    const payments=form.querySelector('.cafe-scheduler-payment-fieldset');
   if(payments){payments.hidden=blocked||training;for(const input of payments.querySelectorAll('input'))input.required=!blocked&&!training;}
   const trainingFields=form.querySelector('.cafe-private-training-fields');
   if(trainingFields){trainingFields.hidden=!training;for(const input of trainingFields.querySelectorAll('input,select'))input.required=training&&input.name==='private_session_fee';}
   const playerMarks=form.querySelector('.cafe-scheduler-player-marks');
   if(playerMarks)playerMarks.hidden=blocked||training;
   const pickleballPlayers=form.querySelector('.cafe-scheduler-pickleball-players');
   if(pickleballPlayers)pickleballPlayers.hidden=blocked||training;
   const customerField=form.querySelector('.cafe-customer-field');
   if(customerField){customerField.hidden=training;const input=customerField.querySelector('input');if(input)input.required=!training;}
   const reminderPanel=form.querySelector('[data-booking-debt-reminders]');if(reminderPanel)reminderPanel.hidden=blocked||training;
   if(training){requestTrainingOptions();updateSelectedPrivateBalance(form);}
   const label=form.querySelector('[data-cafe-customer-label]');
   if(label)label.textContent=blocked?'Block reason / event':'Customer / booking name';
   if(!blocked&&!training&&!editor.id){
    const customer=field('customer_name');if(customer?.value==='Maintenance')customer.value='';
   }
   const startField=field('start_time');if(startField)previewEnd(startField);
   return true;
  }
  if(!['start_time','duration_minutes','pickleball_player_count'].includes(target.name))return false;
  const start=field('start_time')?.value||'';
  const duration=editor?.kind==='ledger'?editor.duration:Number(field('duration_minutes')?.value||60);
  const minutes=timeMinute(start),label=form.querySelector('.cafe-scheduler-end-note');
  const localOrdinary=editor?.kind==='reservation'&&!editor.externalSource&&editor.bookingType==='reservation';
  if(label)label.textContent=minutes===null||(!localOrdinary&&(minutes<COURT_GRID_START_MINUTES||minutes+duration>COURT_GRID_END_MINUTES))?
   'Blocks, training and synced bookings must fit inside '+openingHours()+'.':
   'End time: '+clock(minutes+duration)+(minutes+duration>=1440?' (next day)':'');
  if(editor?.kind!=='reservation'||editor.bookingType!=='reservation')return true;
  const players=sport==='pickleball'?Number(field('pickleball_player_count')?.value||editor.playerCount||4):sport==='basketball'?6:4;
  if(sport==='pickleball'&&![2,4].includes(players))return true;
  if(sport==='pickleball'){
   editor.playerCount=players;
   const markers=form.querySelectorAll('.cafe-scheduler-player-marks .cafe-marks label');
   markers.forEach((node,index)=>{
    const hidden=index>=players;
    node.hidden=hidden;
    if(hidden){const checkbox=node.querySelector('input');if(checkbox)checkbox.checked=false;}
   });
   const heading=form.querySelector('.cafe-scheduler-player-marks > span');
   if(heading)heading.textContent='Players paid ('+players+')';
    syncMarkAllButton(form);
  }
  const suggested=timetableCourtPriceCents(sport,start,duration,players,localOrdinary);
  const hint=form.querySelector('[data-court-price-hint]');
  if(hint)hint.textContent=suggested===null?
   'No fixed rate for this duration. Enter the court price manually.':
   'Suggested '+paymentText(suggested)+' USD'+(sport==='pickleball'?
    ' · '+players+' players × '+paymentText(suggested/players)+' USD each (rackets included)':
    sport==='basketball'?' · 6 players':'')+
   (editor.id||form.dataset.priceManuallyEdited==='true'?' · Current manual/saved price unchanged.':' · Price and Cash updated automatically.');
  // Never silently overwrite an existing booked price, or a price that staff
  // explicitly typed. New unmodified reservations use the established tariff.
  if(!editor.id&&form.dataset.priceManuallyEdited!=='true'&&field('total_amount')&&field('cash_amount')&&field('whish_amount')){
   const total=suggested??0;let whish=0;try{whish=Math.min(total,moneyCents(field('whish_amount').value));}catch{return true;}
   field('total_amount').value=paymentText(total);
   field('whish_amount').value=paymentText(whish);
   field('cash_amount').value=paymentText(total-whish);
   if(paymentPreview)paymentPreview.textContent='Cash '+paymentText(total-whish)+
    ' + Whish '+paymentText(whish)+' = '+paymentText(total)+'.';
  }
  updateRentalPreview();updateBallPreview();return true;
 }
 function closeEditor(){
  if(writing)return true;
  if(details){details=null;rerender();return true;}
  if(!editor)return false;
  editor=null;rerender();return true;
 }

 const pointerMinute=(lane,clientY)=>{
  const rect=lane.getBoundingClientRect();
  const bounded=Math.max(0,Math.min(rect.height-0.01,clientY-rect.top));
  return Math.max(COURT_GRID_START_MINUTES,Math.min(COURT_GRID_END_MINUTES-30,
   Math.floor((COURT_GRID_START_MINUTES+bounded*60/COURT_GRID_HOUR_HEIGHT)/30)*30));
 };
 const removeHover=()=>{
  hoverSlot?.node.remove();
  hoverSlot=null;
 };
 const removeSelection=()=>{
  if(slotSelection){
   const state=slotSelection;
   try{if(state.lane.hasPointerCapture?.(state.pointerId))state.lane.releasePointerCapture(state.pointerId)}catch{}
   state.node.remove();
   slotSelection=null;
  }
 };
 const previewNode=(lane,kind)=>{
  const node=document.createElement('div');
  node.className=kind==='range'?'ck-slot-range':'ck-slot-hover';
  node.setAttribute('aria-hidden','true');
  const label=document.createElement('span');
  label.className='ck-slot-time';
  node.appendChild(label);
  lane.appendChild(node);
  return node;
 };
 const drawSlot=(node,range)=>{
  node.style.top=range.topPx+'px';
  node.style.height=range.heightPx+'px';
  node.firstElementChild.textContent=clock(range.startMinute)+' – '+clock(range.endMinute)+
   ' ('+range.durationMinutes+' min)';
 };
 function showHoverSlot(e){
  if(typeof document==='undefined'||e.pointerType==='touch'||editor||details||drag||slotSelection||writing){
   removeHover();return false;
  }
  const target=e.target?.closest?.('.cafe-scheduler-lane');
  const booked=e.target?.closest?.('.cafe-timeboard-booking');
  if(!target||booked||loadedDate!==businessDate){removeHover();return false;}
  const minute=pointerMinute(target,e.clientY);
  if(hoverSlot?.lane===target&&hoverSlot.minute===minute&&hoverSlot.node.isConnected)return true;
  if(hoverSlot?.lane!==target||!hoverSlot?.node?.isConnected){
   removeHover();hoverSlot={lane:target,node:previewNode(target,'hover'),minute};
  }
  hoverSlot.minute=minute;
  drawSlot(hoverSlot.node,courtSchedulerSelection(minute,minute));
  return true;
 }
 function pointerDown(e){
  if(!e.isPrimary||e.button!==0||editor||details||writing||loadedDate!==businessDate)return false;
  const target=e.target.closest?.('[data-cafe-schedule-id]');
  if(!target){
   // Touch continues to use the existing click-to-book path; scrolling is never seized.
   if(e.pointerType==='touch')return false;
   const lane=e.target.closest?.('.cafe-scheduler-lane');
   if(!lane)return false;
   removeHover();
   const anchor=pointerMinute(lane,e.clientY);
   const node=previewNode(lane,'range');
   slotSelection={pointerId:e.pointerId,lane,node,anchor,focus:anchor,
    x:e.clientX,y:e.clientY,dragged:false};
   drawSlot(node,courtSchedulerSelection(anchor,anchor));
   return true;
  }
  if(!target.closest('.cafe-scheduler'))return false;
  removeHover();
  const source=target.dataset.cafeScheduleSource,id=target.dataset.cafeScheduleId;
  const row=source==='reservation'?find(id):findLedger(id);
  if(!row||(source==='ledger'&&!ledgerEditable()))return false;
  drag={pointerId:e.pointerId,target,lane:target.closest('.cafe-scheduler-lane'),x:e.clientX,y:e.clientY,source,id,
   start:row.booking_start_time?.slice(0,5),court:source==='ledger'?normalizedCourt(row,sport):row.court_number,
   duration:durationOf(row),moved:false};
  target.setPointerCapture?.(e.pointerId);
  return true;
 }
 function pointerMove(e){
  if(slotSelection&&e.pointerId===slotSelection.pointerId){
   const sel=slotSelection;
   if(!sel.dragged&&Math.hypot(e.clientX-sel.x,e.clientY-sel.y)>6){
    sel.dragged=true;
    sel.node.classList.add('is-dragging');
    try{sel.lane.setPointerCapture?.(e.pointerId)}catch{}
   }
   if(sel.dragged){
    sel.focus=pointerMinute(sel.lane,e.clientY);
    drawSlot(sel.node,courtSchedulerSelection(sel.anchor,sel.focus,true));
    if(e.cancelable)e.preventDefault();
   }
   return true;
  }
  if(!drag){showHoverSlot(e);return false;}
  if(e.pointerId!==drag.pointerId)return false;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<9)return false;
  drag.moved=true;drag.target.classList.add('cafe-scheduler-dragging');
  drag.target.style.transform='translate('+dx+'px,'+dy+'px)';
  e.preventDefault();
  return true;
 }
 async function pointerUp(e){
  if(slotSelection&&e.pointerId===slotSelection.pointerId){
   const sel=slotSelection,selected=courtSchedulerSelection(sel.anchor,sel.focus,sel.dragged);
   removeSelection();
   if(!sel.dragged)return false; // existing click handler opens the default one-hour slot
   skipClickUntil=Date.now()+700;
   openEditor('reservation',null,sel.lane.dataset.court,clock(selected.startMinute),selected.durationMinutes,matchpointPrimaryActive?'block':null);
   return true;
  }
  if(!drag||e.pointerId!==drag.pointerId)return false;
  const state=drag;drag=null;
  if(!state.moved)return false;
  skipClickUntil=Date.now()+700;
  const lanes=Array.from(document.querySelectorAll('.cafe-scheduler .cafe-scheduler-lane'));
  const dest=lanes.find(node=>{const b=node.getBoundingClientRect();return e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom;});
  const resetPreview=()=>{
   const target=state.target;
   target.classList.remove('cafe-scheduler-dragging','cafe-scheduler-move-preview','cafe-scheduler-move-saving');
   target.classList.add('cafe-scheduler-move-return');
   target.removeAttribute('data-move-preview');target.removeAttribute('aria-busy');
   target.style.transform='';
   globalThis.setTimeout(()=>target.classList.remove('cafe-scheduler-move-return'),130);
  };
  if(!dest){resetPreview();return true;}
  const court=dest.dataset.court;
  const start=courtSchedulerMove(state.start,state.duration,e.clientY-state.y);
  // Imported bookings may be moved locally; remote changes must be coordinated in MatchPoint.
  if(!start||(court===state.court&&start===state.start)){resetPreview();return true;}
  const sourceBounds=state.lane.getBoundingClientRect(),destBounds=dest.getBoundingClientRect();
  const deltaX=destBounds.left-sourceBounds.left;
  const deltaY=(timeMinute(start)-timeMinute(state.start))*COURT_GRID_HOUR_HEIGHT/60;
  state.target.classList.remove('cafe-scheduler-dragging');
  state.target.classList.add('cafe-scheduler-move-preview');
  state.target.dataset.movePreview=court+' · '+start;
  state.target.style.transform='translate('+deltaX+'px,'+deltaY+'px)';
  if(typeof window!=='undefined'&&window.requestAnimationFrame)
   await new Promise(resolve=>window.requestAnimationFrame(()=>window.requestAnimationFrame(resolve)));
  const approved=globalThis.confirm?.('Move '+state.court+' '+state.start+' to '+court+' '+start+'? The saved reservation will update.');
  if(!approved){resetPreview();return true;}
  state.target.classList.add('cafe-scheduler-move-saving');state.target.setAttribute('aria-busy','true');
  try{await move(state.source,state.id,court,start)}
  catch(error){toast(error.message||'Could not move booking',true);await load(true)}
  finally{if(state.target.isConnected)resetPreview()}
  return true;
 }
 function cancelDrag(){
  removeHover();removeSelection();
  if(drag){drag.target.style.transform='';drag.target.classList.remove('cafe-scheduler-dragging');drag=null;}
 }
 // Open the same saved reservation from the court List view, with the correct date and sport.
 async function openPlanned(id,requestedSport,day){
  sportInfo(requestedSport);
  if(sport!==requestedSport){sport=requestedSport;editor=null;details=null;mobileCourt=sportInfo(requestedSport).courts[0];cancelDrag();}
  setDate(day);
  await load(true);
  if(loadedDate!==day)throw Error(error||'Could not load this reservation.');
  const target=find(id);
  if(!target)throw Error('Reservation no longer exists. Refresh first.');
  openEditor('reservation',id);
 }
 async function openFromFinance(kind,requestedSport,day){
  if(!['reservation','block','private_training'].includes(kind))throw Error('Unsupported booking type');
  sportInfo(requestedSport);
  if(kind==='private_training'&&requestedSport!=='padel')throw Error('Private client training is available for Padel only');
  if(sport!==requestedSport){sport=requestedSport;editor=null;details=null;mobileCourt=sportInfo(requestedSport).courts[0];cancelDrag();}
  setDate(day);
  await load(true);
  if(loadedDate!==day)throw Error(error||'Unable to load the court schedule');
  // After reloading, use the authoritative MatchPoint status (it may have
  // changed since the finance card rendered). The timetable uses the same
  // block-first behavior when normal bookings are imported from MatchPoint.
  const effectiveKind=kind==='reservation'&&matchpointPrimaryActive?'block':kind;
  openEditor('reservation',null,null,'18:00',null,effectiveKind);
  if(effectiveKind==='block'){editor.name='Maintenance';editor.fee=0;editor.cash=0;editor.whish=0;}
  if(effectiveKind==='private_training'){editor.name='';editor.fee=0;editor.cash=0;editor.whish=0;}
  details=null;rerender();
 }
 // Command box: one read of the day, then the matching booking opens from the same rows.
 async function openDay(day){
  setDate(day);await load(true);
  if(loadedDate!==day)throw Error(error||'Unable to load the court schedule');
  return reservations.filter(row=>row.status!=='cancelled');
 }
 function openLoaded(id){
  const row=find(id);if(!row)throw Error('Reservation no longer exists. Refresh first.');
  const wanted=row.sport||'padel';sportInfo(wanted);
  if(sport!==wanted){sport=wanted;mobileCourt=sportInfo(wanted).courts[0];cancelDrag();}
  details=null;openEditor('reservation',id);
 }
 return {page,load,action,change,submit,reset,forgetPeople,openDay,openLoaded,setDate,setMatchpointStatus:status=>{matchpointPrimaryActive=Boolean(status?.last_bookings_at);},refreshDebtMarkers:patchMountedBookings,refreshPrivateBalancePreview,openPlanned,openFromFinance,dialog:()=>editorHTML()+detailsHTML(),pointerDown,pointerMove,pointerUp,cancelDrag,isGridMounted,
  searchSnapshot:()=>loadedDate===businessDate&&!error?reservations:[],getDate:()=>businessDate,isEditorOpen:()=>Boolean(editor),previewEnd,keyDown,closeEditor};
}
