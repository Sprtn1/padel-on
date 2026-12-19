import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtScheduler} from '../lib/court-scheduler-ui.js';
import {applyCourtPaymentPreset,unchangedCourtPayment} from '../lib/court-payment-splits.js';

const day='2026-12-19';
const booking={id:'booking',sport:'padel',court_number:'C1',booking_type:'reservation',status:'confirmed',customer_name:'Alex Example',external_source:'matchpoint',booking_start_time:'18:00:00',booking_end_time:'19:00:00',duration_minutes:60,revision:3,notes:'',checkmarks:[false,false,false,false,false,false]};
const payment={id:'split',source_kind:'reservation',source_id:'booking',revision:4,amount_cents:3200,cash_cents:3200,whish_cents:0,unpaid_cents:0};
const parse=c=>{if(!/^\d+(?:\.\d{1,2})?$/.test(c))throw Error('Invalid amount');return Math.round(Number(c)*100);};
function mockForm(values={}){
 const fields=new Map(Object.entries(values).map(([name,value])=>[name,{name,value:String(value)}]));
 const button={textContent:'Save changes',disabled:false,isConnected:true};
 const form={dataset:{},values,button,fields,querySelector(s){if(s==='button[type="submit"]')return button;return fields.get(s.match(/\[name="([^"]+)"\]/)?.[1])||null;}};
 for(const field of fields.values())field.closest=()=>form;
 return form;
}
const formValues={booking_type:'reservation',customer_name:'Alex Example',court_number:'C1',start_time:'18:00',duration_minutes:'60',status:'confirmed',notes:'',total_amount:'32.00',cash_amount:'32.00',whish_amount:'0.00'};
function fixture(){
 let row={...booking},split={...payment},rpcBehavior=async()=> 'booking',matchmakerBehavior=async()=>[{id:'m',name:'Coach Example',active:true}],paints=0;
 const reads=[],writes=[],toasts=[];
 const api={getSession:()=>({access_token:'fake',user:{id:'staff'}}),
 listAll:async table=>{reads.push(table);return table==='padel_court_reservations'?[row]:table==='court_payment_splits'?[split]:table==='matchmakers'?matchmakerBehavior():[];},
 rpc:async(name,args)=>{writes.push({name,args});return rpcBehavior(name,args);}};
 const scheduler=createCourtScheduler({api,today:()=>day,addDays:()=> '2027-12-19',rerender:()=>paints++,toast:m=>toasts.push(m),onLedgerChanged:async()=>{},onReservationChanged:async()=>{}});
 const edit=async()=>{await scheduler.load();await scheduler.action({dataset:{action:'cafe-schedule-open',cafeScheduleSource:'reservation',cafeScheduleId:row.id}});await scheduler.action({dataset:{action:'cafe-schedule-details-edit'}});};
 return {scheduler,reads,writes,toasts,edit,paints:()=>paints,changeRow:data=>{row={...row,...data}},changeSplit:data=>{split={...split,...data}},setRPC:fn=>rpcBehavior=fn,setMatchmakers:fn=>matchmakerBehavior=fn};
}
async function withFormData(fn){
 const native=globalThis.FormData;globalThis.FormData=class{constructor(form){this.form=form;}entries(){return [...this.form.fields.entries()].map(([k,v])=>[k,v.value]);}};
 try{return await fn();}finally{globalThis.FormData=native;}
}

test('Cash, Whish and half shortcuts allocate exact cents locally, including odd price',()=>{
 const form=mockForm({total_amount:'32.01',cash_amount:'12',whish_amount:'20.01'});
 for(const [mode,cash,whish] of [['cash','32.01','0.00'],['whish','0.00','32.01'],['half','16.01','16.00']]){
  applyCourtPaymentPreset(form,mode,parse);
  assert.equal(form.fields.get('cash_amount').value,cash);assert.equal(form.fields.get('whish_amount').value,whish);
  assert.equal(form.fields.get('total_amount').value,'32.01');
 }
 assert.equal(form.dataset.debtDraft,'true');form.fields.get('total_amount').value='';
 assert.throws(()=>applyCourtPaymentPreset(form,'cash',parse),/Invalid/);
 assert.equal(form.fields.get('cash_amount').value,'16.01');
});
test('Unchanged payment only skips when a real saved split matches all four amounts',()=>{
 assert.equal(unchangedCourtPayment(payment,{amount_cents:3200,cash_cents:3200,whish_cents:0,unpaid_cents:0}),true);
 assert.equal(unchangedCourtPayment(null,payment),false);
 assert.equal(unchangedCourtPayment(payment,{...payment,cash_cents:1600,whish_cents:1600}),false);
 assert.equal(unchangedCourtPayment({...payment,unpaid_cents:1},payment),false);
});
test('Ordinary reservation opens without reading matchmakers and unchanged save has zero reads/writes',async()=>withFormData(async()=>{
 const f=fixture();await f.edit();
 assert.ok(!f.reads.includes('matchmakers'));assert.match(f.scheduler.dialog(),/All cash/);
 const before=f.reads.length;await f.scheduler.submit(mockForm(formValues));
 assert.equal(f.reads.length,before);assert.equal(f.writes.length,0);assert.equal(f.scheduler.isEditorOpen(),false);assert.match(f.toasts.at(-1),/unchanged/);
}));
test('Changed price sends existing revision and correctly balanced allocation via the existing RPC',async()=>withFormData(async()=>{
 const f=fixture();await f.edit();const form=mockForm({...formValues,notes:'New note',cash_amount:'16.00',whish_amount:'16.00'});
 await f.scheduler.submit(form);
 assert.equal(f.writes.length,1);const {name,args}=f.writes[0];assert.equal(name,'club_court_reservation_extras_save');
 assert.equal(args.p_expected_revision,3);assert.equal(args.p_split_revision,4);assert.equal(args.p_cash_cents,1600);assert.equal(args.p_whish_cents,1600);assert.equal(args.p_update_payments,true);
}));
test('Stale reservation or payment revisions cannot overwrite another staff change',async()=>withFormData(async()=>{
 for(const mutate of [f=>f.changeRow({revision:5}),f=>f.changeSplit({revision:6})]){
  const f=fixture();await f.edit();mutate(f);await f.scheduler.load(true);
  const form=mockForm({...formValues,notes:'Unsaved note'});await assert.rejects(f.scheduler.submit(form),/changed while you were editing/);
  assert.equal(f.writes.length,0);assert.equal(f.scheduler.isEditorOpen(),true);assert.equal(form.fields.get('notes').value,'Unsaved note');assert.equal(form.button.disabled,false);
 }
}));
test('Failed mutation keeps editor and typed form; concurrent clicks cannot duplicate the write',async()=>withFormData(async()=>{
 const f=fixture();await f.edit();let reject;f.setRPC(()=>new Promise((_,r)=>reject=r));
 const form=mockForm({...formValues,notes:'Typed note'});const before=f.paints();
 const first=f.scheduler.submit(form);assert.equal(form.button.disabled,true);
 await assert.rejects(f.scheduler.submit(form),/No booking/);assert.equal(f.writes.length,1);
 reject(Error('Network error'));await assert.rejects(first,/Network error/);
 assert.equal(f.paints(),before);assert.equal(form.button.disabled,false);assert.equal(form.button.textContent,'Save changes');assert.equal(form.fields.get('notes').value,'Typed note');assert.equal(f.scheduler.isEditorOpen(),true);
}));
test('Declining cancellation keeps reservation draft without write or reload',async()=>withFormData(async()=>{
 const f=fixture();await f.edit();const native=globalThis.confirm;globalThis.confirm=()=>false;
 try{await f.scheduler.submit(mockForm({...formValues,status:'cancelled'}));assert.equal(f.writes.length,0);assert.equal(f.scheduler.isEditorOpen(),true);}finally{if(native===undefined)delete globalThis.confirm;else globalThis.confirm=native;}
}));

test('A late matchmaker directory response updates its options without rerendering the draft',async()=>{
 const f=fixture();let release;f.changeRow({matchmaker_id:'m'});f.setMatchmakers(()=>new Promise(r=>{release=r;}));
 await f.edit();const before=f.paints(),native=globalThis.document;
 const select={value:'m',innerHTML:''};
 try{
  globalThis.document={querySelector:s=>s.includes('matchmaker_id')?select:null};
  release([{id:'m',name:'Coach Example',active:true}]);await new Promise(r=>setImmediate(r));
  assert.equal(f.paints(),before);assert.match(select.innerHTML,/Coach Example/);assert.equal(select.value,'m');assert.equal(f.reads.filter(t=>t==='matchmakers').length,1);
 }finally{if(native===undefined)delete globalThis.document;else globalThis.document=native;}
});
