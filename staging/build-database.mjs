// Builds the staging database (structure only) from the repository's own SQL,
// inside PGlite. Never connects to Supabase.
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync,readdirSync} from 'node:fs';

const sqlFile=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const MIGRATIONS='../supabase/migrations/';

// The oldest migrations share a date with no time, so their file names do not say
// the order they ran in. Same-day files are retried until each one's needs exist.
function batches(files){
 const result=[];
 for(const file of files){
  const day=/^(\d{8})_/.exec(file)?.[1];
  if(day&&result.at(-1)?.day===day)result.at(-1).files.push(file);
  else result.push({day,files:[file]});
 }
 return result;
}
// Uses staff_profiles.suspended, which a later-numbered file adds.
const RUN_AFTER={'20261208161831_staff_owner_self_edit_and_permission_pilot.sql':'20261208183500_staff_account_suspension.sql'};
// Each fills a gap between two migrations (see the file's own note).
const RUN_BEFORE={
 '20261202170000_reservation_ball_sales.sql':'./db/racket-rentals.sql',
 '20261218193000_delegated_reminders_and_bundle_expiry.sql':'./db/log-duplicates.sql'
};

// Extensions come from supabase-stand-ins.sql; each file already runs in one
// transaction; three functions lack a semicolon after their body.
const clean=sql=>sql.replace(/create extension[^;]*;/gi,'').replace(/^\s*(begin|commit)\s*;/gim,'').replace(/(END \$function\$)\n/g,'$1;\n');

export async function buildDatabase(){
 const db=new PGlite({extensions:{pgcrypto}});
 await db.exec(sqlFile('./db/supabase-stand-ins.sql'));
 await db.exec('set search_path=public,extensions');
 await db.exec(clean(sqlFile('../supabase/schema.sql')));
 const files=readdirSync(new URL(MIGRATIONS,import.meta.url)).filter(f=>f.endsWith('.sql')).sort();
 for(const [file,after] of Object.entries(RUN_AFTER)){
  files.splice(files.indexOf(file),1);
  files.splice(files.indexOf(after)+1,0,file);
 }
 const run=async sql=>{
  await db.exec('begin');
  try{await db.exec(clean(sql));await db.exec('commit');}
  catch(error){await db.exec('rollback');throw error;}
 };
 for(const {files:batch} of batches(files)){
  let waiting=batch;
  while(waiting.length){
   const failed=[];
   for(const file of waiting){
    try{
     if(RUN_BEFORE[file])await run(sqlFile(RUN_BEFORE[file]));
     await run(sqlFile(MIGRATIONS+file));
    }catch(error){failed.push({file,error});}
   }
   if(failed.length===waiting.length)throw Error('Staging database: '+failed.map(f=>`${f.file}: ${f.error.message}`).join('\n'));
   waiting=failed.map(f=>f.file);
  }
 }
 return db;
}
