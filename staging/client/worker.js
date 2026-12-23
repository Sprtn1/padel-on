// Runs the fake database inside the visitor's browser. Changes stay on this
// device (IndexedDB) and are never sent anywhere.
import {PGlite} from './pglite/index.js';
import {pgcrypto} from './pglite/contrib/pgcrypto.js';
import {createDatabaseApi} from './database-api.js';
import {moveDates} from './move-dates.js';
import {RELEASE,ANCHOR} from './release.js';

const STORE='padel-on-staging';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut'}).format(new Date());
const progress=text=>postMessage({progress:text});

const removeStore=()=>new Promise(resolve=>{
 const request=indexedDB.deleteDatabase('/pglite/'+STORE);
 request.onsuccess=request.onerror=request.onblocked=()=>resolve();
});
async function open(dataDir,data){
 const db=await PGlite.create({dataDir,relaxedDurability:true,extensions:{pgcrypto},...(data?{loadDataDir:data}:{})});
 return db;
}
async function fresh(dataDir){
 progress('Downloading the sample club…');
 const response=await fetch(new URL(`./sample-club.bin?v=${RELEASE}`,import.meta.url));
 if(!response.ok)throw Error('The sample data could not be downloaded.');
 const data=await response.blob();
 progress('Setting up the sample club…');
 const db=await open(dataDir,new Blob([data],{type:'application/x-gzip'}));
 await moveDates(db,ANCHOR,today());
 await db.exec(`create table if not exists staging_info(version text,started date);insert into staging_info values('${RELEASE}','${today()}')`);
 return db;
}
async function start(){
 // Without device storage (private browsing) the copy still works, in memory.
 const names=await indexedDB.databases?.().catch(()=>null);
 const saved=names?names.some(d=>d.name==='/pglite/'+STORE):false;
 if(saved){
  try{
   progress('Opening the sample club…');
   const db=await open('idb://'+STORE);
   const {rows:[info]}=await db.query('select version,started::text from staging_info');
   const {rows:[{changed}]}=await db.query('select exists(select 1 from public.staff_sync_events) as changed');
   // A new release, or an untouched copy from an earlier day, starts over.
   if(info.version===RELEASE&&(changed||info.started===today()))return db;
   await db.close();
  }catch(error){console.warn('Staging: starting over.',error);}
  await removeStore();
 }
 try{return await fresh('idb://'+STORE);}
 catch(error){console.warn('Staging: keeping data in memory only.',error);return fresh('memory://');}
}

let ready;
// Only one tab may use the stored database; a second one waits for its turn.
function hold(){
 return new Promise((resolve,reject)=>{
  const begin=()=>start().then(resolve,reject);
  if(!navigator.locks)return begin();
  const waiting=setTimeout(()=>progress('The staging copy is open in another tab. Close that tab to continue here.'),1500);
  navigator.locks.request(STORE,()=>{clearTimeout(waiting);begin();return new Promise(()=>{});});
 });
}
ready=hold().then(async db=>{
 const api=createDatabaseApi(db);
 let last=Number((await db.query('select coalesce(max(id),0)::int as id from public.staff_sync_events')).rows[0].id);
 return {db,async handle(request){
  const result=await api.handle(request);
  if(request.method!=='GET'){
   // The same "something changed" signals the live site receives.
   const {rows}=await db.query('select id::int,source_table from public.staff_sync_events where id>$1 order by id',[last]);
   if(rows.length){last=rows.at(-1).id;postMessage({signals:rows});}
  }
  return result;
 }};
});
ready.then(()=>postMessage({ready:true}),error=>postMessage({failed:error?.message||String(error)}));

onmessage=async({data})=>{
 const {id,reset,request}=data;
 try{
  const running=await ready;
  if(reset){await running.db.close();await removeStore();postMessage({id,result:{status:200,body:''}});return;}
  postMessage({id,result:await running.handle(request)});
 }catch(error){postMessage({id,result:{status:500,body:JSON.stringify({message:error?.message||'The staging copy stopped responding. Reload the page.'})}});}
};
