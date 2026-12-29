// MatchPoint private sessions that staff have not yet linked to a private client.
export function isUnlinkedMatchpointPrivate(row){
 return row?.external_source==='matchpoint'&&row.external_private_session===true&&
  !row.private_client_id&&row.booking_type==='reservation'&&row.status!=='cancelled';
}
export const matchpointCoachLabel=row=>{
 const name=String(row?.external_coach_name||'').trim();
 return name?'Coach '+name:'Coach not given';
};
const words=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
// Same words in any order ("Alayli Rami"); an ambiguous or partial name selects nobody.
export function matchpointCoachId(coaches,name){
 const key=words(name).sort().join(' ');
 if(!key)return '';
 const found=(coaches||[]).filter(coach=>words(coach.name).sort().join(' ')===key);
 return found.length===1?found[0].id:'';
}
