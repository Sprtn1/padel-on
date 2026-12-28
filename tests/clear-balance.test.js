import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {privateBundleGroups,activePrivateBundle} from '../lib/private-history.js';
import {privateLedgerDelta} from '../lib/debt-reminders.js';
import {cafePrivatePayments} from '../lib/cafeteria-finances.js';
import {summarizePrivateAnalytics} from '../lib/report-analytics.js';
import {accountPaymentChannels} from '../lib/club-finance-insights.js';
import {accountMutationRefresh} from '../lib/refresh-policy.js';

const DAY='2026-12-28';
const row=(id,entry_type,fields={})=>({id,client_id:'c1',entry_type,entry_date:DAY,created_at:id,session_fee_cents:0,paid_cents:0,deposit_cents:0,payment_channel:'cash',...fields});
const debt=row('9','balance_clear',{deposit_cents:1200,payment_channel:'noncash'});
const credit=row('9','balance_clear',{session_fee_cents:1200,payment_channel:'noncash'});

test('Clearing a balance changes it to zero but is never counted as money',()=>{
 assert.equal(-1200+privateLedgerDelta(debt),0);
 assert.equal(1200+privateLedgerDelta(credit),0);
 for(const entry of [debt,credit]){
  assert.deepEqual(cafePrivatePayments([entry],[{id:'c1',name:'Example'}],DAY),[]);
  const totals=summarizePrivateAnalytics([entry],[],DAY,DAY);
  assert.deepEqual([totals.receipts,totals.topups,totals.refunds,totals.sessions],[0,0,0,0]);
  assert.ok(accountPaymentChannels(DAY,DAY,[entry],[]).every(r=>r.total===0));
 }
});
test('A cleared debt keeps the bundle running and out of its payments; a cleared credit closes it',()=>{
 const b={bundle_id:'b',bundle_size:6},session=row('1','session',{session_fee_cents:1200,...b});
 const [group]=privateBundleGroups([session,{...debt,...b}]);
 assert.equal(group.payments,0);assert.equal(group.rows[0].remaining,0);
 assert.equal(activePrivateBundle([group])?.id,'b');
 const closed=privateBundleGroups([row('1','deposit',{deposit_cents:1200,...b}),{...credit,...b}]);
 assert.equal(closed[0].rows[0].remaining,0);assert.equal(activePrivateBundle(closed),null);
});
test('Clear Balance is admin-only in the app and database, and refreshes only the ledger',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const api=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
 const sql=readFileSync(new URL('../supabase/migrations/20261228180000_clear_client_balance.sql',import.meta.url),'utf8');
 assert.match(app,/role==='admin'\?btn\('Close Balance'[^\n]*?btn\('Clear Balance','private-clear-balance'/);
 for(const at of ["case 'clear-private-balance':{","case 'private-clear-balance':{\n"])
  assert.match(app.slice(app.indexOf(at),app.indexOf(at)+120),/role!=='admin'/);
 assert.match(sql,/auth\.uid\(\) is null or not public\.is_admin\(\)/);
 assert.match(sql,/revoke all on function public\.private_clear_balance\(uuid,uuid,bigint,text\) from public,anon/);
 assert.match(api,/"rpc\/private_clear_balance":\["private_ledger_entries","audit_logs"\]/);
 assert.deepEqual(accountMutationRefresh('clear-private-balance','private-clients'),{kind:'private',tables:['private_ledger_entries']});
});
