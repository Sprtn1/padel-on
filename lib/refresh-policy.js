// A visible page is active even if staff are only looking at the display.
export const STAFF_SYNC_IDLE_MS=120_000; // retained for compatibility with older callers/tests
export function isStaffSyncActive({visible,online}){
 return Boolean(visible&&online);
}

// Feed indexes match refreshStaffData in app.js. Shared data stays current for navigation
// and global search; independent pages are loaded on entry rather than prefetched.
const PAGE_FEEDS=Object.freeze({
 dashboard:[1,2,5,6,8], 'court-timetable':[0,13], 'cafeteria-finances':[2,13],
 'cafeteria-payments':[3], tournament:[4], 'private-clients':[5,13], debts:[6],
 consignment:[7], reports:[1,5,6,9], team:[1,10], other:[1], finance:[1],
 activity:[1], settings:[1,5,6], 'order-counter':[11], 'reem-items':[12]
});
const SHARED=['staff_profiles','team_members','initial_balances','team_matches','team_games','reset_events','other_players','other_games','nazih_games','nazih_settlements','matchmakers'];
const COURTS=['padel_court_reservations','court_payment_splits','court_payment_cash_movements','matchpoint_sync_status'];
const CASH=[...COURTS,'cafeteria_finance_days','cafeteria_finance_entries','cafeteria_day_closings','cafeteria_shift_handovers','whish_ledger_entries','whish_wallet_settings'];
const PRIVATE=['private_clients','private_coaches','private_ledger_entries'];
const DEBTS=['cafeteria_debt_people','cafeteria_debt_entries'];
const PAYABLES=['cafeteria_payables','cafeteria_payable_payments','cafeteria_todo_items'];
const TOURNAMENT=['tournaments','tournament_activity_events','tournament_registration_status','tournament_shuffle_locks'];
const STOCK=['consignment_items','consignment_movements'];
// cafeteria_pos_settings signals product/rate changes and club_settings price changes; no shared feed reloads for them.
export const ALL=[...SHARED,...CASH,...PRIVATE,...DEBTS,...PAYABLES,...TOURNAMENT,...STOCK,'audit_logs','order_catalog_items','cafeteria_pos_settings','club_settings'];
const DEPENDENCIES=[
 COURTS, [...SHARED,'padel_court_reservations','audit_logs'], [...CASH,...PRIVATE],
 PAYABLES, TOURNAMENT, [...PRIVATE,'padel_court_reservations'], DEBTS, STOCK,
 [...CASH,...PRIVATE,...DEBTS,...PAYABLES,...STOCK,...SHARED],
 [...CASH,...PRIVATE,...DEBTS,...PAYABLES,...STOCK,...SHARED],
 SHARED,['order_catalog_items'],['order_catalog_items'],[...DEBTS,'private_clients','private_ledger_entries']
];
export function staffRefreshFeedIndexes(tab,tables,searchOpen=false){
 const visible=new Set([...(PAGE_FEEDS[tab]||[1]),1]);
 if(searchOpen){visible.add(5);visible.add(6);}
 // Missing or unrecognized table information is a conservative catch-up.
 if(!tables||!tables.length||tables.some(t=>!ALL.includes(t)))return [...visible];
 if(tables.includes('staff_profiles'))return [...visible];
 return [...visible].filter(index=>tables.some(t=>DEPENDENCIES[index].includes(t)));
}

// Selective reads are safe only once a complete initial dataset exists.
export function shouldReadDataset({background=false,loaded=false,tables=null,table,dependencies=[],knownTables=[]}){
 if(!background||!loaded||!Array.isArray(tables)||!tables.length||tables.includes('staff_profiles')||tables.some(t=>!knownTables.includes(t)))return true;
 return tables.includes(table)||dependencies.some(t=>tables.includes(t));
}

// Complete commission history is required on these pages, but not on unrelated workspaces.
export const needsMatchmakingHistory=tab=>['dashboard','finance','reports','activity'].includes(tab);
export const affectsMatchmakingHistory=table=>!table||!ALL.includes(table)||['nazih_games','nazih_settlements','padel_court_reservations','staff_profiles'].includes(table);

// These workspace forms write their own ledgers, not team/matchmaking records.
// Unknown forms or an unexpected host page keep the conservative full refresh.
export function accountMutationRefresh(save,tab,editing=false){
 // The save returns the changed person, which app.js puts straight into the loaded list.
 if(save==='save-coach'||save==='save-matchmaker')return {kind:'local',tables:[]};
 if(tab==='private-clients'){
  if(save==='save-private-client')return {kind:'private',tables:['private_clients']};
  if(save==='clear-private-balance')return {kind:'private',tables:['private_ledger_entries']};
  if(['save-private-session','save-private-deposit','close-private-balance','void-private-entry'].includes(save))
   return {kind:'private',tables:['private_clients','private_ledger_entries']};
  if(save==='correct-private-training')return {kind:'private',tables:['private_clients','private_ledger_entries','padel_court_reservations']};
 }
 if(tab==='debts'){
  if(save==='save-debt-person')return {kind:'debt',tables:editing?['cafeteria_debt_people']:['cafeteria_debt_people','cafeteria_debt_entries']};
  if(['save-debt-charge','save-debt-payment','void-debt-entry'].includes(save))
   return {kind:'debt',tables:['cafeteria_debt_people','cafeteria_debt_entries']};
 }
 return null;
}
// Explicit refresh evicts the visible workspace's queries, including its debt
// marker dependencies. Other pages retain the previous conservative behavior.
export function manualAccountRefreshTables(tab){
 if(tab==='private-clients')return [...PRIVATE,'padel_court_reservations',...DEBTS];
 if(tab==='debts')return [...DEBTS];
 return null;
}

// A direct link into an independent workspace does not need team or commission
// data. The shared records are loaded on demand for these pages and global search.
export const needsSharedData=tab=>['dashboard','team','other','finance','activity','reports','settings'].includes(tab);
export function balanceReminderReads(tab,tables){
 const onCourt=['court-timetable','cafeteria-finances'].includes(tab);
 const relevant=onCourt||tab==='private-clients';
 const all=!Array.isArray(tables)||!tables.length||tables.includes('staff_profiles')||tables.some(t=>!ALL.includes(t));
 return {
  debt:relevant&&(all||tables.some(t=>DEBTS.includes(t))),
  privateBalance:onCourt&&(all||tables.some(t=>['private_clients','private_ledger_entries'].includes(t)))
 };
}
// Status timestamps do not change amounts, reservations or permissions.
export function matchpointStatusOnly(tables){
 return Array.isArray(tables)&&tables.includes('matchpoint_sync_status')&&tables.every(t=>['matchpoint_sync_status','audit_logs'].includes(t));
}
export function agendaNeedsRefresh(tables){
 return !Array.isArray(tables)||!tables.length||tables.some(t=>!ALL.includes(t)||['padel_court_reservations','staff_profiles'].includes(t));
}
// Collapse a burst of individual sync events while bounding visible staleness.
export const revisionBurstDue=(firstAt,now)=>Math.min(firstAt+1500,now+350);

export function shiftNeedsRefresh(tables){
 return !Array.isArray(tables)||!tables.length||tables.some(t=>!ALL.includes(t)||['cafeteria_shift_handovers','staff_profiles'].includes(t));
}
