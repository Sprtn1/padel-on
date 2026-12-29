// Turns "clear Najat's balance" into a command, a person and the details to fill in.
// Pure and local: nothing typed here is sent anywhere.
const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const STOP=new Set('a an the of to for on in at as is was be and or from by with my me i we you he she his her their it this that please can could want need set make do does did all just now s t up his mark put has have had usd dollar dollars'.split(' '));
// Words that carry the request, not the name or description to fill in.
const REQUEST=new Set('add new create record register log book court whish cash paid pay expense void change private'.split(' '));
const UNDO=new Set(['void','delete','remove','cancel','undo','reverse','refund']);
export const splitWords=(text,normalize)=>normalize(String(text??'').replace(/[’']s\b/gi,' ')).split(' ').filter(Boolean);

export function parseDetails(text,{today,addDays}){
 let rest=' '+String(text??'').slice(0,200)+' ';
 const out={amount:null,money:null,quantity:null,date:null,pastDate:null,time:null,duration:null,court:null,sport:null,channel:null,clientId:null,lira:false};
 const take=(re,fn)=>{const m=rest.match(re);if(!m)return false;if(fn(m)===false)return false;rest=rest.replace(m[0],' ');return true;};
 rest=rest.replace(/\b([ap])\.\s?m\b\.?/gi,'$1m');
 // Dates
 take(/\b(\d{4}-\d{2}-\d{2})\b/,m=>{const day=new Date(m[1]+'T00:00:00Z');if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==m[1])return false;out.date=out.pastDate=m[1];})
 ||take(/\bday after tomorrow\b/i,()=>{out.date=addDays(today,2);})
 ||take(/\btomorrow\b/i,()=>{out.date=addDays(today,1);})
 ||take(/\byesterday\b/i,()=>{out.date=out.pastDate=addDays(today,-1);})
 ||take(/\b(?:today|tonight)\b/i,()=>{out.date=out.pastDate=today;})
 ||take(new RegExp('\\b(last\\s+|next\\s+|this\\s+)?('+DAYS.join('|')+')\\b','i'),m=>{
  const weekday=new Date(today+'T00:00:00Z').getUTCDay(),want=DAYS.indexOf(m[2].toLowerCase()),ahead=(want-weekday+7)%7,last=/last/i.test(m[1]||'');
  out.pastDate=addDays(today,ahead===0&&!last?0:ahead===0?-7:ahead-7);out.date=last?out.pastDate:addDays(today,ahead);
 });
 // Duration before time, so "2 hours" is never a time or an amount
 take(/\b(?:an?\s+|1\s+|one\s+)?hour and a half\b/i,()=>{out.duration=90;})
 ||take(/\b(\d+(?:\.5)?)\s*(?:hours?|hrs?|h)\b/i,m=>{out.duration=Math.round(Number(m[1])*60);})
 ||take(/\b(\d{2,3})\s*(?:minutes?|mins?)\b/i,m=>{out.duration=Number(m[1]);})
 ||take(/\b(?:an|one)\s+hour\b/i,()=>{out.duration=60;});
 const clock=(h,min,half)=>{h=Number(h);min=Number(min||0);if(half){if(h<1||h>12)return false;h=h%12+(half.toLowerCase()==='pm'?12:0);}if(h>23||min>59)return false;out.time=String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');};
 take(/\b(?:at\s+|from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i,m=>clock(m[1],m[2],m[3]))
 ||take(/\b(?:at\s+|from\s+)?(\d{1,2}):(\d{2})\b/i,m=>clock(m[1],m[2]))
 // Bare hours follow club hours: 9 to 11 are morning, 12 to 8 are afternoon and evening.
 ||take(/\bat\s+(\d{1,2})\b(?!\s*(?:\$|usd|dollars?|each|[.,]\d))/i,m=>clock(m[1],0,Number(m[1])<=12?(Number(m[1])>=9&&Number(m[1])<12?'am':'pm'):undefined));
 take(/\bcourt\s*(?:number\s*)?(\d|one|two|three)\b/i,m=>{out.court=Number({one:1,two:2,three:3}[m[1].toLowerCase()]||m[1]);rest+=' court ';});
 take(/\b(padel|pickleball|basketball)\s+(?=court|game|booking|reservation|match|today|tomorrow|at\b|on\b|$)/i,m=>{out.sport=m[1].toLowerCase();rest+=' court ';});
 take(/\b(?:id|client)\s*:?\s*#?(\d{1,6})\b/i,m=>{out.clientId=m[1];});
 // Money: lira is recognised so it is never filled in as dollars
 const cents=v=>Math.round(Number(v.replace(/,/g,''))*100);
 if(take(/\b\d[\d,.]*\s*(?:k\s*)?(?:l\.?l\.?|lbp|liras?|lira)(?![a-z])/i,()=>{}))out.lira=true;
 else take(/\$\s*(\d[\d,]*(?:\.\d{1,2})?)/,m=>{out.money=cents(m[1]);})||take(/\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:\$|usd\b|dollars?\b|bucks\b)/i,m=>{out.money=cents(m[1]);});
 take(/(?<![\d.,])(\d{1,5}(?:\.\d{1,2})?)(?![\d.,]*\d)/,m=>{if(out.money===null&&!out.lira)out.amount=cents(m[1]);if(/^\d+$/.test(m[1]))out.quantity=Number(m[1]);});
 if(out.money!==null)out.amount=out.money;
 if(out.amount===0)out.amount=null;
 if(/\b(?:whish|wish)\b/i.test(rest)){out.channel='whish';rest=rest.replace(/\bwish\b/gi,'whish');}
 else if(/\bcash\b/i.test(rest))out.channel='cash';
 // "because …" / "note …" is kept word for word as the reason
 take(/\b(?:because(?:\s+of)?|reason|note)\s*:?\s+(.+)$/i,m=>{out.reason=m[1].trim();});
 return {...out,rest:rest.replace(/\s+/g,' ').trim()};
}

// How well a command fits: complete phrases first, then unfinished words while typing.
export function commandScore(command,words){
 let best=0,used=[];
 for(const phrase of command.say||[]){
  const hits=[];
  const complete=phrase.split(' ').every(part=>{const hit=words.find(w=>part.split('|').includes(w));if(hit)hits.push(hit);return hit;});
  const score=complete?hits.length*10:0;
  if(score>best){best=score;used=hits;}
 }
 if(!best&&words.length){
  const known=(command.label+' '+(command.say||[]).join(' ')).toLowerCase().split(/[^a-z0-9]+/);
  const typed=words.filter(w=>!STOP.has(w));
  if(typed.length&&typed.every(w=>w.length>1&&known.some(k=>k.startsWith(w)))){best=4+typed.length;used=typed;}
 }
 return {score:best,used};
}
export function personScore(person,words,wordScore){
 const names=person.names;let total=0;const used=[];
 for(const word of words){
  if(STOP.has(word)||word.length<2)continue;
  const score=Math.max(0,...names.map(n=>wordScore(word,n)));
  if(score){total+=score;used.push(word);}
 }
 return {score:total,used};
}

export function suggest({text,commands,people,today,addDays,normalize,wordScore,limit=16}){
 const details=parseDetails(text,{today,addDays}),words=splitWords(details.rest,normalize);
 if(!words.length&&!details.clientId)return {details,words,rows:[],needs:[]};
 // "Void Lina payment" must never offer to record a payment.
 const undo=words.find(w=>!STOP.has(w));
 const scored=commands.map(command=>({command,...commandScore(command,words)})).map(c=>UNDO.has(undo)&&!c.used.includes(undo)?{...c,score:0,used:[]}:c).filter(c=>!c.command.channel||!details.channel||c.command.channel===details.channel);
 const matched=scored.filter(c=>c.score>0),top=Math.max(0,...matched.map(c=>c.score));
 const nouns=new Set(commands.flatMap(c=>(c.say||[]).join(' ').split(/[ |]/)));
 const rows=[],needs=new Set(),kinds=[...new Set(commands.map(c=>c.who).filter(Boolean))];
 const found={};
 for(const kind of kinds){
  const list=people(kind);
  // Coaches arrive with the private clients. An unknown word may be a name, so it needs the lists too.
  if(!list){if(matched.some(c=>c.command.who===kind)||(top<10&&words.some(w=>w.length>2&&!STOP.has(w))))needs.add(kind==='coach'?'private':kind);continue;}
  const hits=details.clientId&&kind==='private'?list.filter(p=>String(p.code||'')===details.clientId).map(person=>({person,score:10,used:[]})):
   list.map(person=>({person,...personScore(person,words,wordScore)})).filter(p=>p.score>=5);
  // A command word that also resembles a name ("Clear", "Grace") counts only next to a real name word.
  const real=hits.filter(p=>!p.used.length||p.used.some(w=>!nouns.has(w)));
  const high=Math.max(0,...real.map(p=>p.score));
  found[kind]=real.filter(p=>p.score>=high*.75).sort((a,b)=>b.score-a.score||Number(b.person.active!==false)-Number(a.person.active!==false)||a.person.title.localeCompare(b.person.title)).slice(0,5);
 }
 const named=Object.values(found).some(list=>list.length);
 const spare=(used,extra=[])=>words.filter(w=>!STOP.has(w)&&!used.includes(w)&&!extra.includes(w)&&!REQUEST.has(w));
 for(const {command,score,used} of scored){
  if(command.who){
   for(const hit of found[command.who]||[]){
    if(command.when&&!command.when(hit.person))continue;
    // A name alone lists everything that can be done for that person.
    if(!score&&matched.some(m=>m.score>=10))continue;
    rows.push({command,person:hit.person,rank:score+hit.score*2+(!score&&/-(open|history)$/.test(command.id)?1:0)+(hit.person.active===false?-3:0),words:spare(used,hit.used)});
   }
   // Nobody by that name: the other words are more likely a description, as in "paid 25 internet".
   if(score&&!named&&!needs.has(command.who==='coach'?'private':command.who)){const extra=spare(used);rows.push({command,person:null,rank:score-1-(extra.length?12:0),words:extra});}
  }else if(score)rows.push({command,person:null,rank:score+(named?0:2),words:spare(used)});
 }
 const best=Math.max(0,...rows.map(r=>r.rank));
 rows.sort((a,b)=>b.rank-a.rank||commands.indexOf(a.command)-commands.indexOf(b.command));
 return {details,words,rows:rows.filter(r=>r.rank>=best-(top>=20?r.person?10:8:18)).slice(0,limit),needs:[...needs]};
}
// Words left over, in the way they were typed: the description, name or booking to look for.
export function leftoverText(text,words,normalize){
 return String(text??'').replace(/[’']s\b/gi,'').split(/\s+/).filter(raw=>splitWords(raw,normalize).some(w=>words.includes(w))).join(' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g,'').slice(0,120);
}
