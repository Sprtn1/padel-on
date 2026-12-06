// Cosmetic feedback for explicit local filter interactions only.
const GROUPS=[
 ['team',['team-search','team-category','team-filter','team-sort'],'.team-sections'],
 ['other',['other-search','other-filter','other-sort'],'.ob-desktop-table,.ob-mobile-list,.ob-empty'],
 ['private-clients',['private-client-search','private-client-filter','private-client-sort','private-show-archived','private-reset-filters'],'.private-client-list'],
 ['debts',['debt-search','debt-filter'],'.debt-people-list'],
 ['activity',['activity-search'],'.data-table-wrap'],
 ['consignment',['consign-search','consign-category','consign-filter'],'.inv-table-panel .data-table-wrap'],
 ['cafeteria-payments',['cpay-search','cpay-filter'],'.cpay-list'],
 ['order-counter',['order-search','order-filter'],'.order-catalog'],
 ['reem-items',['reem-search','reem-filter'],'.order-catalog'],
 ['tournament',['tm-payment-search','tm-payment-status'],'.tm-payment-table-scroll']
];
export function resultSelector(page,control){
 return GROUPS.find(([tab,ids])=>tab===page&&ids.includes(control))?.[2]||null;
}
function visibleResults(workspace,selector){
 return [...workspace.querySelectorAll(selector)].filter(node=>node.getClientRects().length);
}
function signature(nodes){
 return JSON.stringify(nodes.map(node=>[node.childElementCount,node.textContent]));
}
export function createInteractionMotion({play,clock=()=>performance.now(),schedule=queueMicrotask}={}){
 let pending=null,lastPlayed=-Infinity;
 function begin(event,workspace,focused){
  const target=event.target;
  if(!event.isTrusted||!workspace||!target)return;
  const control=event.type==='click'?target.closest?.('[data-action]'):target;
  if(!control||!workspace.contains(control))return;
  const key=event.type==='click'?control.dataset.action:control.id;
  const selector=resultSelector(workspace.dataset.page,key);
  if(!selector)return;
  const ticket={page:workspace.dataset.page,selector,before:signature(visibleResults(workspace,selector)),focusId:event.type==='change'&&focused===control?control.id:null};
  pending=ticket;
  schedule(()=>{if(pending===ticket)pending=null;});
 }
 function take(){const ticket=pending;pending=null;return ticket;}
 function finish(ticket,workspace,{animate=false,restoreFocus}={}){
  if(!ticket||!workspace||workspace.dataset.page!==ticket.page)return;
  if(ticket.focusId)restoreFocus?.(ticket.focusId);
  if(!animate)return;
  const nodes=visibleResults(workspace,ticket.selector);
  if(!nodes.length||signature(nodes)===ticket.before||clock()-lastPlayed<180)return;
  lastPlayed=clock();
  for(const node of nodes.slice(0,3))play?.(node,[{opacity:.88},{opacity:1}],180);
 }
 function reset(){pending=null;lastPlayed=-Infinity;}
 return {begin,take,finish,reset};
}
