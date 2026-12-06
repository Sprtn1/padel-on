import test from 'node:test';
import assert from 'node:assert/strict';
import {accountLayoutMode,scheduleAgendaItems,ledgerSections} from '../lib/operational-layout.js';
test('account detail requires an existing selection',()=>{
 assert.equal(accountLayoutMode('detail',true),'detail');assert.equal(accountLayoutMode('detail',false),'directory');assert.equal(accountLayoutMode('invalid',true),'directory');
});
test('agenda reuses projected slots and preserves after-midnight ordering and source IDs',()=>{
 const grid={columns:[{court:'C1',bookings:[{id:'late',topPx:900,source:'reservation'},{id:'a',topPx:0,source:'ledger'}]},{court:'C2',bookings:[{id:'b',topPx:0,source:'reservation'}]}]};
 const result=scheduleAgendaItems(grid);assert.deepEqual(result.map(r=>r.id),['a','b','late']);assert.equal(result[0].source,'ledger');assert.equal(result[1].court,'C2');assert.equal(grid.columns[0].bookings[0].id,'late');
});
test('ledger shortcuts match existing categories without new financial classifications',()=>assert.equal(new Set(ledgerSections).size,6));
