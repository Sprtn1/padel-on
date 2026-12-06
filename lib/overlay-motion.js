// Only newly opened overlays should animate; background redraws must stay steady.
export function overlayEntryFlags({previousModal=null,nextModal=null,hadModal=false,hadSearch=false,searchOpen=false,autoRefresh=false,motionAllowed=true}={}){
 if(autoRefresh||!motionAllowed)return {modal:false,search:false};
 return {modal:Boolean(nextModal&&(!hadModal||previousModal!==nextModal)),search:Boolean(searchOpen&&!hadSearch)};
}
