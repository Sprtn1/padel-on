import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {weekdayCounts,courtsFor,buildHeatmap,createCourtHeatmap,courtHeatmapPageHTML,slotLabel,HEATMAP_HOURS,cellName} from '../lib/court-heatmap.js';
import {canAccessTab,PAGE_HASHES} from '../lib/hash-routing.js';
import {NAV_SECTIONS,MOBILE_NAV_LABELS} from '../lib/navigation.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const zeros=()=>Array(16).fill(0);
const at=(list,h,v)=>{const a=[...list];a[h]=v;return a;};
const row=(month_start,court,weekday,booked=zeros(),blocked=zeros())=>({month_start,sport:{C1:'padel',C2:'padel',C3:'padel',P1:'pickleball',B1:'basketball'}[court],court,weekday,booked_minutes:booked,blocked_minutes:blocked});

test('hours run 09:00 to 00:00, the last slot ends at 01:00',()=>{
 assert.equal(HEATMAP_HOURS.length,16);
 assert.equal(HEATMAP_HOURS[0],'09:00');assert.equal(HEATMAP_HOURS[15],'00:00');
 assert.equal(slotLabel(0),'09:00–10:00');assert.equal(slotLabel(14),'23:00–00:00');assert.equal(slotLabel(15),'00:00–01:00');
});

test('weekday counts are Monday first and inclusive',()=>{
 // December 2026 starts on a Tuesday and has 31 days.
 assert.deepEqual(weekdayCounts('2026-12-01','2026-12-31'),[4,5,5,5,4,4,4]);
 assert.deepEqual(weekdayCounts('2026-12-07','2026-12-07'),[1,0,0,0,0,0,0]);
 assert.deepEqual(weekdayCounts('2026-12-08','2026-12-07'),[0,0,0,0,0,0,0]);
 assert.equal(weekdayCounts('2026-01-01','2026-12-31').reduce((a,b)=>a+b),365);
});

test('court filters map to the club courts',()=>{
 assert.deepEqual(courtsFor('padel').map(c=>c.court),['C1','C2','C3']);
 assert.equal(courtsFor('all').length,5);
 assert.deepEqual(courtsFor('B1'),[{sport:'basketball',court:'B1'}]);
 assert.throws(()=>courtsFor('C9'));
});

test('rates use capacity up to today, per court, and filter by court and period',()=>{
 const rows=[
  row('2026-12-01','C1',1,at(zeros(),9,120)),       // two Mondays fully booked at 18:00 on C1
  row('2026-12-01','C2',1,at(zeros(),9,60),at(zeros(),10,30)),
  row('2026-12-01','B1',1,at(zeros(),9,60)),        // other sport: excluded from Padel view
  row('2026-11-01','C1',1,at(zeros(),9,240))        // other month: excluded from December
 ];
 // 1–14 Dec 2026 includes two Mondays (7th and 14th).
 const r=buildHeatmap(rows,{start:'2026-12-01',end:'2026-12-31',today:'2026-12-14',filter:'padel'});
 assert.equal(r.end,'2026-12-14');assert.equal(r.days,14);
 const mon18=r.cells[0][9];
 assert.equal(mon18.capacity,2*60*3);assert.equal(mon18.booked,180);assert.equal(mon18.rate,0.5);
 assert.equal(r.cells[0][10].blocked,30);
 assert.equal(r.busiest[0],mon18);assert.equal(cellName(mon18),'Monday 18:00–19:00');
 assert.equal(r.total.capacity,14*16*60*3);
 const c1=buildHeatmap(rows,{start:'2026-12-01',end:'2026-12-31',today:'2026-12-14',filter:'C1'});
 assert.equal(c1.cells[0][9].rate,1);
 const all=buildHeatmap(rows,{start:'2026-12-01',end:'2026-12-31',today:'2026-12-14',filter:'all'});
 assert.equal(all.cells[0][9].booked,240);
 const quarter=buildHeatmap(rows,{start:'2026-10-01',end:'2026-12-31',today:'2026-12-14',filter:'C1'});
 assert.equal(quarter.cells[0][9].booked,360,'a quarter sums its months');
});

test('quietest slots favour empty open hours; future periods are flagged; bad data is rejected',()=>{
 const r=buildHeatmap([],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20',filter:'padel'});
 assert.equal(r.busiest.length,0);assert.equal(r.quietest.length,5);assert.equal(r.quietest[0].rate,0);
 assert.equal(buildHeatmap([],{start:'2027-01-01',end:'2027-01-31',today:'2026-12-20'}).started,false);
 assert.throws(()=>buildHeatmap([row('2026-12-01','C1',1,[1,2])],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20'}));
 assert.throws(()=>buildHeatmap([row('2026-12-01','C1',8)],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20'}));
 const over=buildHeatmap([row('2026-12-01','C1',1,at(zeros(),0,9999))],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20',filter:'C1'});
 assert.equal(over.cells[0][0].rate,1,'never above 100%');
});

test('controller: one request per year; period and court switches reuse it; wrong owners see nothing',async()=>{
 const calls=[];let user='u1';
 const api={rpc:async(name,args)=>{calls.push([name,args]);return [row('2026-12-01','C1',1,at(zeros(),9,60)),row('2026-04-01','P1',3,at(zeros(),0,60))];}};
 const c=createCourtHeatmap({api,today:()=>'2026-12-20',canRead:()=>true,owner:()=>user,render:()=>{}});
 c.open();await c.load();
 assert.deepEqual(calls,[['report_court_heatmap',{p_start:'2026-01-01',p_end:'2026-12-20'}]]);
 assert.equal(c.snapshot().filter,'padel');
 assert.equal(c.snapshot().result.busiest[0].hour,9);
 c.change('court','P1');c.change('kind','quarter');c.change('index','2');
 assert.equal(c.snapshot().result.busiest[0].day,2);
 assert.equal(c.change('court','nope'),false);
 c.change('kind','year');await c.load();
 assert.equal(calls.length,1,'no extra requests inside the same year');
 await c.load(true);assert.equal(calls.length,2,'refresh is explicit');
 user='u2';assert.equal(c.snapshot(),null);
});

test('missing database function shows a clear message',async()=>{
 const c=createCourtHeatmap({api:{rpc:async()=>{throw Error('Could not find the function public.report_court_heatmap');}},today:()=>'2026-12-20',canRead:()=>true,owner:()=>'u',render:()=>{}});
 c.open();await c.load();
 assert.match(c.snapshot().error,/not installed/);
});

test('page markup: weekday columns, hour rows, escaped tooltips, peak and off-peak lists',async()=>{
 const c=createCourtHeatmap({api:{rpc:async()=>[row('2026-12-01','C1',6,at(zeros(),10,180))]},today:()=>'2026-12-20',canRead:()=>true,owner:()=>'u',render:()=>{}});
 c.open();await c.load();
 const html=courtHeatmapPageHTML(c.snapshot(),{heading:(a,b,d)=>'<h1>'+b+'</h1><p>'+d+'</p>',today:()=>'2026-12-20',summaryCard:(l,v,s)=>'<b>'+l+':'+v+':'+s+'</b>'});
 assert.match(html,/<th scope="col" title="Monday">Mon<\/th>[\s\S]*Sun<\/th>/);
 assert.equal((html.match(/<tr><th scope="row">/g)||[]).length,17,'16 hours plus the day totals row');
 assert.match(html,/Saturday 19:00–20:00: 33% booked/);
 assert.match(html,/Busiest slots[\s\S]*peak pricing[\s\S]*Quietest slots[\s\S]*off-peak/);
 assert.match(html,/id="heatmap-court"/);
 assert.doesNotMatch(html,/export/i);
});

test('route, navigation and server-side permission are wired',()=>{
 assert.equal(PAGE_HASHES['court-heatmap'],'court-heatmap');
 assert.equal(canAccessTab('court-heatmap','staff'),true);
 assert.ok(NAV_SECTIONS.find(s=>s.id==='system').tabs.includes('court-heatmap'));
 assert.equal(MOBILE_NAV_LABELS['court-heatmap'],'Heatmap');
 const app=read('app.js');
 assert.match(app,/tab!=='court-heatmap'\|\|courtOccupancyAccess\(\)/);
 assert.match(app,/canRead:\(\)=>state\.tab==='court-heatmap'&&courtOccupancyAccess\(\)/);
 assert.match(app,/courtHeatmap\.reset\(\)/);
 const sql=read('supabase/migrations/20261220230000_report_court_heatmap.sql');
 assert.match(sql,/language plpgsql stable security definer set search_path=''/);
 for(const p of ['reports_view','court-timetable_view','cafeteria-finances_view'])assert.ok(sql.includes("staff_has_permission('"+p+"')"),p);
 assert.match(sql,/r\.status<>'cancelled'/);
 assert.match(sql,/e\.voided_at is null/);
 assert.match(sql,/revoke all on function public\.report_court_heatmap\(date,date\) from public,anon,authenticated/);
 assert.match(sql,/p_end-p_start>366/);
 assert.doesNotMatch(sql,/\b(insert|update|delete)\s/i,'read-only');
});

test('reservation counts: summed per cell, day and hour; missing counts are flagged, not shown as zero',()=>{
 const withCounts=(r,counts)=>({...r,reservation_counts:counts});
 const rows=[
  withCounts(row('2026-12-01','C1',1,at(zeros(),9,120)),at(zeros(),9,2)),
  withCounts(row('2026-12-01','C2',1,at(zeros(),9,60)),at(zeros(),9,1)),
  withCounts(row('2026-12-01','C3',5,at(zeros(),12,90)),at(zeros(),12,1)),
  withCounts(row('2026-12-01','B1',1,at(zeros(),9,60)),at(zeros(),9,7))
 ];
 const r=buildHeatmap(rows,{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20',filter:'padel'});
 assert.equal(r.hasCounts,true);
 assert.equal(r.cells[0][9].reservations,3);
 assert.equal(r.byHour[9].reservations,3);assert.equal(r.byDay[4].reservations,1);
 assert.equal(r.total.reservations,4);assert.equal(r.maxReservations,3);
 assert.equal(buildHeatmap(rows,{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20',filter:'B1'}).total.reservations,7);
 const old=buildHeatmap([row('2026-12-01','C1',1,at(zeros(),9,60))],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20',filter:'padel'});
 assert.equal(old.hasCounts,false);
 assert.throws(()=>buildHeatmap([withCounts(row('2026-12-01','C1',1),[1])],{start:'2026-12-01',end:'2026-12-31',today:'2026-12-20'}));
});

test('page markup: reservations table beside the hours heatmap, with totals and per-slot counts',async()=>{
 const helpers={heading:(a,b,d)=>'<h1>'+b+'</h1><p>'+d+'</p>',today:()=>'2026-12-20',summaryCard:(l,v,s)=>'<b>'+l+':'+v+':'+s+'</b>'};
 const make=async rows=>{const c=createCourtHeatmap({api:{rpc:async()=>rows},today:()=>'2026-12-20',canRead:()=>true,owner:()=>'u',render:()=>{}});c.open();await c.load();return courtHeatmapPageHTML(c.snapshot(),helpers);};
 const html=await make([{...row('2026-12-01','C1',6,at(zeros(),10,180)),reservation_counts:at(zeros(),10,2)}]);
 assert.match(html,/<section class="heatmap-pair">[\s\S]*Booked occupancy[\s\S]*Reservations · December 2026/);
 assert.match(html,/Saturday 19:00–20:00: 2 reservations starting/);
 assert.match(html,/Booked court hours:3 h:of [\d,.]+ h · 2 reservations/);
 assert.match(html,/<small>2 res\.<\/small>/);
 const old=await make([row('2026-12-01','C1',6,at(zeros(),10,180))]);
 assert.match(old,/Reservation counts need the latest database update/);
 assert.doesNotMatch(old,/res\.<\/small>/);
});

test('reservation counts migration keeps the read-only rules and permissions',()=>{
 const sql=read('supabase/migrations/20261221130000_report_court_heatmap_reservation_counts.sql');
 assert.match(sql,/drop function if exists public\.report_court_heatmap\(date,date\)/);
 assert.match(sql,/reservation_counts integer\[\]/);
 assert.match(sql,/select distinct p\.d,p\.sp,p\.ct,p\.a,p\.b from placed p where not p\.blk/);
 assert.match(sql,/language plpgsql stable security definer set search_path=''/);
 for(const p of ['reports_view','court-timetable_view','cafeteria-finances_view'])assert.ok(sql.includes("staff_has_permission('"+p+"')"),p);
 assert.match(sql,/revoke all on function public\.report_court_heatmap\(date,date\) from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.report_court_heatmap\(date,date\) to authenticated/);
 assert.doesNotMatch(sql,/\b(insert|update|delete)\s/i,'read-only');
});
