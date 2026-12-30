// Shared court payment accounting. Amounts are always integer USD cents.
// A split allocates the entire court price between Cash and Whish; no court debt.
// Legacy unsplit financial entries retain their original cashbook treatment.
export const isCourtCategory=category=>['padel_courts','pickleball_courts','basketball_courts'].includes(category);
export const courtCashAdjustment=rows=>(rows||[]).reduce((n,row)=>{
 const cents=Number(row.cash_delta_cents);
 if(!Number.isSafeInteger(cents))throw Error('Invalid court payment cash adjustment.');
 return n+cents;
},0);

// A price of 0 is a free reservation: only an administrator can save one (also enforced by the database).
export const FREE_PRICE_ADMIN_ONLY='Only an administrator can set a reservation price to 0.';
export function courtAllocation(total,cash,whish,unpaid=0,{free=false}={}){
 const values=[total,cash,whish,unpaid].map(Number);
 if(values.some(n=>!Number.isSafeInteger(n)||n<0)||values[0]<(free?0:1)||values[0]>100000000000||
  values[3]!==0||values[1]+values[2]!==values[0])
  throw Error('Cash + Whish must equal the court price. Courts have no unpaid balance.');
 return {amount_cents:values[0],cash_cents:values[1],whish_cents:values[2],unpaid_cents:0};
}
// Categorize dated Cash changes by the underlying booking's actual sport,
// including refunds, voided splits, and bookings for a different service day.
// Never default an unknown source to Padel: doing so corrupts the Arabic PDF.
export function categorizeCourtCashMovements(movements=[],splits=[],ledgerRows=[],reservations=[]){
 const splitsById=new Map(splits.map(split=>[split.id,split]));
 const ledgerById=new Map(ledgerRows.map(row=>[row.id,row]));
 const reservationsById=new Map(reservations.map(row=>[row.id,row]));
 const sportCategory={padel:'padel_courts',pickleball:'pickleball_courts',basketball:'basketball_courts'};
 return movements.map(movement=>{
  const split=splitsById.get(movement.split_id);
  if(!split)throw Error('Court payment source is missing. Refresh before closing or exporting the day.');
  const booking=split.source_kind==='reservation'?reservationsById.get(split.source_id):null;
  const category=split.source_kind==='ledger'?ledgerById.get(split.source_id)?.category:
   booking?sportCategory[booking.sport||'padel']:null;
  if(!isCourtCategory(category))
   throw Error('Court payment sport could not be verified. Refresh before closing or exporting the day.');
  return {...movement,court_category:category};
 });
}
export function courtCashWhishRemainder(total,entered,changed='whish'){
 const amount=Number(total),part=Number(entered);
 if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(part)||part<0||part>amount)
  throw Error('Cash and Whish must be between zero and the court price.');
 return changed==='cash'?{cash_cents:part,whish_cents:amount-part}:
  {cash_cents:amount-part,whish_cents:part};
}
export function courtSplitDisplay(total,split,legacy=true){
 if(split)return courtAllocation(split.amount_cents,
  Number(split.cash_cents)+Number(split.unpaid_cents||0),split.whish_cents,0,{free:true});
 return {amount_cents:Number(total)||0,cash_cents:Number(total)||0,whish_cents:0,unpaid_cents:0,legacy:!!legacy};
}
export function courtPaymentBreakdown(splits=[],lookups=new Map()){
 return splits.map(s=>{
  const title=lookups.get(s.source_kind+':'+s.source_id)||'Court booking';
  return {...courtAllocation(s.amount_cents,
    Number(s.cash_cents)+Number(s.unpaid_cents||0),s.whish_cents,0,{free:true}),
   id:s.id,source_kind:s.source_kind,source_id:s.source_id,
   payment_date:s.payment_date,name:title};
 });
}
export const courtSplitAmountText=cents=>(Number(cents)/100).toFixed(2);
export function courtSplitFormFields({total,split,legacy=true}){
 const initial=courtSplitDisplay(total,split,legacy);
 return [
  {name:'total_amount',label:'Total court price ($)',value:courtSplitAmountText(initial.amount_cents)},
  {name:'cash_amount',label:'Cash received ($)',value:courtSplitAmountText(initial.cash_cents)},
  {name:'whish_amount',label:'Whish ($)',value:courtSplitAmountText(initial.whish_cents)}
 ];
}

// Form-only shortcuts. They never record receipts until the existing Save action.
export function applyCourtPaymentPreset(form,mode,parseCents){
 if(!['cash','whish','half','free'].includes(mode))throw Error('Unknown payment allocation.');
 const field=name=>form?.querySelector('[name="'+name+'"]');
 const totalField=field('total_amount'),cashField=field('cash_amount'),whishField=field('whish_amount');
 if(!totalField||!cashField||!whishField)throw Error('Open the court payment editor first.');
 if(mode==='free')totalField.value=courtSplitAmountText(0);
 const total=parseCents(totalField.value);
 const cash=mode==='cash'?total:mode==='half'?Math.ceil(total/2):0;
 const allocation=courtCashWhishRemainder(total,cash,'cash');
 cashField.value=courtSplitAmountText(allocation.cash_cents);
 whishField.value=courtSplitAmountText(allocation.whish_cents);
 if(form.dataset)form.dataset.debtDraft='true';
 return whishField;
}
export function unchangedCourtPayment(split,allocation){
 return !!split&&['amount_cents','cash_cents','whish_cents','unpaid_cents'].every(key=>Number(split[key]||0)===Number(allocation[key]||0));
}
