import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as people from '../lib/club-people.js';
import {accountMutationRefresh} from '../lib/refresh-policy.js';
import {createCourtScheduler} from '../lib/court-scheduler-ui.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('app.js'),api=read('lib/api.js'),sql=read('supabase/migrations/20261227210000_manage_coaches_matchmakers.sql');
const coaches=[{id:'a',name:'Sample Coach',category:'A',active:true},{id:'b',name:'Former Coach',category:'B',active:false}];
const matchmakers=[{id:'m2',name:'Second',active:true,created_at:'2026-10-02'},{id:'m1',name:'First',active:false,created_at:'2026-10-01'}];
const esc=v=>String(v).replace(/</g,'&lt;'),btn=(label,action,cls,more='')=>`<button data-action="${action}" ${more}>${label}</button>`,tag=label=>`<i>${label}</i>`;
const field=(name,label,value)=>`<input name="${name}" value="${esc(value)}">`,formActions=label=>`<button>${label}</button>`;
const selectField=(name,label,options,selected)=>`<select name="${name}">${options.map(([v,l])=>`<option value="${v}"${v===selected?' selected':''}>${l}</option>`).join('')}</select>`;

test('Coach input is cleaned, needs a category and cannot duplicate a name',()=>{
 assert.deepEqual(people.coachPayload({name:'  New   Coach ',category:'C'},coaches,'n',true),{p_id:'n',p_create:true,p_name:'New Coach',p_category:'C',p_active:true});
 assert.throws(()=>people.coachPayload({name:'New Coach',category:''},coaches,'n',true),/Choose a category/);
 assert.throws(()=>people.coachPayload({name:'sample coach',category:'A'},coaches,'n',true),/already in the list\./);
 assert.throws(()=>people.coachPayload({name:'Former Coach',category:'A'},coaches,'n',true),/as inactive/);
 assert.equal(people.coachPayload({name:'Sample Coach',category:'B',active:'false'},coaches,'a',false).p_active,false);
});
test('Matchmaker input keeps commission in whole basis points',()=>{
 const base={name:'Third',commission_mode:'fixed',commission_rate:'17.5'};
 assert.equal(people.matchmakerPayload(base,matchmakers,'n',true).p_commission_bps,1750);
 for(const commission_rate of ['','-1','101','x'])assert.throws(()=>people.matchmakerPayload({...base,commission_rate},matchmakers,'n',true),/0–100/);
});
test('New matchmakers come last and inactive ones stay visible only while owed or selected',()=>{
 assert.deepEqual(people.sortMatchmakers(matchmakers).map(p=>p.id),['m1','m2']);
 assert.deepEqual(people.visibleMatchmakers(matchmakers,'m2',()=>0).map(p=>p.id),['m2']);
 assert.equal(people.visibleMatchmakers(matchmakers,'m2',p=>p.id==='m1'?500:0).length,2);
 assert.equal(people.visibleMatchmakers(matchmakers,'m1',()=>0).length,2);
});
test('Settings lists everyone, marks inactive people and escapes names',()=>{
 const html=people.peopleSettings({coaches:[...coaches,{id:'x',name:'<b>',category:'C',active:true}],coachesReady:true,matchmakers,commissionLabel:()=>'Fixed 20%'},{esc,btn,tag});
 assert.match(html,/new-coach/);assert.match(html,/new-matchmaker/);assert.match(html,/Former Coach[\s\S]*Inactive/);assert.doesNotMatch(html,/<b>/);
 assert.ok(html.indexOf('Sample Coach')<html.indexOf('Former Coach'));
 assert.doesNotMatch(people.peopleSettings({coaches:[],coachesReady:false,matchmakers,commissionLabel:()=>''},{esc,btn,tag}),/new-coach/);
});
test('Forms warn about renaming and upcoming sessions; a new coach has no preset category',()=>{
 const ui={field,selectField,formActions};
 assert.match(people.coachForm(null,0,ui),/<option value="" selected>Choose category/);
 const edit=people.coachForm(coaches[0],2,ui);
 assert.match(edit,/2 upcoming sessions are booked/);assert.match(edit,/To replace someone/);
 assert.match(people.matchmakerForm(null,ui),/name="commission_rate" value="20"/);
 assert.equal(people.upcomingCoachSessions([{private_coach_id:'a',status:'confirmed',business_date:'2026-12-28'},{private_coach_id:'a',status:'cancelled',business_date:'2026-12-28'},{private_coach_id:'a',status:'confirmed',business_date:'2026-12-01'}],'a','2026-12-27'),1);
});
test('Saving updates the loaded list without rereading, and clears only its own cached table',()=>{
 for(const save of ['save-coach','save-matchmaker'])assert.equal(accountMutationRefresh(save,'settings').kind,'local');
 assert.match(api,/"rpc\/club_coach_save":\["private_coaches","audit_logs"\]/);
 assert.match(api,/"rpc\/club_matchmaker_save":\["matchmakers","audit_logs"\]/);
 assert.match(app,/refresh\?\.kind==='local'\)render\(\)/);
});
test('Correcting a past session keeps its own coach selected after they become inactive',()=>{
 assert.match(app,/filter\(c=>c\.active\|\|c\.id===entry\.coach_id\)/);
 assert.match(sql,/where id=p_coach_id and \(active or id=e\.coach_id\)/);
});
test('Both saves are administrator-only in the database and closed to anonymous callers',()=>{
 assert.equal((sql.match(/if auth\.uid\(\) is null or not public\.is_admin\(\) then raise exception 'Only administrators can manage/g)||[]).length,2);
 assert.equal((sql.match(/revoke all on function public\.club_(coach|matchmaker)_save[^;]+from public,anon;/g)||[]).length,2);
});
test('Forgetting people makes no request while the timetable is not on screen',()=>{
 let reads=0;
 const scheduler=createCourtScheduler({api:{listAll:async()=>{reads++;return [];},getSession:()=>null},today:()=>'2026-12-27',addDays:d=>d,rerender(){},toast(){},isAdmin:()=>true});
 scheduler.forgetPeople();assert.equal(reads,0);
});
