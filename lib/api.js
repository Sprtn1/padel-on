const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = await import(`../config.js?v=${new URL(import.meta.url).searchParams.get('v') || Date.now().toString(36)}`);
import {createInFlightCoalescer} from './inflight-reads.js';
import {createReadCache} from './read-cache.js';
const readCache=createReadCache();
const historicalCache=createReadCache({ttl:300000,maxEntries:60});
const coalesceHistorical=createInFlightCoalescer();
import {createNetworkMetrics} from './network-metrics.js';
const networkMetrics=createNetworkMetrics();
export const getNetworkDiagnostics=()=>networkMetrics.snapshot();
export const recordRealtimeStatus=status=>networkMetrics.realtime(status);
// Sync signals for tables that are never read through these caches. An unknown table
// clears everything, so a product price edit must not throw away unrelated pages' data.
const UNCACHED_SIGNALS=new Set(['cafeteria_pos_settings','club_settings']);
export const invalidateReadCache=table=>{if(UNCACHED_SIGNALS.has(table))return;networkMetrics.invalidate();readCache.invalidate(table);historicalCache.invalidate(table)};
export const setReadCacheActive=active=>{readCache.enable(active);historicalCache.enable(active);if(!active)historicalCache.invalidate();};
const READ_ONLY_RPCS=new Set(['cafeteria_pending_private_sessions','cafeteria_handover_staff_directory','list_staff_action_logs','list_staff_action_logs_period','list_staff_activity_feed','fixed_booking_contact_get','reminder_names_lookup','cafeteria_pos_catalog','cafeteria_pos_sales_report','whish_wallet_balances','cafeteria_days_needing_attention','club_matchpoint_courts','club_export_start','club_export_rows']);
const coalesceListAll=createInFlightCoalescer();
const STORE='padelon_auth_v1';
export const configured = /^https:\/\/[^\s]+\.supabase\.co\/?$/.test(SUPABASE_URL) && !SUPABASE_PUBLISHABLE_KEY.startsWith('YOUR_');
const base=SUPABASE_URL.replace(/\/$/,'');
let session=null;
try{session=JSON.parse(localStorage.getItem(STORE)||'null')}catch{session=null}
let pendingRefresh=null;
function store(s){if(!s||s.user?.id!==session?.user?.id){readCache.invalidate();readCache.enable(false);historicalCache.invalidate();historicalCache.enable(false);networkMetrics.reset()}session=s; if(s)localStorage.setItem(STORE,JSON.stringify(s));else localStorage.removeItem(STORE);}
function errorText(response,body){return body?.message||body?.error_description||body?.msg||body?.error||`Request failed (${response.status})`}
async function fetchJSON(url,options={}){
 const read=!options.method||options.method==='GET';
 const authRequest=url.startsWith(`${base}/auth/v1/`);
 const controller=(read||authRequest)?new AbortController():null;
 const timer=controller?setTimeout(()=>controller.abort(),15000):null;
 let r,raw;try{r=await fetch(url,{...options,...(controller?{signal:controller.signal}:{})});raw=await r.text()}catch{networkMetrics.record(url,options.method||'GET',null,false);throw Object.assign(Error('Network error. Check your internet connection.'),{status:0});}finally{if(timer!==null)clearTimeout(timer)}
 networkMetrics.record(url,options.method||'GET',raw,r.ok);
 let body;try{body=raw?JSON.parse(raw):null}catch{body={message:raw}}
 if(!r.ok)throw Object.assign(Error(errorText(r,body)),{status:r.status});return body;
}
export function getSession(){return session;}
export async function login(email,password){
 const data=await fetchJSON(`${base}/auth/v1/token?grant_type=password`,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({email,password})});
 const factor=verifiedFactor(data.user);
 // Keep a password-only session out of the app until the second step passes.
 if(factor){pendingTwoStep={accessToken:data.access_token,factorId:factor.id};return {twoStep:true};}
 pendingTwoStep=null;storeSession(data);return data;
}
// Two-step login (authenticator app). The database also refuses password-only
// sessions of accounts that turned it on; this only drives the screens.
let pendingTwoStep=null;
const verifiedFactor=user=>(user?.factors||[]).find(f=>f.factor_type==='totp'&&f.status==='verified')||null;
const storeSession=data=>store({...data,expires_at:Math.floor(Date.now()/1000)+data.expires_in});
const authCall=(method,path,jwt,data)=>fetchJSON(`${base}/auth/v1/${path}`,{method,headers:{'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${jwt}`},...(data===undefined?{}:{body:JSON.stringify(data)})});
async function passTwoStep(jwt,factorId,code){
 const challenge=await authCall('POST',`factors/${factorId}/challenge`,jwt,{});
 return authCall('POST',`factors/${factorId}/verify`,jwt,{challenge_id:challenge.id,code});
}
export async function finishTwoStepLogin(code){
 if(!pendingTwoStep)throw Error('Please sign in again.');
 const pending=pendingTwoStep,data=await passTwoStep(pending.accessToken,pending.factorId,code);
 if(pendingTwoStep!==pending)throw Error('Please sign in again.');
 pendingTwoStep=null;storeSession(data);return data;
}
export function cancelTwoStepLogin(){pendingTwoStep=null;}
export async function enrollTwoStep(){
 const jwt=await token(),user=await authCall('GET','user',jwt);
 if(verifiedFactor(user))throw Error('Two-step login is already on. Refresh the page.');
 for(const old of user.factors||[])if(old.status!=='verified')await authCall('DELETE',`factors/${old.id}`,jwt);
 const made=await authCall('POST','factors',jwt,{factor_type:'totp',friendly_name:'Padel On '+Date.now(),issuer:'Padel On'});
 const qr=String(made.totp.qr_code||'');
 return {id:made.id,secret:made.totp.secret,qr:qr.startsWith('data:')?qr:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr)};
}
export async function confirmTwoStep(factorId,code){
 const user=session?.user?.id,data=await passTwoStep(await token(),factorId,code);
 if(!user||session?.user?.id!==user)throw Error('Please sign in again.');
 storeSession(data);
}
export async function removeTwoStep(){
 const jwt=await token(),user=await authCall('GET','user',jwt);
 for(const factor of user.factors||[])await authCall('DELETE',`factors/${factor.id}`,jwt);
}
export const recoverAccount=data=>fetchJSON(`${base}/functions/v1/account-recovery`,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify(data)});
export async function refresh(){
 if(pendingRefresh)return pendingRefresh;
 if(!session?.refresh_token)throw Error('Please sign in again.');
 pendingRefresh=(async()=>{
 const originalToken=session.refresh_token;
 try{
  const data=await fetchJSON(`${base}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({refresh_token:originalToken})});
  // A logout during refresh must not recreate a signed-in session.
  if(!session || session.refresh_token!==originalToken)throw Error('Please sign in again.');
  store({...data,expires_at:Math.floor(Date.now()/1000)+data.expires_in});return session;
 }
 catch(e){if(session?.refresh_token===originalToken)store(null);throw e;}finally{pendingRefresh=null}
 })();return pendingRefresh;
}
export async function token(){
 if(!session?.access_token)throw Error('Please sign in.');
 if(!session.expires_at || session.expires_at<Date.now()/1000+90)await refresh();
 return session.access_token;
}
export async function request(method,path,data,extra={}){
 const jwt=await token();
 const headers={'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${jwt}`,Prefer:'return=representation',...extra.headers};
 const mutation=method!=='GET'&&method!=='HEAD'&&!READ_ONLY_RPCS.has(path.startsWith('rpc/')?path.slice(4):'');
 // ClubA tables are isolated and intentionally not in either shared read cache.
 // Their direct writes have no cross-workspace database triggers.
 const isolatedClubA=mutation&&/^(cluba_usage_entries|cluba_monthly_prices)(?:\?|$)/.test(path);
 // Confirmation touches only the reminder table, which is read uncached by Reminders.
 // The ordinary reservation and historical caches contain no confirmation status.
 const isolatedReminder=mutation&&(path==='rpc/confirm_manual_whatsapp_reminder'||path==='rpc/confirm_manual_reminder_with_names'||path.startsWith('manual_whatsapp_templates?'));
 // Expiry creates one private ledger adjustment and its audit record, without cash or booking writes.
 const expiryMutation=mutation&&path==='rpc/private_expire_bundle';
 const freezeMutation=mutation&&path==='rpc/private_set_bundle_freeze';
 // These RPCs change client/account metadata and audit history only. Other writes keep
 // the conservative broad invalidation until their server-side dependencies are audited.
 // Adding or moving an order-list item touches that list and the audit history only.
 const accountMutation=mutation&&(path.startsWith('order_catalog_items?')?["order_catalog_items","audit_logs"]:{
  "rpc/private_add_client":["private_clients","audit_logs"],
  "rpc/private_update_client":["private_clients","audit_logs"],
  // A clearing is one noncash private ledger row: no cash, Whish or booking writes.
  "rpc/private_clear_balance":["private_ledger_entries","audit_logs"],
  "rpc/private_set_arabic_name":["private_clients","audit_logs"],
  // Recorded from a reservation: the game tables only, never the booking or its payment.
  "rpc/club_reservation_team_match":["team_matches","team_games","audit_logs"],
  "rpc/club_reservation_benefit_game":["other_games","other_players","audit_logs"],
  "rpc/club_coach_save":["private_coaches","audit_logs"],
  "rpc/club_matchmaker_save":["matchmakers","audit_logs"],
  "rpc/cafeteria_update_person":["cafeteria_debt_people","audit_logs"],
  "rpc/cafeteria_add_person":["cafeteria_debt_people","cafeteria_debt_entries","audit_logs"],
  // Debt/bundle reminder: an uncached send log plus, at most, one saved contact number.
  "rpc/confirm_account_whatsapp_reminder":["cafeteria_debt_people","private_clients","audit_logs"],
  // Cafeteria product list and exchange rate: own tables (read via RPC, never cached) plus audit history.
  "rpc/cafeteria_product_save":["audit_logs"],
  "rpc/cafeteria_product_set_archived":["audit_logs"],
  "rpc/cafeteria_pos_set_rate":["audit_logs"],
  // A sale writes its own (uncached) tables plus only the ledger its payment uses.
  "rpc/cafeteria_pos_record_sale":{
   cash:["audit_logs"],whish:["whish_ledger_entries","audit_logs"],split:["whish_ledger_entries","audit_logs"],
   debt:["cafeteria_debt_entries","audit_logs"],family:["cafeteria_finance_entries","audit_logs"]
  }[data?.p_payment],
  // Open tabs: own uncached table (read with cache:false). Discarding a tab with items is audited.
  "rpc/cafeteria_pos_tab_save":[],
  "rpc/cafeteria_pos_tab_discard":["audit_logs"],
  "rpc/cafeteria_pos_set_pinned":["audit_logs"],
  // A refund writes its own (uncached) tables plus the ledger the money goes back through.
  "rpc/cafeteria_pos_record_refund":{cash:["audit_logs"],whish:["whish_ledger_entries","audit_logs"],account:["cafeteria_debt_entries","audit_logs"]}[data?.p_method],
  "rpc/cafeteria_pos_void_refund":["whish_ledger_entries","cafeteria_debt_entries","audit_logs"],
  "rpc/cafeteria_pos_void_sale":["whish_ledger_entries","cafeteria_debt_entries","cafeteria_finance_entries","audit_logs"],
  // Closing, approving or reopening a day changes its status row, not its entries.
  "rpc/cafeteria_change_day_status":["cafeteria_day_closings","audit_logs"],
  "rpc/whish_record_entry":["whish_ledger_entries","audit_logs"]
 })[path];
 const invalidateMutation=()=>{
  if(expiryMutation){for(const table of ['private_ledger_entries','audit_logs']){readCache.invalidate(table);historicalCache.invalidate(table);}}
  else if(freezeMutation){for(const table of ['private_clients','audit_logs']){readCache.invalidate(table);historicalCache.invalidate(table);}}
  else if(accountMutation){for(const table of accountMutation){readCache.invalidate(table);historicalCache.invalidate(table);}}
  else{readCache.invalidate();historicalCache.invalidate();}
 };
 if(mutation&&!isolatedClubA&&!isolatedReminder)invalidateMutation();
 try{return await fetchJSON(`${base}/rest/v1/${path}`,{method,headers,...(data===undefined?{}:{body:JSON.stringify(data)})});}
 finally{if(mutation&&!isolatedClubA&&!isolatedReminder)invalidateMutation();}
}
export function historicalSearchRead(table,path){
 if(typeof table!=='string'||typeof path!=='string'||!path.startsWith(table+'?'))return Promise.reject(Error('Invalid historical search.'));
 const key=(session?.access_token||'')+'\u0000'+path;
 const cached=session?.expires_at>Date.now()/1000+90?historicalCache.get(key,table):undefined;
 if(cached!==undefined){networkMetrics.cacheHit();return Promise.resolve(cached);}
 const epoch=historicalCache.generation(table);
 return coalesceHistorical(key+'\u0000'+epoch,async()=>{
  const rows=await request('GET',path);
  if(Array.isArray(rows))historicalCache.put(key,table,rows,epoch);
  return rows;
 });
}
export async function list(table,filter='') {return await request('GET',`${table}?select=*${filter?`&${filter}`:''}`);}
export function listAll(table,filter='',{select='*',cache=true}={}) {
 // Cache only exact queries for tracked tables, with session-scoped keys.
 const cacheKey=(session?.access_token||'')+'\u0000'+table+'\u0000'+filter+(select==='*'?'':'\u0000'+select);
 const cached=cache&&session?.expires_at>Date.now()/1000+90?readCache.get(cacheKey,table):undefined;
 if(cached!==undefined){networkMetrics.cacheHit();return Promise.resolve(cached);}
 // Uncached queries still coalesce with identical in-flight uncached queries.
 const epoch=readCache.generation(table),key=(cache?'cached:':'fresh:')+cacheKey+'\u0000'+epoch;
 return coalesceListAll(key,async()=>{
  let rows=[],page=0;
  while(true){
   const chunk=await request('GET',`${table}?select=${select}${filter?`&${filter}`:''}`,
    undefined,{headers:{Range:`${page*1000}-${(page+1)*1000-1}`}});
   rows.push(...chunk);
   if(chunk.length<1000)break;
   page++;
   if(page>100)throw Error('Too many rows: contact administrator.');
  }
  if(cache)readCache.put(cacheKey,table,rows,epoch);
  return rows;
 });
}
export const insert=(table,data)=>request('POST',table,data);
export const patch=(table,id,data)=>request('PATCH',`${table}?id=eq.${encodeURIComponent(id)}`,data);
// Read-only RPCs whose result depends only on these tracked tables. They are kept
// until one of the tables changes (or the normal cache lifetime ends), like listAll.
const CACHED_RPCS=Object.freeze({whish_wallet_balances:['whish_ledger_entries','whish_wallet_settings']});
export function rpc(name,args={}){
 const tables=Object.hasOwn(CACHED_RPCS,name)?CACHED_RPCS[name]:null;
 if(!tables)return request('POST',`rpc/${name}`,args);
 const table=tables[0],epoch=readCache.generation(table);
 const key=(session?.access_token||'')+'\u0000rpc\u0000'+name+'\u0000'+JSON.stringify(args)+'\u0000'+tables.map(t=>readCache.generation(t)).join('|');
 const cached=session?.expires_at>Date.now()/1000+90?readCache.get(key,table):undefined;
 if(cached!==undefined){networkMetrics.cacheHit();return Promise.resolve(cached);}
 return coalesceListAll(key,async()=>{
  const result=await request('POST',`rpc/${name}`,args);
  if(result&&typeof result==='object')readCache.put(key,table,result,epoch);
  return result;
 });
}
export async function functionCall(name,data,{keepCache=false}={}){const jwt=await token();const drop=()=>{if(!keepCache){readCache.invalidate();historicalCache.invalidate();}};drop();try{return await fetchJSON(`${base}/functions/v1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${jwt}`},body:JSON.stringify(data)});}finally{drop();}}
export async function functionUpload(name,formData){
 if(!(formData instanceof FormData))throw Error('FormData upload required.');
 const jwt=await token();
 // Browser provides the multipart boundary. Never set Content-Type manually.
 readCache.invalidate();historicalCache.invalidate();try{return await fetchJSON(`${base}/functions/v1/${name}`,{
  method:'POST',
  headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${jwt}`},
  body:formData
 });}finally{readCache.invalidate();historicalCache.invalidate();}
}
export async function signOut(){
 // Hide protected data immediately, even when the network is slow or offline.
 const accessToken=session?.access_token;
 store(null);
 if(!accessToken)return;
 try{await fetchJSON(`${base}/auth/v1/logout`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${accessToken}`}})}catch{}
}
