// Pure local search helpers. No network or persistent customer history.
const arabic = {'ا':'a','ب':'b','ت':'t','ث':'th','ج':'j','ح':'h','خ':'kh','د':'d','ذ':'dh','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ة':'h','ء':'','ى':'a'};
export function normalizeSearch(value){
 return String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
 .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ـ/g,'')
 .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776))
 .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function consonants(value){return [...normalizeSearch(value)].map(c=>arabic[c]??c).join('').replace(/[aeiouy\s]/g,'').replace(/(.)\1+/g,'$1');}
function near(a,b){
 if(a.length<4||b.length<3||Math.abs(a.length-b.length)>1)return false;
 if(a.length===b.length){let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])d++;if(d<=1)return true;
  for(let i=0;i<a.length-1;i++)if(a.slice(0,i)+a[i+1]+a[i]+a.slice(i+2)===b)return true;return false;}
 if(a.length>b.length)[a,b]=[b,a];let i=0,j=0,miss=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;}else{j++;if(++miss>1)return false;}}return true;
}
export function searchScore(record,query){
 const q=normalizeSearch(query);if(!q)return 0;
 const title=normalizeSearch(record.title),all=normalizeSearch([record.title,record.sub,record.keywords].join(' '));
 const digits=q.replace(/\s/g,'');
 if(/^\d{3,}$/.test(digits)&&String(record.phone??'').replace(/\D/g,'').includes(digits))return 105;
 if(title===q)return 120;if(title.startsWith(q))return 100;if(title.includes(q))return 85;if(all.includes(q))return 70;
 const words=all.split(' '),nameWords=title.split(' ');let score=0;
 for(const token of q.split(' ')){
  if(words.some(w=>w.startsWith(token))){score+=12;continue;}
  if(words.some(w=>w.includes(token))){score+=9;continue;}
  if(nameWords.some(w=>near(token,w))){score+=5;continue;}
  const key=consonants(token);
  if(key.length>=3&&nameWords.some(w=>/[\u0600-\u06ff]/.test(w+token)&&consonants(w)===key)){score+=5;continue;}
  return -1;
 }
 return Math.min(65,score);
}
export const SEARCH_GROUPS=[['all','All'],['page','Pages'],['reservation','Reservations'],['private','Private sessions'],['debt','Debts'],['team','Team'],['other','Benefits'],['transaction','Transactions'],['action','Actions']];
export function rankSearch(records,query,kind='all',limit=40){
 return records.filter(r=>kind==='all'||r.kind===kind).map(r=>({r,score:searchScore(r,query)}))
 .filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||String(b.r.date??'').localeCompare(String(a.r.date??''))||a.r.title.localeCompare(b.r.title))
 .slice(0,limit).map(x=>x.r);
}
export function rememberSearch(list,value,limit=6){const v=String(value??'').trim().slice(0,100);return v?[v,...list.filter(x=>x!==v)].slice(0,limit):list;}
export function dateSearch(query,today,addDays){
 const q=normalizeSearch(query);
 return /\btomorrow\b/.test(q)?addDays(today,1):/\byesterday\b/.test(q)?addDays(today,-1):/\btoday\b|\btonight\b/.test(q)?today:(String(query).match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]||'');
}
export function expandSearch(query,today,addDays){
 const day=dateSearch(query,today,addDays);
 return String(query).replace(/\b(today|tonight|tomorrow|yesterday)\b/gi,day).replace(/\b(courts|bookings|games)\b/gi,'court').replace(/\b(reservations)\b/gi,'reservation').replace(/\b(sessions)\b/gi,'session').replace(/\b(payments)\b/gi,'payment').replace(/\b(clients)\b/gi,'client').replace(/\b(through|made|with|in|on|for|the)\b/gi,' ').trim();
}
