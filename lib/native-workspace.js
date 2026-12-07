// Mobile UI state only. No storage or database access.
export function isDrawerDismissGesture(start,end){
 if(!start||!end||start.id!==end.id)return false;
 const dy=end.y-start.y,dx=Math.abs(end.x-start.x);
 return dy>=72&&dy>dx*1.5&&end.time-start.time<=1000;
}
export function createDirectoryScrollMemory(){
 const positions=new Map();
 return {
  save(page,y){positions.set(page,Math.max(0,Number.isFinite(y)?y:0));},
  take(page){const value=positions.get(page);positions.delete(page);return value;},
  clear(page){if(page===undefined)positions.clear();else positions.delete(page);}
 };
}
