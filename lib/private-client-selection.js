// Keep the client detail/actions synchronized with the visible directory row.
// Filtering may hide the previously selected client; in that case the first
// visible result becomes the actual selection, not only a visual fallback.
export function visiblePrivateClientSelection(visibleClients,currentId){
 if(visibleClients.some(client=>client.id===currentId))return currentId;
 return visibleClients[0]?.id||null;
}

// Financial inactivity is a directory classification, not booking eligibility.
// The persisted active flag still protects explicitly disabled accounts.
export function privateClientIsActive(client,balance){
 return Boolean(client&&!client.deleted_at&&client.active&&Number(balance)!==0);
}

export function privateClientDirectoryVisible(client,balance,{includeInactive=false,search='',filter='all',hasSessionToday=false}={}){
 if(!client||client.deleted_at)return false;
 const query=String(search).trim().toLowerCase();
 if(query&&![client.name,client.client_code,client.contact].some(v=>String(v||'').toLowerCase().includes(query)))return false;
 if(filter==='owing'&&balance>=0)return false;
 if(filter==='credit'&&balance<=0)return false;
 return privateClientIsActive(client,balance)||includeInactive||Boolean(query)||hasSessionToday;
}
