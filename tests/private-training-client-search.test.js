import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtScheduler,filterPrivateTrainingClients,privateTrainingClientMatches} from '../lib/court-scheduler-ui.js';

const day='2026-11-16';
const clients=[
 {id:'client-a',name:'Abed Hariri',client_code:'120',active:true},
 {id:'client-b',name:'Aboudi Assi',client_code:'124',active:true},
 {id:'client-c',name:'Ahmad Hamdan',client_code:'115',active:true}
];
const shift=(value,n)=>{
 const d=new Date(value+'T12:00:00Z');
 d.setUTCDate(d.getUTCDate()+n);
 return d.toISOString().slice(0,10);
};

test('Private training search matches partial names, case-insensitive words, and client IDs',()=>{
 assert.deepEqual(filterPrivateTrainingClients(clients,'aBOU').map(c=>c.id),['client-b']);
 assert.deepEqual(filterPrivateTrainingClients(clients,'hariri abed').map(c=>c.id),['client-a']);
 assert.deepEqual(filterPrivateTrainingClients(clients,'124').map(c=>c.id),['client-b']);
 assert.deepEqual(filterPrivateTrainingClients(clients,'zzzz'),[]);
 assert.equal(filterPrivateTrainingClients(clients,'').length,3);
 assert.equal(filterPrivateTrainingClients(clients,'  ').length,3);
});

test('Private training search ignores the internal UUID',()=>{
 const rows=[{id:'124abed0-0000-4000-8000-000000000001',name:'Zed',client_code:'9'}];
 assert.deepEqual(filterPrivateTrainingClients(rows,'124'),[]);
 assert.deepEqual(filterPrivateTrainingClients(rows,'abed'),[]);
});

test('Only clients with a balance are listed; inactive matches are counted and can be revealed',()=>{
 const balances={'client-a':-1500,'client-b':4000,'client-c':0},of=id=>balances[id];
 const ids=result=>result.clients.map(c=>c.id);
 assert.deepEqual(ids(privateTrainingClientMatches(clients,'',of)),['client-a','client-b']);
 const search=privateTrainingClientMatches(clients,'ahmad',of);
 assert.deepEqual(ids(search),[]);assert.equal(search.inactive,1);
 assert.deepEqual(ids(privateTrainingClientMatches(clients,'ahmad',of,true)),['client-c']);
 assert.deepEqual(ids(privateTrainingClientMatches(clients,'',of,true)),['client-a','client-b'],'inactive accounts need a search');
 assert.equal(ids(privateTrainingClientMatches(clients,'')).length,3,'an unknown balance never hides a client');
});

// Minimal stand-in for the mounted booking form.
function pickerForm(){
 const node=()=>({innerHTML:'',hidden:false,value:'',focus(){}});
 const nodes={'[name="private_client_search"]':{...node(),name:'private_client_search'},'[name="private_client_id"]':node(),
  '[data-cafe-private-client-results]':node(),'[data-cafe-private-client-selected]':node(),
  '[data-private-balance-preview]':node(),'[name="private_session_fee"]':{...node(),name:'private_session_fee'}};
 const form={dataset:{},querySelector:s=>nodes[s]||null};
 for(const n of Object.values(nodes))n.closest=()=>form;
 const button=(action,id)=>({dataset:{action,id},closest:()=>form});
 return {form,button,search:nodes['[name="private_client_search"]'],id:nodes['[name="private_client_id"]'],fee:nodes['[name="private_session_fee"]'],
  results:nodes['[data-cafe-private-client-results]'],selected:nodes['[data-cafe-private-client-selected]'],preview:nodes['[data-private-balance-preview]']};
}
async function openTraining({balances=new Map(),bookings=[]}={}){
 const reads=[];
 const ui=createCourtScheduler({
  api:{getSession:()=>({access_token:'staff'}),listAll:async table=>{reads.push(table);
   return table==='private_clients'?clients:table==='padel_court_reservations'?bookings:[];}},
  today:()=>day,addDays:shift,rerender:()=>{},toast:()=>{},onLedgerChanged:async()=>{},
  privateBalanceAllowed:()=>true,privateBalanceFor:(name,id)=>{
   const client=clients.find(c=>c.id===id);
   return client&&balances.has(id)?{...client,clientCode:client.client_code,balance:balances.get(id),verified:true}:null;
  }});
 await ui.load();
 if(bookings.length)await ui.openPlanned(bookings[0].id,'padel',day);else await ui.openFromFinance('private_training','padel',day);
 await new Promise(resolve=>setImmediate(resolve));
 return {ui,reads};
}
const accountBalances=()=>new Map([['client-a',-1500],['client-b',4000],['client-c',0]]);

test('Search and selection are one field: picking a result selects that client',async()=>{
 const {ui,reads}=await openTraining({balances:accountBalances()}),f=pickerForm();
 const html=ui.dialog();
 assert.match(html,/type="hidden" name="private_client_id" value=""/);
 assert.doesNotMatch(html,/<select name="private_client_id"/);
 assert.match(html,/data-id="client-a"/);assert.match(html,/data-id="client-b"/);
 assert.doesNotMatch(html,/data-id="client-c"/,'settled accounts are inactive');
 assert.match(html,/2 active clients/);
 const before=reads.length;
 f.search.value='124';assert.equal(ui.previewEnd(f.search,'input'),true);
 assert.match(f.results.innerHTML,/data-id="client-b"/);assert.doesNotMatch(f.results.innerHTML,/data-id="client-a"/);
 const shown=f.results.innerHTML;f.search.value='changed';
 ui.previewEnd(f.search,'change');assert.equal(f.results.innerHTML,shown,'blur must not redraw the list under a click');
 await ui.action(f.button('cafe-schedule-client-pick','client-b'));
 assert.equal(f.id.value,'client-b');assert.equal(f.search.hidden,true);assert.equal(f.results.hidden,true);
 assert.match(f.selected.innerHTML,/Aboudi Assi/);assert.match(f.preview.innerHTML,/Credit \$40\.00/);
 await ui.action(f.button('cafe-schedule-client-change'));
 assert.equal(f.id.value,'');assert.equal(f.search.hidden,false);assert.equal(f.search.value,'');
 assert.match(f.preview.innerHTML,/Select a private client/);
 assert.equal(reads.length,before,'searching and picking make no requests');
});

test('A returning inactive client can be found and picked on request',async()=>{
 const {ui}=await openTraining({balances:accountBalances()}),f=pickerForm();
 f.search.value='ahmad';ui.previewEnd(f.search,'input');
 assert.match(f.results.innerHTML,/No active client matches/);assert.match(f.results.innerHTML,/Show 1 inactive match</);
 await ui.action(f.button('cafe-schedule-client-inactive'));
 assert.match(f.results.innerHTML,/data-id="client-c"/);
 f.search.value='ahma';ui.previewEnd(f.search,'input');
 assert.doesNotMatch(f.results.innerHTML,/data-id="client-c"/,'a new search starts from active clients');
});

test('An existing booking keeps showing its client after the account becomes inactive',async()=>{
 const {ui}=await openTraining({balances:accountBalances(),bookings:[{id:'b1',business_date:day,sport:'padel',court_number:'C1',booking_start_time:'18:00',
  duration_minutes:60,booking_type:'private_training',status:'confirmed',private_client_id:'client-c',private_session_fee_cents:5000,revision:1}]});
 const html=ui.dialog();
 assert.match(html,/name="private_client_id" value="client-c"/);
 assert.match(html,/Ahmad Hamdan/);
});

test('A background balance refresh does not bring inactive clients back into the list',async()=>{
 const balances=accountBalances(),{ui}=await openTraining({balances}),f=pickerForm();
 ui.dialog();balances.clear();
 ui.previewEnd(f.search,'input');
 assert.doesNotMatch(f.results.innerHTML,/data-id="client-c"/);
});

test('Enter picks the only match and never submits the booking',async()=>{
 const {ui}=await openTraining({balances:accountBalances()}),f=pickerForm();
 let options=[{dataset:{id:'client-a'}},{dataset:{id:'client-b'}}],prevented=0;
 f.form.querySelectorAll=()=>options;
 const target={name:'private_client_search',closest:s=>s.startsWith('form')?f.form:null};
 const enter=()=>ui.keyDown({key:'Enter',target,preventDefault(){prevented++;}});
 assert.equal(enter(),true);assert.equal(f.id.value,'');
 options=options.slice(1);enter();
 assert.equal(f.id.value,'client-b');assert.equal(prevented,2);
});

test('The projected balance follows the session fee for the picked client',async()=>{
 const {ui}=await openTraining({balances:accountBalances()}),f=pickerForm();
 await ui.action(f.button('cafe-schedule-client-pick','client-b'));
 f.fee.value='50';assert.equal(ui.previewEnd(f.fee),true);
 assert.match(f.preview.innerHTML,/Credit \$40\.00/);assert.match(f.preview.innerHTML,/Owes \$10\.00/);
 await ui.action(f.button('cafe-schedule-client-pick','client-a'));
 assert.match(f.preview.innerHTML,/Owes \$15\.00/);assert.match(f.preview.innerHTML,/Owes \$65\.00/);
});
