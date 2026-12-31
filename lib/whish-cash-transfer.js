// Whish money moved into the cash box (Jad, 2026-12-31). It is in the closing
// cash count but it is not a sale, so Goods Sold must not include it. The part
// matched by Goods Sold paid through Whish the same day is a real sale: it
// moves with the cash and stays in Goods Sold, exactly as on the Arabic PDF.
const key=name=>String(name??'').trim().toLocaleLowerCase('en');
const WHISH_TRANSFER_NAMES=new Set(['transfer from whish to miscellaneous cash box','خروج إلى صندوق متفرقات']);
const WHISH_GOODS_NAMES=new Set(['goods sold','مبيع متفرقات']);
export const isWhishCashTransfer=name=>WHISH_TRANSFER_NAMES.has(key(name));
export const isWhishGoodsSold=name=>WHISH_GOODS_NAMES.has(key(name));
// Splits one day's transfer into the part that was a Whish sale and the rest.
export function splitWhishTransfer(transferCents,whishGoodsCents){
 const sold=Math.min(transferCents,Math.max(0,whishGoodsCents));
 return {sold,moved:transferCents-sold};
}
// Whish ledger rows of any days -> cents to leave out of Goods Sold on that date.
export function whishMovedToCash(rows,date){
 let transfer=0,goods=0;
 for(const e of rows||[]){
  if(e.voided_at||e.source_cafeteria_debt_entry_id||e.entry_date!==date)continue;
  if(e.entry_type==='withdrawal'&&isWhishCashTransfer(e.name))transfer+=Number(e.amount_cents||0);
  else if(e.entry_type==='deposit'&&isWhishGoodsSold(e.name))goods+=Number(e.amount_cents||0);
 }
 return splitWhishTransfer(transfer,goods).moved;
}
