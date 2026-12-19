// The Overview only needs today's reservation display fields, never the daily
// cashbook, Whish history, pending private-payment RPCs or payment split rows.
export const AGENDA_FIELDS='id,business_date,booking_start_time,booking_end_time,sport,court_number,customer_name,status,private_client_id,booking_type';
export function createDashboardAgendaStore({api,today,allowed,rerender}){
 let snapshot={date:'',status:'loading',rows:[]},pending=null,epoch=0;
 function reset(){epoch++;pending=null;snapshot={date:'',status:'loading',rows:[]};}
 async function load(){
  const owner=api.getSession()?.user?.id,date=today();
  if(!owner||!allowed())return;
  if(pending?.owner===owner&&pending?.date===date)return pending.promise;
  const ticket=++epoch;
  if(snapshot.date!==date)snapshot={date,status:'loading',rows:[]};
  const task=(async()=>{
   try{
    const rows=await api.listAll('padel_court_reservations','business_date=eq.'+date+'&order=booking_start_time.asc',{select:AGENDA_FIELDS});
    if(ticket===epoch&&api.getSession()?.user?.id===owner&&allowed())snapshot={date,status:'ready',rows};
   }catch{
    if(ticket===epoch&&api.getSession()?.user?.id===owner&&allowed())snapshot={date,status:'unavailable',rows:[]};
   }finally{
    if(ticket===epoch){pending=null;rerender();}
   }
  })();
  pending={owner,date,promise:task};return task;
 }
 return {load,reset,snapshot:()=>snapshot};
}
