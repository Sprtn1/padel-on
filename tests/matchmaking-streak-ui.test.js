import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as clubPeopleModule from '../lib/club-people.js';
import {getMatchmakingFinance,getMatchmakingCurrentStreak,getMatchmakingStreakLedger,roundCommission} from '../lib/logic.js';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const styles=readFileSync(new URL('../styles.css',import.meta.url),'utf8');

test('Matchmaking page shows independent current streak, rate and per-entry commission details',()=>{
 assert.match(app,/getMatchmakingCurrentStreak/);
 assert.match(app,/'Streak: '\+streak\.currentStreak/);
 assert.match(app,/fixed\?'Rate applicable today · per matchmaker'/);
 assert.match(app,/Current commission/);
 assert.match(app,/<th>Streak day<\/th><th>Rate<\/th><th>Commission<\/th>/);
 assert.match(app,/Rolling seven-day schedule: 15%, 15%, 20%, 20%, 25%, 25%, 30%/);
 assert.match(styles,/\.matchmaking-streak-grid/);
});

test('Commission mode can be changed per matchmaker by an administrator; streak explanation remains accurate',()=>{
 assert.doesNotMatch(app,/data-save="save-matchmaker-rate"/);
 assert.match(app,/state\.staff\?\.role==='admin'\?btn\('Edit Commission','edit-matchmaker-commission'/);
 assert.match(app,/data-save="save-matchmaker-commission"/);
 assert.match(app,/selectField\('commission_mode','Commission type',\[\['streak','Streak'\],\['fixed','Fixed percentage'\]\]/);
 assert.match(app,/if\(state\.staff\?\.role!=='admin'\|\|!state\.matchmakers\.some/);
 assert.match(app,/api\.patch\('matchmakers',m\.id,\{commission_mode:mode,commission_bps:Math\.round\(rate\*100\)\}\)/);
 assert.match(app,/Multiple matches on one day share one rate; a missed day or completed cycle resets it/);
 assert.match(app,/Previous games retain their assigned commission policy/);
 assert.doesNotMatch(app,/new Monday resets/);
});

test('Historical fixed commissions retain their recorded rate when a matchmaker switches to streak mode',()=>{
 const person={id:'one',commission_mode:'streak',commission_policy_started_at:'2026-11-27T00:00:00Z'};
 const base={matchmaker_id:'one',amount_cents:3000};
 const rows=[
  {...base,id:'old',played_on:'2026-11-26',commission_mode:'fixed',commission_rate_bps:2000},
  {...base,id:'new',played_on:'2026-11-27',commission_mode:'streak',commission_policy_started_at:person.commission_policy_started_at},
  {...base,id:'next',played_on:'2026-11-28',commission_mode:'streak',commission_policy_started_at:person.commission_policy_started_at}
 ];
 const ledger=getMatchmakingFinance(rows,'2026-11');
 assert.equal(ledger.total,9000);
 assert.equal(ledger.fee,1500);
 assert.equal(ledger.rows.find(r=>r.id==='old').commission_cents,600);
 assert.equal(ledger.rows.find(r=>r.id==='new').streakDay,1);
 assert.equal(ledger.rows.find(r=>r.id==='next').streakDay,2);
 assert.equal(getMatchmakingCurrentStreak(rows,'2026-11-29',person).currentCommissionBps,2000);
 assert.equal(getMatchmakingCurrentStreak(rows,'2026-11-29',{...person,commission_mode:'fixed',commission_bps:2500}).currentCommissionBps,2500);
});

test('Rendered matchmaking commission cards and rows distinguish fixed rates from streak rates',()=>{
 const start=app.indexOf('function financePage(){'),end=app.indexOf('function legacyFinancePage(){',start);
 assert.ok(start>=0&&end>start);
 const render=(person,rows)=>{
  const finance=getMatchmakingFinance(rows,'2026-11');
  const date='2026-11-29';
  const names=['state','selectedMatchmaker','financials','personStreak','esc','heading','btn','icon','tag','commissionModeLabel','monthLabel','monthKey','today','summaryCard','amount','payableCommissionCard','commissionSettlementPanel','niceDay','clubPeopleModule','commissionSettlement','COMMISSION_ROUNDING_FROM'];
  const args=[{matchmakers:[person],staff:{role:'admin'},month:'2026-11'},()=>person,()=>finance,()=>getMatchmakingCurrentStreak(rows,date,person),String,()=>'',()=>'',()=>'',v=>v,p=>p.commission_mode==='fixed'?'Fixed '+p.commission_bps/100+'%':'Streak',String,d=>d.slice(0,7),()=>date,(label,value,detail)=>'<div class="card">'+label+' | '+value+' | '+detail+'</div>',c=>'$'+(c/100).toFixed(2),()=>'',()=>'',String,clubPeopleModule,()=>({carryOut:0})];
  return new Function(...names,app.slice(start,end)+'\nreturn financePage();')(...args);
 };
 const person={id:'p',name:'Test matchmaker',active:true,commission_mode:'fixed',commission_bps:2000};
 const base={id:'one',matchmaker_id:'p',amount_cents:3000,played_on:'2026-11-28'};
 const fixed=render(person,[{...base,commission_mode:'fixed',commission_rate_bps:2000}]);
 assert.match(fixed,/Current commission \| 20% \| Rate applicable today/);
 assert.match(fixed,/<td class="num">Fixed<\/td><td class="num">20%<\/td><td class="num">\$6\.00<\/td>/);
 assert.doesNotMatch(fixed,/Streak: \d+ day/);
 const streak=render({...person,commission_mode:'streak'},[{...base,commission_mode:'streak'}]);
 assert.match(streak,/Current commission \| 15% \| Streak: 1 day/);
 assert.match(streak,/<td class="num">Day 1<\/td><td class="num">15%<\/td><td class="num">\$4\.50<\/td>/);
 assert.match(streak,/Rolling seven-day schedule/);
});

test('Record Payment starts on Paid, and an Unpaid settlement never looks like a payment',()=>{
 const from=app.indexOf("case 'settlement':{"),form=app.slice(from,app.indexOf('break;}',from));
 assert.match(form,/selectField\('status','Payment status',\[\['unpaid','Unpaid'\],\['paid','Paid'\]\],'paid'\)/);
 assert.match(form,/id="settlement-unpaid-warning" role="status" hidden>/);
 const start=app.indexOf('function mutationSuccessMessage'),end=app.indexOf('function slugify',start);
 const message=new Function(app.slice(start,end)+';return mutationSuccessMessage;')();
 const saved=status=>message({dataset:{save:'save-settlement'},elements:{status:{value:status}}});
 assert.equal(saved('paid'),'Settlement recorded');
 assert.equal(saved('unpaid'),'Saved as Unpaid. Nothing was subtracted.');
});

test('Monthly commission totals round to 50 cents from December 2026, without reopening settled months',()=>{
 const start=app.indexOf('function commissionSettlement('),end=app.indexOf('function payableCommissionCard',start);
 const person={id:'p'},game=(id,played_on,amount_cents)=>({id,matchmaker_id:'p',played_on,amount_cents,commission_mode:'fixed',commission_rate_bps:2000});
 const settle=(ym,today,games,payments)=>new Function('state','selectedMatchmaker','LEGACY_MATCHMAKER_ID','personMatchmakingRows','getMatchmakingStreakLedger','monthKey','today','roundCommission',
  app.slice(start,end)+';return commissionSettlement;')({settlements:payments.map(([month_key,amount_paid_cents])=>({matchmaker_id:'p',month_key,status:'paid',amount_paid_cents}))},
  ()=>person,'legacy',()=>games,getMatchmakingStreakLedger,d=>d.slice(0,7),()=>today,roundCommission)(ym,person);
 // $4.80 carried from November + $33.60 earned = $38.40, payable as $38.50.
 const games=[game('n1','2026-11-02',38700),game('d1','2026-12-01',16800)],nov=[['2026-11-01',7260]];
 const november=settle('2026-11','2026-12-31',games,nov);
 assert.deepEqual([november.earned,november.paid,november.carryOut],[7740,7260,480]);
 const december=settle('2026-12','2026-12-31',games,nov);
 assert.deepEqual([december.carryIn,december.earned,december.totalDue,december.collectible,december.status],[500,3350,3850,3850,'Unpaid']);
 assert.equal(settle('2026-12','2026-12-31',games,[...nov,['2026-12-01',3850]]).status,'Paid');
 assert.equal(settle('2026-12','2026-12-31',games,[...nov,['2026-12-01',2000]]).carryOut,1850);
 // The exact $46.80 was already paid before rounding: nothing is left owing.
 const exact=settle('2026-12','2026-12-31',[game('h1','2026-12-06',23400)],[['2026-12-01',4680]]);
 assert.deepEqual([exact.carryOut,exact.status],[0,'Paid']);
 // The total is rounded, never each game: 8 x $4.80 is $38.40, not 8 x $5.00.
 const eight=getMatchmakingFinance(Array.from({length:8},(_,i)=>game('g'+i,'2026-12-0'+(i+1),2400)),'2026-12');
 assert.equal(eight.fee,3850);assert.equal(eight.rows[0].commission_cents,480);
});
