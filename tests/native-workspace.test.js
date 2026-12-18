import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedCourtOccupancy} from '../lib/dashboard-layout.js';
import {isDrawerDismissGesture,createDirectoryScrollMemory} from '../lib/native-workspace.js';
import {readFileSync} from 'node:fs';
const day='2026-12-07';
const row=(start,end,extra={})=>({business_date:day,sport:'padel',court_number:'C1',booking_start_time:start,booking_end_time:end,status:'confirmed',...extra});
const snapshot=rows=>({date:day,status:'ready',rows});
test('no occupancy is asserted for unavailable or stale schedules',()=>{
 assert.equal(plannedCourtOccupancy({date:day,status:'loading'},day),null);
 assert.equal(plannedCourtOccupancy({date:'2026-12-06',status:'ready',rows:[]},day),null);
});
test('all five courts are represented, even when no bookings exist',()=>{
 const result=plannedCourtOccupancy(snapshot([]),day);
 assert.equal(result.courts.length,5);assert.equal(result.percent,0);
 assert.deepEqual(result.courts.map(c=>c.court),['C1','C2','C3','P1','B1']);
});
test('overlapping reservations are counted once; cancelled reservations excluded',()=>{
 const result=plannedCourtOccupancy(snapshot([row('09:00','11:00'),row('10:00','12:00'),row('12:00','14:00',{status:'cancelled'})]),day);
 assert.equal(result.occupiedMinutes,180);assert.equal(result.courts[0].percent,19);assert.equal(result.percent,4);
});
test('midnight and 01:00 boundary work without double counting',()=>{
 const result=plannedCourtOccupancy(snapshot([row('23:30','00:30'),row('00:30','01:00',{booking_type:'block'}),row('00:30','02:00',{sport:'pickleball',court_number:'P1'})]),day);
 assert.equal(result.courts[0].minutes,90);assert.equal(result.courts[3].minutes,30);
});
test('tentative and blocked slots occupy planned time; other dates ignored',()=>{
 const result=plannedCourtOccupancy(snapshot([row('10:00','11:00',{status:'tentative'}),row('11:00','12:00',{booking_type:'block'}),row('12:00','13:00',{business_date:'2026-12-06'})]),day);
 assert.equal(result.occupiedMinutes,120);
});
test('drawer dismissal requires a downward intentional gesture from same pointer',()=>{
 const p={id:1,x:0,y:0,time:0};
 assert.equal(isDrawerDismissGesture(p,{id:1,x:12,y:80,time:220}),true);
 for(const q of [{id:2,x:0,y:100,time:300},{id:1,x:90,y:80,time:300},{id:1,x:0,y:-100,time:300},{id:1,x:0,y:80,time:1200},{id:1,x:0,y:30,time:300}])assert.equal(isDrawerDismissGesture(p,q),false);
});
test('directory scroll is restored once, isolated by page and cleared on logout',()=>{
 const memory=createDirectoryScrollMemory();memory.save('debts',830);memory.save('private-clients',1450);
 assert.equal(memory.take('debts'),830);assert.equal(memory.take('debts'),undefined);assert.equal(memory.take('private-clients'),1450);
 memory.save('debts',500);memory.clear();assert.equal(memory.take('debts'),undefined);
});
test('actual shared bottom dock preserves seven slots and no visible side navigation',()=>{
 const css=readFileSync(new URL('../styles/v3-native-workspace.css',import.meta.url),'utf8');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const bootstrap=readFileSync(new URL('../bootstrap.js',import.meta.url),'utf8');
 assert.match(css,/\.po-v3-bottom-shell>\.sidebar\{display:none!important\}/);
 assert.match(css,/grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
 assert.match(app,/app-layout po-v3-bottom-shell/);assert.match(bootstrap,/v3-native-workspace\.css/);
});

test('shared header uses the existing Padel On logo and correctly capitalized brand name',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../styles/v3-native-workspace.css',import.meta.url),'utf8');
 assert.match(app,/class="po-v3-brand-mark" aria-hidden="true"><img src="\.\/assets\/logo\.svg\?v=\$\{assetVersion\}" alt=""[^>]*\/><\/span><strong>Padel On<\/strong>/);
 assert.match(css,/\.po-v3-brand-mark img\{[^}]*object-fit:contain/);
 assert.ok(readFileSync(new URL('../assets/logo.svg',import.meta.url),'utf8').includes('<svg'));
});
