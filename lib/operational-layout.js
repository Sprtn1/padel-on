// M4: view state is presentation-only. No persistence or network access.
export function accountLayoutMode(mode,hasSelection){return mode==='detail'&&hasSelection?'detail':'directory';}
export function scheduleAgendaItems(grid){
 return (grid?.columns||[]).flatMap(lane=>lane.bookings.map(item=>({...item,court:lane.court})))
 .sort((a,b)=>Number(a.topPx)-Number(b.topPx)||String(a.court).localeCompare(String(b.court))||String(a.id).localeCompare(String(b.id)));
}
export const ledgerSections=Object.freeze(['Court bookings','Products & rentals','Activities & other income','Client Private Sessions Payments','Payments & expenses','Whish wallet']);

export const WORKSPACES=Object.freeze({
 'private-clients':Object.freeze([['clients','Clients'],['schedule','Schedule'],['history','History'],['bundles','Bundle Expiry']]),
 debts:Object.freeze([['accounts','Accounts'],['transactions','Transactions']]),
 reports:Object.freeze([['overview','Income vs Expenses'],['padel','Padel'],['club-a','Club A'],['cafeteria','Cafeteria'],['finances','Finances'],['operations','Operations'],['accounts','Accounts'],['analytics','Analytics'],['compare','Compare']]),
 settings:Object.freeze([['club','Club'],['accounts','Accounts'],['commissions','People'],['prices','Prices'],['setup','Club setup'],['ordering','Ordering'],['whatsapp','WhatsApp'],['account','My account'],['device','This device'],['diagnostics','Diagnostics'],['help','Help']]),
 'cafeteria-finances':Object.freeze([['sell','Sell'],['summary','Daily summary'],['reservations','Reservations'],['transactions','Transactions'],['whish','Whish wallet']])
});
export function workspaceOptions(page,{admin=true,ordering=true,sell=false,basic=false}={}){
 const list=(WORKSPACES[page]||[]).filter(([key])=>page!=='cafeteria-finances'||key!=='sell'||sell);
 return page==='settings'?list.filter(([key])=>key==='account'||key==='device'||key==='help'||(key==='whatsapp'?admin||!basic:key==='ordering'?ordering:admin)):list;
}
export function workspaceMode(page,value,permissions){
 const list=workspaceOptions(page,permissions);return list.some(([id])=>id===value)?value:list[0]?.[0]||'';
}
export function workspaceTabs(page,value,{admin=true,ordering=true,sell=false,basic=false,action='workspace-view'}={}){
 const list=workspaceOptions(page,{admin,ordering,sell,basic}),mode=workspaceMode(page,value,{admin,ordering,sell,basic});
 return '<nav class="po-workspace-tabs" aria-label="Page sections">'+list.map(([id,label])=>'<button type="button" data-action="'+action+'" data-view="'+id+'" aria-pressed="'+(id===mode)+'">'+label+'</button>').join('')+'</nav>';
}
export function ledgerViewForCategory(category){return ['padel_courts','pickleball_courts','basketball_courts'].includes(category)?'reservations':'transactions';}
export function fullReportReady({metrics,financial,comparison=false,compareMetrics,compareFinancial,monthly=false,accountsReady=false,loading=false}){
 return Boolean(!loading&&metrics&&financial&&(!comparison||(compareMetrics&&compareFinancial))&&(!monthly||accountsReady));
}
