import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {occupancyDays,occupancyInterval,buildCourtOccupancy,occupancyView,readCourtOccupancy,createCourtOccupancy} from '../lib/court-occupancy.js';
const day='2026-12-18',next='2026-12-19';
const r=(start,end,extra={})=>({business_date:day,sport:'padel',court_number:'C1',booking_start_time:start,booking_end_time:end,status:'confirmed',booking_type:'reservation',...extra});
const legacy=(start,end,extra={})=>({entry_date:day,category:'padel_courts',court_number:'C1',booking_start_time:start,booking_end_time:end,voided_at:null,...extra});
test('range is inclusive, calendar-valid and bounded to 31 historical/current days',()=>{
 assert.deepEqual(occupancyDays(day,next,next),[day,next]);
 for(const [from,to] of [['2026-11-01',next],['2026-11-31',day],[next,day],[day,'2026-12-20'],['bad',day]])assert.throws(()=>occupancyDays(from,to,next));
 assert.equal(occupancyDays('2026-11-19',next,next).length,31);
});
test('midnight bookings stay on their business date; clip opening/closing and exclude malformed records',()=>{
 assert.deepEqual(occupancyInterval(r('23:30:00','00:30:00')),[1410,1470]);
 assert.deepEqual(occupancyInterval(r('00:00','00:45')),[1440,1485]);
 assert.deepEqual(occupancyInterval(r('08:30','10:15')),[540,615]);
 assert.deepEqual(occupancyInterval(r('00:30','01:30')),[1470,1500]);
 for(const row of [r('01:00','02:00'),r('05:00','06:00'),r('09:00','09:00'),r('29:00','12:00'),r('',null)])assert.equal(occupancyInterval(row),null);
});
test('union counts overlapping reservations and ledger time once; blocked-only time is disjoint',()=>{
 const result=buildCourtOccupancy([
 r('09:00','10:30'),r('10:00','11:00'),r('10:30','12:00',{booking_type:'block'}),
 r('12:00','13:00',{status:'cancelled'}),r('09:00','10:00',{court_number:'C2'}),
 r('09:00','10:00',{sport:'pickleball',court_number:null}),r('21:00','22:00',{sport:'basketball',court_number:'B1'}),
 r('09:00','10:00',{court_number:'unknown'}),r('23:30','00:30',{business_date:next})
 ],[legacy('09:00','10:00'),legacy('11:30','12:30'),legacy('12:30','13:00',{voided_at:'x'}),legacy('',null)], [day,next]);
 const p=occupancyView(result,'padel');
 assert.deepEqual(p.total,{booked:300,blocked:30,capacity:5760});
 assert.equal(p.excluded,2);
 assert.deepEqual(p.daily.map(d=>d.booked),[240,60]);
 assert.equal(p.hourly.find(x=>x.label==='00:00 +1').booked,30);
 const all=occupancyView(result);
 assert.deepEqual(all.total,{booked:420,blocked:30,capacity:9600});
 assert.equal(all.courts.length,5);
 assert.equal(all.hourly.reduce((n,x)=>n+x.booked,0),all.total.booked);
 assert.equal(all.daily.reduce((n,x)=>n+x.capacity,0),all.total.capacity);
});
test('empty days keep full capacity; zero occupancy does not imply attendance or verified availability',()=>{
 const result=occupancyView(buildCourtOccupancy([],[],[day]));
 assert.deepEqual(result.total,{booked:0,blocked:0,capacity:4800});
 assert.equal(result.daily.length,1);
});
test('read projects only schedule fields from date-filtered sources and rejects partial reads',async()=>{
 const calls=[],api={listAll:async(...args)=>{calls.push(args);return [];}};
 await readCourtOccupancy(api,day,next,next);
 assert.equal(calls.length,2);
 for(const [table,filter,opts] of calls){
  assert.match(filter,/gte\.2026-12-18.*lte\.2026-12-19/);
  assert.match(filter,/order=.*id.asc/);
  assert.equal(opts.cache,false);
  assert.doesNotMatch(opts.select,/customer|phone|amount|note|coach|private_client/);
 }
 assert.match(calls[1][1],/category=in/);
 assert.match(calls[0][1],/status=neq.cancelled/);
 await assert.rejects(readCourtOccupancy({listAll:async t=>t==='cafeteria_finance_entries'?Promise.reject(Error('failed')):[]},day,next,next));
});
test('explicit loading only, local sport changes, date change clears stale results, reset discards in-flight rows',async()=>{
 let calls=0,allowed=true,owner='a',release;
 const api={listAll:()=>{calls++;return new Promise(resolve=>{if(calls%2===1)release=resolve;else resolve([])})}};
 const controller=createCourtOccupancy({api,today:()=>next,canRead:()=>allowed,owner:()=>owner,render:()=>{}});
 controller.open();assert.equal(calls,0);
 controller.change('sport','padel');assert.equal(calls,0);
 const work=controller.load();assert.equal(calls,2);
 await controller.load();assert.equal(calls,2);
 release([]);await work;assert.ok(controller.snapshot().result);
 controller.change('sport','basketball');assert.equal(calls,2);
 controller.change('from',day);assert.equal(controller.snapshot().result,null);
 const second=controller.load();controller.reset();release([]);await second;assert.equal(controller.snapshot(),null);
 controller.open();allowed=false;await controller.load();assert.equal(calls,4);
 owner='b';assert.equal(controller.snapshot(),null);
});
test('app access requires all underlying view permissions; no background occupancy load',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/function courtOccupancyAccess\(\)\{return \['reports','court-timetable','cafeteria-finances'\]/);
 assert.match(app,/if\(act==='occupancy-load'\)\{await courtOccupancy.load\(\)/);
 assert.match(app,/if\(tab!==state.tab&&state.tab==='reports'\)courtOccupancy.reset\(\)/);
 assert.match(app,/remindersPage.reset\(\);courtOccupancy.reset\(\)/);
});
