// Every command the admin command box understands. Pure data: a command only names an
// existing page, button or form, so permissions, checks and history stay where they are.
//
// say     phrases that call it; every word of a phrase must be in the sentence ("a|b" = either)
// who     needs a person or account: private, debt, team, other, coach, matchmaker
// when    which of those people it applies to
// late    needs one record from the page it opens (loaded by that page, never by the box)
// tab, view, action, press, open, form, fill   what to open and what to fill in
// confirm asked in the box itself, for actions that have no form or question of their own
// uses    details shown under the suggestion
const cents=n=>(n/100).toFixed(2);
const PAID='paid|pay|pays|payment|received|gave|settle|settled|collect|collected';
const NEW='add|new|create|register';
const EDIT='edit|change|update|rename|correct|fix';
const OUT='void|delete|remove|cancel|undo|reverse';
const OPEN='open|show|view|see|check|history|statement';
const BOOKING='booking|bookings|reservation|reservations|court|game|match';
const active=p=>p.active!==false;
const owes=p=>p.balance<0;
const settleAmount=c=>({cents:c.amount??(c.person?.balance<0?-c.person.balance:null)});
const money=c=>{const {cents:value}=settleAmount(c);return value?cents(value):undefined;};
const typed=c=>c.amount?cents(c.amount):undefined;

export const COMMAND_GROUPS=[['private','Private clients'],['debt','Cafeteria debts'],['courts','Courts'],['cash','Daily finances'],['stock','Payments, tasks and stock'],['people','Team and benefits'],['match','Matchmaking and coaches'],['tournament','Tournaments'],['reports','Reports'],['system','Users and settings'],['page','Open a page']];

const EXPENSES=[['general_payment','General payment','general payment'],['coaches','Coaches payment','coach|coaches'],['cafeteria_stock','Cafeteria stock','stock'],['family_debt','Family debt','family']];
const INCOMES=[['grips','Grips','grip|grips'],['balls','Balls','ball|balls'],['racket_rental','Racket rental','racket|rackets rental|rent|rented'],['racket_sold','Racket sold','racket|rackets sold|sale|sell'],['clothes','Clothes','clothes|shirt|shirts'],['shoes','Shoes','shoes'],['gymnastics','Gymnastics','gymnastics'],['classes','Classes','class|classes'],['pt_gym','PT Gym','gym'],['summer_camp','Summer camp','camp'],['padel_academy','Padel academy','academy']];
const GOODS=['grips','balls','racket_rental'];
const cash=(id,label,say,category,more={})=>({id,group:'cash',label,say,tab:'cafeteria-finances',cashDate:true,view:'transactions',category,action:'cafe-quick-toggle',open:'#cafe-quick-category',form:'.cafe-quick-sheet form',uses:['amount','date','channel','text'],
 fill:c=>({name:c.text,amount:typed(c),paid_by:c.channel}),...more});

export const COMMANDS=[
 // Private clients
 {id:'private-clear',group:'private',label:'Clear balance, no payment',say:['clear','settle|settled','forgive','zero','write off'],who:'private',when:p=>p.balance!==0,tab:'private-clients',action:'private-clear-balance',form:'#modal-form',fill:c=>({notes:c.reason}),note:'Nothing is counted as cash or Whish'},
 {id:'private-pay',group:'private',label:'Record payment or add balance',say:[PAID,PAID+' whish|cash','took from','top up','topup','deposit','add balance|credit'],who:'private',when:active,tab:'private-clients',action:'private-add-balance',form:'#modal-form',uses:['amount','date'],past:true,suggest:true,fill:c=>({deposit:money(c),entry_date:c.date,notes:c.reason}),note:'Counts as cash. For Whish, untick it in Cafeteria Finances'},
 {id:'private-close',group:'private',label:'Give credit back in cash',say:['refund','return|give back','close balance|account','return credit|balance'],who:'private',when:p=>p.balance>0,tab:'private-clients',action:'private-close-balance',form:'#modal-form',uses:['date'],past:true,fill:c=>({entry_date:c.date,notes:c.reason})},
 {id:'private-session',group:'private',label:'Record a private session',say:['session','training|lesson','record|add|log session|training|lesson'],who:'private',when:active,tab:'private-clients',action:'private-record-session',form:'#modal-form',uses:['amount','date'],past:true,fill:c=>({session_fee:typed(c),entry_date:c.date,notes:c.reason})},
 {id:'private-complete',group:'private',label:'Confirm booked private sessions',say:['confirm|complete session|sessions|training|trainings'],tab:'private-clients',view:'schedule'},
 {id:'private-freeze',group:'private',label:'Freeze or resume a bundle',say:['freeze|unfreeze|resume|pause','freeze|resume bundle'],who:'private',when:active,tab:'private-clients',press:c=>'[data-action="private-freeze-bundle"][data-id="'+c.person.id+'"]',missing:'This client has no running bundle to freeze.',form:'#modal-form',fill:c=>({reason:c.reason})},
 {id:'private-void',group:'private',label:'Void a client entry',say:[OUT+' entry|payment|session|deposit|transaction'],who:'private',late:'private-entry',tab:'private-clients',action:'private-void-entry',form:'#modal-form',fill:c=>({reason:c.reason})},
 {id:'private-edit',group:'private',label:'Edit client details',say:[EDIT+' client|name|phone|contact|id',EDIT],who:'private',tab:'private-clients',action:'private-edit-client'},
 {id:'private-open',group:'private',label:'Open client account',say:[OPEN,OPEN+' balance|account|client','balance'],who:'private',tab:'private-clients'},
 {id:'private-new',group:'private',label:'Add a private client',say:[NEW+' client','private client'],tab:'private-clients',action:'private-add-client',form:'#modal-form',uses:['text'],fill:c=>({name:c.text})},
 {id:'private-expiry',group:'private',label:'Review expiring bundles',say:['bundle|bundles','expired|expiring|expiry|expire','clear expired bundle|credit'],tab:'private-clients',view:'bundles'},
 // Cafeteria debts
 {id:'debt-cash',group:'debt',label:'Paid in cash',say:[PAID,PAID+' debt|cash','took from','clear','clear debt'],channel:'cash',who:'debt',when:active,tab:'debts',action:'debt-add-payment',form:'#modal-form',uses:['amount','date'],past:true,suggest:true,fill:c=>({amount:money(c),payment_channel:'cash',entry_date:c.date,notes:c.reason})},
 {id:'debt-whish',group:'debt',label:'Paid by Whish',say:[PAID,PAID+' debt|whish','took from','clear','clear debt'],channel:'whish',who:'debt',when:active,tab:'debts',action:'debt-add-payment',form:'#modal-form',uses:['amount','date'],past:true,suggest:true,fill:c=>({amount:money(c),payment_channel:'whish',entry_date:c.date,notes:c.reason})},
 {id:'debt-charge',group:'debt',label:'Add to debt',say:['add|charge|put debt|tab|account','charge','owes','took'],who:'debt',when:active,tab:'debts',action:'debt-add-charge',form:'#modal-form',uses:['amount','date'],past:true,fill:c=>({amount:typed(c),entry_date:c.date,notes:c.reason})},
 {id:'debt-void',group:'debt',label:'Void a debt entry',say:[OUT+' debt|entry|payment|charge|transaction'],who:'debt',late:'debt-entry',tab:'debts',action:'debt-void',form:'#modal-form',fill:c=>({reason:c.reason})},
 {id:'debt-edit',group:'debt',label:'Edit debt account',say:[EDIT+' debt|account|name',EDIT],who:'debt',tab:'debts',action:'debt-edit-person'},
 {id:'debt-open',group:'debt',label:'Open debt account',say:[OPEN,OPEN+' debt|balance|account','balance','debt'],who:'debt',tab:'debts'},
 {id:'debt-new',group:'debt',label:'Add a cafeteria debt account',say:[NEW+' debt|cafeteria account|person|customer',NEW+' debt account'],tab:'debts',action:'debt-new-person',form:'#modal-form',uses:['text','amount'],fill:c=>({name:c.text,initial_debt:typed(c)})},
 // Courts
 {id:'court-block',group:'courts',label:'Block a court',say:['block','block court','maintenance','close court'],schedule:'block',uses:['date','time','court','duration'],form:'.cafe-scheduler-dialog form',fill:c=>({customer_name:c.reason||c.text,court_number:c.court,start_time:c.time,duration_minutes:c.duration})},
 {id:'court-training',group:'courts',label:'Book private training',say:['training|lesson','session','book|schedule|reserve session|training|lesson','book|schedule|reserve'],who:'private',when:active,schedule:'private_training',uses:['date','time','court','duration'],form:'.cafe-scheduler-dialog form',fill:c=>({court_number:c.court,start_time:c.time,duration_minutes:c.duration,private_session_fee:typed(c)})},
 {id:'court-local',group:'courts',label:'Add a local booking',say:[NEW+' '+BOOKING,'book|reserve court|padel|pickleball|basketball','book|reserve','local booking|reservation'],schedule:'reservation',uses:['text','date','time','court','duration'],form:'.cafe-scheduler-dialog form',fill:c=>({booking_type:'local_reservation',customer_name:c.text,court_number:c.court,start_time:c.time,duration_minutes:c.duration,total_amount:typed(c)}),note:'Only in Padel On, not sent to MatchPoint'},
 {id:'court-cancel',group:'courts',label:'Cancel a booking',say:['cancel|delete|remove '+BOOKING,'cancel'],late:'booking',uses:['text','date'],form:'.cafe-scheduler-dialog form',fill:()=>({status:'cancelled'}),note:'Cancels it in Padel On only'},
 {id:'court-move',group:'courts',label:'Move or edit a booking',say:['move|edit|change|reschedule|update|'+OPEN+' '+BOOKING,'move|reschedule'],late:'booking',uses:['text','date','time','court','duration'],form:'.cafe-scheduler-dialog form',fill:c=>({start_time:c.time,court_number:c.court,duration_minutes:c.duration})},
 {id:'court-pay',group:'courts',label:'Record a court payment',say:[PAID+' '+BOOKING],late:'booking',uses:['text','date'],form:'.cafe-scheduler-dialog form',fill:c=>({total_amount:typed(c)}),note:'Set cash and Whish in the booking'},
 {id:'court-free',group:'courts',label:'Make a booking free',say:['free|birthday '+BOOKING,'free court'],late:'booking',uses:['text','date'],form:'.cafe-scheduler-dialog form',fill:()=>({total_amount:'0'}),note:'Sets the court price to $0'},
 {id:'court-sync',group:'courts',label:'Sync MatchPoint now',say:['sync','sync matchpoint','matchpoint'],tab:'cafeteria-finances',view:'reservations',press:()=>'[data-action="cafe-matchpoint-sync-now"]',missing:'Sync is not available right now. The daily limit may be used up.',confirm:()=>'Sync bookings from MatchPoint now? This uses one of today’s 10 syncs.'},
 {id:'court-issues',group:'courts',label:'Review MatchPoint sync issues',say:['sync issue|issues|conflict|conflicts'],tab:'cafeteria-finances',view:'reservations',action:'cafe-court-view',data:{view:'sync-issues'}},
 // Daily finances
 ...EXPENSES.map(([id,label,word])=>cash('expense-'+id,'Record expense · '+label,word.includes(' ')?[word]:[word+' expense|payment|paid|pay|spent|bought'],id,{past:true})),
 cash('expense-other','Record another expense',['expense','spent','bought','pay|paid bill|invoice','pay|paid'],'other_expense',{past:true}),
 ...INCOMES.map(([id,label,word])=>cash('income-'+id,'Record income · '+label,[word],id,{past:true,uses:GOODS.includes(id)?['quantity','amount','date','channel']:['amount','date','channel','text'],
  fill:c=>GOODS.includes(id)?{quantity:c.quantity,unit_price:c.money?cents(c.money):undefined,paid_by:c.channel}:{name:c.text,amount:typed(c),paid_by:c.channel}})),
 cash('income-other','Record other income',['income','other income','received'],'other_income',{past:true}),
 {id:'whish-in',group:'cash',label:'Record Whish deposit',say:['whish deposit|received|in|income','whish'],channel:'whish',tab:'cafeteria-finances',cashDate:true,past:true,view:'whish',form:'form[data-whish-type="deposit"]',uses:['amount','date','text'],fill:c=>({name:c.text,amount:typed(c)})},
 {id:'whish-out',group:'cash',label:'Record Whish withdrawal',say:['whish withdrawal|withdraw|withdrew|paid|out|expense|sent|transfer'],channel:'whish',tab:'cafeteria-finances',cashDate:true,past:true,view:'whish',form:'form[data-whish-type="withdrawal"]',uses:['amount','date','text'],fill:c=>({name:c.text,amount:typed(c)})},
 {id:'cash-void',group:'cash',label:'Void a cash or Whish entry',say:[OUT+' entry|expense|income|transaction|whish|cash'],late:'cash-entry',tab:'cafeteria-finances',cashDate:true,past:true,view:'transactions',uses:['text','date']},
 {id:'cash-count',group:'cash',label:'Enter closing cash',say:['closing cash','cash count|remaining|left|counted','count cash'],tab:'cafeteria-finances',cashDate:true,past:true,view:'summary',form:'.cafe-closing-form',uses:['amount','date'],fill:c=>({closing_cash:typed(c)})},
 {id:'day-close',group:'cash',label:'Close the day',say:['close|end|submit day|today|yesterday'],tab:'cafeteria-finances',cashDate:true,past:true,view:'summary',action:'cafe-day-close',confirm:c=>'Close '+c.day+' for review? Its entries will be locked.',uses:['date']},
 {id:'day-approve',group:'cash',label:'Approve a closed day',say:['approve','approve day|today|yesterday'],tab:'cafeteria-finances',cashDate:true,past:true,view:'summary',action:'cafe-day-approve',confirm:c=>'Approve the figures of '+c.day+'?',uses:['date']},
 {id:'day-reopen',group:'cash',label:'Reopen a closed day',say:['reopen','reopen|unlock day|today|yesterday'],tab:'cafeteria-finances',cashDate:true,past:true,view:'summary',action:'cafe-day-reopen',uses:['date']},
 {id:'day-pdf',group:'cash',label:'Get the Arabic daily PDF',say:['arabic|daily pdf|sheet','pdf'],tab:'cafeteria-finances',cashDate:true,past:true,view:'summary',spot:'[data-action="cafe-export-arabic-pdf"]',uses:['date']},
 {id:'shift',group:'cash',label:'Record a shift handover',say:['shift','handover','cash check'],tab:'cafeteria-finances',cashDate:true,today:true,view:'summary',action:'shift-new',open:'form[data-shift-save="record"]',form:'form[data-shift-save="record"]'},
 {id:'sell',group:'cash',label:'Sell at the cafeteria',say:['sell','sale','checkout','scan'],tab:'cafeteria-finances',cashDate:true,today:true,view:'sell'},
 {id:'refund-sale',group:'cash',label:'Refund or void a sale',say:['refund|void|return sale|item|product|items'],tab:'cafeteria-finances',cashDate:true,past:true,view:'transactions',uses:['date'],spot:'.pos-sales-card,.pos-sales'},
 // Payments, tasks and stock
 {id:'payable-new',group:'stock',label:'Add a bill to pay',say:[NEW+' bill|obligation|supplier|payable','owe|owed supplier'],tab:'cafeteria-payments',action:'cpay-toggle-create',open:'form[data-cpay-save="create"]',form:'form[data-cpay-save="create"]',uses:['text','amount'],fill:c=>({title:c.text,total:typed(c)})},
 {id:'payable-pay',group:'stock',label:'Pay a bill',say:['pay|paid|settle bill|invoice|supplier'],late:'payable',tab:'cafeteria-payments',action:'cpay-pay',form:'form[data-cpay-save="payment"]',uses:['text','amount'],fill:c=>({paid_amount:typed(c),notes:c.reason})},
 {id:'payable-void',group:'stock',label:'Remove a bill',say:['remove|delete|void bill|invoice|supplier|payable'],late:'payable',tab:'cafeteria-payments',action:'cpay-remove-payable',uses:['text']},
 {id:'todo-new',group:'stock',label:'Add a task',say:[NEW+' task|todo','remind|remember','to do'],tab:'cafeteria-payments',action:'ctodo-toggle-create',open:'form[data-ctodo-save="create"]',form:'form[data-ctodo-save="create"]',uses:['text','date'],fill:c=>({title:c.text,due_on:c.date})},
 {id:'todo-done',group:'stock',label:'Mark a task done',say:['done|complete|finish|finished','done|complete|finish|finished task|todo'],late:'todo',tab:'cafeteria-payments',action:'ctodo-complete',confirm:c=>'Mark “'+c.record.title+'” as done?',uses:['text']},
 {id:'todo-edit',group:'stock',label:'Edit a task',say:[EDIT+' task|todo'],late:'todo',tab:'cafeteria-payments',action:'ctodo-edit',uses:['text']},
 {id:'todo-remove',group:'stock',label:'Remove a task',say:[OUT+' task|todo'],late:'todo',tab:'cafeteria-payments',action:'ctodo-remove',uses:['text']},
 {id:'stock-new',group:'stock',label:'Add a consignment item',say:[NEW+' consignment|stock item|product|consignment'],tab:'consignment',action:'consign-new',open:'form[data-consign-save="create"]',form:'form[data-consign-save="create"]',uses:['text'],fill:c=>({name:c.text})},
 {id:'stock-adjust',group:'stock',label:'Change consignment stock',say:['stock','adjust|restock|count stock|consignment'],late:'stock',tab:'consignment',action:'consign-adjust',uses:['text']},
 {id:'stock-edit',group:'stock',label:'Edit a consignment item',say:[EDIT+' consignment'],late:'stock',tab:'consignment',action:'consign-edit',uses:['text']},
 {id:'stock-remove',group:'stock',label:'Remove a consignment item',say:[OUT+' consignment'],late:'stock',tab:'consignment',action:'consign-remove',uses:['text']},
 {id:'product-new',group:'stock',label:'Add a cafeteria product',say:[NEW+' product|item|barcode'],tab:'cafeteria-products',action:'products-new',form:'#modal-root form',uses:['text','amount'],fill:c=>({name:c.text,price:typed(c)})},
 {id:'product-edit',group:'stock',label:'Edit a product or its price',say:[EDIT+' product|item|price|cost|barcode','price'],late:'product',tab:'cafeteria-products',action:'products-edit',form:'#modal-root form',uses:['text','amount'],fill:c=>({price:typed(c)})},
 {id:'product-archive',group:'stock',label:'Archive a product',say:['archive','archive|remove|delete product|item'],late:'product',tab:'cafeteria-products',action:'products-archive',confirm:c=>'Archive “'+c.record.title+'”? It will no longer appear when selling.',uses:['text']},
 {id:'product-rate',group:'stock',label:'Change the lira rate',say:['lira|rate|exchange'],tab:'cafeteria-products',action:'products-rate',open:'[data-products-save="rate"]',form:'[data-products-save="rate"]'},
 // Team and benefits
 {id:'team-game',group:'people',label:'Record a team game',say:['game|match','record|add|log game|match','played'],who:'team',when:active,tab:'team',action:'record-team',form:'#modal-form',uses:['date'],past:true,fill:c=>({played_on:c.date,notes:c.reason})},
 {id:'team-quick',group:'people',label:'Record a four-player match',say:['quick match|game','four players'],tab:'team',action:'quick-team',form:'#modal-form',uses:['date'],past:true,fill:c=>({played_on:c.date})},
 {id:'team-new',group:'people',label:'Add a team member',say:[NEW+' member|team|player'],tab:'team',action:'new-member',form:'#modal-form',uses:['text'],fill:c=>({name:c.text})},
 {id:'team-edit',group:'people',label:'Edit a team member',say:[EDIT+' member|team|allowance',EDIT],who:'team',tab:'team',modal:'edit-member'},
 {id:'team-history',group:'people',label:'See a member’s games',say:[OPEN+' game|games|member',OPEN],who:'team',tab:'team',action:'member-history'},
 {id:'team-reset',group:'people',label:'Reset one member’s weekly counter',say:['reset','reset counter|week|games'],who:'team',when:p=>active(p)&&!p.unlimited,tab:'team',modal:'reset'},
 {id:'team-reset-all',group:'people',label:'Reset all weekly counters',say:['reset all|everyone|counters'],tab:'team',action:'reset-all'},
 {id:'team-void',group:'people',label:'Void a team game',say:[OUT+' team game|match'],tab:'activity'},
 {id:'other-game',group:'people',label:'Record a benefit game',say:['game|match','record|add|log game|match|benefit','played','free game'],who:'other',when:active,tab:'other',action:'record-other',form:'#modal-form',uses:['date'],past:true,fill:c=>({played_on:c.date,notes:c.reason})},
 {id:'other-edit',group:'people',label:'Edit a benefit player',say:[EDIT+' benefit|rule|player',EDIT],who:'other',tab:'other',action:'edit-other'},
 {id:'other-history',group:'people',label:'See benefit history',say:[OPEN+' benefit|games',OPEN],who:'other',tab:'other',action:'view-other-history'},
 {id:'other-new',group:'people',label:'Add a benefit player',say:[NEW+' benefit|special'],tab:'other',action:'new-other',form:'#modal-form',uses:['text'],fill:c=>({name:c.text})},
 // Matchmaking and coaches
 {id:'match-game',group:'match',label:'Add a matchmaking game',say:['matchmaking','game','add|record game|matchmaking|revenue'],who:'matchmaker',when:active,tab:'finance',action:'add-nazih',form:'#modal-form',uses:['amount','date'],past:true,fill:c=>({amount:typed(c),played_on:c.date,notes:c.reason})},
 {id:'match-settle',group:'match',label:'Settle monthly commission',say:['commission','settle|settled|pay|paid commission|commissions|month','settlement'],who:'matchmaker',tab:'finance',action:'settlement',form:'#modal-form',uses:['amount'],past:true,fill:c=>({status:'paid',amount_paid:typed(c),paid_on:c.date,notes:c.reason})},
 {id:'match-rate',group:'match',label:'Change a commission rule',say:[EDIT+' commission|rate|percentage','commission rate|rule|percentage'],who:'matchmaker',tab:'finance',action:'edit-matchmaker-commission'},
 {id:'match-edit',group:'match',label:'Edit a matchmaker',say:[EDIT+' matchmaker',EDIT],who:'matchmaker',tab:'settings',view:'commissions',action:'edit-matchmaker'},
 {id:'match-new',group:'match',label:'Add a matchmaker',say:[NEW+' matchmaker'],tab:'settings',view:'commissions',action:'new-matchmaker',form:'#modal-form',uses:['text'],fill:c=>({name:c.text})},
 {id:'match-export',group:'match',label:'Export the matchmaking month',say:['export|download matchmaking|commission|commissions'],tab:'finance',action:'export-finance'},
 {id:'coach-new',group:'match',label:'Add a coach',say:[NEW+' coach'],tab:'settings',view:'commissions',action:'new-coach',form:'#modal-form',uses:['text'],fill:c=>({name:c.text})},
 {id:'coach-edit',group:'match',label:'Edit a coach',say:[EDIT+' coach',EDIT,OUT+' coach'],who:'coach',tab:'settings',view:'commissions',action:'edit-coach'},
 // Tournaments
 {id:'tour-new',group:'tournament',label:'Create a tournament',say:[NEW+' tournament|americano|competition'],tab:'tournament',action:'tm-create-show',open:'[data-action="tm-cancel-create"]'},
 {id:'tour-open',group:'tournament',label:'Manage a tournament',say:['tournament|tournaments','tournament score|scores|team|teams|payment|schedule|group|groups'],tab:'tournament',action:'tm-list',note:'Teams, payments, scores and draws are inside each tournament'},
 // Reports
 {id:'report-day',group:'reports',label:'Daily report',say:['daily|day|today|yesterday report'],tab:'reports',action:'report-mode-day'},
 {id:'report-week',group:'reports',label:'Weekly report',say:['weekly|week report'],tab:'reports',action:'report-mode-week'},
 {id:'report-month',group:'reports',label:'Monthly report',say:['monthly|month report'],tab:'reports',action:'report-mode-month'},
 {id:'report-export',group:'reports',label:'Download a report',say:['export|download|print report'],tab:'reports',action:'report-export-open'},
 {id:'report-compare',group:'reports',label:'Compare two periods',say:['compare'],tab:'reports',view:'compare'},
 // Users and settings
 {id:'user-new',group:'system',label:'Create a staff login',say:[NEW+' user|staff|login|employee'],tab:'users',form:'#staff-user-form',uses:['text'],fill:c=>({display_name:c.text})},
 {id:'user-edit',group:'system',label:'Edit a staff login or permissions',say:[EDIT+' user|staff|login|permission|permissions|password|access','permission|permissions'],late:'user',tab:'users',press:c=>'[data-staff-user-edit="'+c.record.id+'"]',missing:'Only the Owner can edit this account.',uses:['text']},
 {id:'user-suspend',group:'system',label:'Suspend or restore a staff login',say:['suspend|restore|deactivate|block access|user|staff|login','suspend'],late:'user',tab:'users',press:c=>'[data-staff-user-suspend="'+c.record.id+'"]',missing:'You cannot suspend this account.',uses:['text']},
 {id:'set-prices',group:'system',label:'Change club prices',say:[EDIT+' price|prices|rental','prices'],tab:'settings',view:'prices'},
 {id:'set-setup',group:'system',label:'Change club setup',say:['setup','opening|working hours','club name|setup|categories'],tab:'settings',view:'setup'},
 {id:'set-whatsapp',group:'system',label:'WhatsApp messages and settings',say:['whatsapp message|messages|template|templates|settings|wording','template|templates'],tab:'settings',view:'whatsapp'},
 {id:'set-accounts',group:'system',label:'Remove or restore an account',say:['remove|delete|restore client|account|person'],tab:'settings',view:'accounts'},
 {id:'set-password',group:'system',label:'Change my password',say:['password','two step|factor','recovery code'],tab:'settings',view:'account'},
 {id:'set-device',group:'system',label:'Settings for this device',say:['device','lite|fast mode'],tab:'settings',view:'device'},
 {id:'set-theme',group:'system',label:'Switch dark or light theme',say:['dark|light|theme','dark|light mode'],action:'theme-toggle'},
 {id:'set-help',group:'system',label:'Help and problem reports',say:['help','report|send problem|bug'],tab:'settings',view:'help'},
 {id:'set-export',group:'system',label:'Download club data',say:['download|export data|backup','backup'],tab:'settings',view:'help',spot:'[data-action="club-export"]',missing:'Only the Owner can download the club data.'},
 {id:'signout',group:'system',label:'Sign out',say:['sign|log out','logout|signout'],action:'signout',confirm:()=>'Sign out of Padel On on this device?'}
];
