// Product name search for the Sell tab.
// 1) Exact: ignores capitals, accents, spaces and punctuation, so "RedBull", "red bull" and
//    "Red-Bull" all find "Red Bull".
// 2) Close: when nothing matches exactly, small typos still find the product
//    ("redbul", "red bul", "kindr", "nescafee").

/** Lower case, no accents, letters and digits only. */
export function compactText(value){
 return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
}

function words(value){
 return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Fewest edits to turn `needle` into any part of `hay` (approximate substring match). */
export function editsWithin(needle,hay){
 const n=needle.length;
 if(!n)return 0;
 let prev=Array.from({length:n+1},(_,i)=>i),best=n;
 for(const ch of hay){
  const cur=[0];
  for(let i=1;i<=n;i++)cur[i]=Math.min(prev[i]+1,cur[i-1]+1,prev[i-1]+(needle[i-1]===ch?0:1));
  best=Math.min(best,cur[n]);prev=cur;
 }
 return best;
}

// Typos allowed for a search word of this length: none below 4 letters, 1 up to 6, then 2.
const allowed=len=>len<4?0:len<=6?1:2;

/**
 * Finds products for a typed search.
 * @returns {{items:object[],close:boolean}} close = true when only near matches were found.
 */
export function searchProducts(list,query,limit=Infinity){
 const tokens=words(query).map(compactText).filter(Boolean);
 if(!tokens.length)return {items:[],close:false};
 const whole=tokens.join('');
 const hay=p=>compactText(p.name)+' '+compactText(p.category);
 const exact=list.filter(p=>{const h=hay(p);return tokens.every(t=>h.includes(t))||(tokens.length>1&&h.includes(whole));});
 if(exact.length)return {items:exact.slice(0,limit),close:false};
 const scored=[];
 for(const p of list){
  const h=compactText(p.name),c=compactText(p.category);
  // Search words one by one, and also all together ("red bul" vs "Redbull").
  const byWords=tokens.reduce((sum,t)=>{if(sum===null)return null;const e=Math.min(editsWithin(t,h),editsWithin(t,c));return e<=allowed(t.length)?sum+e:null;},0);
  const joined=editsWithin(whole,h);
  const score=[byWords,joined<=allowed(whole.length)?joined:null].filter(v=>v!==null);
  if(score.length)scored.push([Math.min(...score),p]);
 }
 scored.sort((a,b)=>a[0]-b[0]||String(a[1].name).localeCompare(String(b[1].name)));
 return {items:scored.slice(0,limit).map(([,p])=>p),close:scored.length>0};
}
