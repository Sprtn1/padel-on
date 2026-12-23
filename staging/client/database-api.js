// A small stand-in for the parts of Supabase the app uses (data API, sign-in,
// Edge Functions), answered by the PGlite database it is given. It runs in the
// staging copy's worker and while the fake data is generated. No network access.

const ident=name=>{
 if(!/^[a-z_][a-z0-9_]*$/i.test(name))throw Object.assign(Error('Invalid name '+name),{status:400});
 return '"'+name+'"';
};
const literal=value=>"'"+String(value).replace(/'/g,"''")+"'";

// Splits "a.eq.1,or(b.eq.2,c.eq.3)" on commas outside parentheses.
function splitTop(text){
 const parts=[];let depth=0,start=0;
 for(let i=0;i<text.length;i++){
  if(text[i]==='(')depth++;
  else if(text[i]===')')depth--;
  else if(text[i]===','&&!depth){parts.push(text.slice(start,i));start=i+1;}
 }
 return [...parts,text.slice(start)].filter(Boolean);
}
const OPERATORS={eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<='};
function condition(column,filter){
 const [,not,operator,value]=/^(not\.)?([a-z]+)\.([\s\S]*)$/.exec(filter)||[];
 const col=ident(column);let sql;
 if(OPERATORS[operator])sql=`${col} ${OPERATORS[operator]} ${literal(value)}`;
 else if(operator==='is'&&/^(null|true|false)$/.test(value))sql=`${col} is ${value}`;
 else if(operator==='in'){
  const items=splitTop(value.replace(/^\(|\)$/g,'')).map(v=>literal(v.replace(/^"|"$/g,'')));
  sql=items.length?`${col} in (${items.join(',')})`:'false';
 }
 else if(operator==='ilike'||operator==='like')sql=`${col}::text ${operator} ${literal(value.replace(/\*/g,'%'))}`;
 else throw Object.assign(Error('Unsupported filter '+filter),{status:400});
 return not?`not (${sql})`:sql;
}
function group(kind,text){
 const parts=splitTop(text.replace(/^\(|\)$/g,'')).map(part=>{
  const nested=/^(and|or)(\([\s\S]*\))$/.exec(part);
  if(nested)return group(nested[1],nested[2]);
  const dot=part.indexOf('.');
  return condition(part.slice(0,dot),part.slice(dot+1));
 });
 return '('+parts.join(` ${kind} `)+')';
}
const RESERVED=new Set(['select','order','limit','offset','on_conflict']);
function where(params){
 const parts=[];
 for(const [key,value] of params){
  if(RESERVED.has(key))continue;
  parts.push(key==='and'||key==='or'?group(key,value):condition(key,value));
 }
 return parts.length?' where '+parts.join(' and '):'';
}
// Accepts "name", "alias:name" and "alias:json->>key".
function column(text){
 const [,alias,name,key]=/^(?:(\w+):)?(\w+)(?:->>(\w+))?$/.exec(text.trim())||[];
 if(!name)throw Object.assign(Error('Unsupported column '+text),{status:400});
 return ident(name)+(key?`->>${literal(key)}`:'')+(alias||key?` as ${ident(alias||key)}`:'');
}
// Related records the app reads together with a row: their link column, and
// whether a row has one of them (an object) or several (a list).
const RELATED={
 manual_whatsapp_reminder_confirmations:{link:'reservation_id',one:true},
 cafeteria_pos_sale_lines:{link:'sale_id'}
};
const columns=(select,target)=>!select||select==='*'?'*':splitTop(select).map(part=>{
 const [,related,fields]=/^(\w+)\((.*)\)$/.exec(part)||[];
 if(!related)return column(part);
 if(!RELATED[related])throw Object.assign(Error('Unsupported related table '+related),{status:400});
 const {link,one}=RELATED[related],value=one?'row_to_json(x)':"coalesce(json_agg(row_to_json(x)),'[]')";
 return `(select ${value} from (select ${columns(fields)} from public.${ident(related)} where ${ident(link)}=${target}.id) x) as ${ident(related)}`;
}).join(',');
function orderBy(order){
 if(!order)return '';
 return ' order by '+order.split(',').map(item=>{
  const [col,...flags]=item.split('.');
  return ident(col)+(flags.includes('desc')?' desc':' asc')+(flags.includes('nullsfirst')?' nulls first':flags.includes('nullslast')?' nulls last':'');
 }).join(',');
}

const STATUS={42501:403,23505:409,23503:409,PGRST202:404,PT401:401};
const decode=part=>JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));
const encode=value=>btoa(JSON.stringify(value)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const TOKEN_SECONDS=3600;

export function createDatabaseApi(db,{now=()=>Date.now()}={}){
 const signatures=new Map();
 let queue=Promise.resolve();

 // Runs one request the way Supabase does: one transaction, under the database
 // role and identity of the caller, so permissions and row rules really apply.
 function run(role,claims,task,headers={}){
  const result=queue.then(()=>db.transaction(async tx=>{
   await tx.query(`select set_config('request.jwt.claims',$1,true),set_config('request.headers',$2,true)`,
    [JSON.stringify({role,...claims}),JSON.stringify(headers)]);
   await tx.exec(`set local role ${ident(role)}`);
   return task(tx);
  }));
  queue=result.catch(()=>{});
  return result;
 }
 const asService=(task,headers)=>run('service_role',{},task,headers);

 async function signature(tx,name,given){
  const key=name+'('+given.sort().join()+')';
  if(!signatures.has(key)){
   const {rows}=await tx.query(`select p.proretset as many, t.typtype in ('c') or t.typname='record' as composite, t.typname='void' as empty,
     p.pronargs-p.pronargdefaults as required,
     (select coalesce(json_agg(json_build_object('name',p.proargnames[i],'type',format_type(p.proargtypes[i-1],null)) order by i),'[]')
      from generate_series(1,p.pronargs) i) as args
    from pg_proc p join pg_type t on t.oid=p.prorettype
    where p.pronamespace='public'::regnamespace and p.proname=$1`,[name]);
   const found=rows.find(row=>given.every(g=>row.args.some(a=>a.name===g))&&row.args.slice(0,row.required).every(a=>given.includes(a.name)));
   if(!found)throw Object.assign(Error(`Could not find the function public.${name}`),{code:'PGRST202'});
   signatures.set(key,found);
  }
  return signatures.get(key);
 }
 async function callFunction(tx,name,args={}){
  const given=Object.keys(args),fn=await signature(tx,name,given);
  const used=fn.args.filter(a=>given.includes(a.name));
  const call=`public.${ident(name)}(${used.map(a=>`${ident(a.name)}:=a.${ident(a.name)}`).join(',')})`;
  const source=used.length?`json_to_record($1::text::json) as a(${used.map(a=>`${ident(a.name)} ${a.type}`).join(',')}), lateral `:'';
  const params=used.length?[JSON.stringify(args)]:[];
  if(fn.empty){await tx.query(`select 1 from ${source}${call} f`,params);return '';}
  const value=fn.composite?'row_to_json(f)':'to_json(f)';
  const {rows}=await tx.query(fn.many
   ?`select coalesce(json_agg(${value}),'[]')::text as body from ${source}${call} f`
   :`select ${value}::text as body from ${source}${call} f`,params);
  return rows[0]?.body??'null';
 }

 async function table(tx,method,name,params,headers,body){
  const target='public.'+ident(name);
  const json=sql=>tx.query(sql.text,sql.values).then(r=>r.rows[0].body);
  const returned=`select coalesce(json_agg(row_to_json(changed)),'[]')::text as body from changed`;
  if(method==='GET'){
   const range=/^(\d+)-(\d+)$/.exec(headers.range||'');
   const limit=Number(params.get('limit')??(range?range[2]-range[1]+1:1000)),offset=Number(params.get('offset')??range?.[1]??0);
   return json({text:`select coalesce(json_agg(row_to_json(r)),'[]')::text as body from (select ${columns(params.get('select'),target)} from ${target}${where(params)}${orderBy(params.get('order'))} limit ${Math.min(limit,1000)} offset ${offset}) r`});
  }
  if(method==='DELETE')return json({text:`with changed as (delete from ${target}${where(params)} returning *) ${returned}`});
  const rows=Array.isArray(body)?body:[body],cols=[...new Set(rows.flatMap(Object.keys))].map(ident);
  if(method==='PATCH')return json({text:`with changed as (update ${target} set ${cols.map(c=>`${c}=(json_populate_record(null::${target},$1::text::json)).${c}`).join(',')}${where(params)} returning *) ${returned}`,values:[JSON.stringify(body)]});
  const conflict=params.get('on_conflict'),merge=/resolution=merge-duplicates/.test(headers.prefer||'');
  const keys=conflict?conflict.split(',').map(ident):[],updates=cols.filter(c=>!keys.includes(c));
  const upsert=!conflict?'':` on conflict (${keys.join(',')}) do `+(merge&&updates.length?`update set ${updates.map(c=>`${c}=excluded.${c}`).join(',')}`:'nothing');
  return json({text:`with changed as (insert into ${target}(${cols.join(',')}) select ${cols.join(',')} from json_populate_recordset(null::${target},$1::text::json)${upsert} returning *) ${returned}`,values:[JSON.stringify(rows)]});
 }

 function newSession(user){
  const issued=Math.floor(now()/1000),payload={sub:user.id,email:user.email,role:'authenticated',iat:issued,exp:issued+TOKEN_SECONDS};
  return {access_token:[encode({alg:'HS256',typ:'JWT'}),encode(payload),encode('staging')].join('.'),token_type:'bearer',expires_in:TOKEN_SECONDS,refresh_token:'staging-'+user.id,user:{id:user.id,email:user.email}};
 }
 const oneUser=(text,values)=>queue.then(()=>db.query(text,values)).then(r=>r.rows[0]);
 async function auth(path,params,body){
  if(path==='logout')return '';
  const password=params.get('grant_type')==='password';
  const user=password
   ?await oneUser(`select id,email from auth.users where email=lower(btrim($1)) and encrypted_password=extensions.crypt($2,encrypted_password)`,[body.email??'',body.password??''])
   :await oneUser(`select id,email from auth.users where id::text=$1`,[String(body.refresh_token||'').replace('staging-','')]);
  if(!user)throw Object.assign(Error(password?'Invalid login credentials':'Invalid Refresh Token'),{status:400});
  return JSON.stringify(newSession(user));
 }

 const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
 const ok=(value={ok:true})=>JSON.stringify(value);
 const PROFILE='id,email,role,display_name,is_owner,suspended,page_permissions,created_at';
 // Same rules as supabase/functions/staff-user-management.
 async function manageUsers(claims,input){
  const headers={'x-padelon-audit-actor':claims.sub};
  const profile=(tx,id)=>tx.query(`select ${PROFILE} from public.staff_profiles where id=$1`,[id]).then(r=>r.rows[0]);
  const actor=await asService(tx=>profile(tx,claims.sub));
  if(actor?.role!=='admin'||actor.suspended)fail('Administrator access required',403);
  const change=(text,values)=>asService(tx=>tx.query(text,values),headers).then(r=>r.affectedRows||fail('This account is protected',403));
  if(input.action==='list')return ok({users:(await asService(tx=>tx.query(`select ${PROFILE} from public.staff_profiles order by email`))).rows});
  if(input.action==='permissions'){await change(`update public.staff_profiles set page_permissions=$1::text::jsonb where id=$2 and role='staff' and not is_owner`,[JSON.stringify(input.permissions),input.id]);return ok();}
  if(input.action==='suspend'){await change(`update public.staff_profiles set suspended=$1 where id=$2 and role='staff' and not is_owner`,[input.suspended,input.id]);return ok();}
  if(input.action!=='create'&&input.action!=='update')fail('Invalid action');
  const username=String(input.username||'').trim().toLowerCase(),name=String(input.display_name||'').trim(),password=String(input.password||'');
  if(!/^[a-z0-9._-]{1,64}$/.test(username)||!name||name.length>80)fail('Enter a valid username and display name');
  if((input.action==='create'||password)&&(password.length<12||password.length>128))fail('Password must contain 12 to 128 characters');
  if(input.action==='create'){
   const email=username+'@padelon.com',id=crypto.randomUUID();
   if(await oneUser('select id from auth.users where email=$1',[email]))fail('Could not create login. The username may already exist.');
   await oneUser(`insert into auth.users(id,email,encrypted_password) values($1,$2,extensions.crypt($3,extensions.gen_salt('bf',4)))`,[id,email,password]);
   await change(`insert into public.staff_profiles(id,email,role,display_name,is_owner) values($1,$2,'staff',$3,false)`,[id,email,name]);
   return ok();
  }
  const target=await asService(tx=>profile(tx,input.id))||fail('Account not found',404);
  const ownerSelf=target.is_owner&&target.id===actor.id;
  if(!ownerSelf&&(target.is_owner||target.id===actor.id||(target.role!=='staff'&&!actor.is_owner)))fail('This account is protected',403);
  if(ownerSelf&&!await oneUser('select id from auth.users where id=$1 and encrypted_password=extensions.crypt($2,encrypted_password)',[actor.id,String(input.current_password||'')]))fail('Current password verification failed',403);
  const email=username+'@'+target.email.split('@')[1];
  if(await oneUser('select id from auth.users where email=$1 and id<>$2',[email,target.id]))fail('Login update failed. Check the username or password.',409);
  if(ownerSelf)await asService(tx=>tx.query('select public.staff_owner_self_profile($1,$2,$3,$4)',[actor.id,target.email,email,name]),headers);
  else await change('update public.staff_profiles set email=$1,display_name=$2 where id=$3 and not is_owner',[email,name,target.id]);
  await oneUser('update auth.users set email=$1 where id=$2',[email,target.id]);
  if(password){
   await oneUser(`update auth.users set encrypted_password=extensions.crypt($1,extensions.gen_salt('bf',4)) where id=$2`,[password,target.id]);
   await asService(tx=>tx.query('select public.record_staff_password_change($1,$2)',[actor.id,target.id]),headers);
  }
  return ok({ok:true,reauthenticate:ownerSelf&&(email!==target.email||Boolean(password))});
 }
 const FUNCTIONS={
  'staff-user-management':manageUsers,
  // The daily limit is real; no booking system is contacted, so nothing changes.
  'matchpoint-sync':async claims=>{
   const reserved=JSON.parse(await run('authenticated',claims,tx=>callFunction(tx,'matchpoint_request_manual_sync',{})));
   if(!reserved.ok)fail("Today's 10 manual MatchPoint syncs are used up. Automatic syncs continue every 30 minutes.",429);
   return ok({inserted:0,updated:0,cancelled:0,used:reserved.used,limit:reserved.limit});
  },
  'reset-weekly':async(claims,input)=>{
   if(input.code!==RESET_CODE)fail('Incorrect reset code (staging uses '+RESET_CODE+')',403);
   const count=await asService(tx=>tx.query('select public.admin_reset_week($1,$2) as n',[claims.sub,input.member_id||null]));
   return ok({ok:true,reset_count:count.rows[0].n});
  }
 };

 async function handle({method='GET',path,headers={},body}){
  headers=Object.fromEntries(Object.entries(headers).map(([k,v])=>[k.toLowerCase(),v]));
  const [route,query='']=path.replace(/^\//,'').split(/\?([\s\S]*)/),params=new URLSearchParams(query);
  const [service,,...rest]=route.split('/'),name=rest.join('/');
  try{
   if(service==='auth')return {status:200,body:await auth(name,params,body||{})};
   let claims;try{claims=decode(headers.authorization.split('.')[1]);}catch{fail('JWT missing',401);}
   if(claims.exp<now()/1000)fail('JWT expired',401);
   if(service==='functions')return {status:200,body:await (FUNCTIONS[name]||(()=>fail('This service is not part of the staging copy.',503)))(claims,body||{})};
   const result=await run('authenticated',claims,tx=>name.startsWith('rpc/')
    ?callFunction(tx,name.slice(4),method==='GET'?Object.fromEntries(params):body||{})
    :table(tx,method,name,params,headers,body));
   return {status:result===''?204:200,body:result};
  }catch(error){
   const status=error.status||STATUS[error.code]||400;
   return {status,body:JSON.stringify({code:error.code,message:error.message,details:error.detail??null,hint:error.hint??null})};
  }
 }
 return {handle,asService,newSession};
}
export const RESET_CODE='1234';
