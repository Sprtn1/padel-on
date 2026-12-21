// Test helper: answers rpc('whish_wallet_balances') for page mocks that only
// serve table rows, using the same rules as the database function
// (supabase/migrations/20261221190000_cafeteria_finance_light_reads.sql).
// The helper's own row reads are not forwarded, so mocks that count reads are unaffected.
import {whishSummary} from '../lib/cafeteria-finances.js';
export function mockWhishBalances(options){
 const api=options?.api;
 if(!api||typeof api!=='object')return options;
 const wrapped=Object.create(api);
 wrapped.rpc=async(name,args,...rest)=>{
  if(name==='whish_wallet_balances'){
   const read=async table=>{try{const rows=await api.listAll(table,'');return Array.isArray(rows)?rows:[]}catch{return []}};
   const [rows,settings]=[await read('whish_ledger_entries'),await read('whish_wallet_settings')];
   const opening=settings.length&&settings[0].opening_balance_cents!==undefined?Number(settings[0].opening_balance_cents):60;
   return {opening_cents:opening,current_cents:whishSummary(rows,opening).balance,through_day_cents:whishSummary(rows,opening,args?.p_day).balance};
  }
  // The admin past-days list has its own tests; keep other page mocks' write counts unchanged.
  if(name==='cafeteria_days_needing_attention')return [];
  if(typeof api.rpc!=='function')throw Error('rpc not mocked: '+name);
  return api.rpc(name,args,...rest);
 };
 return {...options,api:wrapped};
}
