// M4: view state is presentation-only. No persistence or network access.
export function accountLayoutMode(mode,hasSelection){return mode==='detail'&&hasSelection?'detail':'directory';}
export function scheduleAgendaItems(grid){
 return (grid?.columns||[]).flatMap(lane=>lane.bookings.map(item=>({...item,court:lane.court})))
 .sort((a,b)=>Number(a.topPx)-Number(b.topPx)||String(a.court).localeCompare(String(b.court))||String(a.id).localeCompare(String(b.id)));
}
export const ledgerSections=Object.freeze(['Court bookings','Products & rentals','Activities & other income','Client Private Sessions Payments','Payments & expenses','Whish wallet']);
