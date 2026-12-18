// WhatsApp Web UI handoff. This is intentionally conservative: only interact
// with visible contact search controls, verified chat headers and the draft box.
// No history reading, internal WhatsApp APIs, contact changes or Send clicks.
(() => {
 'use strict';
 const api=globalThis.browser||globalThis.chrome;
 const KIND='padel-on-whatsapp-prepare-v2';
 const FALLBACK={status:'fallback'};
 const BLOCKED={status:'blocked',reason:'draft'};
 const PARTIAL={status:'blocked',reason:'partial'};
 const prepared={status:'prepared'};
 const shown=node=>!!node&&node.isConnected&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden';
 const first=(root,selectors)=>selectors.map(selector=>[...root.querySelectorAll(selector)].find(shown)).find(Boolean);
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const norm=value=>String(value??'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ');
 const phoneLabel=(value,phone)=>{
  let s=String(value??'').trim().replace(/^(?:chat with|message|phone number)\s*:?\s+/i,'');
  if(!/^\+?[\d][\d\s().-]{5,25}$/.test(s))return false;
  return s.replace(/\D/g,'').replace(/^00/,'')===phone;
 };
 function numberIn(node,phone){
  if(!shown(node))return false;
  return [node,...node.querySelectorAll('span[title],span:not(:has(*)),[aria-label],[data-testid="contact-info-phone-number"],a[href^="tel:"]')]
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
  if(!verified()||!composer())return FALLBACK;
  const box=composer(),before=norm(inputText(box));
  if(before===norm(text))return prepared;
  if(before.trim())return BLOCKED;
  // No asynchronous gap between verifying the recipient and inserting the draft.
  if(!verified()||box!==composer())return FALLBACK;
  try{if(!write(box,text,false))return PARTIAL;}catch{return PARTIAL;}
  const after=norm(inputText(box));
  // A partial insertion is never replaced with a navigation or declared prepared.
  return after===norm(text)||after===norm(text)+'\n'?prepared:after.trim()?PARTIAL:FALLBACK;
 }
 function newChatButton(){
  const side=document.querySelector('#side')||document.body;
  const selectors=['button[aria-label="New chat"]','button[title="New chat"]','[role="button"][aria-label="New chat"]','[aria-label="New chat"]','[data-icon="new-chat-outline"]','[data-icon="new-chat"]'];
  const b=first(side,selectors)||first(document,selectors);
  return b?.closest('button,[role="button"]')||b;
 }
 function contactDrawer(){
  return first(document,['[data-testid="new-chat-drawer"]','[data-testid="new-chat-panel"]','[role="dialog"][aria-label="New chat"]','[data-testid="drawer-left"]'])||document.querySelector('#side');
 }
 function searchBox(root){
  if(!root||root===main())return null;
  return first(root,['[aria-label="Search name or number"]','[aria-label="Search contacts"]','[placeholder="Search name or number"]','[data-testid="contact-search-input"]','[data-testid="search-input"] input','[role="textbox"][contenteditable="true"]','input[type="search"]','input[aria-label*="Search"]','[contenteditable="true"]']);
 }
 const rowSelectors='[data-testid="contact-list-item"],[data-testid="cell-frame-container"],[role="option"],[role="listitem"],[role="row"]';
 function candidates(root,phone){
  if(!root)return null;
  const rows=[...root.querySelectorAll(rowSelectors)].filter(shown).filter(n=>!n.parentElement?.closest(rowSelectors)||!root.contains(n.parentElement.closest(rowSelectors)));
  const matches=rows.filter(n=>numberIn(n,phone));
  if(matches.length===1)return matches[0];
  if(matches.length>1)return null;
  // A unique named contact is only a lead. Its number must be confirmed in the
  // contact-info panel before any reminder is inserted.
  const contactList=first(root,['[data-testid="contact-list"]','[data-testid="new-chat-contact-list"]','[aria-label="Contacts"]','[aria-label="Search results"]']);
  if(contactList){
   const contacts=rows.filter(n=>contactList.contains(n));
   if(contacts.length===1&&contacts[0].innerText.trim())return contacts[0];
  }
  return null;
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
  const info=await waitFor(infoDrawer,Math.min(deadline,performance.now()+1000));
  if(!info||!same())return null;
  const match=await waitFor(()=>contactPhone(info,phone),Math.min(deadline,performance.now()+1100));
  const close=first(info,['button[aria-label="Close"]','button[title="Close"]','[role="button"][aria-label="Close"]','[data-icon="x"]','[data-icon="back"]']);
  if(close)click(close.closest('button,[role="button"]')||close);
  if(!match||!same())return null;
  return same;
 }
 let preparing=false;
 async function prepare(phone,text,expiresAt){
  if(preparing)return FALLBACK;
  preparing=true;
  const deadline=performance.now()+Math.min(6500,Math.max(0,expiresAt-Date.now()));
  try{
   if(Date.now()>=expiresAt)return FALLBACK;
   if(!document.hasFocus()&&!document.querySelector('#side'))return FALLBACK;
   if(chatPhone(phone))return fill(phone,text,()=>Date.now()<expiresAt&&chatPhone(phone));
   // Do not navigate away from a different conversation with an unsent draft.
   const currentBox=composer();if(currentBox&&norm(inputText(currentBox)).trim())return BLOCKED;
   const newChat=newChatButton();
   if(!newChat||!click(newChat))return FALLBACK;
   const search=await waitFor(()=>searchBox(contactDrawer()),Math.min(deadline,performance.now()+1100));
   if(!search||!write(search,'+'+phone,true))return FALLBACK;
   // Wait for the contact search to settle, and make sure the query is still ours.
   await pause(400);
   const result=await waitFor(()=>{
    if(!shown(search)||!phoneLabel(inputText(search),phone))return null;
    return candidates(contactDrawer(),phone);
   },Math.min(deadline,performance.now()+1900));
   if(!result||Date.now()>=expiresAt||!phoneLabel(inputText(search),phone)||!click(result))return FALLBACK;
   // Wait for the new chat rather than writing into the prior composer.
   await pause(250);
   const box=await waitFor(composer,Math.min(deadline,performance.now()+1300));
   if(!box||performance.now()>=deadline)return FALLBACK;
   if(chatPhone(phone))return fill(phone,text,()=>Date.now()<expiresAt&&chatPhone(phone));
   const verify=await verifiedNamedChat(phone,deadline);
   return verify&&performance.now()<deadline?fill(phone,text,()=>Date.now()<expiresAt&&verify()):FALLBACK;
  }catch{return FALLBACK;}finally{preparing=false;}
 }
 if(location.origin!=='https://web.whatsapp.com'||window.top!==window)return;
 api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.kind!==KIND)return false;
  if(sender.id!==api.runtime.id||!/^[1-9]\d{6,14}$/.test(message.phone||'')||
     typeof message.text!=='string'||!message.text.trim()||message.text.length>12000||!Number.isFinite(message.expiresAt)||message.expiresAt<=Date.now()){respond(FALLBACK);return false;}
  prepare(message.phone,message.text,message.expiresAt).then(respond,()=>respond(FALLBACK));
  return true;
 });
 document.documentElement.setAttribute('data-padel-on-wa-ui','2');
})();
