// Isolated visual-preview data. No production API, credentials, or network calls.
import {createNetworkMetrics} from './network-metrics.js';
import {todayBeirut,addDays} from './date.js';
const metric=createNetworkMetrics(),KEY='padel-on-preview-auth';
const day=todayBeirut(),prior=addDays(day,-1);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const staff={id:id(1),email:'demo@example.invalid',role:'admin',active:true};
const users=[
 {id:id(10),name:'Alex Demo',weekly_allowance:3,active:true,unlimited:false,team_category:'team'},
 {id:id(11),name:'Sam Demo',weekly_allowance:2,active:true,unlimited:false,team_category:'rising_stars'},
 {id:id(12),name:'Taylor Demo',weekly_allowance:3,active:true,unlimited:false,team_category:'ladies_team'}
];
const data={
 staff_profiles:[staff],team_members:users,
 padel_court_reservations:[
  {id:id(70),business_date:day,sport:'padel',court_number:'C1',booking_start_time:'09:00:00',booking_end_time:'10:00:00',duration_minutes:60,customer_name:'Demo court booking',status:'confirmed',booking_type:'reservation',revision:1},
  {id:id(71),business_date:day,sport:'padel',court_number:'C2',booking_start_time:'00:00:00',booking_end_time:'01:00:00',duration_minutes:60,customer_name:'Demo late booking',status:'tentative',booking_type:'reservation',revision:1}
 ],
 team_matches:[{id:id(30),played_on:day,created_at:day+'T10:00:00Z',benefit_type:'free'}],
 team_games:[{id:id(31),match_id:id(30),member_id:id(10),played_on:day,created_at:day+'T10:00:00Z'}],
 private_clients:[{id:id(40),name:'Jordan Demo',client_code:'131',active:true,notes:'Synthetic example only.'},{id:id(41),name:'Casey Demo',client_code:'132',active:true,notes:''},...Array.from({length:104},(_,i)=>({id:id(1000+i),name:'Synthetic Client '+String(i+1).padStart(3,'0'),client_code:String(1000+i),active:true,notes:''}))],
 private_coaches:[{id:id(42),name:'Demo Coach',active:true}],
 private_ledger_entries:[{id:id(43),client_id:id(40),coach_id:id(42),entry_type:'session',entry_date:day,session_fee_cents:3000,paid_cents:2000,payment_channel:'cash',created_at:day+'T10:30:00Z'},{id:id(44),client_id:id(40),entry_type:'deposit',entry_date:day,deposit_cents:90800,payment_channel:'whish',created_at:day+'T10:31:00Z'}],
 cafeteria_debt_people:[{id:id(50),name:'Morgan Demo',active:true,notes:'Example account'},...Array.from({length:105},(_,i)=>({id:id(2000+i),name:'Synthetic Account '+String(i+1).padStart(3,'0'),active:true,notes:''}))],
 cafeteria_debt_entries:[{id:id(51),person_id:id(50),entry_type:'charge',entry_date:prior,amount_cents:1250,created_at:prior+'T10:00:00Z'},{id:id(52),person_id:id(50),entry_type:'payment',entry_date:day,amount_cents:3200,payment_channel:'whish',created_at:day+'T11:00:00Z'}],
 cafeteria_finance_entries:[{id:id(60),entry_date:day,category:'other_income',name:'Demo sale',amount_cents:4500,created_at:day+'T10:00:00Z'}],
 whish_ledger_entries:[{id:id(67),source_private_entry_id:id(44),entry_date:day,entry_type:'deposit',name:'Demo private topup',amount_cents:90800,created_at:day+'T10:31:00Z'},{id:id(68),source_cafeteria_debt_entry_id:id(52),entry_date:day,entry_type:'deposit',name:'Demo cafeteria payment',amount_cents:3200,created_at:day+'T11:00:00Z'},{id:id(62),entry_date:day,entry_type:'deposit',name:'Demo Whish court payment',amount_cents:1250,source_court_split_id:id(63),created_at:day+'T12:00:00Z'},{id:id(65),entry_date:day,entry_type:'deposit',name:'Padel Courts',amount_cents:2000,created_at:day+'T12:10:00Z'},{id:id(66),entry_date:day,entry_type:'deposit',name:'padel court',amount_cents:3000,created_at:day+'T12:11:00Z'},{id:id(64),entry_date:prior,entry_type:'withdrawal',name:'Demo Whish transfer',amount_cents:400,created_at:prior+'T09:00:00Z'}],
 whish_wallet_settings:[{id:id(61),opening_balance_cents:3500}]
};
let session=null;
try{if(sessionStorage.getItem(KEY)==='1')session=makeSession()}catch{}
function makeSession(){return {access_token:'isolated-preview-only',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:staff.id,email:staff.email}}}
export const configured=true;
export function getSession(){return session}
export async function login(email,password){
 if(email!=='demo@example.invalid'||password!=='preview')throw Error('Use only demo@example.invalid / preview. Never enter staff credentials here.');
 session=makeSession();try{sessionStorage.setItem(KEY,'1')}catch{}return session;
}
export async function signOut(){session=null;try{sessionStorage.removeItem(KEY)}catch{}}
export async function refresh(){if(!session)throw Error('Sign in to the preview.');session=makeSession();return session;}
export async function token(){return session?.access_token||''}
function read(table,query=''){
 let rows=(data[table]||[]).slice();
 for(const [key,expr] of new URLSearchParams(query)){
  if(['select','order','limit','offset','or','and'].includes(key))continue;
  const dot=expr.indexOf('.');if(dot<0)continue;
  const op=expr.slice(0,dot),v=expr.slice(dot+1);
  rows=rows.filter(r=>{
   const actual=r[key],s=String(actual??'null');
   if(op==='eq')return s===v;
   if(op==='neq')return s!==v;
   if(op==='gte')return s>=v;
   if(op==='lte')return s<=v;
   if(op==='gt')return s>v;
   if(op==='lt')return s<v;
   if(op==='is')return v==='null'?actual==null:s===v;
   if(op==='not'&&v==='is.null')return actual!=null;
   if(op==='in')return v.slice(1,-1).split(',').includes(s);
   return true;
  });
 }
 return structuredClone(rows);
}
export async function list(table,filter=''){return read(table,filter)}
export const listAll=list;
export async function historicalSearchRead(table,path){return read(table,path.split('?')[1]||'')}
const blocked=()=>{throw Error('Read-only demo: changes and external actions are disabled. No production data was accessed.')};
export async function request(method,path){if(method==='GET'||method==='HEAD'){const [table,q]=path.split('?');return read(table,q)}return blocked()}
export async function rpc(name){if(['cafeteria_pending_private_sessions','cafeteria_handover_staff_directory'].includes(name))return [];return blocked()}
export async function insert(){return blocked()}
export async function patch(){return blocked()}
export async function functionCall(){return blocked()}
export async function functionUpload(){return blocked()}
export const getNetworkDiagnostics=()=>metric.snapshot();
export const recordRealtimeStatus=status=>metric.realtime(status);
export const invalidateReadCache=()=>{};
export const setReadCacheActive=()=>{};
