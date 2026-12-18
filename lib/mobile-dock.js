// Shared mobile shortcuts use the same route and permission checks as desktop.
const shortcuts=Object.freeze([
 ['dashboard','Home','grid','Overview'],['court-timetable','Courts','calendar','Court Timetable'],
 ['cafeteria-finances','Finance','wallet','Cafeteria Finances'],['debts','Debts','wallet','Cafeteria Debts'],['private-clients','Clients','users','Private Sessions'],['reminders','Reminders','clock','Reminders']
]);
export const MOBILE_DOCK_COUNT=shortcuts.length+1;
export function mobileDockIndex(tab){const i=shortcuts.findIndex(item=>item[0]===tab);return i<0?shortcuts.length:i;}
export function renderMobileDock(tab,icon,allowed,open=false){
 // Reminders are admin-only: unlike configurable staff shortcuts, omit the slot entirely.
 const visible=shortcuts.filter(([key])=>key!=='reminders'||allowed(key));
 const count=visible.length+1,position=visible.findIndex(([key])=>key===tab),index=position<0?visible.length:position;
 return '<nav class="po-mobile-dock" aria-label="Primary workspace shortcuts" data-dock-count="'+count+'" data-dock-index="'+index+'"><span class="po-mobile-dock-indicator" aria-hidden="true" style="--po-dock-left:'+(index*100/count)+'%"></span>'+
 visible.map(([key,label,glyph,title])=>'<button type="button" class="po-mobile-dock-item'+(key===tab?' active':'')+'" data-tab="'+key+'" aria-label="'+title+'" aria-current="'+(key===tab?'page':'false')+'"'+(allowed(key)?'':' disabled')+'>'+icon(glyph)+'<span>'+label+'</span></button>').join('')+
 '<button type="button" class="mobile-menu-toggle po-mobile-dock-item'+(index===visible.length?' active':'')+'" data-action="mobile-menu-toggle" aria-label="Open all sections" aria-controls="mobile-drawer" aria-expanded="'+open+'">'+icon('menu')+'<span>More</span></button></nav>';
}

export function renderMobileExtraLinks(tab,icon,allowed,scope='drawer'){
 const links=[['order-counter','Order Counter','list'],['reem-items',"Reem's Items List",'package'],['cluba-usage','ClubA Usage','package']].filter(([key])=>allowed(key));
 if(!links.length)return '';
 return '<section class="po-nav-section" aria-labelledby="po-nav-order-tools-'+scope+'"><h2 class="po-nav-heading" id="po-nav-order-tools-'+scope+'">Ordering tools</h2><div class="po-nav-items">'+links.map(([key,title,glyph])=>'<button type="button" class="nav-item '+(key===tab?'active':'')+'" data-tab="'+key+'" aria-current="'+(key===tab?'page':'false')+'">'+icon(glyph)+'<span>'+title+'</span></button>').join('')+'</div></section>';
}
