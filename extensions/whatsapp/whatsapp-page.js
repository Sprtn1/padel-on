// WhatsApp Web UI handoff. This is intentionally conservative: only interact
// with visible contact search controls, verified chat headers and the draft box.
// No history reading, internal WhatsApp APIs, contact changes or Send clicks.
(() => {
 'use strict';
 const api=globalThis.browser||globalThis.chrome;
 const KIND='padel-on-whatsapp-prepare-v3';
 const PING='padel-on-whatsapp-ping-v3';
 const fallback=(reason='unknown')=>({status:'fallback',reason});
 const BLOCKED={status:'blocked',reason:'draft'};
 const PARTIAL={status:'blocked',reason:'partial'};
 const prepared={status:'prepared'};
 const shown=node=>!!node&&node.isConnected&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden';
 const first=(root,selectors)=>selectors.map(selector=>[...root.querySelectorAll(selector)].find(shown)).find(Boolean);
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const norm=value=>String(value??'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ');
 const phoneLabel=(value,phone)=>{
  let s=String(value??'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).trim().replace(/^(?:chat with|message|phone number)\s*:?\s+/i,'');
  if(!/^\+?[\d][\d\s().-]{5,25}$/.test(s))return false;
  return s.replace(/\D/g,'').replace(/^00/,'')===phone;
 };
 function numberIn(node,phone){
  if(!shown(node))return false;
  return [node,...node.querySelectorAll('[title],span,div[dir],div[aria-label],[aria-label],[data-testid="contact-info-phone-number"],a[href^="tel:"]')]
   .filter(shown).some(n=>[n.getAttribute('title'),n.getAttribute('aria-label'),n.getAttribute('href')?.replace(/^tel:/,''),n.children.length?null:n.textContent].some(v=>phoneLabel(v,phone)));
 }
 const main=()=>document.querySelector('#main');
 const header=()=>main()?.querySelector('header');
 const composer=()=>{const root=main();return root&&first(root,['footer [contenteditable="true"][role="textbox"]','footer [contenteditable="true"][data-lexical-editor="true"]','footer [contenteditable="true"]']);};
 const chatTitle=h=>h&&first(h,['[data-testid="conversation-info-header-chat-title"]','[data-testid="conversation-info-header"] span[title]','span[title]']);
 function chatPhone(phone){
  const h=header(),title=chatTitle(h);
  return !!(title&&numberIn(title,phone)||h&&[h.getAttribute('aria-label'),h.getAttribute('title')].some(v=>phoneLabel(v,phone)));
 }
 function waitFor(find,until){
  return (async()=>{do{const value=find();if(value)return value;if(performance.now()>=until)return null;await pause(75);}while(true);})();
 }
 function click(node){if(!shown(node))return false;node.click();return true;}
 function write(box,value,replace=false){
  if(!shown(box))return false;
  box.focus();
  if(box.tagName==='INPUT'||box.tagName==='TEXTAREA'){
   if(!replace)return false;
   const proto=box.tagName==='INPUT'?HTMLInputElement.prototype:HTMLTextAreaElement.prototype;
   Object.getOwnPropertyDescriptor(proto,'value').set.call(box,value);
   box.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));
   return box.value===value;
  }
  if(box.getAttribute('contenteditable')!=='true')return false;
  const selection=window.getSelection(),range=document.createRange();
  range.selectNodeContents(box);
  if(!replace)range.collapse(false);
  selection.removeAllRanges();selection.addRange(range);
  // insertText dispatches a real editor input transaction, not an Enter/send event.
  document.execCommand('insertText',false,value);
  return true;
 }
 const inputText=box=>box.tagName==='INPUT'||box.tagName==='TEXTAREA'?box.value:box.innerText;
 function fill(phone,text,verified){
  if(!verified()||!composer())return fallback('composer-unverified');
  const box=composer(),before=norm(inputText(box));
  if(before===norm(text))return prepared;
  if(before.trim())return BLOCKED;
  // No asynchronous gap between verifying the recipient and inserting the draft.
  if(!verified()||box!==composer())return fallback('composer-unverified');
  try{if(!write(box,text,false))return PARTIAL;}catch{return PARTIAL;}
  const after=norm(inputText(box));
  // A partial insertion is never replaced with a navigation or declared prepared.
  return after===norm(text)||after===norm(text)+'\n'?prepared:after.trim()?PARTIAL:fallback('draft-input');
 }
 function newChatButton(){
  const side=document.querySelector('#side')||document.body;
  const selectors=['button[aria-label="New chat"]','button[title="New chat"]','[role="button"][aria-label="New chat"]','[aria-label="New chat"]','[data-icon="new-chat-outline"]','[data-icon="new-chat"]','[data-testid="new-chat"]','[data-testid="chat"]'];
  const b=first(side,selectors)||first(document,selectors);
  return b?.closest('button,[role="button"]')||b;
 }
 const drawerSelectors='[data-testid="new-chat-drawer"],[data-testid="new-chat-panel"],[role="dialog"][aria-label="New chat"],[data-testid="drawer-left"],#side,aside,[role="complementary"]';
 function contactDrawer(){
  return first(document,['[data-testid="new-chat-drawer"]','[data-testid="new-chat-panel"]','[role="dialog"][aria-label="New chat"]','[data-testid="drawer-left"]'])||document.querySelector('#side');
 }
 const searchSelectors=['[aria-label="Search name or number"]','[aria-label="Search contacts"]','[placeholder="Search name or number"]','[title="Search name or number"]','[data-testid="contact-search-input"]','[data-testid="search-input"] input','[data-testid="search-input"] [contenteditable="true"]','[aria-label="Search input textbox"][contenteditable="true"]','[role="textbox"][contenteditable="true"]','input[type="search"]','input[aria-label*="Search"]','[contenteditable="true"]'];
 function searchBox(root){
  if(!root||root===main())return null;
  return searchSelectors.map(selector=>[...root.querySelectorAll(selector)].find(n=>shown(n)&&!main()?.contains(n)&&n.matches('input,textarea,[contenteditable="true"]'))).find(Boolean)||null;
 }
 function contactSearch(){
  const root=contactDrawer(),box=searchBox(root);
  // Some layouts put New chat in a different pane. Only consider explicitly
  // labelled contact-search fields outside the active conversation.
  const exact=first(document,searchSelectors.slice(0,8));
  const chosen=box|| (exact&&!main()?.contains(exact)&&exact.matches('input,textarea,[contenteditable="true"]')?exact:null);
  if(!chosen)return null;
  return {box:chosen,root:chosen.closest(drawerSelectors)||root};
 }
 const rowSelectors='[data-testid="contact-list-item"],[data-testid="cell-frame-container"],[role="option"],[role="listitem"],[role="row"]';
 function candidates(root,phone,search){
  if(!root)return null;
  const rows=[...root.querySelectorAll(rowSelectors)].filter(shown)
   .filter(n=>!n.contains(search)&&!main()?.contains(n))
   .filter(n=>!n.parentElement?.closest(rowSelectors)||!root.contains(n.parentElement.closest(rowSelectors)));
  const matches=rows.filter(n=>numberIn(n,phone));
  if(matches.length===1)return matches[0];
  if(matches.length>1)return null;
  // A unique named contact is only a lead, never proof of identity.
  const contactList=first(root,['[data-testid="contact-list"]','[data-testid="new-chat-contact-list"]','[aria-label="Contacts"]','[aria-label="Search results"]','[data-testid="search-results"]','[role="list"]','[role="grid"]']);
  const explicitlyNew=root.matches('[data-testid="new-chat-drawer"],[data-testid="new-chat-panel"],[role="dialog"][aria-label="New chat"]')||
   [...root.querySelectorAll('h1,h2,header span,[role="heading"]')].some(n=>shown(n)&&n.textContent.trim()==='New chat');
  const contacts=contactList?rows.filter(n=>contactList.contains(n)):explicitlyNew?rows:[];
  if(contacts.length===1&&contacts[0].innerText.trim())return contacts[0];
  return null;
 }
 function clickResult(row){
  // Real WhatsApp can wrap its interactive cell inside a listitem. Click
  // the cell (or its title), not the inert virtualization wrapper.
  const child=first(row,['[data-testid="cell-frame-container"]','[data-testid="contact-list-item"]','[role="button"]','span[title]']);
  return click(child||row);
 }
 function infoDrawer(){
  return first(document,['[data-testid="contact-info-drawer"]','[data-testid="drawer-right"]','[role="dialog"][aria-label="Contact info"]']);
 }
 function contactPhone(drawer,phone){
  if(!drawer)return false;
  // Avoid evaluating chat history, group participants, or unrelated text.
  const fields=[...drawer.querySelectorAll('[data-testid="contact-info-phone-number"],[data-testid="contact-info-phone"],[data-testid="contact-info-number"],[aria-label^="Phone number"],a[href^="tel:"],[data-testid="contact-info-header"]')];
  return fields.some(n=>numberIn(n,phone));
 }
 async function verifiedNamedChat(phone,deadline){
  const h=header(),title=chatTitle(h);
  if(!h||!title||!shown(title))return null;
  const signature=title.getAttribute('title')||title.innerText;
  const same=()=>header()===h&&chatTitle(h)===title&&(title.getAttribute('title')||title.innerText)===signature;
  // If the info panel is already open it must still belong to the current header.
  if(infoDrawer())return null;
  if(!click(title.closest('[role="button"],button')||title))return null;
  const info=await waitFor(infoDrawer,Math.min(deadline,performance.now()+1500));
  if(!info||!same())return null;
  const match=await waitFor(()=>contactPhone(info,phone),Math.min(deadline,performance.now()+1800));
  const close=first(info,['button[aria-label="Close"]','button[title="Close"]','[role="button"][aria-label="Close"]','[data-icon="x"]','[data-icon="back"]']);
  if(close)click(close.closest('button,[role="button"]')||close);
  if(!match||!same())return null;
  return same;
 }
 let preparing=false;
 async function prepare(phone,text,expiresAt){
  if(preparing)return fallback('busy');
  preparing=true;
  const deadline=performance.now()+Math.min(10500,Math.max(0,expiresAt-Date.now()));
  try{
   if(Date.now()>=expiresAt)return fallback('timeout');
   if(!document.hasFocus()&&!document.querySelector('#side'))return fallback('not-ready');
   if(chatPhone(phone))return fill(phone,text,()=>Date.now()<expiresAt&&chatPhone(phone));
   // Do not navigate away from a different conversation with an unsent draft.
   const currentBox=composer();if(currentBox&&norm(inputText(currentBox)).trim())return BLOCKED;
   const newChat=await waitFor(newChatButton,Math.min(deadline,performance.now()+1600));
   if(!newChat||!click(newChat))return fallback('new-chat-control');
   const found=await waitFor(contactSearch,Math.min(deadline,performance.now()+1800));
   if(!found||!found.root)return fallback('search-control');
   const search=found.box;
   if(!write(search,'+'+phone,true))return fallback('search-input');
   await pause(350);
   const read=()=>shown(search)&&phoneLabel(inputText(search),phone)?candidates(contactSearch()?.root||found.root,phone,search):null;
   let result=await waitFor(read,Math.min(deadline,performance.now()+2700));
   // Some versions search international digits differently when the leading + is omitted.
   if(!result&&shown(search)&&phoneLabel(inputText(search),phone)&&performance.now()<deadline-1000){
    if(write(search,phone,true)){await pause(350);result=await waitFor(read,Math.min(deadline,performance.now()+2200));}
   }
   if(!result)return fallback(phoneLabel(inputText(search),phone)?'search-results':'search-input');
   if(Date.now()>=expiresAt||!phoneLabel(inputText(search),phone)||!clickResult(result))return fallback('contact-click');
   await pause(250);
   const box=await waitFor(composer,Math.min(deadline,performance.now()+1800));
   if(!box||performance.now()>=deadline)return fallback('composer-unverified');
   if(chatPhone(phone))return fill(phone,text,()=>Date.now()<expiresAt&&chatPhone(phone));
   const verify=await verifiedNamedChat(phone,deadline);
   return verify&&performance.now()<deadline?fill(phone,text,()=>Date.now()<expiresAt&&verify()):fallback('recipient-unverified');
  }catch{return fallback('unexpected');}finally{preparing=false;}
 }
 if(location.origin!=='https://web.whatsapp.com'||window.top!==window)return;
 // A declarative script and a recovery injection can race. Register only once
 // per extension document, in the isolated world (not a page-controlled flag).
 const previous=globalThis.__padelOnWhatsAppListenerV13;
 if(typeof previous==='function'&&api.runtime.onMessage.hasListener(previous))return;
 const listener=(message,sender,respond)=>{
  if(sender.id!==api.runtime.id)return false;
  if(message?.kind===PING){respond({status:'ready',version:'1.3'});return false;}
  if(message?.kind!==KIND)return false;
  if(!/^[1-9]\d{6,14}$/.test(message.phone||'')||
     typeof message.text!=='string'||!message.text.trim()||message.text.length>12000||!Number.isFinite(message.expiresAt)||message.expiresAt<=Date.now()){respond(fallback('invalid-request'));return false;}
  prepare(message.phone,message.text,message.expiresAt).then(respond,()=>respond(fallback('unexpected')));
  return true;
 };
 api.runtime.onMessage.addListener(listener);
 globalThis.__padelOnWhatsAppListenerV13=listener;
 document.documentElement.setAttribute('data-padel-on-wa-ui','4');
})();
