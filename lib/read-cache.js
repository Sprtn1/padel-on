// Session-memory only: cache exact queries on tables covered by staff_sync_events.
const TRACKED=new Set('audit_logs cafeteria_day_closings cafeteria_debt_entries cafeteria_debt_people cafeteria_finance_days cafeteria_finance_entries cafeteria_payable_payments cafeteria_payables cafeteria_shift_handovers cafeteria_todo_items consignment_items consignment_movements court_payment_cash_movements court_payment_splits initial_balances matchmakers matchpoint_sync_status nazih_games nazih_settlements order_catalog_items other_games other_players padel_court_reservations private_clients private_coaches private_ledger_entries reset_events team_games team_matches team_members tournament_activity_events tournament_registration_status tournament_shuffle_locks tournaments whish_ledger_entries whish_wallet_settings'.split(' '));
export function createReadCache({now=Date.now,ttl=300000,maxEntries=80}={}){
 const values=new Map(),tableGenerations=new Map();let generation=0,globalGeneration=0,active=false;
 const tableGeneration=table=>globalGeneration+":"+ (tableGenerations.get(table)||0);
 function invalidate(table){
  generation++;
  if(!table||!TRACKED.has(table)){globalGeneration++;tableGenerations.clear();values.clear();return}
  tableGenerations.set(table,(tableGenerations.get(table)||0)+1);
  for(const [key,entry] of values)if(entry.table===table)values.delete(key);
 }
 return {
  generation:table=>table?tableGeneration(table):generation,
  enable(value){active=Boolean(value)},
  invalidate,
  get(key,table){
   if(!active||!TRACKED.has(table))return;
   const entry=values.get(key);
   if(!entry||now()-entry.at>=ttl){values.delete(key);return}
   values.delete(key);values.set(key,entry);return structuredClone(entry.rows);
  },
  put(key,table,rows,epoch){
   if(!active||!TRACKED.has(table)||(typeof epoch==="string"?tableGeneration(table):generation)!==epoch||rows.length>10000)return;
   values.set(key,{table,rows:structuredClone(rows),at:now()});
   while(values.size>maxEntries)values.delete(values.keys().next().value);
  }
 };
}
