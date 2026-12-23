// Invents six weeks of club activity by using the app's own database functions,
// one simulated day after another. Every name, number and amount is made up.
import {createDatabaseApi} from './client/database-api.js';
import {makeInitialTournament,makeTournamentTeams} from '../lib/tournament-engine.js';
import {makeAdvancedGroupDraw,advancedSettings} from '../lib/tournament-advanced-engine.js';
import {ACCOUNTS} from './client/accounts.js';

const HISTORY_DAYS=45,DAY=86400000;
const realNow=Date.now;
// PostgreSQL inside PGlite reads its clock from Date.now, so each simulated day
// is recorded with that day's date and time.
const setClock=ms=>{Date.now=()=>ms;};

let seed=20261223;
// mulberry32: repeatable, so two builds of one day hold the same data.
const random=()=>{
 seed=(seed+0x6D2B79F5)|0;
 let t=Math.imul(seed^(seed>>>15),1|seed);
 t=(t+Math.imul(t^(t>>>7),61|t))^t;
 return ((t^(t>>>14))>>>0)/4294967296;
};
const between=(a,b)=>a+Math.floor(random()*(b-a+1));
const pick=list=>list[Math.floor(random()*list.length)];
const chance=p=>random()<p;
const uuid=()=>[8,4,4,4,12].map((n,i)=>(i===2?'4':i===3?'a':'')+Array.from({length:i===2||i===3?n-1:n},()=>Math.floor(random()*16).toString(16)).join('')).join('-');

// Padel words as family names, so nobody mistakes these for real customers.
const FIRST=['Rami','Maya','Nour','Tarek','Lea','Samer','Yara','Omar','Dana','Fadi','Lynn','Ziad','Rita','Hadi','Joelle','Walid','Celine','Marc','Tala','Bassel'];
const LAST=['Smash','Volley','Lob','Bandeja','Baseline','Rally','Serve','Netcord','Vibora','Chiquita'];
const NAMES=FIRST.flatMap((f,i)=>[0,3].map(n=>f+' '+LAST[(i+n)%LAST.length]));
// 01-000 0xx is not a real Lebanese number range.
const phone=i=>'+9611'+String(i).padStart(6,'0');

const COACHES=[['Coach Ace','A'],['Coach Topspin','A'],['Coach Slice','B'],['Coach Dropshot','C']];
const PRODUCTS=[
 ['Water small','Drinks',50,20],['Water large','Drinks',100,45],['Sparkling water','Drinks',150,80],['Orange juice','Drinks',300,150],['Cola can','Drinks',150,80],['Energy drink','Drinks',350,210],['Sports drink','Drinks',250,140],
 ['Espresso','Coffee',150,40],['Cappuccino','Coffee',300,90],['Iced latte','Coffee',400,120],['Tea','Coffee',150,30],
 ['Protein bar','Snacks',300,180],['Chocolate bar','Snacks',150,80],['Salted chips','Snacks',150,75],['Mixed nuts','Snacks',250,130],['Banana','Snacks',75,30],
 ['Turkey sandwich','Food',600,320],['Halloumi wrap','Food',550,280],['Chicken salad','Food',850,430],
 ['Overgrip','Padel gear',400,180],['Ball can','Padel gear',800,520],['Wristband','Padel gear',500,220]
];
const TEAM=['Alpha Ace','Bravo Lob','Charlie Smash','Delta Volley','Echo Serve','Foxtrot Rally','Golf Slice','Hotel Spin'];
const BENEFITS=['Guest Player One','Guest Player Two','Guest Player Three','Guest Player Four','Guest Player Five'];

export async function seedDatabase(db,{anchor=realNow()}={}){
 const dates=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut'});
 const dayOf=ms=>dates.format(new Date(ms));
 const today=dayOf(anchor);
 // A Beirut wall-clock time as a UTC instant, in winter or summer time.
 const at=(date,hour,minute=0)=>{
  const utc=Date.parse(`${date}T${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}:00Z`);
  const shown=new Date(utc).toLocaleString('sv-SE',{timeZone:'Asia/Beirut'}).replace(' ','T')+'Z';
  return utc-(Date.parse(shown)-utc);
 };
 const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
 const first=addDays(today,-HISTORY_DAYS);

 const api=createDatabaseApi(db);
 const as=account=>async(method,path,body)=>{
  const token=api.newSession(account).access_token;
  const result=await api.handle({method,path:'rest/v1/'+path,headers:{authorization:'Bearer '+token,prefer:'return=representation'},body});
  if(result.status>=300)throw Error(`${path} ${JSON.stringify(body)}: ${result.body}`);
  return result.body?JSON.parse(result.body):null;
 };
 const [ownerAccount,adminAccount,staffAccount]=ACCOUNTS;
 const admin=as(adminAccount),staff=as(staffAccount);
 const rpc=(name,args,who=staff)=>who('POST','rpc/'+name,args);

 try{
  setClock(at(first,9));
  for(const a of ACCOUNTS){
   await db.query(`insert into auth.users(id,email,encrypted_password) values($1,$2,extensions.crypt($3,extensions.gen_salt('bf',4)))`,[a.id,a.email,a.password]);
   await db.query('insert into public.staff_profiles(id,email,role,display_name,is_owner) values($1,$2,$3,$4,$5)',[a.id,a.email,a.role,a.name,a===ownerAccount]);
  }
  await db.exec(`update public.matchmakers set name='Matchmaker One';
   insert into public.matchmakers(id,name,commission_bps,commission_mode) values(gen_random_uuid(),'Matchmaker Two',1000,'fixed');
   update public.whish_wallet_settings set opening_balance_cents=50000`);
  for(const [name,category] of COACHES)await db.query('insert into public.private_coaches(name,category) values($1,$2) on conflict do nothing',[name,category]);
  const coaches=(await db.query(`select id from public.private_coaches where name like 'Coach %' order by name`)).rows.map(r=>r.id);
  const matchmakers=(await db.query('select id from public.matchmakers order by name')).rows.map(r=>r.id);

  const products=[];
  for(const [i,[name,category,price,cost]] of PRODUCTS.entries()){
   const id=uuid();products.push({id,price});
   await rpc('cafeteria_product_save',{p_id:id,p_name:name,p_category:category,p_price_cents:price,p_quick_tap:true,p_barcodes:['20000000'+String(i+1).padStart(4,'0')],p_cost_cents:cost},admin);
  }
  for(const i of [0,7,20])await rpc('cafeteria_pos_set_pinned',{p_product_id:products[i].id,p_pinned:true});

  const clients=[];
  for(let i=0;i<10;i++){
   const id=await rpc('private_add_client',{p_name:NAMES[i*3],p_client_code:String(9001+i),p_contact:phone(i+1),p_opening_balance_cents:0,p_notes:'Sample client'});
   clients.push({id,bundle:null,used:[],left:0});
  }
  const debtors=[];
  for(let i=0;i<9;i++){
   const id=uuid();debtors.push(id);
   await rpc('cafeteria_add_person',{p_person_id:id,p_name:NAMES[i*4+1],p_initial_debt_cents:between(0,8)*250,p_entry_date:first,p_notes:''});
  }
  const members=[];
  for(const [i,name] of TEAM.entries())members.push((await admin('POST','team_members',{name,slug:name.toLowerCase().replace(/ /g,'-'),weekly_allowance:i===0?0:2,unlimited:i===0,active:true}))[0].id);
  const guests=[];
  for(const name of BENEFITS)guests.push((await admin('POST','other_players',{name,slug:name.toLowerCase().replace(/ /g,'-')}))[0].id);

  for(const [name,brand,size,price,quantity] of [['Padel racket','Sample Sports','One size',18000,4],['Club T-shirt','Sample Wear','M',2500,12],['Club T-shirt','Sample Wear','L',2500,2],['Padel shoes','Sample Wear','42',9500,3],['Racket bag','Sample Sports','One size',5500,0]])
   await rpc('consignment_create_item',{p_id:uuid(),p_category:name.includes('racket')?'Rackets':name.includes('shoes')?'Shoes':'Clothing',p_product_name:name,p_brand:brand,p_model:'',p_size_label:size,p_supplier:'Sample Supplier',p_selling_price_cents:price,p_initial_quantity:quantity,p_notes:''},admin);

  const firstMonth=first.slice(0,7)+'-01';
  await admin('POST','cluba_monthly_prices',{effective_month:firstMonth,large_cents:250,small_cents:200});

  // Reservations: a base price per sport, busier in the evening and at weekends.
  const SLOTS=[['09:00',.25],['10:30',.25],['12:00',.15],['16:00',.4],['17:30',.7],['19:00',.95],['20:30',.9],['22:00',.5]];
  const save=args=>rpc('club_court_reservation_extras_save',{p_id:null,p_notes:'',p_status:'confirmed',p_booking_type:'reservation',p_expected_revision:null,p_payment_total_cents:null,p_cash_cents:null,p_whish_cents:null,p_unpaid_cents:null,p_split_revision:null,p_update_payments:false,p_checkmarks:Array(6).fill(false),p_expected_checkmarks:null,p_pickleball_player_count:4,p_racket_rental_quantity:0,p_expected_racket_rental_quantity:null,p_ball_can_quantity:0,p_ball_can_unit_price_cents:0,p_expected_ball_can_quantity:null,p_expected_ball_can_unit_price_cents:null,...args});
  const bookDay=async(date,{paidUntil=24,density=1})=>{
   const weekend=[5,6,0].includes(new Date(date+'T12:00:00Z').getUTCDay()),taken=[];
   for(const court of ['C1','C2','C3','P1','B1'])for(const [start,busy] of SLOTS){
    const sport=court==='P1'?'pickleball':court==='B1'?'basketball':'padel';
    const popularity=(sport==='padel'?1:.3)*(court==='C3'?.6:1)*(weekend?1.15:.85)*density;
    if(!chance(busy*popularity))continue;
    if(sport==='padel'&&chance(.12)){taken.push([court,start]);continue;}
    const hour=Number(start.slice(0,2)),paid=hour<paidUntil,total={padel:4800,pickleball:3000,basketball:6000}[sport];
    const channel=random(),whish=channel<.3?total:channel<.45?total/2:0;
    const players={padel:4,pickleball:4,basketball:6}[sport];
    const id=await save({p_business_date:date,p_sport:sport,p_court:court,p_start:start,p_duration:90,p_customer:pick(NAMES),p_checkmarks:Array.from({length:6},(_,i)=>paid&&i<players),
     ...(paid?{p_update_payments:true,p_payment_total_cents:total,p_cash_cents:total-whish,p_whish_cents:whish,p_unpaid_cents:0}:{}),
     p_racket_rental_quantity:paid&&sport==='padel'&&chance(.25)?between(1,4):0,
     ...(paid&&sport==='padel'&&chance(.15)?{p_ball_can_quantity:1,p_ball_can_unit_price_cents:800}:{})});
    if(sport==='padel'&&chance(.12))await rpc('club_court_reservation_matchmaker_set',{p_id:id,p_matchmaker_id:pick(matchmakers)});
   }
   return taken;
  };
  const trainDay=async(date,slots,{complete})=>{
   for(const [court,start] of slots){
    const client=clients[Math.floor(random()*random()*clients.length)],coach=pick(coaches);
    const id=await rpc('club_private_training_save',{p_id:null,p_business_date:date,p_sport:'padel',p_court:court,p_start:start,p_duration:60,p_client_id:client.id,p_coach_id:coach,p_session_fee_cents:3500,p_notes:'',p_status:'confirmed',p_expected_revision:null});
    if(!complete)continue;
    await rpc('club_private_training_complete',{p_booking_id:id,p_coach_id:coach});
   }
   if(!complete)return;
   for(const client of clients.slice(0,7))if(chance(.09)){
    const id=uuid();
    await rpc('private_log_entry',{p_entry_id:id,p_client_id:client.id,p_entry_type:'deposit',p_entry_date:date,p_deposit_cents:pick([7000,10500,17500])});
    await rpc('private_set_payment_channel',{p_entry_id:id,p_cash:chance(.6)});
   }
  };
  const sellDay=async(date,count)=>{
   for(let i=0;i<count;i++){
    const lines=Array.from({length:between(1,3)},()=>pick(products)).filter((p,n,all)=>all.indexOf(p)===n).map(p=>({...p,quantity:between(1,2)}));
    const total=lines.reduce((sum,l)=>sum+l.price*l.quantity,0),payment=pick(['cash','cash','cash','whish','whish','split','debt']);
    await rpc('cafeteria_pos_record_sale',{p_sale_id:uuid(),p_entry_date:date,p_lines:lines.map(l=>({product_id:l.id,quantity:l.quantity})),p_expected_total_cents:total,p_payment:payment==='split'&&total<200?'cash':payment,
     p_whish_cents:payment==='split'&&total>=200?100:0,p_debt_person_id:payment==='debt'?pick(debtors):null});
   }
  };
  const entry=(date,category,name,cents,who=staff)=>rpc('cafeteria_finance_record_entry',{p_entry_id:uuid(),p_entry_date:date,p_category:category,p_name:name,p_amount_cents:cents,p_quantity:1,p_unit_price_cents:0,p_checkmarks:null},who);

  for(let n=HISTORY_DAYS;n>=1;n--){
   const date=addDays(today,-n);
   setClock(at(date,10));
   const free=await bookDay(date,{});
   await trainDay(date,free,{complete:true});
   setClock(at(date,18));
   await sellDay(date,between(5,11));
   if(chance(.5))await entry(date,pick(['pt_gym','gymnastics','classes']),'Sample class fees',between(4,20)*500);
   if(chance(.15))await entry(date,pick(['padel_academy','basketball_academy','clothes','shoes']),'Sample income',between(6,24)*500);
   if(chance(.4))await entry(date,'cafeteria_stock','Sample supplier delivery',between(6,30)*250);
   if(chance(.12))await entry(date,'general_payment',pick(['Cleaning supplies','Light bulbs','Court maintenance','Printer paper']),between(4,24)*500);
   if(n%14===3)await entry(date,'coaches','Coaches payment',45000);
   if(n%30===5)await entry(date,'other_expense','Internet bill',9000);
   if(n%7===2)await rpc('whish_record_entry',{p_entry_id:uuid(),p_entry_date:date,p_entry_type:'withdrawal',p_name:n%14===2?'Transfer to cash box':'Sample online order',p_amount_cents:n%14===2?20000:between(4,16)*500});
   for(const person of debtors.slice(0,6))if(chance(.05))await rpc('cafeteria_record_entry_with_channel',{p_entry_id:uuid(),p_person_id:person,p_entry_type:'payment',p_amount_cents:between(2,8)*250,p_entry_date:date,p_notes:'',p_payment_channel:chance(.6)?'cash':'whish'});
   if(chance(.3))await staff('POST','cluba_usage_entries',{taken_on:date,large_cases:between(0,3),small_cases:between(1,4)});
   if(n<=30&&chance(.45)){
    const four=[...members].sort(()=>random()-.5).slice(0,between(2,4));
    await rpc('record_quick_team_match',{p_match_id:uuid(),p_member_ids:four,p_non_team_count:4-four.length,p_played_on:date,p_notes:'',p_non_team_names:''}).catch(()=>{});
   }
   if(n<=30&&chance(.4))await rpc('record_other_game',{p_game_id:uuid(),p_player_id:pick(guests),p_played_on:date,p_game_type:'paid'}).catch(()=>{});
   // Count the cash drawer and close the day the way staff do; the last two are left for the administrator.
   setClock(at(date,23,30));
   const {cents}=(await db.query(`select (
     (select coalesce(sum(case when category in ('general_payment','coaches','cafeteria_stock','family_debt','other_expense') then -amount_cents else amount_cents end),0) from public.cafeteria_finance_entries where entry_date=$1 and voided_at is null)
     +(select coalesce(sum(case entry_type when 'session' then paid_cents when 'deposit' then deposit_cents when 'balance_close' then -session_fee_cents else 0 end),0) from public.private_ledger_entries where entry_date=$1 and voided_at is null and payment_channel='cash')
     +(select coalesce(sum(cash_delta_cents),0) from public.court_payment_cash_movements where entry_date=$1)
     +(select coalesce(sum(cash_cents),0) from public.cafeteria_pos_sales where entry_date=$1))::int as cents`,[date])).rows[0];
   await rpc('cafeteria_finance_set_closing_cash',{p_day_date:date,p_closing_cash_cents:Math.max(0,cents+between(2,12)*250)});
   await rpc('cafeteria_change_day_status',{p_day_date:date,p_action:'close'});
   if(n>2)await rpc('cafeteria_change_day_status',{p_day_date:date,p_action:'approve'},admin);
  }

  setClock(at(today,10,30));
  await trainDay(today,(await bookDay(today,{paidUntil:10})),{complete:false});
  await sellDay(today,4);
  await rpc('cafeteria_pos_tab_save',{p_id:uuid(),p_name:'Court 2',p_lines:[{product_id:products[1].id,quantity:4},{product_id:products[19].id,quantity:1}]});
  for(let n=1;n<=10;n++){const date=addDays(today,n);await trainDay(date,await bookDay(date,{paidUntil:0,density:n<4?.8:.4}),{complete:false});}

  // Bookings that look imported from MatchPoint, so its labels and phone numbers show.
  await db.query(`update public.matchpoint_sync_status set last_run_at=now(),last_bookings_at=now()`);
  await db.exec('set session_replication_role=replica');
  await db.query(`update public.padel_court_reservations r set external_source='matchpoint',external_id='sample-'||n,external_kind='bookings',external_status='confirmed',external_seen_at=now(),
    external_phone='+9611'||lpad((n%60+20)::text,6,'0')
   from (select id,row_number() over(order by business_date,court_number,booking_start_time) n from public.padel_court_reservations where private_client_id is null and matchmaker_id is null) s
   where s.id=r.id and s.n%3<>0`);
  await db.exec('set session_replication_role=origin');

  for(const [title,payee,cents,paid] of [['Court lights replacement','Sample Electric',120000,40000],['Cafeteria fridge','Sample Appliances',65000,65000],['Annual cleaning contract','Sample Cleaning',90000,0]]){
   const id=uuid();await admin('POST','cafeteria_payables',{id,title,payee,total_cents:cents});
   if(paid)await rpc('cafeteria_record_payable_payment',{p_id:uuid(),p_payable_id:id,p_amount_cents:paid,p_paid_on:today,p_notes:''},admin);
  }
  for(const [title,due] of [['Order padel balls',addDays(today,1)],['Check court 3 net',today],['Print tournament posters',addDays(today,5)]])await admin('POST','cafeteria_todo_items',{id:uuid(),title,due_on:due,notes:''});

  const teams=count=>Array.from({length:count},(_,i)=>({p1:NAMES[i*2],p2:NAMES[i*2+1]}));
  await createTournaments({rpc,admin,today,addDays,teams});
 }finally{Date.now=realNow;}
 // Setup events would make every page refresh on first open.
 await db.exec('delete from public.staff_sync_events');
 return today;
}

async function createTournaments({rpc,admin,today,addDays,teams}){
 const settings=(format,count,extra)=>advancedSettings({courts:['C1','C2'],prize_mode:'announced',prize_text:'Sample prizes',publication_status:'published_internal',...extra},format,count);
 const rows=teams(8);
 await rpc('tournament_create_v2',{p_name:'Sample Winter Cup',p_date:addDays(today,6),p_time:'18:00',p_fee_cents:2000,p_format:'groups',p_state:makeAdvancedGroupDraw(makeTournamentTeams(rows,2000),4,random),p_settings:settings('groups',8),p_group_scoring:'best_of_3',p_knockout_scoring:'best_of_3'},admin);
 await rpc('tournament_create_v2',{p_name:'Sample Friday Knockout',p_date:today,p_time:'19:00',p_fee_cents:1500,p_format:'knockout',p_state:makeInitialTournament(teams(8),1500,'knockout',random),p_settings:settings('knockout',8),p_group_scoring:'best_of_3',p_knockout_scoring:'best_of_3'},admin);
}
