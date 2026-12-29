// The admin command box: type or dictate what to do, pick the suggestion, check the filled
// form, save. It only opens what the app already has; nothing is saved from here except the
// few actions with a Confirm step, and those run the same button the page itself uses.
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EXAMPLES=['Set Rami balance as settled','Karim paid 20 whish','Add 5 to Lina debt','Block court 2 tomorrow 6pm for 2 hours','Paid 25 internet cash','Cancel Omar booking tomorrow'];
const WHO={private:'private client',debt:'cafeteria account',team:'team member',other:'benefit player',coach:'coach',matchmaker:'matchmaker'};
const LATE={'private-entry':'entry','debt-entry':'entry','cash-entry':'entry',booking:'booking',payable:'bill',todo:'task',stock:'item',product:'product',user:'staff login'};
const PLURAL={private:'private clients',debt:'cafeteria accounts',coach:'coaches'};

export function createCommandBox({host,catalog,parse,search}){
 const {normalizeSearch:normalize,nameWordScore:wordScore}=search,{COMMANDS,COMMAND_GROUPS}=catalog;
 const fresh=()=>({text:'',picked:null,filter:'',confirm:null,choices:null,group:null,loading:'',error:'',rows:[]});
 let state=fresh(),step=0,shown='',painted={box:null,html:''};
 // The typing field is rebuilt only when the step changes, so background refreshes and slow
 // lists never interrupt typing or phone dictation. Everything else is painted below it.
 function go(next){state=next;step++;shown=state.picked||state.choices?state.filter:state.text;}
 const commands=()=>[...COMMANDS.filter(c=>!c.tab||host.canOpen(c.tab)),
  ...host.pages().map(([tab,title,ico])=>({id:'page-'+tab,group:'page',label:'Open '+title,ico,say:['open|go|show|page '+normalize(title).split(' ').filter(w=>w.length>2).join('|'),normalize(title)],tab}))];
 const byId=id=>commands().find(c=>c.id===id);
 const read=()=>{
  const result=parse.suggest({text:state.text,commands:commands(),people:kind=>host.people(kind),today:host.today(),addDays:host.addDays,normalize,wordScore});
  result.rows=result.rows.map(r=>({...r,text:parse.leftoverText(result.details.rest,r.words,normalize)}));
  return result;
 };
 const dayOf=(command,details)=>command.today?host.today():command.past?details.pastDate:details.date;
 function context(command,person,details,text,record=null){
  const date=dayOf(command,details);
  return {...details,person,record,text,reason:details.reason,date,day:date&&date!==host.today()?host.niceDay(date):'today',
   court:details.court?host.courtCode(details.court,details.sport):null};
 }
 function detailLine(command,person,details,text){
  const c=context(command,person,details,text),uses=command.uses||[],parts=[];
  if(person)parts.push(person.sub);
  if(uses.includes('quantity')&&c.quantity)parts.push(c.quantity+' ×');
  if(uses.includes('amount')){
   const value=c.amount??(command.suggest&&person?.balance<0?-person.balance:null);
   if(value&&!(uses.includes('quantity')&&details.money===null))parts.push('Amount '+host.amount(value));
  }
  if(uses.includes('text')&&text)parts.push('“'+text+'”');
  if(uses.includes('court')&&c.court)parts.push('Court '+details.court);
  if(uses.includes('date')&&c.date)parts.push(c.date===host.today()?'Today':host.niceDay(c.date));
  if(uses.includes('time')&&c.time)parts.push(c.time);
  if(uses.includes('duration')&&c.duration)parts.push(c.duration+' min');
  if(uses.includes('channel')&&c.channel)parts.push(c.channel==='whish'?'Whish':'Cash');
  if(command.note)parts.push(command.note);
  return parts.filter(Boolean).join(' · ');
 }
 const row=(action,data,ico,title,sub)=>'<button type="button" class="global-search-result command-row" data-action="'+action+'" '+data+'><span class="global-search-result-icon">'+host.icon(ico)+'</span><span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+host.icon('arrow')+'</button>';
 const label=text=>'<div class="smart-search-label">'+esc(text)+'</div>';
 const hint=(text,more='')=>'<div class="global-search-hint" role="status">'+esc(text)+more+'</div>';
 const icons={private:'users',debt:'wallet',courts:'calendar',cash:'coins',stock:'package',people:'users',match:'wallet',tournament:'activity',reports:'download',system:'settings',page:'grid'};
 const iconOf=c=>c.ico||icons[c.group]||'spark';
 const loadLink=kind=>hint('The list of '+PLURAL[kind]+' is not loaded yet. ','<button type="button" class="smart-search-link" data-action="command-load" data-kind="'+kind+'">Load it</button>');
 function resultsHTML(){
  if(state.loading)return hint(state.loading);
  const failed=state.error?'<div class="notice warn" role="alert">'+esc(state.error)+'</div>':'';
  if(state.choices){
   const words=parse.splitWords(state.filter,normalize),list=state.choices.list.map((r,i)=>({r,i})).filter(({r})=>words.every(w=>normalize(r.title+' '+(r.sub||'')).includes(w)));
   return failed+label('Which '+state.choices.noun+'?')+(list.length?list.slice(0,40).map(({r,i})=>row('command-choice','data-index="'+i+'"',iconOf(state.choices.command),r.title,r.sub)).join('')+(list.length>40?hint('Type a name to narrow the list.'):''):hint('Nothing matches.'));
  }
  if(state.picked){
   const command=byId(state.picked.id),people=host.people(command.who);
   if(!people)return failed+loadLink(command.who);
   const words=parse.splitWords(state.filter,normalize);
   const list=people.filter(p=>!command.when||command.when(p)).map(person=>({person,score:words.length?parse.personScore(person,words,wordScore).score:1})).filter(p=>p.score>0)
    .sort((a,b)=>b.score-a.score||Number(b.person.active!==false)-Number(a.person.active!==false)||a.person.title.localeCompare(b.person.title));
   return failed+label('Which '+WHO[command.who]+'?')+(list.length?list.slice(0,40).map(({person})=>row('command-person','data-id="'+esc(person.id)+'"',iconOf(command),person.title,person.sub)).join('')+(list.length>40?hint('Type a name to narrow the list.'):''):hint(words.length?'No '+WHO[command.who]+' matches.':'Nobody to choose for this.'));
  }
  const group=id=>commands().filter(c=>c.group===id);
  if(!state.text.trim()){
   state.rows=[];
   const examples=label('Try saying')+'<div class="command-examples">'+EXAMPLES.map(e=>'<button type="button" class="smart-search-link" data-action="command-example" data-text="'+esc(e)+'">'+esc(e)+'</button>').join('')+'</div>';
   return failed+examples+label('Everything you can do')+COMMAND_GROUPS.map(([id,title])=>{const list=group(id);return list.length?'<details class="command-group"'+(state.group===id?' open':'')+'><summary>'+host.icon(icons[id])+'<span>'+esc(title)+'</span><small>'+list.length+'</small></summary>'+list.map(c=>row('command-pick','data-id="'+c.id+'"',iconOf(c),c.label,c.note||(c.who?'Choose a '+WHO[c.who]:''))).join('')+'</details>':'';}).join('');
  }
  const {rows,needs,details}=read();
  state.rows=rows;
  const body=rows.map((r,i)=>row('command-run','data-index="'+i+'"',iconOf(r.command),r.person?r.person.title+' · '+r.command.label:r.command.label,
   detailLine(r.command,r.person,details,r.text)||(r.command.who&&!r.person?'Choose a '+WHO[r.command.who]:''))).join('');
  return failed+(details.lira?hint('Amounts are filled in dollars only, so the lira amount was left out.'):'')+
   needs.map(kind=>host.isLoading(kind)?hint('Loading '+PLURAL[kind]+'…'):loadLink(kind)).join('')+
   (rows.length?label('Did you mean')+body:needs.length?'':hint('I did not understand that. Use a name and a few words, such as “Karim paid 20 cash”, or clear the box to see every command.'));
 }
 function confirmHTML(){
  return '<div class="command-confirm"><p id="command-question">'+esc(state.confirm.question)+'</p><div class="modal-actions"><button type="button" class="btn btn-light" data-action="command-back">Back</button><button type="button" class="btn btn-primary" data-action="command-confirm">Confirm</button></div></div>';
 }
 function html(){
  const stepping=state.picked||state.choices||state.confirm,command=state.picked?byId(state.picked.id):state.choices?.command||state.confirm?.command;
  return '<div class="global-search-layer command-layer" data-step="'+step+'"><div class="global-search-backdrop" data-action="command-close"></div><section class="global-search-dialog" role="dialog" aria-modal="true" aria-label="Command box"><div class="global-search-header">'+host.icon(stepping?'search':'spark')+
   (state.confirm?'<strong class="command-title">'+esc(command.label)+'</strong>':'<input id="command-input" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="200" value="'+esc(shown)+'" placeholder="'+(stepping?'Type a name…':'Type or dictate what to do…')+'" aria-label="'+(stepping?'Find in the list':'What do you want to do?')+'"/>')+
   '<button type="button" class="btn btn-light btn-icon" data-action="command-close" aria-label="Close command box">'+host.icon('close')+'</button></div>'+
   (stepping&&!state.confirm?'<div class="command-step"><button type="button" class="smart-search-link" data-action="command-back">Back</button><strong>'+esc(command.label)+'</strong></div>':'')+
   '<div id="command-results" class="global-search-results"></div><div class="global-search-footer"><span>Nothing is saved until you check it and confirm.</span><button type="button" class="smart-search-link" data-action="global-search-open">Search instead</button></div></section></div>';
 }
 function paint(){
  const box=host.query('#command-results');if(!box)return;
  const html=state.confirm?confirmHTML():resultsHTML();
  if(painted.box===box&&painted.html===html)return;
  painted={box,html};box.innerHTML=html;
 }
 // Lists are read once, when a sentence first needs them. Typing itself never sends a request.
 async function load(kind){
  if(host.people(kind)||host.isLoading(kind))return;
  const task=host.load(kind);paint();
  try{await task;if(!host.people(kind))throw Error('Could not load the list of '+PLURAL[kind]+'. Try again.');state.error='';}
  catch(err){state.error=err.message||'Could not load the list.';}
  paint();
 }
 function input(value){
  if(state.picked||state.choices){state.filter=value;paint();return;}
  state.text=value;state.error='';paint();
  if(!value.trim())return;
  for(const kind of read().needs)if(!host.isLoading(kind))void load(kind);
 }
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 // Fill only what was said. A value the form does not offer is left for the person to choose.
 function fill(form,values){
  let count=0;
  for(const [name,value] of Object.entries(values||{})){
   if(value===undefined||value===null||value==='')continue;
   const fields=[...form.querySelectorAll('[name="'+name+'"]')].filter(f=>!f.disabled&&!f.readOnly);
   const field=fields[0]?.type==='radio'?fields.find(f=>f.value===String(value)):fields[0];
   if(!field||field.type==='hidden')continue;
   if(field.type==='radio')field.checked=true;
   else{
    if(field.tagName==='SELECT'&&![...field.options].some(o=>o.value===String(value)&&!o.disabled))continue;
    if(field.type==='date'&&((field.max&&value>field.max)||(field.min&&value<field.min)))continue;
    field.value=String(value);
   }
   for(const type of field.type==='radio'||field.tagName==='SELECT'?['input','change']:['input'])field.dispatchEvent(new Event(type,{bubbles:true}));
   count++;
  }
  return count;
 }
 // Some pages redraw while their last data arrives, which would empty the form again. Until the
 // person touches the page, a redrawn (or late) form is filled again.
 let presenting=0;
 async function present(command,values,spot){
  const ticket=++presenting,seen={};let touched=false,filled=false,found=false;
  const stop=e=>{if(e.isTrusted)touched=true;},kinds=['pointerdown','keydown'];
  for(const kind of kinds)host.listen(kind,stop,true);
  try{
   for(let i=0;i<30&&!touched&&ticket===presenting;i++){
    const form=command.form?host.query(command.form):null,mark=spot?host.query(spot):null;
    // The section was still loading when its button was pressed: press it again.
    if(command.open&&command.action&&i%4===3&&i<12&&!host.query(command.open))host.query('[data-action="'+command.action+'"]:not(:disabled)')?.click();
    if(form&&form!==seen.form){seen.form=form;if(fill(form,values)&&!filled){filled=true;host.toast('Filled in for you. Check it, then save.');}}
    if(mark&&mark!==seen.mark){host.spotlight(spot,!seen.mark);seen.mark=mark;}
    found||=Boolean(form||mark);
    await wait(150);
   }
   if(!found&&!touched&&ticket===presenting&&command.missing&&spot&&!command.press)host.toast(command.missing,true);
  }finally{for(const kind of kinds)host.listen(kind,stop,false);}
 }
 async function finish(command,ctx){
  if(command.press){
   const button=host.query(command.press(ctx));
   if(!button||button.disabled)throw Error(command.missing||'This action is not available right now.');
   button.click();await wait(0);
  }else if(command.modal)host.openModal(command.modal,ctx.record?.id||ctx.person?.id||null);
  else if(command.action&&!(command.open&&host.query(command.open)))await host.act(command.action,{id:ctx.record?.id||ctx.person?.id,...command.data});
  if(command.category&&!await host.category(command.category))throw Error('This category is hidden in Club setup, or the day is closed.');
  const values=command.fill?.(ctx);
  const spot=command.spot||(command.form&&!command.form.startsWith('#modal')&&command.schedule===undefined&&command.late!=='booking'?command.form:null);
  void present(command,values,spot);
 }
 // Records such as a booking or a bill are matched in the page that was just opened.
 async function pickLate(command,ctx,person,details,text){
  const list=(await host.records(command.late,ctx))||[];
  if(!list.length)throw Error('No '+LATE[command.late]+' found'+(command.late==='booking'||command.late==='cash-entry'?' for '+ctx.day:'')+'.');
  const words=parse.splitWords(text,normalize);
  const scored=words.length?list.map(r=>({r,score:parse.personScore({names:normalize(r.title+' '+(r.sub||'')).split(' ')},words,wordScore).score})).filter(x=>x.score>=5):[];
  const high=Math.max(0,...scored.map(x=>x.score)),hits=scored.filter(x=>x.score>=high*.75).map(x=>x.r);
  if(hits.length===1){await useRecord(command,person,details,text,hits[0]);return;}
  go({...fresh(),choices:{command,person,details,text,noun:LATE[command.late],list:hits.length?hits:list}});
  host.reopen();
 }
 async function useRecord(command,person,details,text,record){
  const ctx=context(command,person,details,text,record);
  if(command.confirm){ask(command,ctx,()=>finish(command,ctx));return;}
  if(command.late==='booking'){await host.openBooking(record);await finish(command,ctx);return;}
  if(command.late==='cash-entry'){await host.act(record.action,{id:record.id});return;}
  await finish(command,ctx);
 }
 function ask(command,ctx,run){go({...fresh(),text:state.text,confirm:{command,question:command.confirm(ctx),run}});host.reopen();}
 async function open(command,person,details,text){
  const ctx=context(command,person,details,text);
  if(command.late==='booking'||command.schedule){
   const day=ctx.date||host.today();
   if(command.late==='booking'){await pickLate(command,{...ctx,date:day,day:ctx.day},person,details,text);return;}
   await host.schedule(command.schedule,details.sport||'padel',day);
   if(person)await host.scheduleClient(person.id);
   await finish(command,ctx);return;
  }
  if(command.tab){
   await host.go(command.tab);
   if(!host.isOn(command.tab))throw Error('This page is not available for your account.');
   if(command.cashDate)await host.cashDate(ctx.date||host.today());
   if(command.view)await host.view(command.tab,command.view);
   if(person)await host.selectPerson(command.who,person.id,command);
  }
  if(command.late)await pickLate(command,ctx,person,details,text);
  else await finish(command,ctx);
 }
 async function start(command,person,details,text){
  if(command.who&&!person){go({...fresh(),text:state.text,picked:{id:command.id,details,text}});host.refresh();return;}
  const run=async()=>{host.close();await open(command,person,details,text);};
  if(command.confirm&&!command.late){ask(command,context(command,person,details,text),run);return;}
  await run();
 }
 async function action(name,data){
  if(name==='command-load')return load(data.kind);
  if(name==='command-example'){go({...fresh(),text:data.text});host.refresh();return input(data.text);}
  if(name==='command-back'){const text=state.picked||state.confirm?state.text:'';go({...fresh(),text});host.refresh();return;}
  if(name==='command-pick'){const command=byId(data.id);if(!command)return;state.group=command.group;const details=parse.parseDetails('',{today:host.today(),addDays:host.addDays});if(command.who&&PLURAL[command.who])void load(command.who);return start(command,null,details,'');}
  if(name==='command-run'){const r=state.rows[Number(data.index)];if(!r)return;return start(r.command,r.person,parse.parseDetails(state.text,{today:host.today(),addDays:host.addDays}),r.text);}
  if(name==='command-person'){const {id,details,text}=state.picked||{},command=byId(id),person=command&&host.people(command.who)?.find(p=>p.id===data.id);if(!person)throw Error('This account is no longer available.');return start(command,person,details,text);}
  if(name==='command-choice'){const c=state.choices,record=c?.list[Number(data.index)];if(!record)return;host.close();return useRecord(c.command,c.person,c.details,c.text,record);}
  if(name==='command-confirm'){const run=state.confirm?.run;if(!run)return;state.confirm=null;host.close();return run();}
 }
 return {html,paint,resultsHTML,input,action,reset(){go(fresh());},getState:()=>state};
}
