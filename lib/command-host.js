// Connects the command box to the running app: reads lists already in memory, opens pages and
// presses the app's own buttons. Every permission and safety check stays in those buttons.
export function createCommandHost({app,state,icon,toast,render,amount,niceDay,today,addDays,handleAction,openModal,navigateToTab,canAccessTab,normalize,setOpen,pages,privateBalance,debtBalance,courtSports,loadPrivateClients,loadDebtData,finances,payments,todo,consignment,products,users}){
 const names=(...values)=>[...new Set(values.flatMap(v=>normalize(v).split(' ')).filter(w=>w.length>1))];
 const owing=(balance,credit='Credit ')=>balance<0?'Owes '+amount(-balance):balance>0?credit+amount(balance):'Settled';
 const status=(sub,row)=>sub+(row.active===false?' · Inactive':'');
 // Balances here are always from the person's side: negative means they owe the club.
 const PEOPLE={
  private:()=>!state.privateLoaded||state.privateError?null:state.privateClients.filter(c=>!c.deleted_at).map(c=>{const balance=privateBalance(c);
   return {id:c.id,title:c.name,active:c.active,balance,code:c.client_code,names:names(c.name,c.arabic_name),sub:status('Private client'+(c.client_code?' ID '+c.client_code:'')+' · '+owing(balance),c)};}),
  debt:()=>!state.debtLoaded||state.debtError?null:state.debtPeople.filter(p=>!p.deleted_at).map(p=>{const balance=-debtBalance(p.id);
   return {id:p.id,title:p.name,active:p.active,balance,names:names(p.name),sub:status('Cafeteria debt · '+owing(balance),p)};}),
  team:()=>state.members.map(m=>({id:m.id,title:m.name,active:m.active,unlimited:m.unlimited,balance:0,names:names(m.name,m.name_ar),sub:status('Team member',m)})),
  other:()=>state.special.map(p=>({id:p.id,title:p.name,active:p.active,balance:0,names:names(p.name),sub:status('Other Benefits',p)})),
  coach:()=>!state.privateLoaded||state.privateError?null:state.privateCoaches.map(c=>({id:c.id,title:c.name,active:c.active,balance:0,names:names(c.name),sub:status('Coach',c)})),
  matchmaker:()=>state.matchmakers.map(m=>({id:m.id,title:m.name,active:m.active,balance:0,names:names(m.name),sub:status('Matchmaker',m)}))
 };
 const press=(name,data={},closest=()=>null)=>handleAction({dataset:{action:name,...data},disabled:false,isConnected:false,closest});
 const court=r=>courtSports.courtTitle(r.court_number);
 const live=rows=>(rows||[]).filter(r=>!r.voided_at);
 const RECORDS={
  booking:async ctx=>{showPage('court-timetable');return (await finances.openBookingDay(ctx.date||today())).map(r=>({id:r.id,title:r.customer_name||'Reservation',sub:[String(r.booking_start_time||'').slice(0,5),court(r),r.booking_type==='block'?'Blocked':''].filter(Boolean).join(' · ')}));},
  'private-entry':ctx=>live(state.privateEntries).filter(e=>e.client_id===ctx.person.id).sort(newest).map(e=>({id:e.id,title:({session:'Session',deposit:'Payment',balance_close:'Balance closed',balance_clear:'Balance cleared',bundle_expire:'Bundle expired'}[e.entry_type]||'Entry')+' · '+amount(Number(e.session_fee_cents)||Number(e.deposit_cents)||0),sub:[niceDay(e.entry_date),Number(e.paid_cents)?'Paid '+amount(Number(e.paid_cents)):'',e.notes].filter(Boolean).join(' · ')})),
  'debt-entry':ctx=>live(state.debtEntries).filter(e=>e.person_id===ctx.person.id).sort(newest).map(e=>({id:e.id,title:(e.entry_type==='charge'?'Debt':'Payment')+' · '+amount(Number(e.amount_cents)),sub:[niceDay(e.entry_date),e.notes].filter(Boolean).join(' · ')})),
  'cash-entry':()=>{const shot=finances.searchSnapshot();return [
   ...live(shot.transactions).map(e=>({id:e.id,action:'cafe-void',title:e.name||String(e.category).replace(/_/g,' '),sub:String(e.category).replace(/_/g,' ')+' · '+amount(Number(e.amount_cents))})),
   ...live(shot.whish).filter(e=>e.entry_date===shot.date).map(e=>({id:e.id,action:'cafe-whish-void',title:e.name||'Whish',sub:'Whish '+e.entry_type+' · '+amount(Number(e.amount_cents))}))];},
  payable:()=>{const s=payments.getState(),paid=new Map();for(const p of live(s.payments))paid.set(p.payable_id,(paid.get(p.payable_id)||0)+Number(p.amount_cents));
   return live(s.payables).map(p=>({id:p.id,title:p.title,sub:p.payee+' · '+amount(Number(p.total_cents)-(paid.get(p.id)||0))+' left'}));},
  todo:()=>todo.getState().items.filter(t=>!t.removed_at&&!t.completed_at).map(t=>({id:t.id,title:t.title,sub:t.due_on?'Due '+niceDay(t.due_on):'No due date'})),
  stock:()=>((consignment.getState()||{}).items||[]).filter(i=>!i.removed_at).map(i=>({id:i.id,title:i.name,sub:i.category||'Consignment'})),
  product:()=>(((products.getState()||{}).catalog||{}).products||[]).filter(p=>!p.archived).map(p=>({id:p.id,title:p.name,sub:(p.category||'Product')+' · '+amount(Number(p.price_cents)||0)})),
  user:()=>users.rows.map(u=>({id:u.id,title:u.display_name||u.email.split('@')[0],sub:(u.is_owner?'Owner':u.role==='admin'?'Administrator':'Staff')+(u.suspended?' · Suspended':'')}))
 };
 function newest(a,b){return String(b.entry_date).localeCompare(String(a.entry_date))||String(b.created_at||'').localeCompare(String(a.created_at||''));}
 // Same as opening a booking from Search: the page appears and only the wanted day is read.
 function showPage(tab){if(!canAccessTab(tab,state.staff?.role))throw Error('This page is not available for your account.');state.tab=tab;state.modal=null;render();window.scrollTo({top:0,behavior:'instant'});}
 const editorForm=()=>app.querySelector('.cafe-scheduler-dialog form');
 return {
  icon,toast,amount,niceDay,today,addDays,openModal:(type,id)=>openModal(type,id),
  canOpen:tab=>canAccessTab(tab,state.staff?.role),isOn:tab=>state.tab===tab,
  pages:()=>pages().filter(([tab])=>canAccessTab(tab,state.staff?.role)),
  people:kind=>PEOPLE[kind]?.()??null,
  isLoading:kind=>kind==='debt'?state.debtLoading:state.privateLoading,
  load:kind=>kind==='debt'?loadDebtData():loadPrivateClients(),
  records:(kind,ctx)=>RECORDS[kind](ctx),
  courtCode:(number,sport)=>{const wanted=sport||'padel';return courtSports.COURT_SPORTS?.[wanted]?.courts?.[number-1]||null;},
  query:selector=>app.querySelector(selector),
  act:(name,data)=>press(name,data),
  go:tab=>navigateToTab(tab),
  view:async(tab,view)=>{
   if(tab==='cafeteria-finances'){if(finances.getLedgerView()!==view)await press('cafe-workspace-view',{view});}
   else if(tab==='settings'||tab==='private-clients'||tab==='reports'||tab==='debts')await press('workspace-view',{view});
  },
  cashDate:async day=>{if(finances.getDate()!==day)await finances.change({id:'cafe-finance-date',value:day,dataset:{}});},
  category:async id=>{
   const select=app.querySelector('#cafe-quick-category');
   const option=select&&[...select.options].find(o=>o.value===id);
   if(!option)return false;
   await finances.change({id:'cafe-quick-category',value:id,dataset:{}});return true;
  },
  selectPerson:async(who,id,command)=>{
   if(who==='private')await press('private-open-from-day',{id});
   else if(who==='debt')await press('debt-select-person',{id});
   else if(who==='matchmaker'&&command.tab==='finance')await press('select-matchmaker',{id});
  },
  schedule:async(kind,sport,day)=>{showPage('court-timetable');await finances.openBookingForm(kind,kind==='private_training'?'padel':sport,day);},
  scheduleClient:id=>press('cafe-schedule-client-pick',{id},()=>editorForm()),
  openBooking:record=>finances.openLoadedBooking(record.id),
  listen:(kind,fn,on)=>app[on?'addEventListener':'removeEventListener'](kind,fn,true),
  spotlight:(selector,scroll=true)=>{
   const node=app.querySelector(selector);if(!node)return;
   for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   node.classList.add('smart-search-target');if(scroll)node.scrollIntoView({block:'center',behavior:'instant'});
  },
  close:()=>{setOpen(false);render();},reopen:()=>{setOpen(true);render();app.querySelector('#command-input,.command-confirm .btn-light')?.focus();},
  refresh:()=>{if(!state.globalSearchOpen)return;render();const input=app.querySelector('#command-input,.command-confirm .btn-light');input?.focus();if(input?.id==='command-input')input.setSelectionRange(input.value.length,input.value.length);}
 };
}
