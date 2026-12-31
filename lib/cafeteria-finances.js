import {isUnlinkedMatchpointPrivate,matchpointCoachLabel} from './matchpoint-private.js';
import {createFinancialAttemptRegistry,recentFinancialDuplicate,confirmFinancialDuplicate} from './financial-integrity.js?v=20261219-phase4b';
import {COURT_DURATION_OPTIONS,bookingMinutes,bookingEndTime,bookingCrossesMidnight,parseCourtBooking,courtPriceCents,rentalPriceCents,reservationRentalPriceCents,sortCourtBookingsByTime} from './court-bookings.js';
import {padelCourtTimeGrid,courtBookingStartHours} from './court-timetable.js';
import {createCourtScheduler} from './court-scheduler-ui.js?v=20261230-payment-buttons';
import {openWhatsAppWeb,prefersWhatsAppWeb} from './whatsapp-reminders.js?v=20261222-reminder-names';
import {bookingDebtName,debtReminderHTML,privateBalanceHTML} from './debt-reminders.js';
import {courtCashAdjustment,courtAllocation,courtSplitDisplay,courtSplitFormFields,applyCourtPaymentPreset,unchangedCourtPayment,isCourtCategory,categorizeCourtCashMovements,FREE_PRICE_ADMIN_ONLY} from './court-payment-splits.js?v=20261230-free-price';
import {todayBeirut} from './date.js';
import {ledgerSections,workspaceTabs,ledgerViewForCategory} from './operational-layout.js';
import {arabicClientName} from './arabic-client-names.js';
import {whishMovedToCash} from './whish-cash-transfer.js';
import {cafeteriaFinanceRecordRequest} from './cafeteria-finance-rpc.js';
import {CAFE_CATEGORIES} from './cafeteria-categories.js';
import {clubSetup,padelCourts} from './club-config.js';
// Cafeteria daily cashbook. Kept separate from debts, coaching, and matchmaking.
export {CAFE_CATEGORIES};
export const cafePlayerCount=(categoryId,pickleballPlayers=4)=>categoryId==='basketball_courts'?6:categoryId==='pickleball_courts'&&Number(pickleballPlayers)===2?2:4;
const categoryMap=new Map(CAFE_CATEGORIES.map(c=>[c.id,c]));
// Retired categories remain in historical ledgers. Display their saved entries
// under an active category without changing their stored IDs or amounts.
const legacyIncomeTargets=Object.freeze({gym_membership:'pt_gym',basketball_academy:'other_income'});
const recordedCategory=id=>legacyIncomeTargets[id]||id;
const durationLabel=minutes=>minutes%60?`${Math.floor(minutes/60)?Math.floor(minutes/60)+' hr ':''}${minutes%60} min`:`${minutes/60} hr`;
const durationOptions=selected=>{
 const value=Number(selected),choices=Number.isInteger(value)&&!COURT_DURATION_OPTIONS.includes(value)?[...COURT_DURATION_OPTIONS,value].sort((a,b)=>a-b):COURT_DURATION_OPTIONS;
 return (selected===''?'<option value="" selected>Choose duration</option>':'')+choices.map(minutes=>'<option value="'+minutes+'" '+(value===minutes?'selected':'')+'>'+durationLabel(minutes)+'</option>').join('');
};
const entryDuration=entry=>{try{return bookingMinutes((entry.booking_start_time||'').slice(0,5),(entry.booking_end_time||'').slice(0,5))}catch{return ''}};
const timeLabel=value=>{const [hour,minute]=String(value||'').slice(0,5).split(':').map(Number);if(!Number.isInteger(hour)||!Number.isInteger(minute))return '';return `${hour%12||12}:${String(minute).padStart(2,'0')} ${hour<12?'AM':'PM'}`};

export function cafeMoneyCents(value){
 const raw=String(value??'').trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Enter a valid USD amount with up to two decimals.');
 const [whole,decimal='']=raw.split('.');
 const cents=Number(whole)*100+Number(decimal.padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents<1||cents>100000000000)throw Error('Amount must be greater than zero and within the allowed limit.');
 return cents;
}
// Closing cash can be zero, unlike an individual sale or payment.
export function cafeNonnegativeCents(value){
 const raw=String(value??'').trim();
 if(/^0+(?:\.0{1,2})?$/.test(raw))return 0;
 return cafeMoneyCents(raw);
}
export function cafeQuantity(value){
 const raw=String(value??'').trim();
 if(!/^[1-9]\d*$/.test(raw))throw Error('Enter a whole quantity greater than zero.');
 const quantity=Number(raw);
 if(!Number.isSafeInteger(quantity)||quantity>9999)throw Error('Quantity must be between 1 and 9999.');
 return quantity;
}
export function cafeCourtNotes(raw){
 const notes=String(raw??'').trim();
 if(notes.length>1000)throw Error('Court notes cannot exceed 1000 characters.');
 return notes;
}
export function cafeEntryFromForm(categoryId, data){
 const category=categoryMap.get(categoryId);
 if(!category)throw Error('Unknown cafeteria category.');
 const typed=String(data.name||'').trim(),preset=category.kind==='named'?String(data.preset||'').trim():'';
 // The club's own category names are saved as the entry's description.
 const name=[preset,typed].filter(Boolean).join(' · ');
 if(name.length>120)throw Error('Name is too long (120 characters max).');
 if((category.kind==='court'||category.kind==='named')&&!name)throw Error('Enter a name or description.');
 const pickleballPlayers=categoryId==='pickleball_courts'?Number(data.pickleball_player_count??4):null;
 if(categoryId==='pickleball_courts'&&![2,4].includes(pickleballPlayers))throw Error('Choose 2 or 4 pickleball players.');
 const visibleCount=cafePlayerCount(categoryId,pickleballPlayers);
 // The existing database stores four payment markers for pickleball; for
 // singles P3/P4 are always false and cannot be toggled.
 const checks=Array.from({length:cafePlayerCount(categoryId)},(_,i)=>i<visibleCount&&data['check'+i]==='on');
 let quantity=1, unitPriceCents=0, amountCents=0;
 if(category.kind==='goods'){
  quantity=cafeQuantity(data.quantity);
  unitPriceCents=cafeMoneyCents(data.unit_price);
  amountCents=quantity*unitPriceCents;
 }else if(category.kind==='rental'){
  quantity=cafeQuantity(data.quantity);
  unitPriceCents=rentalPriceCents();
  amountCents=quantity*unitPriceCents;
 }else amountCents=cafeMoneyCents(data.amount);
 if(!Number.isSafeInteger(amountCents)||amountCents>100000000000)throw Error('Total is above the maximum allowed.');
 return {
  category:categoryId,name,
  amount_cents:amountCents,quantity,unit_price_cents:unitPriceCents,
  checkmarks:category.kind==='court'?checks:[false,false,false,false],
  ...(categoryId==='pickleball_courts'?{pickleball_player_count:pickleballPlayers}:{}),
  ...(category.kind==='court'?{court_notes:cafeCourtNotes(data.court_notes),...(parseCourtBooking(categoryId,data)||{})}:{})
 };
}
// Read-only receipts from the existing Private Sessions history.
 // Session charges are not receipts; only the money paid at a session and new deposits count.
export function cafePrivatePayments(entries,clients,day){
 const clientsById=new Map(clients.map(client=>[client.id,client]));
 return entries.filter(e=>!e.voided_at&&(!day||e.entry_date===day)).flatMap(e=>{
  const cents=e.entry_type==='session'?Number(e.paid_cents||0):
   e.entry_type==='deposit'?Number(e.deposit_cents||0):
   e.entry_type==='balance_close'?-Number(e.session_fee_cents||0):0;
  if(!Number.isSafeInteger(cents)||cents===0)return [];
  const client=clientsById.get(e.client_id);
  return [{
   id:e.id,clientName:client?.name||'Unknown client',
   clientArabicName:String(client?.arabic_name||'').trim(),
    payment_channel:e.payment_channel==='whish'?'whish':'cash',
   clientCode:String(client?.client_code||'').trim()||null,
   type:e.entry_type==='session'?'Session payment':
    e.entry_type==='deposit'?'Deposit / top-up':'Balance closed',
   amount_cents:cents,created_at:e.created_at||''
  }];
 }).sort((a,b)=>a.created_at.localeCompare(b.created_at)||String(a.id).localeCompare(String(b.id)));
}
// All private sessions (including unpaid sessions), for the Arabic coaching-hours grid.
export function cafePrivateSessions(entries,clients,day){
 const people=new Map(clients.map(client=>[client.id,client]));
 const createdOn=client=>{
  const created=new Date(String(client?.created_at||''));
  return Number.isFinite(created.getTime())?todayBeirut(created):'';
 };
 return entries.filter(e=>!e.voided_at&&e.entry_type==='session'&&(!day||e.entry_date===day))
  .map(e=>{
   const person=people.get(e.client_id);
   return {
    id:e.id,clientName:person?.name||'Unknown client',
    clientArabicName:String(person?.arabic_name||'').trim(),
    clientCode:String(person?.client_code||'').trim()||null,
    isNewClient:Boolean(day&&createdOn(person)===day),
    sessionFeeCents:Number(e.session_fee_cents||0),
    paidAtSessionCents:Number(e.paid_cents||0),
    entry_date:e.entry_date,created_at:e.created_at||''
   };
  }).sort((a,b)=>a.created_at.localeCompare(b.created_at)||String(a.id).localeCompare(String(b.id)));
}
export function cafePrivatePaymentsTotal(payments){
 return payments.filter(p=>p.payment_channel!=='whish').reduce((total,p)=>total+Number(p.amount_cents||0),0);
}
export function cafeTotals(entries,privatePayments=[],courtMovements=[]){
 const active=entries.filter(e=>!e.voided_at);
 const totalFor=direction=>active.filter(e=>categoryMap.get(recordedCategory(e.category))?.direction===direction)
   .reduce((sum,e)=>sum+Number(e.amount_cents||0),0);
 const cashPrivate=privatePayments.filter(p=>p.payment_channel!=='whish');
 const privateReceipts=cashPrivate.reduce((sum,p)=>sum+Math.max(0,Number(p.amount_cents||0)),0);
 const balanceClosings=cashPrivate.reduce((sum,p)=>sum+Math.max(0,-Number(p.amount_cents||0)),0);
 const income=totalFor('income')+privateReceipts+courtCashAdjustment(courtMovements),expenses=totalFor('expense')+balanceClosings;
 return {income,expenses,net:income-expenses,count:active.length};
}
export function cafeReconciliation(entries,closingCashCents=null,privatePayments=[],courtMovements=[],whishToCash=0){
 const totals=cafeTotals(entries,privatePayments,courtMovements);
 if(closingCashCents===null || closingCashCents===undefined)return {
  ...totals,closingCash:null,totalGenerated:null,goodsSold:null
 };
 if(!Number.isSafeInteger(closingCashCents)||closingCashCents<0)throw Error('Invalid closing cash amount.');
 const totalGenerated=totals.expenses+closingCashCents;
 return {...totals,closingCash:closingCashCents,totalGenerated,goodsSold:totalGenerated-totals.income-whishToCash};
}
// Whish is a separate electronic wallet: its activity must never enter cash-desk
// income, payments or closing cash. Money moved from Whish into the cash box is
// in the count, so it is only subtracted from Goods Sold (whishToCash above).
export function whishSummary(transactions,openingBalanceCents=60,throughDate=null){
 if(!Number.isSafeInteger(openingBalanceCents)||openingBalanceCents<0)throw Error('Invalid Whish opening balance.');
 const valid=transactions.filter(row=>!row.voided_at&&!row.source_cafeteria_debt_entry_id&&
  (row.entry_type==='deposit'||row.entry_type==='withdrawal')&&
  (throughDate===null||row.entry_date<=throughDate));
 const deposits=valid.filter(row=>row.entry_type==='deposit')
   .reduce((sum,row)=>sum+Number(row.amount_cents||0),0);
 const withdrawals=valid.filter(row=>row.entry_type==='withdrawal')
   .reduce((sum,row)=>sum+Number(row.amount_cents||0),0);
 if(!Number.isSafeInteger(deposits)||!Number.isSafeInteger(withdrawals))throw Error('Whish totals exceed safe range.');
 return {opening:openingBalanceCents,deposits,withdrawals,balance:openingBalanceCents+deposits-withdrawals,count:valid.length};
}
export const WHISH_DESCRIPTION_PRESETS=Object.freeze({
 deposit:Object.freeze(['Goods Sold','Padel Courts','Basketball Courts','Pickleball Courts']),
 withdrawal:Object.freeze(['Transfer from Whish to Miscellaneous Cash Box'])
});
// Group by the exact, saved description only within a selected date and transaction type.
// The original ledger rows remain distinct for audit and individual corrections.
export function groupWhishTransactions(entries,day,type){
 if(type!=='deposit'&&type!=='withdrawal')throw Error('Invalid Whish transaction type.');
 const groups=new Map();
 for(const entry of entries){
  if(entry.voided_at||entry.source_cafeteria_debt_entry_id||entry.entry_date!==day||entry.entry_type!==type)continue;
  const name=String(entry.name??'');
  const amount=Number(entry.amount_cents);
  if(!Number.isSafeInteger(amount)||amount<1)throw Error('Invalid Whish transaction amount.');
  if(!groups.has(name))groups.set(name,{name,amount_cents:0,count:0,entries:[]});
  const group=groups.get(name);
  if(!Number.isSafeInteger(group.amount_cents+amount))throw Error('Whish group amount is too large.');
  group.amount_cents+=amount;
  group.count++;
  group.entries.push(entry);
 }
 return [...groups.values()];
}
export function whishFormEntry(type,data){
 if(type!=='deposit'&&type!=='withdrawal')throw Error('Invalid Whish transaction type.');
 const name=String(data.name||'').trim();
 if(name.length<1||name.length>120)throw Error('Enter a Whish name (1 to 120 characters).');
 return {entry_type:type,name,amount_cents:cafeMoneyCents(data.amount)};
}
// Validates the database-computed Whish balances (rpc whish_wallet_balances)
// rather than displaying a fabricated balance.
export function cafeWhishBalances(result){
 const value=Array.isArray(result)?result[0]:result;
 const opening=Number(value?.opening_cents),current=Number(value?.current_cents),throughDay=Number(value?.through_day_cents);
 if(!Number.isSafeInteger(opening)||opening<0)throw Error('Invalid Whish opening balance.');
 if(!Number.isSafeInteger(current)||!Number.isSafeInteger(throughDay))throw Error('Whish balance unavailable.');
 return {opening,current,throughDay};
}
// Difference between the balance shown in the real Whish app and the app ledger.
export function cafeWhishBalanceCheck(actualInput,ledgerCents){
 const raw=String(actualInput??'').trim();
 if(!raw)return null;
 const actual=cafeNonnegativeCents(raw);
 return {actual,difference:actual-ledgerCents};
}
// Admin "Days needing attention" list: keep it current after a status change on
// the open day without asking the database again.
export function cafeAttentionAfterStatus(rows,day,action,todayDate){
 const list=(rows||[]).filter(row=>row.day_date!==day);
 if(action==='approve'||day>=todayDate)return list;
 const previous=(rows||[]).find(row=>row.day_date===day);
 const next={...(previous||{day_date:day,closing_cash_cents:null,closed_at:null}),status:action==='reopen'?'reopened':'submitted'};
 return [...list,next].sort((a,b)=>a.day_date<b.day_date?1:a.day_date>b.day_date?-1:0);
}
// Days "Approve all" may approve: only submitted days (the database refuses the rest), oldest first.
export function cafeAttentionApprovable(rows){
 return (rows||[]).filter(row=>row.status==='submitted').map(row=>row.day_date).sort();
}
export const CAFE_ATTENTION_LABELS=Object.freeze({submitted:'Waiting for approval',reopened:'Reopened',not_closed:'Not closed'});
// A non-court sale paid by Whish goes to the Whish wallet, never to the cash
// ledger, so it cannot shrink Goods Sold at the cash count. The Whish name is the
// category label (or the typed source for "Other Income") so Reports and the
// Arabic PDF classify it like the cash entry would be.
export function cafeIncomeWhishEntry(categoryId,data){
 const category=categoryMap.get(categoryId);
 if(!cafeAcceptsWhish(category))throw Error('Only sales and other income can be paid by Whish here.');
 const entry=cafeEntryFromForm(categoryId,data);
 return {entry_type:'deposit',name:category.kind==='named'?entry.name:category.label,amount_cents:entry.amount_cents};
}
// Club A income (PT Gym, Gymnastics, Classes) stays cash-only here, as Jad asked.
const CAFE_CASH_ONLY_INCOME=new Set(['pt_gym','gymnastics','classes']);
export const cafeAcceptsWhish=category=>Boolean(category&&category.direction==='income'&&category.kind!=='court'&&!CAFE_CASH_ONLY_INCOME.has(category.id));
// Whish deposits recorded for one income category on one day (matched by name).
export function cafeCategoryWhishTotal(transactions,category,day){
 if(!cafeAcceptsWhish(category)||category.kind==='named')return 0;
 const label=category.label.toLocaleLowerCase('en');
 return transactions.filter(row=>!row.voided_at&&!row.source_cafeteria_debt_entry_id&&row.entry_type==='deposit'&&row.entry_date===day&&
  String(row.name||'').trim().toLocaleLowerCase('en')===label).reduce((sum,row)=>sum+Number(row.amount_cents||0),0);
}
// Reservations share the normal court list without duplicate cashbook receipts.
export function cafeCourtListEntries(financeRows=[],reservations=[],categoryId,sport,reservationSplits=[]){
 const recorded=financeRows.filter(row=>row&&!row.voided_at&&recordedCategory(row.category)===categoryId);
 const splitByBooking=new Map(reservationSplits.filter(s=>!s.voided_at&&s.source_kind==='reservation')
  .map(s=>[s.source_id,s]));
 const planned=reservations.filter(row=>row&&row.status!=='cancelled'&&(row.sport||'padel')===sport)
  .map(row=>{const split=splitByBooking.get(row.id)||null;return {...row,__plannedReservation:true,
   __reservationSplit:split,category:categoryId,amount_cents:Number(split?.amount_cents||0),
   name:row.customer_name||(row.private_client_id?'Private client training':row.booking_type==='block'?'Court blocked':'Reservation')};});
 return sortCourtBookingsByTime([...recorded,...planned]);
}
// Booking-date card totals reflect both entry methods. These are *booking
// values*, not cash receipts: reservation Cash/Whish was already accounted
// on its actual payment date by court_payment_cash_movements.
export function cafeCourtBookingTotal(financeRows=[],reservations=[],categoryId,sport,reservationSplits=[]){
 return cafeCourtListEntries(financeRows,reservations,categoryId,sport,reservationSplits)
  .reduce((total,entry)=>{
   if(entry.__plannedReservation&&(
    entry.booking_type==='block'||entry.private_client_id||!entry.__reservationSplit
   ))return total;
   return total+Number(entry.amount_cents||0);
  },0);
}
export const MATCHPOINT_MANUAL_SYNC_LIMIT=10;
// Manual "Sync now" uses left today. The count resets at Beirut midnight; the
// database enforces the real limit, this only labels the button.
export function matchpointManualSyncsLeft(status,now=new Date()){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const used=status?.manual_sync_date===day?Number(status.manual_sync_count)||0:0;
 return Math.max(0,MATCHPOINT_MANUAL_SYNC_LIMIT-used);
}
// A tab can temporarily contain an older cached scheduler during deployment.
export function schedulerSearchRows(scheduler){
 const rows=typeof scheduler?.searchSnapshot==='function'?scheduler.searchSnapshot():[];
 return Array.isArray(rows)?rows:[];
}
export function createCafeteriaFinances({api,heading,icon,amount,today,addDays,rerender,toast,isAdmin,pos=null,sellAllowed=()=>false,reminderAllowed=isAdmin,canVoid=()=>isAdmin(),exportArabicPdf,prepareArabicPdf,makeArabicShareFile,canShareArabicPdf,shareArabicPdf,downloadArabicPdf,openPdfWhatsAppWeb=openWhatsAppWeb,desktopWhatsApp=prefersWhatsAppWeb,renderShiftHandover=()=>'',onShiftDateChanged=()=>{},isFinancePage=()=>true,debtReminderFor=()=>null,debtReminderUnavailable=()=>false,canSettleDebt=()=>false,privateBalanceFor=()=>null,privateBalanceAllowed=()=>false,privateSettlementAllowed=()=>false,privateBalanceUnavailable=()=>false,reminderContacts=()=>({}),loadReminderTemplates=null,loadReminderStatus=null,reminderNameMemory=null,openBookingInCourts=async()=>{throw Error('Use the Courts page to review reservations on other dates.');},canSyncMatchpoint=()=>false,reservationBenefits}){
 let date=today(),rows=[],plannedReservations=[],reservationSplits=[],reservationListError='',privatePayments=[],privateSessions=[],closingCash=null,whishRows=[],whishOpening=60,whishBalance=null,attentionRows=null,attentionLoading=false,attentionError='',attentionBulk=null,whishActualInput='',courtSplits=[],courtMovements=[],splitEditId=null,splitEditSnapshot=null,
 matchpointPrimaryActive=false,matchpointSyncStatus=null,matchpointIssues=[],matchpointIssuesError='',matchpointSyncing=false,
 dayClosing=null,editCourtId=null,editCourtNoteId=null,quickOpen=false,quickCategory='padel_courts',courtView='timetable',loaded=false,loading=false,writing=false,error='',requestNumber=0,lastSuccessfulLoadAt=null;
 // Staff who can record sales start on the Sell tab (barcode checkout); others on the daily summary.
 const defaultLedgerView=()=>pos&&sellAllowed()?'sell':'summary';
 let pendingPrivateSessions=null,privateConfirmationError='',ledgerView='summary',ledgerViewChosen=false;
 const financialAttempts=createFinancialAttemptRegistry();
 let pdfMenuOpen=false,pdfPreparing=false,pdfSharing=false,pdfPrepared=null,pdfShareNotice='',pdfShareEpoch=0;
 function clearPdfShare(){pdfShareEpoch++;pdfMenuOpen=false;pdfPreparing=false;pdfSharing=false;pdfPrepared=null;pdfShareNotice='';}
 const pdfReady=()=>loaded&&!!whishBalance&&!loading&&!writing&&!privateConfirmationBlocked()&&!!api.getSession()?.access_token;
 const validPrepared=()=>pdfReady()&&isFinancePage()&&pdfPrepared&&pdfPrepared.date===date&&pdfPrepared.seq===requestNumber;
 function pdfShareControls(){
  if(!pdfMenuOpen)return '';
  if(pdfPreparing)return '<div class="cafe-pdf-share-panel" role="status">Preparing the verified PDF…</div>';
  if(!validPrepared())return '<div class="cafe-pdf-share-panel"><p>Prepare the selected day’s Arabic PDF for WhatsApp. Choose only authorized recipients.</p><button type="button" class="btn btn-light btn-xs" data-action="cafe-prepare-pdf-share" '+(!pdfReady()||pdfSharing?'disabled':'')+'>Share PDF via WhatsApp</button><button type="button" class="btn btn-light btn-xs" data-action="cafe-pdf-share-close">Close</button></div>';
  const native=!desktopWhatsApp()&&typeof canShareArabicPdf==='function'&&canShareArabicPdf(pdfPrepared.file);
  return '<div class="cafe-pdf-share-panel"><strong>Arabic daily sheet · '+escapeHtml(date)+'</strong><p>'+(native?'Choose WhatsApp in the share menu, select the two authorized recipients, then press Send.':'Open WhatsApp Web and download the PDF. Attach it to each of the two authorized chats using WhatsApp’s document attachment button.')+'</p>'+
   (pdfShareNotice?'<p role="status">'+escapeHtml(pdfShareNotice)+'</p>':'')+
   '<div class="cafe-pdf-share-actions"><button type="button" class="btn btn-primary btn-xs" data-action="cafe-share-pdf-web" '+(pdfSharing?'disabled':'')+'>Download &amp; open WhatsApp Web</button>'+(native?'<button type="button" class="btn btn-primary btn-xs" data-action="cafe-share-pdf-native" '+(pdfSharing?'disabled':'')+'>Share PDF via WhatsApp</button>':'')+
   '<button type="button" class="btn btn-light btn-xs" data-action="cafe-share-pdf-download" '+(pdfSharing?'disabled':'')+'>Download PDF</button><button type="button" class="btn btn-light btn-xs" data-action="cafe-pdf-share-close" '+(pdfSharing?'disabled':'')+'>Close</button></div></div>';
 }

 const canEdit=()=>!dayClosing||!['closed','approved'].includes(dayClosing.status);
 const overnightCourtWindow=()=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',hourCycle:'h23'}).format(new Date()))<2;
 const isCourtPaymentDay=day=>day===today()||(overnightCourtWindow()&&day===addDays(today(),-1));
 const canEditCourtPayment=()=>canEdit()&&isCourtPaymentDay(date);
 const splitOnEditableDay=split=>!split||split.payment_date===today()||(date===split.payment_date&&isCourtPaymentDay(date));
 const privateConfirmationBlocked=()=>pendingPrivateSessions===null||pendingPrivateSessions.length>0;
 async function readPendingPrivateSessions(day){
  const result=await api.rpc('cafeteria_pending_private_sessions',{p_day_date:day});
  if(!Array.isArray(result))throw Error('Private session confirmation check returned invalid data.');
  return result;
 }
 async function verifyPrivateConfirmations(day){
  try{
   const pending=await readPendingPrivateSessions(day);
   if(date!==day)throw Error('Ledger date changed. Try again.');
   pendingPrivateSessions=pending;privateConfirmationError='';rerender();
   if(pending.length)throw Error('Unconfirmed private training: '+pending.map(r=>r.client+' ('+r.date+' '+String(r.start).slice(0,5)+')').join(', ')+'. Resolve in Private Sessions first.');
  }catch(e){
   if(date===day&&pendingPrivateSessions?.length===0){pendingPrivateSessions=null;privateConfirmationError=String(e.message||e);rerender();}
   throw e;
  }
 }
 const scheduler=createCourtScheduler({api,today,addDays,rerender,toast,isAdmin,reminderAllowed,lockedDate:()=>isFinancePage()?date:null,debtReminderFor,debtReminderUnavailable,canSettleDebt,privateBalanceFor,privateBalanceAllowed,privateSettlementAllowed,privateBalanceUnavailable,reminderContacts,loadReminderTemplates,loadReminderStatus,reminderNameMemory,reservationBenefits,
  onLedgerChanged:async()=>{await load(true,true);rerender();},
  onReservationChanged:async()=>{
   await load(true,true);
   const ready=blockingSyncIssues().filter(issue=>issue.remote_snapshot);
   if(ready.length){
    try{
     const result=await api.rpc('matchpoint_resolve_skipped',{p_issues:ready,p_choice:'retry_free'});
     if(Number(result?.resolved)>0){
      await load(true,true);await scheduler.load(true);
      toast(result.resolved+' saved MatchPoint booking(s) imported immediately.');
     }
    }catch(e){toast('Reservation saved; automatic MatchPoint import could not be checked. '+String(e.message||e),true);}
   }
   rerender();
  },
  onLedgerPaymentEdit:async id=>{
   if(date!==scheduler.getDate()){setDate(scheduler.getDate());await load();}
   if(!canEditCourtPayment())throw Error('Payment splits can only be edited on an open current financial day (until 2 AM).');
   const entry=rows.find(e=>e.id===id&&isCourtCategory(e.category)&&!e.voided_at);
   if(!entry)throw Error('Booking not found in this financial day.');
   openPaymentSplit(entry,false);ledgerView='reservations';courtView='timetable';rerender();
  }});
 const pdfSource=()=>{
  const closingByEntry=new Map(privatePayments.filter(p=>Number(p.amount_cents)<0).map(p=>[p.id,p]));
  return {
   date,rows:rows.map(x=>({...x})),privatePayments:privatePayments.map(x=>({...x,entry_date:date})),
   privateSessions:privateSessions.map(x=>({...x})),closingCash,
    courtMovements:courtMovements.map(x=>({...x})),
   whishRows:whishRows.map(x=>{
    const closing=closingByEntry.get(x.source_private_entry_id);
    return closing?{...x,name:'تسكير حساب '+arabicClientName(closing.clientName,closing.clientArabicName)+' ('+(closing.clientCode||'—')+')'}:{...x};
   }),whishOpening,whishBalanceCents:whishBalance?.current
  };
 };
 const openGroups=new Map();
 const expandedCourtNotes=new Set();
 const pendingPlayerUpdates=new Set();
 const pendingPrivatePayments=new Set();
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=cents=>amount(cents);
 const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value&&value<=today();
 const shownCategory=c=>!clubSetup().hidden_categories.includes(c.id);
 // A hidden category still shows on days that used it.
 const categories=direction=>CAFE_CATEGORIES.filter(c=>c.direction===direction&&(shownCategory(c)||rows.some(e=>!e.voided_at&&recordedCategory(e.category)===c.id)));
 const ownNames=category=>category.id==='other_income'?clubSetup().income_names:category.id==='other_expense'?clubSetup().expense_names:[];
 function setDate(value){
  if(!validDate(value))throw Error('Choose a valid date no later than today.');
  if(value===date)return false;
  clearPdfShare();date=value;pendingPrivateSessions=null;privateConfirmationError='';rows=[];plannedReservations=[];reservationSplits=[];reservationListError='';privatePayments=[];privateSessions=[];closingCash=null;whishRows=[];courtSplits=[];courtMovements=[];splitEditId=null;dayClosing=null;editCourtId=null;editCourtNoteId=null;expandedCourtNotes.clear();quickOpen=false;loaded=false;loading=false;error='';requestNumber++;onShiftDateChanged(date);if(isFinancePage())scheduler.setDate(date,{render:false});return true;
 }
 async function load(force=false,silent=false){
  if(!api.getSession()?.access_token)return;
  if(loading)return;
  if(loaded&&!force)return;
  const requestedDate=date,seq=++requestNumber;
  pdfPrepared=null;pdfShareNotice='';
  loading=true;error='';if(!silent)rerender();
  try{
   const [result,day,payments,clients,whishEntries,whishSettings,closings,paymentSplits,paymentMovements,planned,matchpointRows,issueResult,privateConfirmationResult]=await Promise.all([
    api.listAll('cafeteria_finance_entries','entry_date=eq.'+requestedDate+'&order=created_at.asc'),
    api.listAll('cafeteria_finance_days','day_date=eq.'+requestedDate),
    api.listAll('private_ledger_entries','entry_date=eq.'+requestedDate+'&order=created_at.asc'),
    api.listAll('private_clients'),
    // Only the selected day's Whish rows; the balance is summed in the database
    // instead of downloading the whole (ever-growing) wallet history.
    api.listAll('whish_ledger_entries','entry_date=eq.'+requestedDate+'&source_cafeteria_debt_entry_id=is.null&order=created_at.asc'),
    // A missing balance must not hide the cash ledger; only Whish totals and the PDF wait for it.
    api.rpc('whish_wallet_balances',{p_day:requestedDate}).then(cafeWhishBalances).catch(()=>null),
    api.listAll('cafeteria_day_closings','day_date=eq.'+requestedDate),
    api.listAll('court_payment_splits','payment_date=eq.'+requestedDate),
    api.listAll('court_payment_cash_movements','entry_date=eq.'+requestedDate),
    // Reservation visibility is optional: a timetable API outage must never blank financial records.
    Promise.resolve().then(()=>api.listAll('padel_court_reservations','business_date=eq.'+requestedDate+'&order=booking_start_time.asc'))
     .then(records=>({records,error:''}))
     .catch(e=>({records:[],error:String(e.message||'Reservations unavailable')})),
    api.listAll('matchpoint_sync_status').catch(()=>[]),
     api.listAll('padel_court_reservations','external_source=eq.matchpoint&external_alert=not.is.null&order=business_date.asc,booking_start_time.asc')
      .then(records=>({records,error:''})).catch(e=>({records:[],error:String(e.message||'Sync issues unavailable')})),
     readPendingPrivateSessions(requestedDate).then(records=>({records,error:''})).catch(e=>({records:null,error:String(e.message||e)}))
   ]);
   if(seq!==requestNumber||date!==requestedDate||!api.getSession()?.access_token)return;
   // Never reconcile with a partial private-payment feed.
   rows=result;
   pendingPrivateSessions=privateConfirmationResult.records;privateConfirmationError=privateConfirmationResult.error;
   plannedReservations=planned.records;
   reservationListError=planned.error;
   matchpointSyncStatus=matchpointRows?.[0]||null;
    matchpointIssues=issueResult.records.filter(row=>row.external_source==='matchpoint'&&row.external_alert);
    matchpointIssuesError=issueResult.error;
   matchpointPrimaryActive=Boolean(matchpointSyncStatus?.last_bookings_at);
   // Payment collection date is not necessarily the court booking date.
   const ids=planned.records.filter(row=>row.status!=='cancelled'&&row.booking_type!=='block'&&!row.private_client_id).map(row=>row.id);
   reservationSplits=ids.length?await api.listAll('court_payment_splits','source_kind=eq.reservation&source_id=in.('+ids.join(',')+')'):[];
   if(seq!==requestNumber||date!==requestedDate||!api.getSession()?.access_token)return;
    privatePayments=cafePrivatePayments(payments,clients,requestedDate);
   privateSessions=cafePrivateSessions(payments,clients,requestedDate);
   closingCash=day.length?Number(day[0].closing_cash_cents):null;
   whishRows=whishEntries.filter(item=>!item.source_cafeteria_debt_entry_id&&(item.entry_type==='deposit'||item.entry_type==='withdrawal'));
   whishBalance=whishSettings;
   whishOpening=whishBalance?whishBalance.opening:60;
   dayClosing=closings[0]||null;
    courtSplits=paymentSplits.filter(split=>!split.voided_at);
   // A payment/refund movement belongs to its source booking's *sport*,
   // even if the money was received on a different booking date or was voided.
   // Categorization is used by the Arabic PDF and must not default to Padel.
   const splitById=new Map(paymentSplits.map(split=>[split.id,split]));
   const absentSplitIds=[...new Set(paymentMovements.map(m=>m.split_id).filter(id=>id&&!splitById.has(id)))];
   const historicalSplits=absentSplitIds.length?
    await api.listAll('court_payment_splits','id=in.('+absentSplitIds.join(',')+')'):[];
   const allMovementSplits=[...paymentSplits,...historicalSplits];
   const reservationIds=[...new Set(allMovementSplits.filter(s=>s.source_kind==='reservation').map(s=>s.source_id))];
   const knownReservations=new Set(planned.records.map(row=>row.id));
   const absentReservations=reservationIds.filter(id=>!knownReservations.has(id));
   const otherReservations=absentReservations.length?
    await api.listAll('padel_court_reservations','id=in.('+absentReservations.join(',')+')'):[];
   const ledgerIds=[...new Set(allMovementSplits.filter(s=>s.source_kind==='ledger').map(s=>s.source_id))];
   const knownLedgerIds=new Set(rows.map(row=>row.id));
   const absentLedgerIds=ledgerIds.filter(id=>!knownLedgerIds.has(id));
   const otherLedgerRows=absentLedgerIds.length?
    await api.listAll('cafeteria_finance_entries','id=in.('+absentLedgerIds.join(',')+')'):[];
   if(seq!==requestNumber||date!==requestedDate||!api.getSession()?.access_token)return;
   courtMovements=categorizeCourtCashMovements(paymentMovements,allMovementSplits,
    [...rows,...otherLedgerRows],[...planned.records,...otherReservations]);
   if(!canEdit()||!rows.some(e=>e.id===editCourtId&&!e.voided_at&&categoryMap.get(e.category)?.kind==='court'))editCourtId=null;
   if(!canEdit()||!rows.some(e=>e.id===editCourtNoteId&&!e.voided_at&&categoryMap.get(e.category)?.kind==='court'))editCourtNoteId=null;
   if(!canEditCourtPayment())splitEditId=null;
   loaded=true;lastSuccessfulLoadAt=new Date();
  }catch(e){
   if(seq===requestNumber&&date===requestedDate){
    loaded=false;error='Could not load Cafeteria Finances, Private Sessions, or Whish: '+(e.message||'Unknown error')+'. Try refreshing, or contact an administrator if the problem continues.';
   }
  }finally{if(seq===requestNumber){loading=false;if(!silent)rerender();
    if(isFinancePage()&&ledgerView==='reservations'&&courtView==='timetable'&&!scheduler.isEditorOpen())void scheduler.load(true);}}
 }
 const marks=(values,entryId='',count=4)=>'<div class="cafe-marks" role="group" aria-label="Players paid">'+
  Array.from({length:count},(_,i)=>'<label title="Player '+(i+1)+' paid"><input type="checkbox" '+(values?.[i]?'checked ':'')+
   (entryId?'data-cafe-marker="'+escapeHtml(entryId)+'" data-marker-index="'+i+'"':'name="check'+i+'"')+
   ' aria-label="Player '+(i+1)+' paid"><span>P'+(i+1)+'</span></label>').join('')+'</div>';
 // Court bookings have one creation workflow: the timetable reservation editor.
 // The finance category cards and Quick Transaction reuse it rather than creating
 // finance-only court ledger entries with mismatched booking types.
 async function loadAttention(){
  if(!isAdmin()||attentionLoading||!api.getSession()?.access_token)return;
  const owner=api.getSession()?.user?.id;
  attentionLoading=true;attentionError='';
  try{
   const result=await api.rpc('cafeteria_days_needing_attention',{});
   if(api.getSession()?.user?.id!==owner)return;
   attentionRows=Array.isArray(result)?result:[];
  }catch(e){attentionError=String(e?.message||'Could not load the list.');attentionRows=attentionRows||[];}
  finally{attentionLoading=false;rerender();}
 }
 function attentionPanel(){
  if(!isAdmin())return '';
  if(attentionRows===null){if(!attentionLoading)void loadAttention();return '<section class="panel cafe-attention"><p class="cafe-attention-empty">Checking past days…</p></section>';}
  const rowsHtml=attentionRows.map(row=>{
   const status=CAFE_ATTENTION_LABELS[row.status]||row.status;
   return '<li class="cafe-attention-row'+(row.day_date===date?' is-current':'')+'"><span class="cafe-attention-day">'+escapeHtml(row.day_date)+'</span>'+
    '<span class="cafe-attention-status is-'+escapeHtml(row.status)+'">'+escapeHtml(status)+'</span>'+
    '<span class="cafe-attention-cash">'+(row.closing_cash_cents===null||row.closing_cash_cents===undefined?'No cash count':'Cash '+money(Number(row.closing_cash_cents)))+'</span>'+
    '<button type="button" class="btn btn-light btn-xs" data-action="cafe-attention-open" data-day="'+escapeHtml(row.day_date)+'"'+(row.day_date===date?' disabled':'')+'>'+(row.day_date===date?'Open now':'Open')+'</button></li>';
  }).join('');
  const count=attentionRows.length,approvable=cafeAttentionApprovable(attentionRows).length;
  const bulk=attentionBulk?'<p class="cafe-attention-progress" role="status">Approving '+attentionBulk.done+' of '+attentionBulk.total+'…</p>':
   approvable?'<div class="cafe-attention-actions"><button type="button" class="btn btn-primary btn-xs" data-action="cafe-attention-approve-all"'+(writing?' disabled':'')+'>'+icon('check')+' Approve all ('+approvable+')</button>'+
    '<small>Approves every day waiting for approval. Days with unconfirmed private training are skipped.</small></div>':'';
  return '<details class="panel cafe-attention"'+(count&&openGroups.get('attention')!==false?' open':'')+' data-cafe-fold="attention"><summary><strong>Days needing attention ('+count+')</strong>'+
   '<small>'+(count?'Past days not approved yet. Open a day to check it, then approve it.':'All past days are approved.')+'</small></summary>'+
   (attentionError?'<p class="notice warn">'+escapeHtml(attentionError)+'</p>':'')+bulk+
   (count?'<ul class="cafe-attention-list">'+rowsHtml+'</ul>':'')+'</details>';
 }
 function formFor(category,preset=null){
  const kind=category.kind;
  if(kind==='court'){
   const sport={padel_courts:'padel',pickleball_courts:'pickleball',basketball_courts:'basketball'}[category.id];
   const label={padel:'Padel',pickleball:'Pickleball',basketball:'Basketball'}[sport];
   if(!sport)throw Error('Unknown court category.');
   return '<div class="cafe-court-special-actions cafe-court-create-action">'+
    '<button type="button" class="btn btn-primary btn-xs" data-action="cafe-court-new-reservation" data-sport="'+sport+'">'+
    icon('plus')+' New '+label+' Court Reservation</button>'+
    '<small>Opens the same reservation editor as the timetable for booking type, court, time and payment details.</small>'+
    (matchpointPrimaryActive?'<small>MatchPoint bookings import automatically. Choose Local Reservation to record a manual booking (including outside operating hours). Local bookings and edits are not sent to MatchPoint.</small>':'')+
    '</div>';
  }
  let fields='';
  if(kind==='named'){
   // The cards ask for the club's own category here; the quick form has already asked.
   const own=preset===null?ownNames(category):[],optional=own.length||preset;
   fields+=(own.length?'<label class="cafe-input-label">Category<select name="preset"><option value="">'+escapeHtml(category.label)+'</option>'+own.map(n=>'<option>'+escapeHtml(n)+'</option>').join('')+'</select></label>':
     preset?'<input type="hidden" name="preset" value="'+escapeHtml(preset)+'">':'')+
    '<label class="cafe-input-label">Source / description'+(optional?' (optional with a category)':'')+
    '<input '+(optional?'':'required ')+'name="name" type="text" maxlength="'+(optional?55:120)+'" placeholder="What was it for?"></label>';
  }else if(kind==='amount'){
   fields+='<label class="cafe-input-label">Details (optional)<input name="name" type="text" maxlength="120" placeholder="Reference / note"></label>';
  }
  if(kind==='goods'||kind==='rental'){
   fields+='<label class="cafe-input-label">Quantity<input required name="quantity" type="number" min="1" max="9999" step="1" value="1"></label>';
   fields+=kind==='goods'?'<label class="cafe-input-label">Price each ($)<input required name="unit_price" type="number" min="0.01" step="0.01" placeholder="2.00"></label>':
    '<div class="cafe-fixed-rate">Fixed price <strong>'+money(rentalPriceCents())+' per racket</strong></div>';
  }else fields+='<label class="cafe-input-label">Amount ($)<input required name="amount" type="number" min="0.01" step="0.01" placeholder="0.00"></label>';
  if(cafeAcceptsWhish(category))fields+='<fieldset class="cafe-paid-by"><legend>Paid by</legend>'+
   '<label><input type="radio" name="paid_by" value="cash" checked> Cash</label>'+
   '<label><input type="radio" name="paid_by" value="whish"> Whish</label></fieldset>';
  return '<form class="cafe-entry-form" data-cafe-save="entry" data-category="'+category.id+'"><div class="cafe-form-fields">'+fields+
   '</div><button class="btn btn-primary btn-xs" type="submit">'+icon('plus')+' Add entry</button></form>';
 }
 function courtSplitFor(entry){return courtSplits.find(s=>s.source_kind==='ledger'&&s.source_id===entry.id)||null;}
 function reservationSplitFor(entry){return reservationSplits.find(s=>s.source_kind==='reservation'&&s.source_id===entry.id&&!s.voided_at)||null;}
 function paymentSplitSnapshot(entry,planned){
  const split=planned?reservationSplitFor(entry):courtSplitFor(entry);
  return JSON.stringify([date,entry.id,planned,split?.revision??null,split?.amount_cents??null,
   split?.cash_cents??null,split?.whish_cents??null,split?.unpaid_cents??null,planned?entry.revision??null:Number(entry.amount_cents)]);
 }
 function openPaymentSplit(entry,planned){
  splitEditId=entry.id;splitEditSnapshot=paymentSplitSnapshot(entry,planned);
 }
 function paymentSplitForm(entry,planned=false){
  const split=planned?reservationSplitFor(entry):courtSplitFor(entry),values=courtSplitFormFields({total:entry.amount_cents,split,legacy:!planned});
  const courtLabel=planned?
   (entry.sport==='basketball'?'Basketball Courts':entry.sport==='pickleball'?'Pickleball Courts':'Padel Courts'):
   (entry.category==='basketball_courts'?'Basketball Courts':entry.category==='pickleball_courts'?'Pickleball Courts':'Padel Courts');
  const fields=values.map(f=>'<label>'+escapeHtml(f.label)+'<input name="'+f.name+
   '" type="number" inputmode="decimal" min="0" max="1000000000" step="0.01" required value="'+f.value+'"></label>').join('');
  return '<form class="cafe-court-payment-form" data-cafe-save="court-payment" data-source-kind="'+(planned?'reservation':'ledger')+'" data-entry-id="'+escapeHtml(entry.id)+'">'+
   debtReminderHTML(debtReminderFor(bookingDebtName(entry)),false,{name:bookingDebtName(entry),canSettle:canSettleDebt(bookingDebtName(entry)),canOpen:true})+
   privateBalanceHTML(privateBalanceFor(bookingDebtName(entry)),{canOpen:privateBalanceAllowed(),canSettle:privateSettlementAllowed()})+
   '<div class="cafe-court-payment-fields">'+fields+'</div>'+
   '<div class="cafe-court-payment-actions" aria-label="Payment allocation shortcuts">'+
   [['cash','All cash'],['whish','All Whish'],['half','50/50'],...(planned&&isAdmin()?[['free','Free ($0)']]:[])].map(([mode,label])=>'<button type="button" class="btn btn-light btn-xs" data-action="cafe-court-payment-preset" data-mode="'+mode+'">'+label+'</button>').join('')+'</div>'+
   '<small data-court-payment-preview aria-live="polite">Cash + Whish must equal the court price.</small>'+
   '<p class="cafe-court-payment-info">Whish goes automatically to Whish → '+courtLabel+'. Do not add it again manually.</p>'+
   '<div class="cafe-court-payment-actions"><button type="submit" class="btn btn-primary btn-xs">Save payment breakdown</button>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="cafe-court-payment-cancel">Cancel</button></div></form>';
 }
 function courtPaymentTables(){
  const legacy=rows.filter(r=>isCourtCategory(r.category)&&!r.voided_at&&!courtSplitFor(r))
   .map(row=>({booking_name:row.name,source_kind:'legacy',amount_cents:Number(row.amount_cents),cash_cents:Number(row.amount_cents),whish_cents:0,unpaid_cents:0}));
  const all=[...courtSplits,...legacy];
  const table=(title,field,description)=>{
   const entries=all.filter(p=>Number(p[field])>0),sum=entries.reduce((n,p)=>n+Number(p[field]),0);
   const items=entries.length?'<div class="cafe-auto-payments-wrap"><table class="cafe-auto-payments"><thead><tr><th>Booking</th><th>Type</th><th>Received</th></tr></thead><tbody>'+
    entries.map(p=>'<tr><td>'+escapeHtml(p.booking_name||'Court booking')+
     (p.source_kind==='legacy'?'<small> · Legacy cash classification</small>':'')+'</td><td>'+escapeHtml(p.source_kind==='reservation'?'Reservation':'Court booking')+'</td><td>'+money(p[field])+'</td></tr>').join('')+
    '</tbody></table></div>':'<p class="cafe-no-entries">No '+title.toLowerCase()+' recorded for this date.</p>';
   return '<article class="panel cafe-court-payment-card"><div class="cafe-category-top"><h3>'+title+'</h3><strong>'+money(sum)+'</strong></div>'+
    '<p>'+description+'</p>'+items+'</article>';
  };
  
  return '<section class="cafe-payment-splits-section" aria-label="Court payments by channel"><div class="cafe-payment-splits-heading"><h3>Court Payments · Cash & Whish</h3>'+
   '<p>Full court price defaults to Cash; edit the Whish share when needed. Cash + Whish always equals the price.</p></div>'+
   '<div class="cafe-payment-split-totals"><span>Cash <b>'+money(all.reduce((s,p)=>s+Number(p.cash_cents||0),0))+'</b></span>'+
   '<span>Whish <b>'+money(all.reduce((s,p)=>s+Number(p.whish_cents||0),0))+'</b></span></div>'+
   '<div class="cafe-category-grid">'+table('Cash Court Payments','cash_cents','Money counted in the cash drawer.')+
   table('Whish Court Payments','whish_cents','Automatically reflected in the matching sport’s Whish court category.')+'</div></section>';
 }
 function existing(category){
  const visible=rows.filter(e=>recordedCategory(e.category)===category.id&&!e.voided_at);
  const sport={padel_courts:'padel',pickleball_courts:'pickleball',basketball_courts:'basketball'}[category.id];
  // Planned reservations are displayed alongside receipts, never included in cashbook totals.
  const items=category.kind==='court'?cafeCourtListEntries(rows,plannedReservations,category.id,sport,reservationSplits):visible;
  if(!items.length)return '<div class="cafe-no-entries">No entries for this day yet.</div>';
  return '<div class="cafe-entry-list">'+items.map(e=>{
   if(e.__plannedReservation){
    const kind=e.private_client_id?'private_training':e.booking_type||'reservation';
    const label=kind==='block'?'Blocked court':kind==='private_training'?'Private training':'Reservation';
    const timing=[e.court_number||'Court',[timeLabel(e.booking_start_time),timeLabel(e.booking_end_time)].filter(Boolean).join(' – ')].filter(Boolean).join(' · ');
    const editAction='data-action="cafe-open-planned" data-id="'+escapeHtml(e.id)+'" data-sport="'+escapeHtml(sport)+'"';
    if(kind!=='reservation')return '<div class="cafe-ledger-entry cafe-planned-entry"><div class="cafe-ledger-row">'+
     '<div class="cafe-entry-description"><strong>'+escapeHtml(e.name)+'</strong>'+
     '<small>'+escapeHtml(timing)+'</small><small>'+escapeHtml(label)+' · '+escapeHtml(e.status==='tentative'?'Tentative':'Confirmed')+'</small></div>'+
     '<div class="cafe-entry-actions"><button type="button" class="btn btn-light btn-xs" '+editAction+'>'+'Edit in timetable'+'</button></div></div></div>';
    const split=e.__reservationSplit,fromMatchPoint=e.external_source==='matchpoint',editablePayment=canEditCourtPayment()&&!e.external_alert&&splitOnEditableDay(split);
    const count=cafePlayerCount(category.id,e.pickleball_player_count);
    return '<div class="cafe-ledger-entry'+(fromMatchPoint?' cafe-matchpoint-entry':'')+(e.matchmaker_id?' cafe-matchmaking-entry':'')+'"><div class="cafe-ledger-row"><div class="cafe-entry-description"><strong>'+
     escapeHtml(e.name)+'</strong><small>'+escapeHtml(timing)+'</small>'+
     (e.matchmaker_id?'<small class="cafe-matchmaking-note">Matchmaking Match</small>':'')+
     (isUnlinkedMatchpointPrivate(e)?'<small class="cafe-matchpoint-private-note">Private session · '+escapeHtml(matchpointCoachLabel(e))+'</small>':'')+
      (e.status==='tentative'?'<small>Reservation · Tentative</small>':'')+
     (fromMatchPoint?'<small>'+(e.external_local_override?'MatchPoint · locally edited':'Synced from MatchPoint')+'</small>':'<small>Local Reservation</small>')+
     (e.external_alert?'<small class="cafe-scheduler-warning">'+escapeHtml(e.external_alert)+'</small>':'')+
     (!split?'<small>Amount not recorded · no court financial entry yet</small>':'')+
      (Number(e.racket_rental_quantity||0)>0?'<small>'+escapeHtml(e.racket_rental_quantity+' racket(s) · '+money(Number(e.racket_rental_quantity)*reservationRentalPriceCents(e)))+'</small>':'')+
      (Number(e.ball_can_quantity||0)>0?'<small>'+escapeHtml(e.ball_can_quantity+' ball can(s) · '+money(Number(e.ball_can_quantity)*Number(e.ball_can_unit_price_cents||0)))+'</small>':'')+
     '</div><div class="cafe-entry-actions"><b>'+(split?(Number(e.amount_cents)===0?'Free':money(e.amount_cents)):'—')+(Number(e.racket_rental_quantity||0)>0?' + '+money(Number(e.racket_rental_quantity)*reservationRentalPriceCents(e)):'')+(Number(e.ball_can_quantity||0)>0?' + '+money(Number(e.ball_can_quantity)*Number(e.ball_can_unit_price_cents||0)):'')+'</b>'+
     '<button type="button" class="btn btn-light btn-xs" data-action="cafe-court-payment-edit" data-source-kind="reservation" data-id="'+escapeHtml(e.id)+'" '+
       (editablePayment?'':'disabled ')+'title="Record or edit linked Cash / Whish">'+(split?'Payments':'Record Amount')+'</button>'+
     '<button type="button" class="cafe-edit-amount" '+editAction+(canEdit()?'':' disabled')+' title="Edit court, time, type, private training and price">Edit booking</button>'+
     (canVoid()&&canEdit()&&(!split||split.payment_date===today())?
      '<button type="button" class="cafe-remove" data-action="cafe-void-reservation" data-id="'+escapeHtml(e.id)+'" title="Cancel reservation and reverse same-day payments" aria-label="Cancel reservation">'+icon('trash')+'</button>':'')+
     '</div></div>'+
     (splitEditId===e.id&&editablePayment?paymentSplitForm(e,true):'')+
     '<div class="cafe-existing-marks"><span>Players paid</span>'+
      marks(e.checkmarks,e.id,count).replace(/data-cafe-marker=/g,'data-cafe-reservation-marker=')
       .replace(/<input /g,'<input '+(canEdit()?'':'disabled '))+
     '</div>'+
     '<details class="cafe-booking-notes"><summary class="cafe-booking-notes-title"><span>Notes</span>'+
     (e.notes?'<small>Saved</small>':'')+'</summary><div class="cafe-booking-notes-content">'+
     (e.external_source==='matchpoint'&&e.external_phone?'<p class="cafe-booking-note-text">MatchPoint phone: '+escapeHtml(e.external_phone)+'</p>':'')+
     (e.notes?'<p class="cafe-booking-note-text">'+escapeHtml(e.notes)+'</p>':'<small class="cafe-booking-note-empty">No internal notes yet</small>')+
     (canEdit()?'<button type="button" class="cafe-note-edit-button" '+editAction+'>Edit notes</button>':'')+
     '</div></details></div>';
   }
   const detail=category.kind==='goods'?e.quantity+' × '+money(e.unit_price_cents):
    category.kind==='rental'?e.quantity+' racket'+(e.quantity===1?'':'s')+' × '+money(e.unit_price_cents):
    e.name||category.label;
   return '<div class="cafe-ledger-entry" data-search-transaction="'+escapeHtml(e.id)+'"><div class="cafe-ledger-row"><div class="cafe-entry-description"><strong>'+
    escapeHtml(detail)+'</strong>'+
    (category.id==='pickleball_courts'?'<small>'+escapeHtml(cafePlayerCount(category.id,e.pickleball_player_count)+' players · rackets included')+'</small>':'')+
    (category.kind==='court'&&(e.court_number||e.booking_start_time)?
     '<small>'+escapeHtml([category.id==='padel_courts'?(e.court_number||'Unassigned'):null,[timeLabel(e.booking_start_time),timeLabel(e.booking_end_time)+(bookingCrossesMidnight((e.booking_start_time||'').slice(0,5),(e.booking_end_time||'').slice(0,5))?' next day':'')].filter(Boolean).join(' – ')].filter(Boolean).join(' · '))+'</small>':'')+
    ((category.kind==='goods'||category.kind==='rental')&&e.name?'<small>'+escapeHtml(e.name)+'</small>':'')+
    '</div><div class="cafe-entry-actions"><b>'+money(e.amount_cents)+'</b>'+
    (category.kind==='court'?'<button type="button" class="btn btn-light btn-xs" data-action="cafe-court-payment-edit" data-id="'+escapeHtml(e.id)+'" '+(canEditCourtPayment()?'':'disabled ')+'title="Adjust Cash and Whish">Payments</button>':'')+
    (category.kind==='court'?'<button type="button" class="cafe-edit-amount" data-action="cafe-court-amount-edit" data-id="'+escapeHtml(e.id)+'" '+(canEdit()?'':'disabled ')+
      'aria-label="Edit court amount for '+escapeHtml(e.name||category.label)+'" title="'+(canEdit()?'Edit court booking amount':'Day is closed or approved. Ask an administrator to reopen it.')+'">Edit</button>':'')+
    ((e.rental_reservation_id||e.ball_reservation_id)?'<small>Linked reservation · edit booking to change</small>':'')+
     (canVoid()&&canEdit()&&!e.rental_reservation_id&&!e.ball_reservation_id?'<button type="button" class="cafe-remove" data-action="cafe-void" data-id="'+escapeHtml(e.id)+'" title="Void entry" aria-label="Void entry">'+icon('trash')+'</button>':'')+
    '</div></div>'+
    (category.kind==='court'&&splitEditId===e.id?paymentSplitForm(e):'')+
    (category.kind==='court'&&canEdit()&&editCourtId===e.id?
     '<form class="cafe-court-amount-form" data-cafe-save="court-amount" data-court-category="'+category.id+'" data-entry-id="'+escapeHtml(e.id)+'">'+
      (category.id==='padel_courts'?'<label>Court<select name="court_number"><option value="">Unassigned</option>'+[...new Set([...padelCourts(),e.court_number].filter(Boolean))].map(c=>'<option value="'+c+'" '+(e.court_number===c?'selected':'')+'>'+c+'</option>').join('')+'</select></label>':'')+
      '<label>Start time<input name="booking_start_time" type="time" step="900" value="'+escapeHtml((e.booking_start_time||'').slice(0,5))+'"></label>'+
      '<label>Duration<select name="booking_duration_minutes">'+durationOptions(entryDuration(e))+'</select></label>'+
      (category.id==='pickleball_courts'?'<label>Players<select name="pickleball_player_count">'+
       '<option value="2"'+(Number(e.pickleball_player_count)===2?' selected':'')+'>2 players (singles)</option>'+
       '<option value="4"'+(Number(e.pickleball_player_count)!==2?' selected':'')+'>4 players (doubles)</option></select></label>':'')+
      '<small data-court-price-note class="cafe-fixed-rate">Changing time or players suggests a total; the price remains editable.</small>'+
      '<label>Booking amount ($)<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" max="1000000000" required value="'+escapeHtml((Number(e.amount_cents)/100).toFixed(2))+'"></label>'+
      '<button type="submit" class="btn btn-primary btn-xs">Save</button>'+
      '<button type="button" class="btn btn-light btn-xs" data-action="cafe-court-amount-cancel">Cancel</button>'+
     '</form>':'')+
    (category.kind==='court'?'<div class="cafe-existing-marks"><span>Players paid</span>'+marks(e.checkmarks,e.id,cafePlayerCount(category.id,e.pickleball_player_count)).replace(/<input /g,'<input '+(canEdit()?'':'disabled '))+'</div>':'')+
    (category.kind==='court'?'<details class="cafe-booking-notes" data-cafe-note="'+escapeHtml(e.id)+'" '+
     (expandedCourtNotes.has(e.id)||editCourtNoteId===e.id?'open':'')+'>'+
     '<summary class="cafe-booking-notes-title"><span>Notes</span>'+
     (e.court_notes?'<small>Saved</small>':'')+'</summary>'+
     '<div class="cafe-booking-notes-content">'+
     (e.court_notes?'<p class="cafe-booking-note-text">'+escapeHtml(e.court_notes)+'</p>':
      '<small class="cafe-booking-note-empty">No notes yet</small>')+
     (canEdit()?'<button type="button" class="cafe-note-edit-button" data-action="cafe-court-notes-edit" data-id="'+escapeHtml(e.id)+'">'+
      (editCourtNoteId===e.id?'Close editor':e.court_notes?'Edit notes':'Add notes')+'</button>':'')+
     (canEdit()&&editCourtNoteId===e.id?
      '<form class="cafe-court-notes-form" data-cafe-save="court-notes" data-entry-id="'+escapeHtml(e.id)+'">'+
       '<label>Booking notes<textarea name="court_notes" rows="3" maxlength="1000" placeholder="Cafeteria items, drinks, or booking details">'+
       escapeHtml(e.court_notes||'')+'</textarea></label>'+
       '<div class="cafe-court-notes-actions"><button type="submit" class="btn btn-primary btn-xs">Save notes</button>'+
       '<button type="button" class="btn btn-light btn-xs" data-action="cafe-court-notes-cancel">Cancel</button></div></form>':'')+
     '</div></details>':'')+'</div>';
  }).join('')+'</div>';
 }
 function card(category){
  const sport={padel_courts:'padel',pickleball_courts:'pickleball',basketball_courts:'basketball'}[category.id];
  const subTotal=category.kind==='court'?
   cafeCourtBookingTotal(rows,plannedReservations,category.id,sport,reservationSplits):
   rows.filter(e=>!e.voided_at&&recordedCategory(e.category)===category.id)
    .reduce((sum,e)=>sum+Number(e.amount_cents||0),0);
  const whishTotal=cafeCategoryWhishTotal(whishRows,category,date);
  return '<section class="panel cafe-category-card"><div class="cafe-category-top"><h3>'+escapeHtml(category.label)+'</h3><strong>'+money(subTotal)+'</strong></div>'+
   (whishTotal?'<p class="cafe-category-whish">Paid by Whish today: <b>'+money(whishTotal)+'</b> <small>(in the Whish tab, not in cash)</small></p>':'')+
   (canEdit()?formFor(category):'')+existing(category)+'</section>';
 }
 function privatePaymentsCard(){
  const cash=cafePrivatePaymentsTotal(privatePayments);
  const whish=privatePayments.filter(p=>p.payment_channel==='whish').reduce((n,p)=>n+Number(p.amount_cents||0),0);
  const table=privatePayments.length?
   '<div class="cafe-auto-payments-wrap"><table class="cafe-auto-payments"><thead><tr><th>Client name</th><th>Client ID</th><th>Payment type</th><th>Amount paid</th><th>Cash</th></tr></thead><tbody>'+
   privatePayments.map(p=>'<tr><td>'+escapeHtml(p.clientName)+debtReminderHTML(debtReminderFor(p.clientName),true)+'</td><td>'+escapeHtml(p.clientCode||'Not assigned')+'</td><td>'+escapeHtml(p.type)+'</td><td>'+money(p.amount_cents)+'</td>'+
    '<td class="cafe-payment-channel-cell"><label class="cafe-payment-channel-toggle" title="Checked = cash; unchecked = Whish">'+
    '<input type="checkbox" data-cafe-private-cash="'+escapeHtml(p.id)+'" aria-label="Include '+escapeHtml(p.clientName)+' payment in cash" '+
    (p.payment_channel==='whish'?'':'checked ')+(canEdit()&&!pendingPrivatePayments.has(p.id)?'':'disabled ')+
    '/><span>'+(p.payment_channel==='whish'?'Whish':'Cash')+'</span></label></td></tr>').join('')+
   '</tbody></table></div>':
   '<div class="cafe-no-entries">No Private Sessions payments received on this date.</div>';
  return '<section class="panel cafe-category-card cafe-private-payments-card"><div class="cafe-category-top"><h3>Client Private Sessions Payments</h3><strong>'+money(cash)+'</strong></div>'+
   '<div class="cafe-private-payment-totals"><span>Cash: <b>'+money(cash)+'</b></span><span>Whish: <b>'+money(whish)+'</b></span></div>'+
   '<p class="cafe-auto-payment-info">Checked = cash entry. Unchecked = Whish, included in the Whish wallet and Arabic PDF. To make corrections, open Private Sessions. If a Whish payment was also manually entered, correct the duplicate.</p>'+
   table+'<button type="button" class="btn btn-light btn-xs" data-tab="private-clients">Open Private Sessions</button></section>';
 }
 function whishTransactionCard(type){
  const isDeposit=type==='deposit';
  const title=isDeposit?'Whish Deposits':'Whish Withdrawals';
  const presetButtons=WHISH_DESCRIPTION_PRESETS[type].map((name,i)=>
   '<button type="button" class="btn btn-light whish-preset-btn" data-action="cafe-whish-preset" data-whish-type="'+type+
   '" data-preset-index="'+i+'">'+escapeHtml(name)+'</button>').join('');
  const groups=groupWhishTransactions(whishRows,date,type);
  const sum=groups.reduce((n,g)=>n+g.amount_cents,0);
  const correctionButton=e=>e.source_court_split_id?'<small class="whish-correction-hint">Edit court Payments instead</small>':e.source_private_entry_id?'<small class="whish-correction-hint">Change Cash checkbox above</small>':(e.source_cafeteria_debt_entry_id||e.goods_from_debt_entry_id)?'<small class="whish-correction-hint">Correct through Cafeteria Debts</small>':e.source_pos_refund_id?'<small class="whish-correction-hint">Undo the refund in Transactions</small>':e.source_pos_sale_id?'<small class="whish-correction-hint">Void the sale in Transactions</small>':'<button type="button" class="cafe-remove" data-action="cafe-whish-void" data-id="'+escapeHtml(e.id)+
    '" title="Void Whish entry" aria-label="Void Whish entry">'+icon('trash')+'</button>';
  const groupRow=group=>{
   const multiple=group.count>1;
   const details=multiple?
    '<details class="whish-group-details"><summary>'+group.count+' transactions · View details</summary>'+
    '<div class="whish-group-items">'+group.entries.map((entry,i)=>
     '<div class="whish-group-item" data-search-whish="'+escapeHtml(entry.id)+'"><span>Entry '+(i+1)+'</span><strong>'+money(entry.amount_cents)+'</strong>'+
     (canVoid()&&canEdit()?correctionButton(entry):'')+'</div>').join('')+'</div></details>':'';
   return '<tr'+(multiple?'':' data-search-whish="'+escapeHtml(group.entries[0].id)+'"')+'><td><span class="whish-group-label">'+escapeHtml(group.name)+'</span>'+details+'</td>'+
    '<td>'+money(group.amount_cents)+'</td>'+
    (canVoid()&&canEdit()?'<td>'+(multiple?'<small class="whish-correction-hint">See details</small>':correctionButton(group.entries[0]))+'</td>':'')+'</tr>';
  };
  const table=groups.length?
   '<div class="cafe-auto-payments-wrap"><table class="cafe-auto-payments whish-table"><thead><tr><th>Name</th><th>Total</th>'+
    (canVoid()&&canEdit()?'<th class="whish-action-col">Correction</th>':'')+'</tr></thead><tbody>'+
    groups.map(groupRow).join('')+'</tbody></table></div>':
   '<div class="cafe-no-entries">No '+(isDeposit?'deposits':'withdrawals')+' on this date.</div>';
  return '<section class="panel cafe-category-card whish-transaction-card"><div class="cafe-category-top"><h3>'+title+'</h3><strong>'+money(sum)+'</strong></div>'+
   (canEdit()?'<form class="cafe-entry-form" data-cafe-save="whish" data-whish-type="'+type+'">'+
   '<div class="whish-quick-descriptions"><span>Common descriptions</span><div class="whish-quick-options">'+presetButtons+'</div></div>'+
   '<div class="cafe-form-fields">'+
   '<label class="cafe-input-label">Name / description<input name="name" required maxlength="120" placeholder="Who / what for?"></label>'+
   '<label class="cafe-input-label">Amount ($)<input name="amount" required type="number" min="0.01" step="0.01" placeholder="0.00"></label></div>'+
   '<button type="submit" class="btn btn-primary btn-xs">'+icon('plus')+' Add '+(isDeposit?'Deposit':'Withdrawal')+'</button></form>':'')+
   table+'</section>';
 }
 function whishCheckCard(ledgerCents){
  let check=null,invalid=false;
  try{check=cafeWhishBalanceCheck(whishActualInput,ledgerCents);}catch{invalid=true;}
  const result=invalid?'<small class="whish-negative">Enter the amount in dollars, e.g. 125.50</small>':
   !check?'<small>Type the balance shown in the Whish app to compare. Nothing is saved. Cafeteria Debts payments by Whish are not counted here.</small>':
   check.difference===0?'<small class="whish-check-ok">Matches the Whish app.</small>':
   '<small class="whish-negative">'+(check.difference>0?'Whish app has '+money(check.difference)+' more: a deposit may be missing here.':
    'Whish app has '+money(-check.difference)+' less: a withdrawal may be missing here, or a deposit was entered twice.')+'</small>';
  return '<article class="panel whish-check-card"><label for="cafe-whish-actual">Check against the Whish app</label>'+
   '<input id="cafe-whish-actual" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Balance in Whish app ($)" value="'+escapeHtml(whishActualInput)+'">'+result+'</article>';
 }
 function whishSection(){
  if(!whishBalance)return '<section class="whish-section" aria-label="Whish wallet transactions"><p class="notice warn" role="status">The Whish balance could not be loaded. Use Refresh to try again.</p>'+
   '<div class="cafe-category-grid whish-tables">'+whishTransactionCard('deposit')+whishTransactionCard('withdrawal')+'</div></section>';
  const current={balance:whishBalance.current};
  const day={balance:whishBalance.throughDay};
  const selected=whishRows.filter(e=>e.entry_date===date&&!e.voided_at);
  const dayTotals=whishSummary(selected,0);
  return '<section class="whish-section" aria-label="Whish wallet transactions">'+

   '<div class="whish-balance-grid"><article class="panel whish-balance-card"><span>Finance Whish balance</span>'+
    '<strong>'+money(current.balance)+'</strong><small>Excludes Cafeteria Debts payments.</small>'+
    (current.balance<0?'<small class="whish-negative">Negative balance — check your Whish transactions.</small>':'')+
   '</article><article class="panel whish-day-card"><span>Selected-day activity</span>'+
    '<div><strong>+'+money(dayTotals.deposits)+'</strong><strong>−'+money(dayTotals.withdrawals)+'</strong></div>'+
    '<small>Balance through '+escapeHtml(date)+': '+money(day.balance)+'</small></article>'+whishCheckCard(current.balance)+'</div>'+
   '<div class="cafe-category-grid whish-tables">'+whishTransactionCard('deposit')+whishTransactionCard('withdrawal')+'</div>'+
   '</section>';
 }
 // Booking operations are owned by the staff scheduler, not financial calculations.
 const blockingSyncIssues=()=>Array.isArray(matchpointSyncStatus?.last_booking_conflicts)?matchpointSyncStatus.last_booking_conflicts:[];
 const syncIssueCount=()=>matchpointIssues.length+blockingSyncIssues().length;
 function syncIssuesPage(){
  const warnings=matchpointSyncStatus?.last_error;
  const header='<div class="cafe-sync-review-head"><div><h3>MatchPoint Sync Issues</h3><p>Review bookings across all dates. No payment or private session is automatically reversed. Changes here affect Padel On only.</p></div>'+
   '<div class="cafe-sync-issue-actions"><button type="button" class="btn btn-primary btn-xs" data-action="cafe-sync-resolve-all"'+(!syncIssueCount()||matchpointIssuesError||writing?' disabled':'')+'>Resolve All — Use MatchPoint</button>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="cafe-reload">'+icon('refresh')+' Refresh</button></div></div>';
  if(matchpointIssuesError)return '<section class="cafe-sync-review">'+header+'<p class="cafe-scheduler-warning">Could not load sync issues. Refresh to retry.</p></section>';
  const notices=warnings?'<div class="cafe-scheduler-warning"><strong>Latest import warnings</strong><p>'+escapeHtml(warnings)+'</p><small>Warnings are from the last import. Use the individual resolution buttons below to apply saved booking details immediately.</small></div>':'';
  const entries=matchpointIssues.map(row=>{
   const snapshot=row.external_remote_snapshot;
   const localTiming=escapeHtml([row.business_date,row.court_number,[timeLabel(row.booking_start_time),timeLabel(row.booking_end_time)].join(' – ')].join(' · '));
   const remoteTiming=snapshot?escapeHtml([snapshot.business_date,snapshot.court_number,[timeLabel(snapshot.booking_start_time),timeLabel(snapshot.booking_end_time)].join(' – ')].join(' · ')):'Unknown';
   const status=row.external_status==='MISSING'?'Not returned by MatchPoint':row.external_status||'Unknown';
   const type=row.private_client_id?'Private client training':row.booking_type==='block'?'Block court':'Reservation';
   const id=escapeHtml(row.id);
   return '<article class="cafe-sync-issue-card"><div class="cafe-sync-issue-title"><strong>'+escapeHtml(row.customer_name)+'</strong><span>'+escapeHtml(type)+'</span></div>'+
    '<p class="cafe-scheduler-warning">'+escapeHtml(row.external_alert)+'</p>'+
    '<div class="cafe-sync-review-grid"><div><small>Padel On · '+escapeHtml(row.status)+'</small><strong>'+localTiming+'</strong></div>'+
    '<div><small>MatchPoint · '+escapeHtml(status)+'</small><strong>'+remoteTiming+'</strong></div></div>'+
    '<div class="cafe-sync-issue-actions">'+(row.status!=='cancelled'?
     '<button type="button" class="btn btn-primary btn-xs" data-action="cafe-review-sync-booking" data-id="'+id+'">Review booking</button>':'')+
    '<button type="button" class="btn btn-light btn-xs" data-action="cafe-sync-keep-local" data-id="'+id+'">Keep local version</button>'+
    '<button type="button" class="btn btn-light btn-xs" data-action="cafe-sync-use-remote" data-id="'+id+'"'+(writing?' disabled':'')+'>Use MatchPoint</button></div>'+
    '<small>To cancel locally, use Review booking and the normal cancellation controls. Previous-day payments or completed training may require administrator correction first.</small></article>';
  }).join('');
  const blocking=blockingSyncIssues().map((issue,index)=>{
   const timing=(d,c,a,b)=>escapeHtml([d,c,[timeLabel(a),timeLabel(b)].join(' – ')].join(' · '));
   return '<article class="cafe-sync-issue-card"><div class="cafe-sync-issue-title"><strong>New booking overlaps Padel On</strong><span>Import skipped</span></div>'+
    '<p class="cafe-scheduler-warning">Choose which version to keep. Use MatchPoint imports the saved booking immediately and only replaces an eligible blocking reservation. Financial and training records are protected.</p>'+
    '<div class="cafe-sync-review-grid"><div><small>Padel On · blocking reservation</small><strong>'+timing(issue.blocking_date,issue.blocking_court,issue.blocking_start,issue.blocking_end)+'</strong></div>'+
    '<div><small>MatchPoint · booking '+escapeHtml(issue.external_id)+'</small><strong>'+timing(issue.business_date,issue.court_number,issue.booking_start_time,issue.booking_end_time)+'</strong></div></div>'+
    '<div class="cafe-sync-issue-actions"><button type="button" class="btn btn-primary btn-xs" data-action="cafe-review-sync-blocker" data-id="'+escapeHtml(issue.blocking_id)+'">Review blocking booking</button>'+
    '<button type="button" class="btn btn-light btn-xs" data-action="cafe-sync-skipped-local" data-index="'+index+'"'+(writing?' disabled':'')+'>Keep local version</button>'+
    '<button type="button" class="btn btn-light btn-xs" data-action="cafe-sync-skipped-remote" data-index="'+index+'"'+(writing?' disabled':'')+'>Use MatchPoint</button></div></article>';
  }).join('');
  return '<section class="cafe-sync-review">'+header+notices+(entries+blocking||'<div class="cafe-no-entries">'+(warnings?'No individual booking issues. Review the latest import warnings above.':'No booking sync issues requiring review.')+'</div>')+'</section>';
 }
 function timetable(){return scheduler.page();}
 function page(){
  // The first view follows permissions known only after sign-in; a lost permission falls back.
  if(!ledgerViewChosen){if(ledgerView==='summary')ledgerView=defaultLedgerView();ledgerViewChosen=true;}
  if(ledgerView==='sell'&&!(pos&&sellAllowed()))ledgerView='summary';
  const whishToCash=whishMovedToCash(whishRows,date);
  const totals=cafeReconciliation(rows,closingCash,privatePayments,courtMovements,whishToCash);
  const header=heading('Daily receipts & payments','Cafeteria Finances','Record daily court income, sales, activities, and payments.');
  const dateControls='<div class="cafe-datebar"><div><strong>'+icon('calendar')+' Daily ledger</strong><small>Daily records · Beirut time</small></div><div class="cafe-date-actions">'+
   '<button type="button" class="btn btn-light btn-icon" data-action="cafe-prev-date" aria-label="Previous day">'+icon('chevronLeft')+'</button>'+
   '<input id="cafe-finance-date" type="date" aria-label="Ledger date" value="'+escapeHtml(date)+'" max="'+today()+'">'+
   '<button type="button" class="btn btn-light btn-icon" data-action="cafe-next-date" aria-label="Next day" '+(date>=today()?'disabled':'')+'>'+icon('chevronRight')+'</button>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="cafe-today">Today</button>'+
   '<button type="button" class="btn btn-light btn-xs" data-action="cafe-reload">'+icon('refresh')+' Refresh</button>'+
   '<div class="cafe-pdf-split"><button type="button" class="btn btn-primary btn-xs" data-action="cafe-export-arabic-pdf" '+(!loaded||loading||!whishBalance||privateConfirmationBlocked()?'disabled':'')+'>'+icon('download')+' View Arabic Daily Sheet (PDF)</button>'+
   '<button type="button" class="btn btn-primary btn-xs cafe-pdf-menu-toggle" data-action="cafe-pdf-share-menu" aria-label="PDF sharing options" aria-expanded="'+pdfMenuOpen+'" '+(!pdfReady()||pdfPreparing||pdfSharing?'disabled':'')+'>⌄</button></div>'+
   '</div></div>'+pdfShareControls();
  if(!loaded)return header+dateControls+'<div class="notice '+(error?'warn':'')+'">'+escapeHtml(error||'Loading daily financial entries…')+'</div>';
  const whishCurrent=whishBalance?whishBalance.current:null;
  const lastSync=lastSuccessfulLoadAt?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit'}).format(lastSuccessfulLoadAt):null;
  const syncBanner='<div class="ck-finance-sync" role="status"><span class="ck-sync-dot" aria-hidden="true"></span>'+
    (lastSync?'Financial records updated '+lastSync+' Beirut time':'Financial records loaded')+'</div>';
  const summary='<div class="cafe-summary"><article><span>Recorded income (including private payments)</span><strong>'+money(totals.income)+'</strong></article><article><span>Payments made</span><strong>'+money(totals.expenses)+'</strong></article><article><span>Closing cash</span><strong>'+(closingCash===null?'Not entered':money(closingCash))+'</strong></article><article><span>Total generated today</span><strong>'+(totals.totalGenerated===null?'Pending cash count':money(totals.totalGenerated))+'</strong></article><article><span>Finance Whish balance</span><strong>'+(whishCurrent===null?'Unavailable':money(whishCurrent))+'</strong></article></div>';
  const fold=(title,inner,opened=false)=>'<details class="cafe-fold" data-cafe-fold="'+title+'" '+((openGroups.has(title)?openGroups.get(title):opened)?'open':'')+'><summary>'+title+'</summary><div class="cafe-fold-body">'+inner+'</div></details>';
  const ledgerNav=workspaceTabs('cafeteria-finances',ledgerView,{action:'cafe-workspace-view',sell:Boolean(pos&&sellAllowed())});
  const inc=categories('income');
  const courtSwitch='<div class="cafe-view-toggle" role="group" aria-label="Court booking display">'+
  '<button type="button" data-action="cafe-court-view" data-view="timetable" class="'+(courtView==='timetable'?'active':'')+'" aria-pressed="'+(courtView==='timetable')+'">Timetable</button>'+
   '<button type="button" data-action="cafe-court-view" data-view="sync-issues" class="'+(courtView==='sync-issues'?'active':'')+'" aria-pressed="'+(courtView==='sync-issues')+'">Sync Issues'+(syncIssueCount()?' ('+syncIssueCount()+')':'')+'</button></div>';
 const courtCards=(reservationListError?
  '<p class="cafe-scheduler-notice" role="status">Reservations could not be loaded for this day. Court finance entries are still available. Use Refresh to retry.</p>':'')+
  '<div class="cafe-court-grid">'+inc.filter(c=>c.kind==='court').map(card).join('')+'</div>';
 const existingConflicts=courtView==='timetable'?inc.filter(category=>category.kind==='court').flatMap(category=>{
   const categorySport={padel_courts:'padel',pickleball_courts:'pickleball',basketball_courts:'basketball'}[category.id];
   return padelCourtTimeGrid(cafeCourtListEntries(rows,plannedReservations,category.id,categorySport,reservationSplits),categorySport).conflicts;
  }):[];
  const courtConflicts=existingConflicts.length?
   '<div class="ck-conflict-list" role="status"><strong>Existing court double bookings ('+existingConflicts.length+')</strong>'+
   '<p>These older entries overlap. New overlapping bookings are blocked on both pages. Edit the time or court to resolve them.</p>'+
   existingConflicts.map(pair=>'<p>'+escapeHtml(pair.court+' · '+pair.first.name+' ('+pair.first.start+'–'+pair.first.end+') and '+pair.second.name+' ('+pair.second.start+'–'+pair.second.end+')')+'</p>').join('')+'</div>':'';
  const matchpointBanner=matchpointPrimaryActive?'<div class="cafe-scheduler-notice" role="status">Bookings sync from MatchPoint automatically. You can edit imported reservations here like manual ones (court, time, booking type, private training, payments and notes). These local changes do not update MatchPoint. Last sync: '+escapeHtml(matchpointSyncStatus?.last_bookings_at||'unknown')+'.'+
   (syncIssueCount()?' <strong>Sync issues requiring review: '+syncIssueCount()+'</strong>.':'')+
   (matchpointSyncStatus?.last_error?' <small>Import warnings: '+escapeHtml(matchpointSyncStatus.last_error)+'</small>':'')+
   (canSyncMatchpoint()?(()=>{const left=matchpointManualSyncsLeft(matchpointSyncStatus);
    return '<div class="cafe-matchpoint-sync-now"><button type="button" class="btn btn-secondary" data-action="cafe-matchpoint-sync-now"'+(matchpointSyncing||!left?' disabled':'')+'>'+(matchpointSyncing?'Syncing…':'Sync now')+'</button>'+
     '<small>'+(left?left+' of '+MATCHPOINT_MANUAL_SYNC_LIMIT+' manual syncs left today':'No manual syncs left today. Automatic syncs continue every 30 minutes.')+'</small></div>';})():'')+'</div>':'';
  const courts=fold('Court bookings',matchpointBanner+courtSwitch+courtConflicts+
  (courtView==='sync-issues'?syncIssuesPage():(ledgerView==='reservations'&&courtView==='timetable'?timetable()+'<p class="cafe-timetable-edit-hint">Full booking details and editable payment checkmarks remain below.</p>':'')+courtCards)+courtPaymentTables(),true);
  const products=fold('Products & rentals','<div class="cafe-category-grid">'+inc.filter(c=>['goods','rental'].includes(c.kind)||['clothes','racket_sold'].includes(c.id)).map(card).join('')+'</div>');
  const activities=fold('Activities & other income','<div class="cafe-category-grid">'+inc.filter(c=>!['court','goods','rental'].includes(c.kind)&&!['clothes','racket_sold'].includes(c.id)).map(card).join('')+'</div>');
  const otherIncome=fold('Client Private Sessions Payments','<div class="cafe-category-grid">'+privatePaymentsCard()+'</div>');
  const expenses=fold('Payments & expenses','<div class="cafe-category-grid">'+categories('expense').map(card).join('')+'</div>',true);
  const whish=fold('Whish wallet',whishSection(),true);
  const currentStatus=dayClosing?.status||'open';
  const titleStatus={open:'Open for entries',reopened:'Reopened for corrections',closed:'Submitted — awaiting approval',approved:'Approved'}[currentStatus];
  const controls=canEdit()?'<button class="btn btn-primary btn-xs" data-action="cafe-day-close" '+(closingCash===null||totals.goodsSold<0||privateConfirmationBlocked()?'disabled':'')+'>Close day for review</button>':
    currentStatus==='closed'&&isAdmin()?'<button class="btn btn-primary btn-xs" data-action="cafe-day-approve" '+(privateConfirmationBlocked()?'disabled':'')+'>Approve day</button><button class="btn btn-light btn-xs" data-action="cafe-day-reopen">Reopen for corrections</button>':
    currentStatus==='approved'&&isAdmin()?'<button class="btn btn-light btn-xs" data-action="cafe-day-reopen">Reopen approved day</button>':'';
  const statusPanel='<section class="panel cafe-day-status"><div><strong>Daily closing: '+titleStatus+'</strong><p>'+
   (canEdit()?'Complete and verify the cash count, then submit this date for management approval.':
    'This day is read-only. An administrator must reopen it to allow corrections.')+
   '</p></div><div>'+controls+'</div></section>';
  const quickCard=canEdit()&&ledgerView!=='reservations'&&ledgerView!=='sell'?'<div class="cafe-quick-entry">'+
    (quickOpen?'<section class="panel cafe-quick-sheet"><div class="cafe-category-top"><h3>Quick transaction</h3><button type="button" class="btn btn-light btn-xs" data-action="cafe-quick-toggle">Close</button></div>'+
      '<label class="cafe-input-label">Category<select id="cafe-quick-category">'+CAFE_CATEGORIES.filter(shownCategory).flatMap(c=>[...ownNames(c).map(n=>[c.id+'|'+n,n]),[c.id,c.label]]).map(([id,label])=>'<option value="'+escapeHtml(id)+'" '+(id===quickCategory?'selected':'')+'>'+escapeHtml(label)+'</option>').join('')+'</select></label>'+
      '<div class="cafe-quick-form">'+formFor(categoryMap.get(quickCategory.split('|')[0]),quickCategory.split('|')[1]||'')+'</div></section>':'')+
    '<button type="button" class="btn btn-primary cafe-quick-fab" data-action="cafe-quick-toggle">'+icon('plus')+' New Transaction</button></div>':'';
  const cashForm=canEdit()?'<section class="panel cafe-closing-box"><div><h3>End-of-day cash count</h3><p>Enter the money remaining in the cash desk after today’s payments. You can update this amount if needed.</p></div>'+
   '<form class="cafe-closing-form" data-cafe-save="closing"><label class="cafe-input-label">Cash remaining ($)<input name="closing_cash" type="number" min="0" step="0.01" required value="'+(closingCash===null?'':(closingCash/100).toFixed(2))+'" placeholder="0.00"></label><button class="btn btn-primary" type="submit">'+icon('check')+' Save closing cash</button></form></section>':'';
  const negative=totals.goodsSold!==null&&totals.goodsSold<0;
  const goods='<section class="panel cafe-goods-pending '+(negative?'difference':totals.goodsSold===null?'':'reconciled')+'"><div><h3>Goods Sold (automatic)</h3><p>Based on closing cash, payments made, and other recorded income.</p>'+
   (whishToCash?'<p>'+money(whishToCash)+' moved from Whish to the cash box is not counted as a sale.</p>':'')+
   (negative?'<p class="cafe-difference-warning">Negative difference — review entries and the cash count; this is not a sale.</p>':'')+
   (ledgerView==='summary'&&pos?.goodsBreakdownHTML?.(date,totals.goodsSold)||'')+
   '</div><div class="cafe-goods-result"><strong>'+(totals.goodsSold===null?'—':money(totals.goodsSold))+'</strong><span>'+(totals.goodsSold===null?'Enter closing cash first':negative?'Discrepancy to investigate':'Calculated from today’s ledger')+'</span></div></section>';
  const privateNotice=privateConfirmationBlocked()?'<div class="notice warn" role="status"><strong>'+ (pendingPrivateSessions===null?'Private training confirmation check unavailable':'Unconfirmed private training ('+pendingPrivateSessions.length+')')+'</strong><p>'+
    (pendingPrivateSessions===null?'Refresh to verify before printing or closing. '+escapeHtml(privateConfirmationError):
     'Confirm or resolve these reservations in Private Sessions before printing the Arabic PDF or closing this day:')+'</p>'+
    (pendingPrivateSessions||[]).map(r=>'<p>'+escapeHtml(r.client+' · '+r.date+' · '+String(r.start).slice(0,5)+'–'+String(r.end).slice(0,5)+' · '+r.court)+'</p>').join('')+'</div>':'';
   const workspace=(key,content)=>'<section class="po-workspace-content po-ledger-view" data-ledger-view="'+key+'" '+(ledgerView===key?'':'hidden')+'>'+content+'</section>';
   const selling=ledgerView==='sell';
   return header+dateControls+(selling?'':syncBanner)+privateNotice+(selling?'':summary)+ledgerNav+
   (selling?workspace('sell',pos.page({date,locked:!canEdit(),today:today()})):'')+workspace('summary','<div class="po-ledger-close-workspace">'+(ledgerView==='summary'?attentionPanel():'')+statusPanel+renderShiftHandover(date,canEdit())+cashForm+goods+'</div>')+
   (selling?'':'<div class="cafe-note">'+icon('info')+' Private Session payments count as cash when checked; unchecked payments go to Whish. Mark the court players who paid. Cash calculations start at $0; include any carried-over cash.</div>')+
   workspace('reservations',courts)+workspace('transactions',(ledgerView==='transactions'&&pos?.salesCard?.(date)||'')+products+activities+otherIncome+expenses)+workspace('whish',whish)+quickCard+(ledgerView!=='reservations'||courtView==='sync-issues'?scheduler.dialog():'');
 }
 async function action(target,event){
  if(target.dataset.action?.startsWith('cafe-schedule-'))return scheduler.action(target,event);
  switch(target.dataset.action){
   case 'cafe-matchpoint-sync-now':{
    if(matchpointSyncing||!canSyncMatchpoint())return true;
    const owner=api.getSession()?.user?.id;
    matchpointSyncing=true;rerender();
    let changes=0;
    try{
     const result=await api.functionCall('matchpoint-sync',{action:'manual'},{keepCache:true});
     if(api.getSession()?.user?.id!==owner)return true;
     const used=Number(result?.used??0),left=Math.max(0,Number(result?.limit??MATCHPOINT_MANUAL_SYNC_LIMIT)-used);
     // Update the counter locally instead of re-reading the status row.
     if(matchpointSyncStatus)matchpointSyncStatus={...matchpointSyncStatus,manual_sync_date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),manual_sync_count:used};
     changes=Number(result?.inserted||0)+Number(result?.updated||0)+Number(result?.cancelled||0);
     toast('MatchPoint synced'+(changes?' ('+changes+' booking change'+(changes===1?'':'s')+')':', no booking changes')+'. '+left+' manual sync'+(left===1?'':'s')+' left today.');
    }catch(err){
     if(api.getSession()?.user?.id===owner){
      if(err.status===429&&matchpointSyncStatus)matchpointSyncStatus={...matchpointSyncStatus,manual_sync_date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),manual_sync_count:MATCHPOINT_MANUAL_SYNC_LIMIT};
      toast(err.message||'MatchPoint sync failed',true);
     }
    }finally{
     matchpointSyncing=false;
    }
    if(api.getSession()?.user?.id!==owner)return true;
    // Reload bookings only when the sync actually changed something.
    if(changes>0){
     api.invalidateReadCache?.('padel_court_reservations');api.invalidateReadCache?.('matchpoint_sync_status');
     await load(true,true);
     if(ledgerView==='reservations'&&courtView==='timetable')await scheduler.load(true);
    }
    rerender();
    return true;
   }
   case 'cafe-workspace-view':{
    const view=target.dataset.view;if(!['sell','summary','reservations','transactions','whish'].includes(view)||view===ledgerView)return true;
    if(view==='sell'&&!(pos&&sellAllowed()))return true;
    if(writing||scheduler.isEditorOpen())throw Error('Finish the current edit first.');
    ledgerView=view;ledgerViewChosen=true;quickOpen=false;if(view!=='reservations')courtView='timetable';rerender();window.scrollTo({top:0,behavior:'instant'});if(view==='sell')void pos.load();if(view==='reservations'&&courtView==='timetable')await scheduler.load(false);return true;
   }
   case 'cafe-ledger-jump':{
    const title=ledgerSections[Number(target.dataset.index)];
    if(!title||typeof document==='undefined')return true;
    ledgerView=Number(target.dataset.index)===0?'reservations':Number(target.dataset.index)===5?'whish':'transactions';rerender();
    const group=[...document.querySelectorAll('.workspace[data-page="cafeteria-finances"] [data-cafe-fold]')].find(node=>node.dataset.cafeFold===title);
    if(group){group.open=true;rememberFold(title,true);group.scrollIntoView({block:'start',behavior:'instant'});group.querySelector('summary')?.focus({preventScroll:true});}
     if(ledgerView==='reservations'&&courtView==='timetable')await scheduler.load(false);
    return true;
   }
   case 'cafe-court-new-reservation':{
    if(!loaded||loading||writing||!canEdit())throw Error('Load an open financial day first.');
    const sport=target.dataset.sport;
    if(!['padel','pickleball','basketball'].includes(sport))throw Error('Unsupported court sport.');
    // The shared editor decides whether MatchPoint controls normal bookings.
    await scheduler.openFromFinance('reservation',sport,date);
    return true;
   }
   case 'cafe-court-view':{
    if(!['timetable','sync-issues'].includes(target.dataset.view))throw Error('Unknown court display.');
     if(scheduler.isEditorOpen())scheduler.closeEditor();
     ledgerView='reservations';quickOpen=false;
    courtView=target.dataset.view;
    if(courtView==='timetable'){quickOpen=false;rerender();await scheduler.load(false);}
    else {await load(true,true);rerender();}
    return true;
   }
    case 'cafe-review-sync-booking':{
     const booking=matchpointIssues.find(row=>row.id===target.dataset.id&&row.status!=='cancelled');
     if(!booking)throw Error('This booking issue has changed. Refresh first.');
      if(booking.business_date!==date){await openBookingInCourts(booking.id,booking.sport||'padel',booking.business_date);return true;}
     ledgerView='reservations';courtView='timetable';quickOpen=false;
     await scheduler.openPlanned(booking.id,booking.sport||'padel',booking.business_date);
     return true;
    }
    case 'cafe-review-sync-blocker':{
     const issue=blockingSyncIssues().find(row=>row.blocking_id===target.dataset.id);
     if(!issue)throw Error('This booking conflict has changed. Refresh first.');
      if(issue.blocking_date!==date){await openBookingInCourts(issue.blocking_id,issue.blocking_sport||issue.sport||'padel',issue.blocking_date);return true;}
     ledgerView='reservations';courtView='timetable';quickOpen=false;
     await scheduler.openPlanned(issue.blocking_id,issue.blocking_sport||issue.sport||'padel',issue.blocking_date);
     return true;
    }
    case 'cafe-sync-use-remote':
    case 'cafe-sync-skipped-local':
    case 'cafe-sync-skipped-remote':{
     if(!loaded||loading||writing||matchpointIssuesError)throw Error('Wait for sync issues to load.');
     const action=target.dataset.action,existing=action==='cafe-sync-use-remote';
     const issue=existing?matchpointIssues.find(row=>row.id===target.dataset.id&&row.external_alert):blockingSyncIssues()[Number(target.dataset.index)];
     if(!issue)throw Error('This issue has changed. Refresh first.');
     const keep=action==='cafe-sync-skipped-local';
     const message=keep?'Keep the blocking Padel On reservation and acknowledge this exact skipped import? The provider booking may still be imported if the court becomes free.':existing?'Use the latest synced MatchPoint details for this booking? This replaces staff changes to the time, court and name. Private training keeps its client and fee, unless MatchPoint cancelled the booking. If its slot is taken, bookings that swapped slots move together, and an administrator replaces an unpaid local reservation. Protected financial records are not automatically reversed.':'Use MatchPoint for this overlap? An administrator may cancel the blocking reservation only if it has no protected financial or training records; if MatchPoint moved that booking, it moves to its new time instead. The saved MatchPoint booking will be imported immediately. If it cannot be imported, the original reservation will be retained.';
     if(!globalThis.confirm?.(message))return true;
     writing=true;
     try{
      const result=existing?await api.rpc('matchpoint_resolve_all_remote',{p_issues:[{id:issue.id,revision:Number(issue.revision),alert:issue.external_alert,remote_status:issue.external_status??null,snapshot:issue.external_remote_snapshot??null}]}):
       await api.rpc('matchpoint_resolve_skipped',{p_issues:[issue],p_choice:keep?'keep_local':'use_remote'});
      const skipped=Array.isArray(result?.skipped)?result.skipped:[];
      await load(true,true);await scheduler.load(true);
      if(skipped.length)throw Error(skipped.map(x=>x.reason||'Manual review required').join('; '));
      if(!Number(result?.resolved))throw Error('No issue resolved. Refresh and retry.');
      toast(keep?'Local reservation retained; this conflict is acknowledged.':existing?'MatchPoint version applied.':'MatchPoint booking imported immediately.');
     }finally{writing=false;rerender();}
     return true;
    }
    case 'cafe-sync-resolve-all':{
      if(!loaded||loading||writing||matchpointIssuesError)throw Error('Wait for sync issues to load.');
      const issues=matchpointIssues.filter(row=>row.external_alert);
      const blocking=blockingSyncIssues();
      if(!issues.length&&!blocking.length)return true;
      if(!globalThis.confirm?.('Use MatchPoint for all '+(issues.length+blocking.length)+' discrepancies? Staff changes to time, court and name may be replaced; private training keeps its client. Swapped sessions move together. Eligible blocking reservations can be replaced by an administrator immediately. Payment, training and other protected conflicts will be skipped.'))return true;
      writing=true;
      try{
       const result=issues.length?await api.rpc('matchpoint_resolve_all_remote',{p_issues:issues.map(row=>({
        id:row.id,revision:Number(row.revision),alert:row.external_alert,
        remote_status:row.external_status??null,snapshot:row.external_remote_snapshot??null
       }))}):{resolved:0,skipped:[]};
       const retry=blocking.length?await api.rpc('matchpoint_resolve_skipped',{p_issues:blocking,p_choice:'use_remote'}):{resolved:0,skipped:[]};
       const resolved=Number(result?.resolved||0)+Number(retry?.resolved||0),skipped=[...(Array.isArray(result?.skipped)?result.skipped:[]),...(Array.isArray(retry?.skipped)?retry.skipped:[])];
       await load(true,true);await scheduler.load(true);
       const blockers=blockingSyncIssues().length,replaced=Number(result?.replaced||0)+Number(retry?.replaced||0);
       const reasons=[...new Set(skipped.map(item=>String(item.reason||'Manual review required')))].slice(0,3).join('; ');
       toast(resolved+' applied immediately using MatchPoint. '+(replaced?replaced+' local reservation(s) replaced. ':'')+skipped.length+' protected or changed issue(s) skipped; '+blockers+' overlapping import(s) still listed.'+(reasons?' '+reasons:''),skipped.length>0||blockers>0);
      }finally{writing=false;rerender();}
      return true;
     }
     case 'cafe-sync-keep-local':{
     if(!loaded||loading||writing)throw Error('Wait for the sync issues to load.');
     const issue=matchpointIssues.find(row=>row.id===target.dataset.id&&row.external_alert);
     if(!issue)throw Error('This issue has changed. Refresh first.');
     if(!globalThis.confirm?.('Keep the local Padel On version and acknowledge this MatchPoint discrepancy? This does not change MatchPoint, payments, or training balances.'))return true;
     writing=true;
     try{
      await api.rpc('matchpoint_keep_local',{p_id:issue.id,p_revision:Number(issue.revision),p_alert:issue.external_alert,p_remote_status:issue.external_status??null,p_snapshot:issue.external_remote_snapshot??null});
      await load(true,true);rerender();toast('Local version retained. The issue has been acknowledged.');
     }finally{writing=false;}
     return true;
    }
   case 'cafe-open-planned':{
    const selected=plannedReservations.find(row=>row.id===target.dataset.id&&row.status!=='cancelled');
    if(!selected)throw Error('This reservation is no longer on the list. Refresh and try again.');
    ledgerView='reservations';courtView='timetable';quickOpen=false;
    await scheduler.openPlanned(target.dataset.id,target.dataset.sport,date);
    return true;
   }
   case 'cafe-court-payment-edit':{
    if(!loaded||loading||writing||!canEditCourtPayment())throw Error('Payment edits are available only on an open current day (until 2 AM).');
    const planned=target.dataset.sourceKind==='reservation';
    const entry=planned?plannedReservations.find(e=>e.id===target.dataset.id&&e.status!=='cancelled'&&e.booking_type!=='block'&&!e.private_client_id):
     rows.find(e=>e.id===target.dataset.id&&!e.voided_at&&isCourtCategory(e.category));
    if(!entry)throw Error('Court entry not found.');
    if(planned&&entry.external_alert)throw Error('This reservation requires cancellation review before receiving payments.');
    if(planned&&!splitOnEditableDay(reservationSplitFor(entry)))throw Error('This reservation payment belongs to a different accounting date.');
    if(splitEditId===entry.id){splitEditId=null;splitEditSnapshot=null;}
    else{openPaymentSplit(entry,planned);editCourtId=null;}
    rerender();return true;
   }
   case 'cafe-void-reservation':{
    if(!loaded||loading||writing||!canVoid()||!canEdit())throw Error('Only authorized staff can cancel a booking on an open day.');
    const booking=plannedReservations.find(row=>row.id===target.dataset.id&&row.status!=='cancelled'&&row.booking_type!=='block'&&!row.private_client_id);
    if(!booking)throw Error('Reservation not found. Refresh first.');
    // Imported reservations may be cancelled locally; MatchPoint itself remains unchanged.
    const split=reservationSplitFor(booking);
    if(split&&split.payment_date!==today())throw Error('Payment was recorded on another day; ask an administrator to process a dated correction.');
    const reason=globalThis.prompt?.((booking.external_source==='matchpoint'?'This cancellation is local to Padel On. MatchPoint will still show it. ':'')+'Reason for cancelling this reservation (at least 4 characters):');
    if(reason===null||reason===undefined)return true;
    if(reason.trim().length<4||reason.trim().length>300)throw Error('Enter a cancellation reason between 4 and 300 characters.');
    writing=true;
    try{
     await api.rpc('club_court_reservation_save',{
      p_id:booking.id,p_business_date:booking.business_date,p_sport:booking.sport||'padel',
      p_booking_type:booking.booking_type||'reservation',p_court:booking.court_number,
      p_start:booking.booking_start_time.slice(0,5),p_duration:Number(booking.duration_minutes),
      p_customer:booking.customer_name,
      p_notes:(String(booking.notes||'').slice(0,175)+' | Cancelled: '+reason.trim()).slice(0,500),
      p_status:'cancelled',p_expected_revision:Number(booking.revision),
      p_payment_total_cents:null,p_cash_cents:null,p_whish_cents:null,p_unpaid_cents:null,
      p_split_revision:null,p_update_payments:false
     });
     await load(true);if(courtView==='timetable')await scheduler.load(true);
     toast('Reservation cancelled. Same-day Cash and Whish payments reversed.');
    }finally{writing=false;}
    return true;
   }
   case 'cafe-court-payment-preset':{
    if(writing||!canEditCourtPayment())throw Error('Open an editable payment breakdown first.');
    const form=target.closest?.('form[data-cafe-save="court-payment"]');
    if(!form||form.dataset.entryId!==splitEditId)throw Error('Reopen the court payment editor.');
    courtPricePreview(applyCourtPaymentPreset(form,target.dataset.mode,cafeNonnegativeCents));return true;
   }
   case 'cafe-court-payment-cancel':if(writing)return true;splitEditId=null;splitEditSnapshot=null;rerender();return true;
   case 'cafe-court-amount-edit':{
    if(!loaded||loading||writing)throw Error('Wait for the current day to load.');
    if(!canEdit())throw Error('This day is closed.');
    const entry=rows.find(e=>e.id===target.dataset.id&&!e.voided_at&&e.entry_date===date);
    if(!entry||categoryMap.get(entry.category)?.kind!=='court')throw Error('Court entry not found.');
    editCourtId=editCourtId===entry.id?null:entry.id;
    if(editCourtId){editCourtNoteId=null;splitEditId=null;}
    rerender();return true;
   }
   case 'cafe-court-amount-cancel':
    editCourtId=null;rerender();return true;
   case 'cafe-court-notes-edit':{
    if(!loaded||loading||writing)throw Error('Wait for the current day to load.');
    if(!canEdit())throw Error('This day is closed.');
    const entry=rows.find(e=>e.id===target.dataset.id&&!e.voided_at&&e.entry_date===date);
    if(!entry||categoryMap.get(entry.category)?.kind!=='court')throw Error('Court entry not found.');
    editCourtNoteId=editCourtNoteId===entry.id?null:entry.id;
    if(editCourtNoteId){editCourtId=null;expandedCourtNotes.add(entry.id);}
    rerender();return true;
   }
   case 'cafe-court-notes-cancel':
    editCourtNoteId=null;rerender();return true;
   case 'cafe-quick-toggle':{
    if(!canEdit())throw Error('This day is closed.');
    quickOpen=!quickOpen;rerender();return true;
   }
   case 'cafe-day-close':
   case 'cafe-day-approve':
   case 'cafe-day-reopen':{
    if(!loaded||loading||writing)throw Error('Load the day first.');
    const act=target.dataset.action==='cafe-day-close'?'close':
      target.dataset.action==='cafe-day-approve'?'approve':'reopen';
    if(act==='close'){
     // Read the latest saved payment routing before accepting or rejecting
     // closing. Staff can change Cash to Whish while this page is displayed.
     if(pendingPrivatePayments.size)throw Error('A private payment is still saving. Try closing after it finishes.');
     const closingDate=date;
     await load(true,true);
     if(date!==closingDate||!loaded||loading)
       throw Error('Could not verify the latest cash figures. Refresh the date and try again.');
     // The displayed amount and the decision now use the same fresh records.
     rerender();
     if(!canEdit())throw Error('This day is already closed. Refresh to see its status.');
     if(closingCash===null)throw Error('Enter closing cash before submitting.');
     const latest=cafeReconciliation(rows,closingCash,privatePayments,courtMovements,whishMovedToCash(whishRows,date));
     if(latest.goodsSold<0)
       throw Error('Negative Goods Sold ('+money(latest.goodsSold)+') indicates a cash discrepancy. Correct the entries before closing.');
    }
    if(act!=='close'&&!isAdmin())throw Error('Administrators only.');
    if(act==='close'||act==='approve')await verifyPrivateConfirmations(date);
    let reason='';
    if(act==='reopen'){
      const prompted=globalThis.prompt?.('Reason for reopening this date (4 or more characters):');
      if(prompted===null||prompted===undefined)return true;
      reason=prompted.trim();if(reason.length<4)throw Error('Enter a reopening reason.');
    }
    writing=true;
    try{await api.rpc('cafeteria_change_day_status',{p_day_date:date,p_action:act,p_reason:reason});
      if(attentionRows)attentionRows=cafeAttentionAfterStatus(attentionRows,date,act,today());
      await load(true);toast(act==='close'?'Day submitted and locked.':act==='approve'?'Day approved.':'Day reopened.');}
    finally{writing=false;}
    return true;
   }
   case 'cafe-pdf-share-menu':{
    if(!pdfReady()||!isFinancePage()||pdfPreparing||pdfSharing)throw Error('Wait for the financial records to finish loading.');
    pdfMenuOpen=!pdfMenuOpen;if(!pdfMenuOpen)clearPdfShare();rerender();return true;
   }
   case 'cafe-pdf-share-close':{
    if(!pdfSharing){clearPdfShare();rerender();}return true;
   }
   case 'cafe-prepare-pdf-share':{
    if(!pdfReady()||!isFinancePage()||pdfPreparing||pdfSharing)throw Error('Wait for the financial records to finish loading.');
    if(typeof prepareArabicPdf!=='function'||typeof makeArabicShareFile!=='function')throw Error('PDF sharing is unavailable.');
    const exportDate=date,epoch=++pdfShareEpoch;pdfMenuOpen=true;pdfPreparing=true;pdfPrepared=null;pdfShareNotice='';rerender();
    try{
     await load(true,true);
     if(epoch!==pdfShareEpoch||date!==exportDate||!pdfReady()||!isFinancePage())throw Error('Daily records changed or could not be refreshed. Try again.');
     const seq=requestNumber;
     await verifyPrivateConfirmations(exportDate);
     if(epoch!==pdfShareEpoch||seq!==requestNumber||date!==exportDate||!pdfReady()||!isFinancePage())throw Error('Daily records changed. Prepare the PDF again.');
     const {pdf,pages}=prepareArabicPdf(pdfSource());
     pdfPrepared={pdf,pages,file:makeArabicShareFile(pdf,exportDate),date:exportDate,seq};
    }finally{if(epoch===pdfShareEpoch){pdfPreparing=false;rerender();}}
    return true;
   }
   case 'cafe-share-pdf-web':{
    if(!validPrepared()||pdfSharing||pdfPreparing)throw Error('Prepare the current PDF again.');
    if(typeof downloadArabicPdf!=='function')throw Error('PDF download unavailable.');
    // Both operations run synchronously inside the click. The browser cannot attach files to another origin.
    const current=pdfPrepared,epoch=pdfShareEpoch;
    pdfSharing=true;
    try{
     const opening=openPdfWhatsAppWeb();
     downloadArabicPdf(current.pdf,date);
     rerender();await opening;
     if(epoch===pdfShareEpoch&&current===pdfPrepared)pdfShareNotice='WhatsApp Web opened and PDF downloaded. Attach the PDF to each authorized chat and press Send.';
    }finally{if(epoch===pdfShareEpoch){pdfSharing=false;rerender();}}
    return true;
   }
   case 'cafe-share-pdf-native':{
    if(!validPrepared()||pdfSharing||pdfPreparing)throw Error('Prepare the current PDF again.');
    if(typeof shareArabicPdf!=='function')throw Error('PDF sharing unavailable.');
    const current=pdfPrepared,epoch=pdfShareEpoch;pdfSharing=true;
    try{
     const result=await shareArabicPdf(current.file);
     if(epoch!==pdfShareEpoch||current!==pdfPrepared)return true;
     pdfShareNotice=result==='handed-off'?'PDF handed to the share menu. Confirm sending inside WhatsApp. You can share again for the second recipient.':result==='cancelled'?'Sharing cancelled or no share target available. You can try again or download the PDF.':'Native file sharing unavailable. Download and attach the PDF manually.';
    }finally{if(epoch===pdfShareEpoch){pdfSharing=false;rerender();}}
    return true;
   }
   case 'cafe-share-pdf-download':{
    if(!validPrepared()||pdfSharing||pdfPreparing)throw Error('Prepare the current PDF again.');
    if(typeof downloadArabicPdf!=='function')throw Error('PDF download unavailable.');
    downloadArabicPdf(pdfPrepared.pdf,date);toast('PDF downloaded. Attach it manually in WhatsApp.');return true;
   }
   case 'cafe-export-arabic-pdf':{
    if(!loaded||loading)throw Error('Wait for the daily records to finish loading.');
    if(!whishBalance)throw Error('The Whish balance could not be loaded. Use Refresh, then try the PDF again.');
    if(typeof exportArabicPdf!=='function')throw Error('Arabic PDF export is unavailable.');
    const exportDate=date;
    // Reserve the tab before asynchronous checks so popup blockers do not intercept the PDF.
    const preview=globalThis.open?.('about:blank','_blank');
    if(!preview)throw Error('Allow pop-ups for PADEL ON, then try again.');
    try{
     try{preview.opener=null}catch{}
     await load(true,true);
     if(date!==exportDate||!loaded||loading)throw Error('Could not refresh the daily records. Try again.');
     await verifyPrivateConfirmations(exportDate);
     const pages=exportArabicPdf(pdfSource(),preview);
     toast('Arabic daily sheet opened in a new tab'+(pages>1?' ('+pages+' pages)':'')+'.');
     return true;
    }catch(e){try{preview.close()}catch{}throw e;}
   }
   case 'cafe-whish-preset':{
    const type=target.dataset.whishType;
    const index=Number(target.dataset.presetIndex);
    const description=Number.isInteger(index)&&WHISH_DESCRIPTION_PRESETS[type]?.[index];
    if(!description)throw Error('Invalid Whish quick description.');
    const form=target.closest('form[data-cafe-save="whish"]');
    if(!form||form.dataset.whishType!==type)throw Error('Whish form unavailable.');
    const input=form.querySelector('input[name="name"]');
    if(!input)throw Error('Whish description input unavailable.');
    input.value=description;
    input.focus();
    return true;
   }
   case 'cafe-attention-approve-all':{
    if(!isAdmin())throw Error('Administrators only.');
    if(writing||attentionBulk)return true;
    const days=cafeAttentionApprovable(attentionRows);
    if(!days.length)throw Error('No days are waiting for approval.');
    if(!globalThis.confirm?.('Approve all '+days.length+' days waiting for approval? Days with unconfirmed private training will be skipped.'))return true;
    const skipped=[];let approved=0;
    writing=true;attentionBulk={done:0,total:days.length};rerender();
    try{
     for(const day of days){
      try{
       const pending=await readPendingPrivateSessions(day);
       if(pending.length){skipped.push(day+' (unconfirmed private training)');continue;}
       await api.rpc('cafeteria_change_day_status',{p_day_date:day,p_action:'approve',p_reason:''});
       approved++;attentionRows=cafeAttentionAfterStatus(attentionRows,day,'approve',today());
      }catch(e){skipped.push(day+' ('+String(e?.message||'not approved')+')');}
      finally{attentionBulk={done:attentionBulk.done+1,total:days.length};rerender();}
     }
    }finally{writing=false;attentionBulk=null;}
    if(days.includes(date))await load(true);else rerender();
    toast(approved+' day'+(approved===1?'':'s')+' approved.'+(skipped.length?' Not approved: '+skipped.join(', ')+'.':''),Boolean(skipped.length));
    return true;
   }
   case 'cafe-attention-open':{
    const day=target.dataset.day;
    if(!validDate(day))throw Error('Invalid date.');
    ledgerView='summary';
    if(setDate(day))await load();else rerender();
    globalThis.scrollTo?.({top:0,behavior:'smooth'});
    return true;
   }
   case 'cafe-prev-date':if(setDate(addDays(date,-1)))await load();return true;
   case 'cafe-next-date':if(date<today()&&setDate(addDays(date,1)))await load();return true;
   case 'cafe-today':if(setDate(today()))await load();return true;
   case 'cafe-reload':pos?.invalidateDay?.();await load(true);return true;
   case 'cafe-whish-void':{
    if(!canEdit())throw Error('Day is closed.');
    if(!canVoid())throw Error('Only authorized staff can void Whish transactions.');
    const entry=whishRows.find(e=>e.id===target.dataset.id&&!e.voided_at);
    if(!entry)throw Error('Whish entry not found.');
     if(entry.source_private_entry_id)throw Error('Change the private payment Cash checkbox instead.');
     if(entry.source_cafeteria_debt_entry_id||entry.goods_from_debt_entry_id)throw Error('Correct this payment through Cafeteria Debts.');
     if(entry.source_court_split_id)throw Error('Change Whish through the court Payments breakdown instead.');
    const reason=globalThis.prompt?.('Void '+entry.entry_type+' '+entry.name+' · '+money(entry.amount_cents)+' on '+entry.entry_date+'? This reverses the wallet effect. Enter a correction reason (at least 4 characters).');
    if(reason===null||reason===undefined)return true;
    if(reason.trim().length<4||reason.trim().length>500)throw Error('Enter a correction reason between 4 and 500 characters.');
    if(writing)return true;writing=true;
    try{await api.rpc('whish_void_entry',{p_entry_id:entry.id,p_reason:reason.trim()});
      await load(true);toast('Whish entry voided.');}
    finally{writing=false;}
    return true;
   }
   case 'cafe-void':{
    if(!canEdit())throw Error('Day is closed.');
    if(!canVoid())throw Error('Only authorized staff can void financial entries.');
    const entry=rows.find(r=>r.id===target.dataset.id&&!r.voided_at);
    if(!entry)throw Error('Entry not found.');
    if(entry.rental_reservation_id||entry.ball_reservation_id)throw Error('Edit the linked reservation to change or remove its rental or ball sale.');
    const reason=globalThis.prompt?.('Void '+(entry.name||categoryMap.get(entry.category)?.label||'entry')+' · '+money(entry.amount_cents)+' on '+entry.entry_date+'? Daily totals will change. Enter a correction reason (at least 4 characters).');
    if(reason===null||reason===undefined)return true;
    if(reason.trim().length<4||reason.trim().length>500)throw Error('Enter a reason between 4 and 500 characters.');
    if(writing)return true;writing=true;
    try{await api.rpc('cafeteria_finance_void_entry',{p_entry_id:entry.id,p_reason:reason.trim()});await load(true);toast('Entry voided.');}
    finally{writing=false;}
    return true;
   }
   default:return false;
  }
 }
 async function submit(form){
  if(form.dataset.cafeSave==='schedule-reservation')return scheduler.submit(form);
  if(writing)return;
  if(!loaded||loading)throw Error('Wait for the current day to load.');
  if(!canEdit())throw Error('Day is closed.');
  // Reject stale/legacy finance-only court forms instead of creating a second
  // booking representation. All new bookings must use the scheduler's RPCs.
  if(form.dataset.cafeSave==='entry'&&isCourtCategory(form.dataset.category))
   throw Error('Use the New Court Reservation button. Court bookings are now created through the timetable editor.');
  if(form.dataset.cafeSave==='court-notes'){
   const entry=rows.find(e=>e.id===form.dataset.entryId&&!e.voided_at&&e.entry_date===date);
   if(!entry||categoryMap.get(entry.category)?.kind!=='court')throw Error('Court entry not found.');
   if(editCourtNoteId!==entry.id)throw Error('Please reopen the court notes editor.');
   const data=Object.fromEntries(new FormData(form).entries());
   const notes=cafeCourtNotes(data.court_notes);
   const expectedNotes=String(entry.court_notes||'');
   if(notes===expectedNotes){editCourtNoteId=null;rerender();toast('Booking notes unchanged.');return;}
   const button=form.querySelector('button[type="submit"]');
   writing=true;if(button)button.disabled=true;
   try{
    await api.rpc('cafeteria_finance_set_court_notes',{
     p_entry_id:entry.id,p_court_notes:notes,p_expected_notes:expectedNotes
    });
    editCourtNoteId=null;
    await load(true);
    toast('Court booking notes saved.');
   }finally{writing=false;if(button?.isConnected)button.disabled=false;}
   return;
  }
  if(form.dataset.cafeSave==='court-payment'){
   if(!canEditCourtPayment())throw Error('Court payments can only be edited on the current open financial day (until 2 AM).');
   const planned=form.dataset.sourceKind==='reservation';
   const entry=planned?plannedReservations.find(e=>e.id===form.dataset.entryId&&e.status!=='cancelled'&&e.booking_type!=='block'&&!e.private_client_id):
    rows.find(e=>e.id===form.dataset.entryId&&!e.voided_at&&isCourtCategory(e.category));
   if(!entry||splitEditId!==entry.id)throw Error('Reopen the court payment editor.');
   if(splitEditSnapshot!==paymentSplitSnapshot(entry,planned))
    throw Error('Booking or payment changed while you were editing. Close and reopen Payments before saving.');
   if(planned&&entry.external_alert)throw Error('This reservation requires financial cancellation review.');
   if(planned&&!splitOnEditableDay(reservationSplitFor(entry)))throw Error('Reservation payment is not from this financial day.');
   const data=Object.fromEntries(new FormData(form).entries());
   const value=cafeNonnegativeCents;
   const split=planned?reservationSplitFor(entry):courtSplitFor(entry),total=value(data.total_amount);
   if(planned&&total===0&&!isAdmin()&&!(split&&Number(split.amount_cents)===0))throw Error(FREE_PRICE_ADMIN_ONLY);
   const allocation=courtAllocation(total,value(data.cash_amount),value(data.whish_amount),0,{free:planned});
   if(unchangedCourtPayment(split,allocation)){splitEditId=null;rerender();toast('Payment breakdown unchanged.');return;}
   const button=form.querySelector('button[type="submit"]');
   writing=true;if(button)button.disabled=true;
   try{
    await api.rpc('court_payment_split_save',{
     p_source_kind:planned?'reservation':'ledger',p_source_id:entry.id,p_total_cents:allocation.amount_cents,
     p_cash_cents:allocation.cash_cents,p_whish_cents:allocation.whish_cents,
     p_unpaid_cents:allocation.unpaid_cents,
     p_expected_revision:split?.revision||null,p_expected_total_cents:planned?null:Number(entry.amount_cents)
    });
    splitEditId=null;await load(true);
    toast('Court payment split saved. Whish posted to the matching sport category and cash totals recalculated.');
   }finally{writing=false;if(button?.isConnected)button.disabled=false;}
   return;
  }
  if(form.dataset.cafeSave==='court-amount'){
   const entry=rows.find(e=>e.id===form.dataset.entryId&&!e.voided_at&&e.entry_date===date);
   if(!entry||categoryMap.get(entry.category)?.kind!=='court')throw Error('Court entry not found.');
   if(editCourtId!==entry.id)throw Error('Please reopen the court amount editor.');
   const data=Object.fromEntries(new FormData(form).entries());
   const newAmount=cafeMoneyCents(data.amount);
   const details=parseCourtBooking(entry.category,data,entry.court_number);
   const oldCourt=entry.court_number||null;
   const oldStart=entry.booking_start_time?.slice(0,5)||null;
   const oldEnd=entry.booking_end_time?.slice(0,5)||null;
   const playerCount=entry.category==='pickleball_courts'?Number(data.pickleball_player_count):null;
   const existingPlayers=Number(entry.pickleball_player_count||4);
   if(entry.category==='pickleball_courts'&&![2,4].includes(playerCount))throw Error('Choose 2 or 4 pickleball players.');
   const changedPlayers=entry.category==='pickleball_courts'&&playerCount!==existingPlayers;
   const changedDetails=(details?.court_number||null)!==oldCourt||
    (details?.booking_start_time||null)!==oldStart||
    (details?.booking_end_time||null)!==oldEnd;
   if(courtSplitFor(entry)&&newAmount!==Number(entry.amount_cents))throw Error('Change the court price in the Payments breakdown to keep Cash + Whish balanced.');
   if(newAmount===Number(entry.amount_cents)&&!changedDetails&&!changedPlayers){
    editCourtId=null;rerender();toast('Court booking unchanged.');return;
   }
   const expectedAmount=Number(entry.amount_cents);
   const button=form.querySelector('button[type="submit"]');
   writing=true;if(button)button.disabled=true;
   try{
    if(entry.category==='pickleball_courts')await api.rpc('cafeteria_finance_update_pickleball_booking',{
     p_entry_id:entry.id,p_amount_cents:newAmount,p_expected_amount_cents:expectedAmount,
     p_start:details?.booking_start_time||null,p_end:details?.booking_end_time||null,
     p_expected_start:oldStart,p_expected_end:oldEnd,
     p_player_count:playerCount,p_expected_player_count:existingPlayers
    });
    else if(changedDetails)await api.rpc('cafeteria_finance_set_booking_details',{
     p_entry_id:entry.id,p_amount_cents:newAmount,p_expected_amount_cents:expectedAmount,
     p_court:details?.court_number||null,p_start:details?.booking_start_time||null,
     p_end:details?.booking_end_time||null,p_expected_court:oldCourt,
     p_expected_start:oldStart,p_expected_end:oldEnd
    });
    else await api.rpc('cafeteria_finance_set_court_amount',{
     p_entry_id:entry.id,p_amount_cents:newAmount,p_expected_amount_cents:expectedAmount
    });
    editCourtId=null;
    await load(true);
    toast('Court booking amount updated. Totals recalculated.');
   }finally{writing=false;if(button?.isConnected)button.disabled=false;}
   return;
  }
  const data=Object.fromEntries(new FormData(form).entries());
  const closing=form.dataset.cafeSave==='closing';
  const paidByWhish=form.dataset.cafeSave==='entry'&&data.paid_by==='whish';
  const whish=form.dataset.cafeSave==='whish'||paidByWhish;
  if(!closing&&!whish&&form.dataset.cafeSave!=='entry')throw Error('Unknown finance form.');
  const cashValue=closing?cafeNonnegativeCents(data.closing_cash):null;
  const whishEntry=paidByWhish?cafeIncomeWhishEntry(form.dataset.category,data):whish?whishFormEntry(form.dataset.whishType,data):null;
  // Prevent a stale pre-sync form from creating a second booking once MatchPoint
  // becomes the booking source of record.

  const entry=closing||whish?null:cafeEntryFromForm(form.dataset.category,data);
  if(!validDate(date))throw Error('Invalid ledger date.');
  const savedDate=date;
  // Keep an unresolved operation's original reference across rerenders/retries.
  // The existing RPCs return the same entry when that reference already posted.
  const scope=closing?null:[api.getSession()?.user?.id||'session',savedDate,whish?'whish:'+whishEntry.entry_type:'entry:'+entry.category].join('|');
  let attempt=null;
  if(!closing){
   const prior=financialAttempts.current(scope);
   if(!prior){
    const duplicate=whish?recentFinancialDuplicate(whishRows,{entry_date:savedDate,...whishEntry}):
     entry.name?recentFinancialDuplicate(rows,{entry_date:savedDate,category:entry.category,name:entry.name,amount_cents:entry.amount_cents,quantity:entry.quantity,unit_price_cents:entry.unit_price_cents}):null;
    if(!confirmFinancialDuplicate(duplicate,(whish?whishEntry.name:entry.name)+' · '+money((whish?whishEntry:entry).amount_cents),globalThis.confirm))return;
   }
   attempt=financialAttempts.begin(scope,whish?whishEntry:entry);
  }
  const button=form.querySelector('button[type="submit"]');
  writing=true;if(button)button.disabled=true;
  try{
   try{
    if(closing){
     if(closingCash!==null&&cashValue===Number(closingCash)){toast('Closing cash unchanged.');return;}
     await api.rpc('cafeteria_finance_set_closing_cash',{p_day_date:savedDate,p_closing_cash_cents:cashValue});
    }else if(whish)await api.rpc('whish_record_entry',{
     p_entry_id:attempt.id,p_entry_date:savedDate,p_entry_type:whishEntry.entry_type,
     p_name:whishEntry.name,p_amount_cents:whishEntry.amount_cents
    });
    else {
     const {name,args}=cafeteriaFinanceRecordRequest(entry,savedDate,attempt.id);
     await api.rpc(name,args);
    }
   }catch(err){
    if(attempt){financialAttempts.failure(attempt,err);
     if(financialAttempts.current(scope))throw Error((err?.message||'Save not confirmed.')+' Retry these same details or verify the ledger before recording again.');
    }
    throw err;
   }
   if(attempt){financialAttempts.success(attempt);form.reset?.();}
   await load(true);toast(closing?'Closing cash saved. Goods Sold recalculated.':paidByWhish?'Saved as a Whish payment. It is in the Whish tab and does not change the cash count.':whish?'Whish transaction saved; wallet balance updated.':'Financial entry saved.');
  }finally{writing=false;if(button?.isConnected)button.disabled=false;}
 }

 async function change(target){
  if(target.id==='cafe-schedule-date')return scheduler.change(target);
  if(target.id==='cafe-whish-actual'){
   whishActualInput=String(target.value||'');
   cafeWhishBalanceCheck(whishActualInput,0);
   rerender();return true;
  }
  if(target.id==='cafe-quick-category'){
    if(!categoryMap.has(target.value.split('|')[0]))throw Error('Unknown category.');
    quickCategory=target.value;rerender();return true;
   }
   if(target.id==='cafe-finance-date'){
   if(setDate(target.value))await load();return true;
  }
   if(target.dataset.cafePrivateCash!==undefined){
    if(!loaded||loading||writing)throw Error('Wait for the day to load.');
    const entry=privatePayments.find(p=>p.id===target.dataset.cafePrivateCash);
    if(!entry)throw Error('Private payment not found. Refresh the day.');
    if(!canEdit()){target.checked=!target.checked;throw Error('Day is closed. Ask an administrator to reopen it.');}
    if(pendingPrivatePayments.has(entry.id)){target.checked=!target.checked;return true;}
    const cash=target.checked;
    pendingPrivatePayments.add(entry.id);target.disabled=true;
    try{
     await api.rpc('private_set_payment_channel',{p_entry_id:entry.id,p_cash:cash});
     await load(true);
     toast(cash?'Payment included in cash.':'Payment included in Whish, not cash.');
    }catch(error){target.checked=!cash;throw error;}
    finally{pendingPrivatePayments.delete(entry.id);if(target.isConnected)target.disabled=false;}
    return true;
   }
   if(target.dataset.cafeReservationMarker){
    if(!canEdit()||writing){target.checked=!target.checked;throw Error('This reservation is not editable.');}
    const booking=plannedReservations.find(e=>e.id===target.dataset.cafeReservationMarker&&e.status!=='cancelled'&&e.booking_type!=='block'&&!e.private_client_id);
    if(!booking){target.checked=!target.checked;throw Error('Reservation changed. Refresh first.');}
    const index=Number(target.dataset.markerIndex);
    const count=(booking.sport||'padel')==='basketball'?6:(booking.sport==='pickleball'&&booking.pickleball_player_count===2?2:4);
    if(!Number.isInteger(index)||index<0||index>=count){target.checked=!target.checked;throw Error('Invalid player number.');}
    const key=booking.id+':'+index,paid=target.checked;
    if(pendingPlayerUpdates.has(key)){target.checked=!target.checked;return true;}
    pendingPlayerUpdates.add(key);
    try{
     await api.rpc('club_reservation_set_player_paid',{p_reservation_id:booking.id,p_player_no:index+1,p_paid:paid});
     if(!Array.isArray(booking.checkmarks))booking.checkmarks=Array(6).fill(false);
     booking.checkmarks[index]=paid;
    }catch(e){target.checked=!paid;throw e;}
    finally{pendingPlayerUpdates.delete(key);}
    return true;
   }
   if(!target.dataset.cafeMarker)return false;
  if(!canEdit()){target.checked=!target.checked;throw Error('Day is closed.');}
  if(writing){target.checked=!target.checked;return true;}
  const entry=rows.find(e=>e.id===target.dataset.cafeMarker&&!e.voided_at);
  if(!entry||!categoryMap.has(entry.category)||categoryMap.get(entry.category).kind!=='court')throw Error('Court entry not found.');
  const index=Number(target.dataset.markerIndex);
  if(!Number.isInteger(index)||index<0||index>=cafePlayerCount(entry.category,entry.pickleball_player_count))throw Error('Invalid player number.');
  const key=entry.id+':'+index;
  if(pendingPlayerUpdates.has(key)){target.checked=!target.checked;return true;}
  const paid=target.checked;
  pendingPlayerUpdates.add(key);
  try{
   // Update only this player; another staff member's marks stay intact.
   await api.rpc('cafeteria_finance_set_player_paid',{p_entry_id:entry.id,p_player_no:index+1,p_paid:paid});
   entry.checkmarks[index]=paid;
  }catch(e){target.checked=!paid;throw e;}
  finally{pendingPlayerUpdates.delete(key);}
  return true;
 }
 function courtPricePreview(target){
  if(['total_amount','cash_amount','whish_amount'].includes(target.name)){
   const form=target.closest?.('form[data-cafe-save="court-payment"]');
   if(!form)return false;
   const field=name=>form.querySelector('[name="'+name+'"]');
   const note=form.querySelector('[data-court-payment-preview]');
   try{
    const total=cafeNonnegativeCents(field('total_amount').value);
    if(target.name==='cash_amount'){
     const cash=cafeNonnegativeCents(field('cash_amount').value);
     if(cash>total)throw Error('Cash cannot exceed court price.');
     field('whish_amount').value=((total-cash)/100).toFixed(2);
    }else{
     const whish=cafeNonnegativeCents(field('whish_amount').value);
     if(whish>total)throw Error('Whish cannot exceed court price.');
     field('cash_amount').value=((total-whish)/100).toFixed(2);
    }
    const cash=cafeNonnegativeCents(field('cash_amount').value);
    const whish=cafeNonnegativeCents(field('whish_amount').value);
    if(note)note.textContent='Cash '+money(cash)+' + Whish '+money(whish)+' = '+money(total)+'.';
   }catch(e){if(note)note.textContent=e.message;}
   return true;
  }

  if(!['booking_start_time','booking_duration_minutes','pickleball_player_count'].includes(target.name))return false;
  const form=target.closest?.('form[data-court-category]');
  if(!form)return false;
  const start=form.querySelector('[name="booking_start_time"]')?.value||'';
  const duration=form.querySelector('[name="booking_duration_minutes"]')?.value||'';
  const amountInput=form.querySelector('[name="amount"]');
  const note=form.querySelector('[data-court-price-note]');
  const players=form.dataset.courtCategory==='pickleball_courts'?
   Number(form.querySelector('[name="pickleball_player_count"]')?.value):4;
  if(form.dataset.courtCategory==='pickleball_courts'&&![2,4].includes(players)){
   if(note)note.textContent='Choose 2 or 4 players.';return true;
  }
  // Two-player bookings never display or submit player-paid markers 3 and 4.
  if(form.dataset.courtCategory==='pickleball_courts'){
   const markers=form.querySelectorAll('.cafe-new-marks .cafe-marks label');
   markers.forEach((marker,index)=>{
    const hidden=index>=players;
    marker.hidden=hidden;
    const box=marker.querySelector('input');
    if(hidden&&box)box.checked=false;
   });
   const heading=form.querySelector('.cafe-new-marks > span');
   if(heading)heading.textContent='Players paid ('+players+')';
  }
  if(!start||!duration){if(note)note.textContent='Choose a start time and duration to calculate a price.';return true;}
  try{
   const end=bookingEndTime(start,duration),overnight=bookingCrossesMidnight(start,end);
   const price=courtPriceCents(form.dataset.courtCategory,start,end,players);
   if(price!==null){
    if(amountInput)amountInput.value=(price/100).toFixed(2);
    if(note)note.textContent='Ends '+timeLabel(end)+(overnight?' next day':'')+
     (form.dataset.courtCategory==='pickleball_courts'?
      ' · '+players+' players at '+(price/players/100).toFixed(2)+' USD each (rackets included)':'')+
     ' · Suggested total '+(price/100).toFixed(2)+' USD. The amount remains editable.';
   }else if(note)note.textContent='Ends '+timeLabel(end)+(overnight?' next day':'')+' · No automatic rate for this duration/court type. Enter the price manually.';
  }catch(err){if(note)note.textContent=err.message;}
  return true;
 }
 function rememberFold(title,open){if(typeof title==='string')openGroups.set(title,Boolean(open));}
 function rememberNote(id,open){
  if(typeof id!=='string'||!rows.some(e=>e.id===id&&!e.voided_at&&categoryMap.get(e.category)?.kind==='court'))return;
  if(open)expandedCourtNotes.add(id);
  else{
   expandedCourtNotes.delete(id);
   if(editCourtNoteId===id)editCourtNoteId=null;
  }
 }
 function reset(){financialAttempts.reset();attentionRows=null;attentionError='';whishActualInput='';clearPdfShare();ledgerView='summary';ledgerViewChosen=false;requestNumber++;date=today();rows=[];plannedReservations=[];reservationSplits=[];matchpointPrimaryActive=false;matchpointSyncStatus=null;matchpointIssues=[];matchpointIssuesError='';reservationListError='';privatePayments=[];privateSessions=[];closingCash=null;whishRows=[];whishOpening=60;dayClosing=null;editCourtId=null;editCourtNoteId=null;expandedCourtNotes.clear();quickOpen=false;courtView='timetable';loaded=false;error='';loading=false;writing=false;lastSuccessfulLoadAt=null;courtSplits=[];courtMovements=[];splitEditId=null;scheduler.reset();}
 async function refreshMatchpointStatus(){
  const owner=api.getSession()?.user?.id;
  if(!owner)return;
  try{
   const result=await api.listAll('matchpoint_sync_status');
   if(api.getSession()?.user?.id!==owner)return;
   const previous=matchpointSyncStatus,next=result?.[0]||null;
   const changed=Boolean(previous?.last_bookings_at)!==Boolean(next?.last_bookings_at)||
    previous?.last_error!==next?.last_error||
    JSON.stringify(previous?.last_booking_conflicts||[])!==JSON.stringify(next?.last_booking_conflicts||[]);
   matchpointSyncStatus=next;
   matchpointPrimaryActive=Boolean(next?.last_bookings_at);
   scheduler.setMatchpointStatus(next);
   return changed;
  }catch{/* Keep the last successful status on transient failure. */}
 }
 return {page,load,action,submit,change,refreshMatchpointStatus,cancelPdfShare:clearPdfShare,courtPricePreview,rememberFold,rememberNote,reset,getDate:()=>date,getLedgerView:()=>ledgerView,bulkApproving:()=>Boolean(attentionBulk),dayLocked:()=>!canEdit(),
  searchSnapshot:()=>({date,transactions:loaded?rows:[],whish:loaded?whishRows:[],reservations:[...(loaded?plannedReservations:[]),...schedulerSearchRows(scheduler)]}),
  dashboardReservations:()=>({date,status:reservationListError||error?'unavailable':loaded?'ready':'loading',rows:loaded&&!reservationListError&&!error?plannedReservations:[]}),
  openBookingForm:(kind,sport,day)=>scheduler.openFromFinance(kind,sport,day),
  openBookingDay:day=>scheduler.openDay(day),openLoadedBooking:id=>scheduler.openLoaded(id),
  openSearchReservation:(id,sport,day)=>scheduler.openPlanned(id,sport,day),
  openSearchTransaction:async(id,day,source='cashbook')=>{
   if(setDate(day)||!loaded)await load();
   if(!(source==='whish'?whishRows:rows).some(r=>r.id===id&&!r.voided_at))throw Error('Transaction is no longer available.');
   ledgerView=source==='whish'?'whish':ledgerViewForCategory(rows.find(r=>r.id===id)?.category);
   if(ledgerView==='reservations')courtView='timetable';rerender();
    if(ledgerView==='reservations')await scheduler.load(false);
   const target=source==='whish'?[...document.querySelectorAll('[data-search-whish]')].find(el=>el.dataset.searchWhish===id):[...document.querySelectorAll('[data-search-transaction]')].find(el=>el.dataset.searchTransaction===id);
   if(!target)return;
   for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   target.classList.add('smart-search-target');target.scrollIntoView({block:'center',behavior:'instant'});
  },
  forgetPeople:()=>scheduler.forgetPeople(),refreshDebtMarkers:()=>scheduler.refreshDebtMarkers(),refreshPrivateBalancePreview:()=>scheduler.refreshPrivateBalancePreview(),schedulerPage:()=>scheduler.page(),schedulerLoad:force=>scheduler.load(force),schedulerMounted:()=>scheduler.isGridMounted(),
  isTimetableMounted:()=>ledgerView==='reservations'&&courtView==='timetable'&&scheduler.isGridMounted(),
  schedulerPointerDown:e=>scheduler.pointerDown(e),schedulerPointerMove:e=>scheduler.pointerMove(e),
  schedulerPointerUp:e=>scheduler.pointerUp(e),schedulerCancelDrag:()=>scheduler.cancelDrag(),schedulerPreviewEnd:(e,type)=>scheduler.previewEnd(e,type),schedulerKeyDown:e=>scheduler.keyDown(e),schedulerCloseEditor:()=>scheduler.closeEditor(),
   isTimetableMounted:()=>ledgerView==='reservations'&&courtView==='timetable'&&scheduler.isGridMounted()};
}
