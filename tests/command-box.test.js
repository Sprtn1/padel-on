import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {COMMANDS,COMMAND_GROUPS} from '../lib/command-catalog.js';
import * as parse from '../lib/command-parse.js';
import {createCommandBox} from '../lib/command-box.js';
import {normalizeSearch,nameWordScore} from '../lib/global-search.js';
import {tabs} from '../lib/navigation.js';

const today='2026-12-29'; // a Tuesday
const addDays=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const person=(id,title,balance=0,more={})=>({id,title,balance,active:true,names:normalizeSearch(title).split(' '),sub:'',...more});
const PEOPLE={
 private:[person('p1','Rami Saab',-28000,{code:'130'}),person('p2','Karim Haddad',5000,{code:'131'})],
 debt:[person('d1','Karim Azar',-3500),person('d2','Lina Khoury',-1200)],
 team:[person('t1','Nour Test')],other:[],coach:[],matchmaker:[]
};
const ask=(text,people=kind=>PEOPLE[kind])=>parse.suggest({text,commands:COMMANDS,people,today,addDays,normalize:normalizeSearch,wordScore:nameWordScore});
const ids=text=>ask(text).rows.map(r=>r.command.id+(r.person?':'+r.person.id:''));
const first=text=>ids(text)[0];

test('plain sentences find the right action and person',()=>{
 for(const [text,id] of [
  ['Set Rami balance as settled','private-clear:p1'],['clear Rami’s balance','private-clear:p1'],['Karim paid 20 cash','private-pay:p2'],
  ['Add 5 to Lina debt','debt-charge:d2'],['Lina paid by whish','debt-whish:d2'],['I took 20 dollars from Lina','debt-cash:d2'],
  ['Block court 2 tomorrow 6pm for 2 hours','court-block'],['Cancel Omar booking tomorrow','court-cancel'],['move Omar booking to 7pm','court-move'],
  ['Paid 25 internet cash','expense-other'],['paid coach 40','expense-coaches'],['sold 2 grips','income-grips'],['close the day','day-close'],
  ['add bill water company 60','payable-new'],['remind me to call the plumber','todo-new'],['create user Sara','user-new'],
  ['change price of water to 1.5','product-edit'],['Nour played today','team-game:t1'],['new tournament','tour-new'],['sync matchpoint','court-sync']
 ])assert.equal(first(text),id,text);
 assert.ok(ids('Karim paid 20 whish').includes('debt-whish:d1'),'a shared first name offers both accounts');
 assert.ok(ids('Karim paid 20 whish').includes('private-pay:p2'));
});
test('a request to void never offers to record a payment',()=>{
 for(const text of ['void Lina payment','delete Rami payment'])assert.ok(ids(text).length&&ids(text).every(id=>/void/.test(id)),text);
});
test('details are read as Beirut dates, club hours and dollars',()=>{
 const read=text=>parse.parseDetails(text,{today,addDays});
 assert.deepEqual((({date,time,court,duration,amount})=>({date,time,court,duration,amount}))(read('Block court 2 tomorrow 6pm for 2 hours')),{date:'2026-12-30',time:'18:00',court:2,duration:120,amount:null});
 assert.equal(read('book at 8').time,'20:00');assert.equal(read('book at 10').time,'10:00');
 assert.equal(read('paid 12.5').amount,1250);assert.equal(read('paid $1,200').amount,120000);
 assert.equal(read('last friday').pastDate,'2026-12-25');assert.equal(read('yesterday').date,'2026-12-28');
 const lira=read('paid 900000 LL');assert.equal(lira.amount,null);assert.equal(lira.lira,true);
 assert.equal(read('clear Rami because gift from the club').reason,'gift from the club');
});
test('lists are asked for only when a sentence needs them',()=>{
 const none=kind=>['private','debt','coach'].includes(kind)?null:PEOPLE[kind];
 assert.deepEqual(ask('dark mode',none).needs,[]);
 assert.deepEqual(ask('Rami',none).needs.sort(),['debt','private']);
 assert.deepEqual(ask('Add 5 to Lina debt',none).needs.includes('debt'),true);
});

const sources=readdirSync(new URL('../lib/',import.meta.url)).filter(f=>f.endsWith('.js')&&!f.startsWith('command-')).map(f=>readFileSync(new URL('../lib/'+f,import.meta.url),'utf8')).join('\n');
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8'),all=app+sources;
test('every command names an action, page and field that exists in the app',()=>{
 const known=new Set(tabs.map(([tab])=>tab)),groups=new Set(COMMAND_GROUPS.map(([id])=>id));
 const sample={person:PEOPLE.private[0],record:{id:'r1',title:'Record'},day:'today',amount:100,quantity:1,date:today};
 assert.equal(new Set(COMMANDS.map(c=>c.id)).size,COMMANDS.length);
 for(const c of COMMANDS){
  assert.ok(groups.has(c.group),c.id);if(c.tab)assert.ok(known.has(c.tab),c.id+' page');
  const quoted=value=>all.includes("'"+value+"'")||all.includes('"'+value+'"'),cut=(c.action||'').indexOf('-')+1;
  // Some buttons build their name, such as data-action="ctodo-'+(done?'reopen':'complete').
  if(c.action)assert.ok(quoted(c.action)||(all.includes('data-action="'+c.action.slice(0,cut)+"'+")&&quoted(c.action.slice(cut))),c.id+' action '+c.action);
  const selectors=[c.form,c.open,c.spot,c.press?.(sample)].filter(Boolean).join(' ');
  for(const [,name] of selectors.matchAll(/[#.]([a-z][a-z-]+)/g))assert.ok(all.includes(name),c.id+' '+name);
  for(const [,name] of selectors.matchAll(/\[([a-z-]+)/g))assert.ok(all.includes(name),c.id+' '+name);
  for(const field of Object.keys(c.fill?.(sample)||{}))assert.ok(all.includes('name="'+field+'"')||all.includes("'"+field+"'"),c.id+' field '+field);
  assert.doesNotThrow(()=>c.confirm?.(sample),c.id);
 }
});
test('the box is for administrators only',()=>{
 assert.match(app,/case 'command-open':\s*if\(state\.staff\?\.role!=='admin'/);
 assert.match(app,/case 'command-confirm':\s*if\(state\.staff\?\.role!=='admin'/);
 assert.match(app,/commandOpen&&commandBox&&state\.staff\?\.role==='admin'/);
 assert.match(app,/state\.staff\?\.role==='admin'\?btn\(icon\('spark'\)/);
});

function box(lists=PEOPLE){
 const calls=[],results={innerHTML:''};
 const host={icon:()=>'',toast:(...a)=>calls.push(['toast',...a]),amount:n=>'$'+(n/100).toFixed(2),niceDay:d=>d,today:()=>today,addDays,canOpen:()=>true,isOn:()=>true,pages:()=>tabs,
  people:kind=>lists[kind]??null,isLoading:()=>false,load:async kind=>{calls.push(['load',kind]);lists[kind]=PEOPLE[kind];},records:()=>[],query:s=>s==='#command-results'?results:null,
  act:async(...a)=>{calls.push(['act',...a]);},go:async tab=>{calls.push(['go',tab]);},view:async()=>{},cashDate:async()=>{},category:async()=>true,selectPerson:async(...a)=>{calls.push(['select',a[1]]);},
  listen:()=>{},spotlight:()=>{},close:()=>calls.push(['close']),reopen:()=>{},refresh:()=>{},openModal:()=>{},courtCode:()=>null};
 return {calls,results,box:createCommandBox({host,catalog:{COMMANDS,COMMAND_GROUPS},parse,search:{normalizeSearch,nameWordScore}})};
}
test('typing loads each list once and never runs an action',async()=>{
 const {box:b,calls}=box({...PEOPLE,private:null,debt:null,coach:null});
 for(let n=1;n<='Set Rami balance as settled'.length;n++){b.input('Set Rami balance as settled'.slice(0,n));await Promise.resolve();}
 assert.deepEqual(calls.map(c=>c.join(' ')).sort(),['load debt','load private']);
});
test('typing keeps the same field so dictation is not interrupted',()=>{
 const {box:b,results}=box();b.reset();const before=b.html();b.input('Rami');
 assert.equal(b.html(),before);assert.match(results.innerHTML,/Rami Saab/);
});
test('picking a suggestion opens the existing form for that person',async()=>{
 const {box:b,calls}=box();b.input('Set Rami balance as settled');await b.action('command-run',{index:'0'});
 assert.deepEqual(calls.slice(0,4),[['close'],['go','private-clients'],['select','p1'],['act','private-clear-balance',{id:'p1'}]]);
});
test('an action without a form waits for Confirm',async()=>{
 const {box:b,calls}=box();b.input('close the day');await b.action('command-run',{index:'0'});
 assert.deepEqual(calls,[]);assert.match(b.getState().confirm.question,/Close today/);
 await b.action('command-confirm',{});assert.ok(calls.some(c=>c[1]==='cafe-day-close'));
});
test('typed text is escaped',()=>{
 const {box:b,results}=box();b.input('add task <img src=x onerror=1>');assert.doesNotMatch(results.innerHTML,/<img/);
});
