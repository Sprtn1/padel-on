// V3 region renderer: compare source markup, not runtime-mutated DOM.
// No data fetching, routing, permissions, or business logic belongs here.
function sameKind(a,b){return Boolean(a&&b&&a.nodeType===b.nodeType&&(a.nodeType!==1||(a.localName===b.localName&&a.namespaceURI===b.namespaceURI)));}
function syncAttributes(live,previous,next){
 for(const attr of previous.attributes)if(!next.hasAttribute(attr.name))live.removeAttribute(attr.name);
 for(const attr of next.attributes)if(previous.getAttribute(attr.name)!==attr.value)live.setAttribute(attr.name,attr.value);
}
// The shell has a stable structure. If permissions change a navigation group,
// replace only that group's children, not the surrounding shell.
function patchShell(live,previous,next){
 if(!sameKind(live,next)||!sameKind(previous,next)){live.replaceWith(next.cloneNode(true));return;}
 if(next.nodeType!==1){if(previous.nodeValue!==next.nodeValue)live.nodeValue=next.nodeValue;return;}
 syncAttributes(live,previous,next);
 if(previous.innerHTML===next.innerHTML)return;
 const before=[...previous.childNodes],after=[...next.childNodes],actual=[...live.childNodes];
 if(before.length!==after.length||actual.length!==before.length||after.some((n,i)=>!sameKind(n,before[i])||!sameKind(n,actual[i])||(n.nodeType===1&&n.getAttribute('data-tab')!==before[i].getAttribute('data-tab')))){
  live.replaceChildren(...after.map(n=>n.cloneNode(true)));return;
 }
 after.forEach((n,i)=>patchShell(actual[i],before[i],n));
}
// ClubA same-month changes replace only changed data regions; untouched forms
// retain their DOM, input values, focus and scroll state.
export function patchClubARegions(live,previous,next){
 if([live,previous,next].some(node=>node.getAttribute('data-page')!=='cluba-usage'))return false;
 const a=live.querySelector('.cluba-sections'),b=previous.querySelector('.cluba-sections'),c=next.querySelector('.cluba-sections');
 if(!a||!b||!c||b.dataset.clubaMonth!==c.dataset.clubaMonth||a.dataset.clubaMonth!==c.dataset.clubaMonth)return false;
 const old=[...b.children],fresh=[...c.children],actual=[...a.children];
 const key=node=>node?.getAttribute('data-cluba-region');
 if(old.length!==fresh.length||actual.length!==old.length||fresh.some((node,i)=>!key(node)||key(node)!==key(old[i])||key(node)!==key(actual[i])))return false;
 const outside=tree=>[...tree.children].filter(node=>!node.matches('.cluba-sections')).map(node=>node.outerHTML).join('');
 if(outside(previous)!==outside(next))return false;
 for(let i=0;i<fresh.length;i++)if(old[i].outerHTML!==fresh[i].outerHTML)actual[i].replaceWith(fresh[i].cloneNode(true));
 return true;
}
export function createWorkspaceRenderer(root){
 let previous=null;
 const parse=html=>{const template=root.ownerDocument.createElement('template');template.innerHTML=html;return template.content;};
 const required=['.app-layout','.sidebar','.main','.topbar','.workspace','.po-mobile-dock','#mobile-drawer','#modal-root'];
 const exists=tree=>Boolean(tree&&required.every(selector=>tree.querySelector(selector)));
 const get=(tree,selector)=>tree.querySelector(selector);
 function reset(){previous=null;}
 function render(html,{forceModal=false}={}){
  const next=parse(html);
  if(!exists(next))throw Error('Invalid staff workspace markup');
  if(!exists(root)||!exists(previous)){
   root.replaceChildren(next.cloneNode(true));previous=next;return {mounted:true,workspaceChanged:true,modalChanged:true,searchChanged:true};
  }
  // Keep the layout, sidebar, main, header, dock, workspace and drawer identities.
  for(const selector of ['.app-layout','.main']){
   syncAttributes(get(root,selector),get(previous,selector),get(next,selector));
  }
  for(const selector of ['.sidebar','.topbar','.po-mobile-dock','#mobile-drawer']){
   patchShell(get(root,selector),get(previous,selector),get(next,selector));
  }
  const workspace=get(root,'.workspace'),oldWorkspace=get(previous,'.workspace'),newWorkspace=get(next,'.workspace');
  syncAttributes(workspace,oldWorkspace,newWorkspace);
  const workspaceChanged=oldWorkspace.getAttribute('data-page')!==newWorkspace.getAttribute('data-page')||oldWorkspace.innerHTML!==newWorkspace.innerHTML;
  if(workspaceChanged&&!patchClubARegions(workspace,oldWorkspace,newWorkspace))workspace.replaceChildren(...[...newWorkspace.childNodes].map(n=>n.cloneNode(true)));
  const modal=get(root,'#modal-root'),oldModal=get(previous,'#modal-root'),newModal=get(next,'#modal-root');
  const modalChanged=forceModal||oldModal.innerHTML!==newModal.innerHTML||Boolean(modal.firstElementChild)!==Boolean(newModal.firstElementChild);
  if(modalChanged)modal.replaceChildren(...[...newModal.childNodes].map(n=>n.cloneNode(true)));
  const searchSelector='.global-search-layer',search=get(root,searchSelector),oldSearch=get(previous,searchSelector),newSearch=get(next,searchSelector);
  const searchChanged=Boolean(search)!==Boolean(newSearch)||oldSearch?.outerHTML!==newSearch?.outerHTML;
  if(searchChanged){if(search&&newSearch)search.replaceWith(newSearch.cloneNode(true));else if(search)search.remove();else if(newSearch)root.append(newSearch.cloneNode(true));}
  previous=next;
  return {mounted:false,workspaceChanged,modalChanged,searchChanged};
 }
 return {render,reset};
}
