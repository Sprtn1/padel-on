// Hash-only routes work with GitHub Pages and do not expose record identifiers.
export const PAGE_HASHES=Object.freeze({
 dashboard:'overview',
 'court-timetable':'court-timetable',reminders:'reminders',
 'cafeteria-finances':'cafeteria-finances',
 'cafeteria-payments':'cafeteria-payments',
 debts:'debts',consignment:'consignment','cafeteria-products':'cafeteria-products','private-clients':'private-clients',
 team:'team',other:'other',finance:'matchmaking',
 tournament:'tournament',activity:'activity',reports:'reports','top-days':'top-days','court-heatmap':'court-heatmap',users:'users',settings:'settings',logs:'logs',
 'order-counter':'order-counter','reem-items':'reem-items','cluba-usage':'cluba-usage'
});
const HASH_TABS=Object.fromEntries(Object.entries(PAGE_HASHES).map(([tab,slug])=>[slug,tab]));
const ALIASES=Object.freeze({
 dashboard:'dashboard','cafeteria-debts':'debts','private-sessions':'private-clients',
 'team-members':'team','other-benefits':'other',
 finance:'finance','tournament-management':'tournament',tournaments:'tournament',
 'game-activity':'activity'
});
export function hashForTab(tab){return '#'+(PAGE_HASHES[tab]||'overview');}
export function tabFromHash(hash){
 const raw=String(hash??'').toLowerCase();
 if(/^#tournament\/(?:new|[a-z0-9][a-z0-9_-]{0,99}(?:\/(?:overview|participants|payments|groups|rounds|rankings|final|activity|settings|exports))?)$/.test(raw))return 'tournament';
 const slug=raw.replace(/^#/,'');
 return Object.hasOwn(HASH_TABS,slug)?HASH_TABS[slug]:
  Object.hasOwn(ALIASES,slug)?ALIASES[slug]:null;
}
export function canAccessTab(tab,role,remindersAllowed=false){
 return (role==='staff'||role==='admin')&&Object.hasOwn(PAGE_HASHES,tab)&&
  (!['cafeteria-payments','cafeteria-products','users','logs'].includes(tab)||role==='admin')&&(tab!=='reminders'||role==='admin'||remindersAllowed===true);
}
export function resolveTabFromHash(hash,role,remindersAllowed=false){
 const tab=tabFromHash(hash);
 return canAccessTab(tab,role,remindersAllowed)?tab:'dashboard';
}
