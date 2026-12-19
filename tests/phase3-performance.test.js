import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeferredWorkspace,isDeferredStyle,DEFERRED_STYLES,loadWorkspaceStyles} from '../lib/workspace-assets.js';
import {createDashboardAgendaStore,AGENDA_FIELDS} from '../lib/dashboard-agenda-store.js';
import {createLedgerIndex} from '../lib/ledger-index.js';
import {needsSharedData,balanceReminderReads,matchpointStatusOnly,agendaNeedsRefresh,revisionBurstDue,shiftNeedsRefresh} from '../lib/refresh-policy.js';

test('workspace stays unloaded until visible; logout invalidates delayed load',async()=>{
 let owner='a',active=false,creates=0,loads=0,paints=0,resolve;
 const workspace=createDeferredWorkspace({identity:()=>owner,active:()=>active,create:()=>{creates++;return new Promise(r=>{resolve=r;});},rerender:()=>paints++,placeholder:()=> 'loading'});
 assert.equal(workspace.page(),'loading');
 workspace.reset();await workspace.load();assert.equal(creates,0);
 active=true;const pending=workspace.load();await Promise.resolve();assert.equal(creates,1);
 owner=null;workspace.reset();resolve({page:()=> 'ready',load:()=>loads++});
 await pending;assert.equal(loads,0);assert.equal(paints,0);
 owner='b';await workspace.load();assert.equal(loads,1);assert.equal(paints,1);
 assert.equal(workspace.page(),'ready');assert.equal(workspace.then,undefined);
});
test('workspace can retry an unsuccessful import',async()=>{
 let attempts=0;const w=createDeferredWorkspace({identity:()=> 'a',active:()=>true,create:()=>{if(++attempts===1)throw Error('offline');return {load(){},page:()=> 'ready'};},rerender(){},placeholder:error=>error});
 await w.load();assert.match(w.page(),/retry/);await w.load();assert.equal(w.page(),'ready');
});
test('styles stay deferred and each link is requested once across concurrent loads',async()=>{
 class Link extends EventTarget {dataset={poLazyStyle:'./styles/cafeteria-payments.css'}; writes=0;set href(v){this.writes++;this.url=v;};}
 const link=new Link(),doc={querySelectorAll:()=>[link]};
 assert.equal(Object.values(DEFERRED_STYLES).flat().length,6);assert.equal(isDeferredStyle('./styles/cafeteria-payments.css'),true);
 await loadWorkspaceStyles('dashboard','v',doc);assert.equal(link.writes,0);
 const a=loadWorkspaceStyles('cafeteria-payments','v',doc),b=loadWorkspaceStyles('cafeteria-payments','v',doc);
 assert.equal(link.writes,1);link.dispatchEvent(new Event('load'));await Promise.all([a,b]);
 await loadWorkspaceStyles('cafeteria-payments','v',doc);assert.equal(link.writes,1);
});
test('Overview uses only dated reservation projection; concurrent requests coalesce',async()=>{
 const calls=[],rows=[{id:'1',sport:'padel'}];let resolve;
 const store=createDashboardAgendaStore({api:{getSession:()=>({user:{id:'a'}}),listAll:(...args)=>{calls.push(args);return new Promise(r=>{resolve=r;});}},today:()=> '2026-12-19',allowed:()=>true,rerender(){}});
 const a=store.load(),b=store.load();assert.equal(calls.length,1);assert.deepEqual(calls[0],['padel_court_reservations','business_date=eq.2026-12-19&order=booking_start_time.asc',{select:AGENDA_FIELDS}]);resolve(rows);await Promise.all([a,b]);assert.deepEqual(store.snapshot(),{date:'2026-12-19',status:'ready',rows});
});
test('agenda cannot publish a previous session response',async()=>{
 let id='a',resolve,paint=0;
 const store=createDashboardAgendaStore({api:{getSession:()=>({user:{id}}),listAll:()=>new Promise(r=>{resolve=r;})},today:()=> '2026-12-19',allowed:()=>Boolean(id),rerender:()=>paint++});
 const pending=store.load();id=null;store.reset();resolve([{customer_name:'old'}]);await pending;assert.deepEqual(store.snapshot().rows,[]);assert.equal(paint,0);
});
test('ledger index preserves signs, sorting, void exclusion and immutable snapshot refresh',()=>{
 let deltas=0;const index=createLedgerIndex({key:'person',delta:r=>{deltas++;return r.value;},compare:(a,b)=>b.order-a.order});
 const rows=[{person:1,value:10,order:1},{person:1,value:-4,order:2},{person:1,value:100,voided_at:'x'},{person:2,value:7}];
 assert.equal(index.balance(rows,1),6);assert.equal(index.balance(rows,2),7);assert.equal(index.balance(rows,3),0);assert.deepEqual(index.entries(rows,1).map(r=>r.order),[2,1]);assert.equal(deltas,3);
 index.entries(rows,1).pop();assert.equal(index.entries(rows,1).length,2);assert.equal(index.balance([...rows,{person:1,value:-6}],1),0);
});
test('independent routes and targeted revision notifications do not read unrelated datasets',()=>{
 for(const tab of ['court-timetable','private-clients','debts','reminders','tournament','cluba-usage','consignment','cafeteria-payments'])assert.equal(needsSharedData(tab),false);
 for(const tab of ['dashboard','reports','team','settings'])assert.equal(needsSharedData(tab),true);
 assert.deepEqual(balanceReminderReads('private-clients',['private_clients']),{debt:false,privateBalance:false});
 assert.deepEqual(balanceReminderReads('court-timetable',['private_ledger_entries']),{debt:false,privateBalance:true});
 assert.deepEqual(balanceReminderReads('cafeteria-finances',['cafeteria_debt_entries']),{debt:true,privateBalance:false});
 assert.deepEqual(balanceReminderReads('court-timetable',['unexpected']),{debt:true,privateBalance:true});
 assert.equal(matchpointStatusOnly(['matchpoint_sync_status','audit_logs']),true);
 assert.equal(matchpointStatusOnly(['matchpoint_sync_status','padel_court_reservations']),false);
 assert.equal(agendaNeedsRefresh(['cafeteria_finance_entries']),false);assert.equal(agendaNeedsRefresh(['padel_court_reservations']),true);assert.equal(agendaNeedsRefresh(null),true);
 assert.equal(shiftNeedsRefresh(['private_ledger_entries']),false);assert.equal(shiftNeedsRefresh(['staff_profiles']),true);assert.equal(shiftNeedsRefresh(['cafeteria_shift_handovers']),true);
 assert.equal(revisionBurstDue(1000,1000),1350);assert.equal(revisionBurstDue(1000,1400),1750);assert.equal(revisionBurstDue(1000,2400),2500);
});
