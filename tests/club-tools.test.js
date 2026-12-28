import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_SETUP,setClubSetup,validSetup} from '../lib/club-config.js';
import {setupPayload,setupHTML,matchpointCourtsPayload} from '../lib/club-setup.js';
import {createClubSettings} from '../lib/club-settings.js';
import {padelCourtTimeGrid,COURT_GRID_HOURS,COURT_GRID_HEIGHT} from '../lib/court-timetable.js';
import {COURT_SPORTS,courtTitle} from '../lib/club-court-sports.js';
import {parseCourtBooking} from '../lib/court-bookings.js';
import {privateBundleOptions} from '../lib/private-history.js';
import {cafeEntryFromForm,CAFE_CATEGORIES} from '../lib/cafeteria-finances.js';
import {plannedCourtOccupancy} from '../lib/dashboard-layout.js';
import {buildHeatmap,HEATMAP_HOURS} from '../lib/court-heatmap.js';
import {loadCourtMap,courtInterval} from '../lib/matchpoint-normalize.js';
import {csvCell,tableCSV,exportClubData} from '../lib/data-export.js';
import {zipStored} from '../lib/report-export.js';
import {clubAlerts,alertsHTML,hideAlert} from '../lib/club-alerts.js';
import {guidesFor,helpHTML,reportsHTML,deviceText} from '../lib/club-help.js';

const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const btn=(label,action,cls='',more='')=>'<button data-action="'+action+'" '+more+'>'+label+'</button>';
const memory=()=>({data:{},getItem(k){return this.data[k]??null;},setItem(k,v){this.data[k]=v;}});
const setup=over=>({...DEFAULT_SETUP,...over});
test.afterEach(()=>setClubSetup(null));

const shown=Object.fromEntries(CAFE_CATEGORIES.map(c=>['show_'+c.id,'on']));
const form=over=>({open:'540',close:'1500',padel_courts:'3',bundle_sizes:'6, 12',income_names:'',expense_names:'',...shown,...over});
test('the setup form reads back as the usual club, and checks what is typed',()=>{
 assert.deepEqual(setupPayload(form()),structuredClone(DEFAULT_SETUP));
 const saved=setupPayload(form({bundle_sizes:'12 8',income_names:' Birthday   parties \n\nVending',show_shoes:undefined,court_C1:' Center '}));
 assert.deepEqual([saved.bundle_sizes,saved.income_names,saved.hidden_categories,saved.court_names],[[8,12],['Birthday parties','Vending'],['shoes'],{C1:'Center'}]);
 for(const bad of [{bundle_sizes:''},{bundle_sizes:'1'},{bundle_sizes:'6,6'},{bundle_sizes:'2,3,4,5,6,7'},{expense_names:'Rent\nrent'},{expense_names:'x'},{court_P1:'x'.repeat(21)}])assert.throws(()=>setupPayload(form(bad)));
 const html=setupHTML({value:setup({income_names:['<b>'],hidden_categories:['shoes']}),revision:1},{esc});
 assert.match(html,/&lt;b&gt;/);assert.match(html,/name="show_shoes">/);assert.match(html,/name="show_grips" checked>/);assert.doesNotMatch(html,/show_other_income|show_padel_courts/);
});
test('a wider club setup reaches the timetable, bookings, occupancy, heatmap and bundles',()=>{
 setClubSetup(setup({open:420,close:1440,padel_courts:4,court_names:{C4:'Glass'},bundle_sizes:[8,20]}));
 assert.deepEqual([COURT_GRID_HOURS[0].label,COURT_GRID_HOURS.length,COURT_GRID_HEIGHT],['07:00',18,17*64]);
 assert.deepEqual(COURT_SPORTS.padel.courts,['C1','C2','C3','C4']);
 assert.equal(courtTitle('C4'),'Glass');assert.equal(courtTitle('C1'),'Court 1');
 assert.equal(parseCourtBooking('padel_courts',{court_number:'C4',booking_start_time:'10:00',booking_duration_minutes:'60'}).court_number,'C4');
 assert.deepEqual(privateBundleOptions([],{kind:'session',balance:0}).filter(o=>o.size).map(o=>o.size),[8,20]);
 const row={id:'1',business_date:'2026-12-05',sport:'padel',court_number:'C4',booking_start_time:'07:00',booking_end_time:'08:00',status:'confirmed'};
 const usage=plannedCourtOccupancy({date:'2026-12-05',status:'ready',rows:[row]},'2026-12-05');
 assert.deepEqual([usage.courts[3].label,usage.courts[3].minutes],['Glass',60]);
 assert.equal(HEATMAP_HOURS[0],'07:00');
 const list=(n,at,v)=>Array.from({length:n},(_,i)=>i===at?v:0);
 const map=(n,at,counts)=>buildHeatmap([{month_start:'2026-12-01',weekday:6,sport:'padel',court:'C4',booked_minutes:list(n,at,60),blocked_minutes:list(n,-1),reservation_counts:list(n,counts,1)}],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-31',filter:'C4'}).cells[5];
 // 10:00 is slot 4 of the new 06:00 list and slot 1 of the older 09:00 list.
 for(const cells of [map(19,4,4),map(16,1,1)])assert.deepEqual([cells[3].booked,cells[3].reservations],[60,1]);
 assert.equal(map(19,1,0)[0].reservations,1,'a start before opening counts in the first hour');
});
test('a removed court still shows on days that used it',()=>{
 setClubSetup(setup({padel_courts:2}));
 const booking={id:'1',category:'padel_courts',name:'Example',court_number:'C3',booking_start_time:'10:00',booking_end_time:'11:00',duration_minutes:60,checkmarks:[]};
 assert.deepEqual(padelCourtTimeGrid([]).columns.map(c=>c.court),['C1','C2']);
 assert.deepEqual(padelCourtTimeGrid([booking]).columns.map(c=>c.court),['C1','C2','C3']);
});
test('club categories are saved as the description of Other entries',()=>{
 const read=data=>cafeEntryFromForm('other_income',{amount:'5',...data}).name;
 assert.equal(read({preset:'Birthday parties'}),'Birthday parties');
 assert.equal(read({preset:'Birthday parties',name:'Example'}),'Birthday parties · Example');
 assert.equal(read({preset:'',name:'Example'}),'Example');
 assert.throws(()=>read({preset:'',name:''}),/name or description/);
 assert.equal(cafeEntryFromForm('shoes',{amount:'5',preset:'x'}).name,'');
});
test('MatchPoint names accept every court the club can have',()=>{
 const data=new FormData();for(const [n,c] of [['Court A','C1'],['','C1'],['New court','C6']]){data.append('name',n);data.append('court',c);}
 assert.deepEqual(matchpointCourtsPayload(data),[{name:'Court A',court:'C1'},{name:'New court',court:'C6'}]);
 data.append('name','court a');data.append('court','C2');assert.throws(()=>matchpointCourtsPayload(data),/twice/);
 assert.equal(loadCourtMap({'New court':{court:'C6',sport:'padel'}}).size,1);
 assert.deepEqual(courtInterval({booking_start_time:'07:00',booking_end_time:'08:30'}),{start:420,end:510});
 assert.deepEqual(courtInterval({booking_start_time:'23:30',booking_end_time:'00:30'}),{start:1410,end:1470});
});
test('settings redraw only after a change, keep the setup on the device and never keep alerts',async()=>{
 const storage=memory(),value=setup({padel_courts:4});let revision=2;
 const api={list:async()=>[{id:'setup',value,revision},{id:'alerts',value:{backup:{since:null}},revision}],rpc:async(n,a)=>({value:a.p_setup,revision:a.p_expected_revision+1})};
 const settings=createClubSettings({api,storage});
 assert.equal(await settings.load(),true);assert.equal(await settings.load(),false);revision=3;assert.equal(await settings.load(),true);
 assert.ok(settings.alerts().backup);assert.doesNotMatch(Object.values(storage.data)[0],/backup/);
 setClubSetup(null);createClubSettings({api,storage});assert.equal(COURT_SPORTS.padel.courts.length,4);
 await settings.saveSetup(setup({padel_courts:5}));assert.equal(settings.setup().revision,4);
 for(const bad of [null,{},setup({open:100}),setup({bundle_sizes:[]}),setup({income_names:[1]})])assert.equal(validSetup(bad),false);
});
test('the download pages through every table and is safe to open in a spreadsheet',async()=>{
 assert.equal(csvCell('=1+1'),"'=1+1");assert.equal(csvCell(-5),'-5');assert.equal(csvCell({a:'x'}),'"{""a"":""x""}"');assert.equal(csvCell(null),'');
 assert.equal(tableCSV(['id','name'],[{id:1,name:'سارة, "A"'}]),'\uFEFFid,name\r\n1,"سارة, ""A"""\r\n');
 const calls=[],seen=[];
 const api={rpc:async(name,args)=>{if(name==='club_export_start')return [{table:'people',rows:1001,columns:['id']},{table:'empty',rows:0,columns:['id']}];
  calls.push([args.p_table,args.p_offset]);return args.p_table==='empty'?[]:Array.from({length:args.p_offset?1:1000},(_,i)=>({id:args.p_offset+i}));}};
 const file=await exportClubData({api,zip:zipStored,day:'2026-12-05',progress:n=>seen.push(n)});
 assert.deepEqual(calls,[['people',0],['people',1000],['empty',0]]);
 assert.deepEqual([file.records,file.filename,file.blob.type],[1001,'Padel-On-all-data-2026-12-05.zip','application/zip']);
 const text=await file.blob.text();for(const name of ['people.csv','empty.csv','README.txt'])assert.ok(text.includes(name));
 await assert.rejects(exportClubData({api,zip:zipStored,day:'2026-12-05',active:()=>false}),/stopped/);
});
test('alerts follow permissions and can be hidden for one day',()=>{
 const all={matchpoint:{since:'2026-12-05T10:00:00Z'},skipped:{since:null},backup:{since:null},reports:{count:2}};
 assert.deepEqual(clubAlerts(all,{admin:true}).map(a=>a.id),['matchpoint','skipped','backup','reports']);
 assert.deepEqual(clubAlerts(all,{timetable:true}).map(a=>a.id),['matchpoint','skipped']);
 assert.deepEqual(clubAlerts(all),[]);assert.deepEqual(clubAlerts({},{admin:true}),[]);
 const storage=memory(),options={esc,btn,storage,day:'2026-12-05'},list=clubAlerts(all,{admin:true});
 assert.match(alertsHTML(list,options),/12:00/,'times are Beirut times');
 for(const a of list)hideAlert(storage,a.id,'2026-12-05');
 assert.equal(alertsHTML(list,options),'');assert.match(alertsHTML(list,{...options,day:'2026-12-06'}),/MatchPoint/);
});
test('help shows only guides for pages a person can open, and escapes reports',()=>{
 const ids=o=>guidesFor(o).map(g=>g.id);
 assert.deepEqual(ids({admin:false,canOpen:t=>t==='debts'}),['debts','login']);
 assert.ok(ids({admin:true,canOpen:()=>true}).includes('matchpoint'));
 assert.doesNotMatch(helpHTML({admin:false,canOpen:()=>true,page:'Debts'},{esc,btn}),/Open problem reports/);
 assert.match(reportsHTML([{id:'1',message:'<img>',created_name:'Example',created_at:'2026-12-05T10:00:00Z',page:'',device:''}],1,{esc,btn}),/&lt;img&gt;/);
 assert.equal(deviceText({userAgent:'Mozilla (iPhone) Safari/1'},{width:390,height:844}),'iPhone, Safari, 390 x 844');
});
test('the backup reports success only after the copies are uploaded and checked',()=>{
 const source=readFileSync(new URL('../scripts/drive-database-backup.mjs',import.meta.url),'utf8');
 assert.ok(source.indexOf('record_backup()')>source.indexOf('  rotate(config,process.env.DRIVE_FOLDER_ID);'));
});
