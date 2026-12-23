// The fake data is generated once, when the staging copy is published. When a
// visitor starts it, every date moves forward so that "today" is their today.
const WEEK_COLUMNS=new Set(['week_start']); // always a Monday
const MONTH_COLUMNS=new Set(['effective_month','month_key']); // always the first of a month
const utc=date=>Date.parse(date+'T00:00:00Z');
const plus=(date,days)=>new Date(utc(date)+days*86400000).toISOString().slice(0,10);
const monday=date=>plus(date,-((new Date(utc(date)).getUTCDay()+6)%7));
const monthNumber=date=>Number(date.slice(0,4))*12+Number(date.slice(5,7));

export async function moveDates(db,from,to){
 const days=Math.round((utc(to)-utc(from))/86400000);
 if(!days)return;
 const weekDays=Math.round((utc(monday(to))-utc(monday(from)))/86400000);
 const months=monthNumber(to)-monthNumber(from);
 const {rows}=await db.query(`select c.table_schema||'.'||c.table_name as name,c.column_name as col,c.data_type as type
  from information_schema.columns c join information_schema.tables t using(table_schema,table_name)
  where t.table_type='BASE TABLE' and (c.table_schema in ('public','club_internal') or (c.table_schema='auth' and c.table_name='users'))
   and (c.data_type in ('date','jsonb') or c.data_type like 'timestamp%') and c.is_generated='NEVER'`);
 await db.transaction(async tx=>{
  // Stored records are moved as they are, without re-running the app's checks.
  await tx.exec('set local session_replication_role=replica');
  for(const table of new Set(rows.map(r=>r.name))){
   const sets=[];
   for(const {col,type} of rows.filter(r=>r.name===table&&r.type!=='jsonb')){
    if(MONTH_COLUMNS.has(col))sets.push([col,`(${col}+interval '${months} months')::date`]);
    else{const n=WEEK_COLUMNS.has(col)?weekDays:days;sets.push([col,type==='date'?`${col}+${n}`:`${col}+interval '${n} days'`]);}
   }
   if(!sets.length)continue;
   // Two steps, so a day never lands on another day that has not moved yet.
   const unique=sets.filter(([col])=>rows.some(r=>r.name===table&&r.col===col&&r.type==='date'));
   if(unique.length)await tx.exec(`update ${table} set ${unique.map(([col])=>`${col}=${col}-interval '4800 months'`).join(',')}`);
   await tx.exec(`update ${table} set ${sets.map(([col,value])=>`${col}=${unique.some(u=>u[0]===col)?value.replace(col,`(${col}+interval '4800 months')::date`):value}`).join(',')}`);
  }
  // Dates inside stored JSON: log details and tournament fixtures.
  for(const {name,col} of rows.filter(r=>r.type==='jsonb')){
   const found=(await tx.query(`select ctid::text as at,${col}::text as value from ${name} where ${col}::text ~ '\\d{4}-\\d{2}-\\d{2}'`)).rows;
   const moved=found.map(r=>({at:r.at,value:r.value.replace(/\b20\d\d-[01]\d-[0-3]\d(?=\D|$)/g,d=>plus(d,days))}));
   if(moved.length)await tx.query(`update ${name} t set ${col}=m.value::jsonb from json_to_recordset($1::text::json) as m(at tid,value text) where t.ctid=m.at`,[JSON.stringify(moved)]);
  }
 });
}
