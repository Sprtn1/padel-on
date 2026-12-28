import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as refreshPolicy from '../lib/refresh-policy.js';
import {STAFF_SYNC_IDLE_MS,isStaffSyncActive,staffRefreshFeedIndexes} from '../lib/refresh-policy.js';

test('Visible online tabs stay live without focus or recent input',()=>{
 const active={visible:true,focused:true,online:true,lastActivityAt:1000,now:1001};
 assert.equal(isStaffSyncActive(active),true);
 for(const key of ['visible','online'])assert.equal(isStaffSyncActive({...active,[key]:false}),false,key);
 assert.equal(isStaffSyncActive({...active,focused:false,now:1000+STAFF_SYNC_IDLE_MS*10}),true);
});

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
function mockAllPageClock(){
 const from=source.indexOf('// Refresh on database changes or when staff return to the app');
 const to=source.indexOf('setInterval(()=>{',from);
 assert.ok(from>=0&&to>from,'Find live all-page refresh implementation');
 const snippet=source.slice(from,to);
 const seen=[],warnings=[],clock={value:0};
 const state={staff:{id:'test-staff',role:'admin'},tab:'team',modal:null,loading:false,historyWeek:'2026-10-06'};
 const document={hidden:false};
 let canPaint=true,token=true,editing=false,slowLoad=null;
 const record=(name)=>async(...args)=>{seen.push([name,...args]);if(name==='shared'&&slowLoad)await slowLoad;};
 const args={
  api:{configured:true,getSession:()=>token?{access_token:'staff-session'}:null},
  state,document,Date:{now:()=>clock.value},
  staffSyncIsActive:()=>!document.hidden,
  refreshPolicy,
  initialSharedDataReady:true,completeDashboardAccess:()=>true,
  dashboardAgendaStore:{load:record('agenda')},
  idleExpired:()=>false,
  canAutoRender:()=>canPaint&&!editing,
  loadData:record('shared'),
  cafeteriaFinances:{schedulerLoad:record('timetable'),load:record('cafeteria'),refreshMatchpointStatus:record('matchpoint-status'),getDate:()=> '2026-10-25'},
  shiftHandover:{load:record('shift-cash')},
  cafeteriaPayments:{load:record('payables')},
  cafeteriaTodo:{load:record('todo')},
  consignmentInventory:{load:record('consignment')},
  tournamentManagement:{load:record('tournament')},
  loadPrivateClients:record('private'),
  loadDebtData:record('debts'),
  loadDebtReminders:record('debt-reminders'),
  loadClubSettings:record('club-settings'),
  clubInsights:{loadOverview:record('financial-overview')},
  loadReport:record('reports'),
  fetchPeriod:async(...a)=>{seen.push(['historical-week',...a]);return {matches:[]}},
  weekStart:()=> '2026-10-19',
  today:()=> '2026-10-25',
  addDays:(d,n)=>d+':'+n,
  render:()=>seen.push(['render']),
  console:{warn:(...a)=>warnings.push(a)},
  orderCounter:{orderRefreshSharedCatalog:owner=>seen.push(['order-counter',owner])},
  reemItems:{reemRefreshSharedCatalog:owner=>seen.push(['reem-items',owner])}
 };
 const names=Object.keys(args);
 const build=new Function(...names,`
  let idleLogoutStarted=false,working=false,historySeq=0,autoRefreshRunning=false;
  ${snippet}
  return {run:refreshStaffData,busy:()=>allDataRefreshBusy};
 `);
 const controller=build(...names.map(name=>args[name]));
 return {clock,state,document,seen,warnings,controller,
  setToken:value=>{token=value},
  setEditing:value=>{editing=value},
  setPaint:value=>{canPaint=value},
  setSlowLoad:value=>{slowLoad=value}
 };
}

test('A catch-up fetches only current page feeds and shared data',async()=>{
 const m=mockAllPageClock();
 assert.equal(await m.controller.run(),true);
 const names=m.seen.map(x=>x[0]);
 assert.ok(names.includes('shared'));
 assert.ok(names.includes('historical-week'));
 for(const unrelated of ['cafeteria','tournament','private','debts','reports','payables','todo','consignment','order-counter','reem-items'])assert.ok(!names.includes(unrelated),unrelated);
 assert.equal(m.controller.busy(),false);
});
test('Known table changes skip unrelated feeds, and unknown events safely catch up',async()=>{
 const m=mockAllPageClock();m.state.tab='court-timetable';
 assert.equal(await m.controller.run(['consignment_items']),true);
 assert.equal(m.seen.length,0);
 assert.equal(await m.controller.run(['padel_court_reservations']),true);
 assert.ok(m.seen.some(([n])=>n==='timetable'));
 assert.ok(!m.seen.some(([n])=>['cafeteria','private','reports','tournament'].includes(n)));
 assert.ok(staffRefreshFeedIndexes('debts',['unrecognized']).includes(6));
});
test('Visible passive timetable stays connected without input, hidden or offline stops',()=>{
 const status={visible:true,focused:false,online:true,lastActivityAt:0,now:999999,passiveDisplay:true};
 assert.equal(isStaffSyncActive(status),true);
 assert.equal(isStaffSyncActive({...status,visible:false}),false);
 assert.equal(isStaffSyncActive({...status,online:false}),false);
});
test('All-page sync preserves focused forms, skips hidden tabs, and respects authentication',async()=>{
 const m=mockAllPageClock();
 m.setEditing(true);
 m.clock.value=30_000;
 assert.equal(await m.controller.run(),true);
 assert.equal(m.seen.filter(x=>x[0]==='render').length,0,
  'Data should be updated, but do not replace an unsaved form');
 m.document.hidden=true;
 m.clock.value=60_000;
 assert.equal(await m.controller.run(),false);
 assert.equal(m.seen.filter(x=>x[0]==='shared').length,1);
 m.document.hidden=false;
 m.setEditing(false);
 assert.equal(await m.controller.run(),true,'Refresh promptly upon tab becoming visible');
 assert.ok(m.seen.some(([name])=>name==='render'));
 m.setToken(false);
 m.clock.value=90_000;
 assert.equal(await m.controller.run(),false);
 assert.equal(m.seen.filter(x=>x[0]==='shared').length,2);
});

test('Repeated sync requests do not start overlapping network refreshes',async()=>{
 const m=mockAllPageClock();
 let release;
 m.setSlowLoad(new Promise(resolve=>{release=resolve}));
 m.clock.value=30_000;
 const first=m.controller.run();
 assert.equal(m.controller.busy(),true);
 m.clock.value=60_000;
 assert.equal(await m.controller.run(),false,'Skip overlaps while one sync is running');
 release();
 assert.equal(await first,true);
 assert.equal(m.controller.busy(),false);
 assert.equal(m.seen.filter(x=>x[0]==='shared').length,1);
});

test('Parallel refresh starts other page reads even when shared data is slow',async()=>{
 const m=mockAllPageClock();
 let release;
 m.setSlowLoad(new Promise(resolve=>{release=resolve}));
 m.clock.value=30_000;
 m.state.tab='dashboard';
 const work=m.controller.run();
 await new Promise(resolve=>setImmediate(resolve));
 assert.ok(m.seen.some(([name])=>name==='agenda'),
  'Independent pages must not wait for the shared tables to finish');
 assert.ok(!m.seen.some(([name])=>['tournament','cafeteria','shift-cash'].includes(name)));
 release();
 assert.equal(await work,true);
 assert.ok(m.seen.some(([name])=>name==='render'));
});

test('Even a database invalidation cannot start hidden-tab reads or overwrite an active edit',async()=>{
 const m=mockAllPageClock();m.clock.value=1000;m.document.hidden=true;
 assert.equal(await m.controller.run(),false);
 assert.equal(m.seen.filter(x=>x[0]==='shared').length,0);
 assert.equal(m.seen.filter(x=>x[0]==='render').length,0);
 m.document.hidden=false;m.setEditing(true);
 assert.equal(await m.controller.run(),true);
 assert.equal(m.seen.filter(x=>x[0]==='render').length,0);
});
test('Realtime repaint prioritizes the visible feed instead of waiting for unrelated slow data',async()=>{
 const m=mockAllPageClock();m.state.tab='debts';m.clock.value=1000;
 let release;m.setSlowLoad(new Promise(resolve=>{release=resolve}));
 const work=m.controller.run();
 await new Promise(resolve=>setImmediate(resolve));
 assert.ok(m.seen.some(([name])=>name==='render'),'Visible debts should repaint while shared data is still loading');
 release();assert.equal(await work,true);
});

test('Visible idle tabs do not reconnect or bulk refresh; unchanged version checks stay lightweight',async()=>{
 const from=source.indexOf('// These are tab-local signals.');
 const snippet=source.slice(from);
 const tickers=[],listeners=new Map(),calls=[];
 let now=1,invalidate,connected,bulk=false;
 const listen=(name,fn)=>listeners.set(name,fn);
 const win={addEventListener:listen};
 const doc={hidden:false,addEventListener:listen};
 const args={
  Date:{now:()=>now},window:win,document:doc,navigator:{onLine:true},
  setInterval:fn=>tickers.push(fn),refreshPolicy:{...refreshPolicy,affectsMatchmakingHistory:()=>false,needsMatchmakingHistory:()=>false},
  markMatchHistoryDirty(){} ,updateSyncIndicator(){} ,
  revisionModule:{createRevisionTracker:()=>{let initial=true;return {reset(){initial=true},reconcile(){const changed=initial;initial=false;return {changed,tables:null}},event:table=>({changed:true,tables:[table]})}}},
  staffRealtimeModule:{createStaffRealtime:options=>{
   invalidate=options.onInvalidate;connected=options.onConnected;
   return {tick(){},resume(){calls.push('connect');connected()},stop(){calls.push('disconnect');}};
  }},
  api:{getSession:()=>({access_token:'staff',user:{id:'u'}}),request:async(method,path)=>{if(path==='rpc/staff_login_status')return 'active';calls.push('version');return []},invalidateReadCache(){},setReadCacheActive(){}},
  state:{staff:{id:'u'},modal:null,loading:false,tab:'team'},
  canAutoRender:()=>false,idleExpired:()=>false,checkStaffInactivity(){},syncSolarTheme(){},
  cafeteriaFinances:{bulkApproving:()=>bulk},
  refreshStaffData:async()=>{calls.push('read');return true;}
 };
 new Function(...Object.keys(args),`
  let idleLogoutStarted=false,refreshPaintPending=false,allDataRefreshBusy=false,working=false;
  ${snippet}
 `)(...Object.values(args));
 const tick=async time=>{now=time;tickers.forEach(run=>run());await new Promise(resolve=>setImmediate(resolve));};
 const count=type=>calls.filter(v=>v===type).length;
 await tick(1);await tick(501);
 assert.equal(count('read'),1);assert.equal(count('version'),1);
 await tick(120001);await tick(240001);
 assert.equal(count('read'),1);assert.equal(count('connect'),1);
 await tick(300501);await tick(301001);
 assert.equal(count('version'),2);assert.equal(count('read'),1);
 invalidate('team_members',1);await tick(301501);assert.equal(count('read'),2);
 doc.hidden=true;listeners.get('visibilitychange')();
 await tick(311501);assert.equal(count('disconnect'),0);assert.equal(count('version'),2);
 doc.hidden=false;listeners.get('visibilitychange')();await tick(312001);
 assert.equal(count('connect'),1);assert.equal(count('read'),2);assert.equal(count('version'),2);
 doc.hidden=true;listeners.get('visibilitychange')();
 await tick(700001);assert.equal(count('version'),2);assert.equal(count('disconnect'),1);
 doc.hidden=false;listeners.get('visibilitychange')();await tick(700501);await tick(701001);
 assert.equal(count('version'),3);assert.equal(count('read'),2);
 // Approve all: one signal per day, one refresh after the last day.
 bulk=true;for(let i=0;i<5;i++){invalidate('cafeteria_day_closings',10+i);await tick(703001+i*2000);}
 assert.equal(count('read'),2);
 bulk=false;await tick(713501);await tick(714001);assert.equal(count('read'),3);
});


test('Routine MatchPoint sync status only reads its status on the active court page',async()=>{
 const m=mockAllPageClock();m.state.tab='dashboard';
 assert.equal(await m.controller.run(['matchpoint_sync_status','audit_logs']),true);
 assert.deepEqual(m.seen,[]);m.state.tab='cafeteria-finances';
 assert.equal(await m.controller.run(['matchpoint_sync_status']),true);
 assert.deepEqual(m.seen.map(x=>x[0]),['matchpoint-status','render']);
});
