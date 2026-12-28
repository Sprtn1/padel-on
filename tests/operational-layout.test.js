import test from 'node:test';
import assert from 'node:assert/strict';
import {accountLayoutMode,scheduleAgendaItems,ledgerSections,workspaceOptions,workspaceMode,workspaceTabs,ledgerViewForCategory,fullReportReady} from '../lib/operational-layout.js';
test('account detail requires an existing selection',()=>{
 assert.equal(accountLayoutMode('detail',true),'detail');assert.equal(accountLayoutMode('detail',false),'directory');assert.equal(accountLayoutMode('invalid',true),'directory');
});
test('agenda reuses projected slots and preserves after-midnight ordering and source IDs',()=>{
 const grid={columns:[{court:'C1',bookings:[{id:'late',topPx:900,source:'reservation'},{id:'a',topPx:0,source:'ledger'}]},{court:'C2',bookings:[{id:'b',topPx:0,source:'reservation'}]}]};
 const result=scheduleAgendaItems(grid);assert.deepEqual(result.map(r=>r.id),['a','b','late']);assert.equal(result[0].source,'ledger');assert.equal(result[1].court,'C2');assert.equal(grid.columns[0].bookings[0].id,'late');
});
test('ledger shortcuts match existing categories without new financial classifications',()=>assert.equal(new Set(ledgerSections).size,6));

test('internal workspaces default to account directories and do not expose admin settings to staff',()=>{
 assert.equal(workspaceMode('private-clients','invalid'),'clients');assert.equal(workspaceMode('debts','invalid'),'accounts');
 assert.deepEqual(workspaceOptions('settings',{admin:false,ordering:true}).map(x=>x[0]),['ordering','whatsapp','account','device','help']);
 assert.deepEqual(workspaceOptions('settings',{admin:false,ordering:false}).map(x=>x[0]),['whatsapp','account','device','help']);
 assert.deepEqual(workspaceOptions('settings',{admin:false,ordering:false,basic:true}).map(x=>x[0]),['account','device','help']);
 assert.equal(workspaceMode('settings','accounts',{admin:false,ordering:true}),'ordering');
});
test('each workspace has one active button and valid actions',()=>{
 for(const page of ['private-clients','debts','reports','settings','cafeteria-finances']){
  const html=workspaceTabs(page,'invalid');assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
  assert.equal((html.match(/data-action="workspace-view"/g)||[]).length,workspaceOptions(page).length);
 }
});
test('ledger search categories open their actual workspace',()=>{
 for(const c of ['padel_courts','pickleball_courts','basketball_courts'])assert.equal(ledgerViewForCategory(c),'reservations');
 for(const c of ['balls','general_payment','other_income','racket_rental'])assert.equal(ledgerViewForCategory(c),'transactions');
});
test('full report export waits for all applicable financial, activity and comparison sources',()=>{
 const valid={metrics:{},financial:{}};
 assert.equal(fullReportReady(valid),true);
 for(const changes of [{financial:null},{metrics:null},{loading:true},{comparison:true},{monthly:true}])assert.equal(fullReportReady({...valid,...changes}),false);
 assert.equal(fullReportReady({...valid,monthly:true,accountsReady:true,comparison:true,compareMetrics:{},compareFinancial:{}}),true);
});
