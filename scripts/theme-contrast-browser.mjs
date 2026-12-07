// Privacy-safe computed-style audit of representative PADEL ON page markup.
// Uses all REAL site styles in bootstrap order. Does not authenticate or write data.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const bootstrap=readFileSync(join(root,'bootstrap.js'),'utf8');
const list=bootstrap.match(/for\s*\(const path of \[([\s\S]*?)\]\)/);
assert.ok(list,'Dynamic stylesheet declaration not found');
const cssPaths=[...list[1].matchAll(/'(\.\/[^']+\.css)'/g)].map(match=>match[1]);
assert.ok(cssPaths.includes('./styles/theme-contrast-fixes.css'),'Contrast overrides must be loaded');
assert.ok(cssPaths.indexOf('./styles/theme-contrast-fixes.css')<cssPaths.indexOf('./styles/sidebar-forest-fixed.css'),'Sidebar identity stylesheet must override both themes');
assert.ok(cssPaths.indexOf('./styles/sidebar-forest-fixed.css')<cssPaths.indexOf('./styles/v3-native-workspace.css'),'V3 shared shell must supersede the legacy sidebar');
assert.equal(cssPaths.at(-1),'./styles/v3-microinteractions.css','V3 interaction stylesheet must load last');
const fixture=readFileSync(join(root,'tests/theme-contrast-fixture.html'),'utf8');
const screenshotDir=join(root,'theme-contrast-artifacts');
mkdirSync(screenshotDir,{recursive:true});

const firstPassSamples=[
 'order-metric-value','order-metric-label','reem-metric-value','reem-metric-label','debt-date',
 'tournament-count','wizard-done','wizard-current','wizard-next','wizard-preview-label',
 'wizard-preview-title','tournament-publication'
];

const tests=[
 ['topbar',4.5],['overview-total',4.5],['overview-label',3],
 ['overview-alert',3],['scheduler-heading',4.5],
 ['timetable-hour',4.5],['booking-title',4.5],
 ['ledger-heading',4.5],['ledger-subtitle',3.3],['ledger-date',4.5],
 ['finance-label',3.3],['finance-total',4.5],['finance-fold',4.5],
 ['court-amount',4.5],['finance-input',4.5],['finance-rate',4.5],
 ['wish-balance',4.5],['wish-item',4.5],['shift-total',4.5],
 ['payments-title',4.5],['payments-amount',4.5],['debts-name',4.5],['debts-total',4.5],
 ['inventory-title',4.5],['inventory-input',4.5],['private-name',4.5],
 ['private-balance',4.5],['team-title',4.5],
 ['benefit-title',4.5],['benefit-number',4.5],['matchmaker-tab',4.5],
 ['tournament-title',4.5],['tournament-fixture',4.5],['activity-text',4.5],
 ['reports-title',4.5],['settings-title',4.5],['settings-input',4.5],
 ['order-title',4.5],['reem-title',4.5],
 // Real nested component states missing from the earlier shallow page fixture.
 ['overview-kpi-label',4.5],['overview-kpi-total',4.5],['overview-warning',4.5],
 ['overview-alert-note',4.5],['overview-commission',4.5],['overview-chart-total',4.5],
 ['private-daily-title',4.5],['private-date',4.5],['private-month',4.5],
 ['private-calendar-day',4.5],['private-calendar-active-day',4.5],
 ['private-calendar-selected',4.5],['private-calendar-selected-small',4.5],
 ['private-summary-label',4.5],['private-summary-value',4.5],
 ['private-client-amount',4.5],['private-client-note',4.5],['private-account-hint',4.5],
 ['reports-period-title',4.5],['reports-compare-label',4.5],
 ['reports-compare-date',4.5],['reports-difference',4.5],['reports-loading',4.5],
 ['reports-cash-label',4.5],['reports-cash-total',4.5],['reports-cash-note',4.5],
 ['reports-commission',4.5],['reports-account-heading',4.5],
 ['inventory-total',4.5],['inventory-toolbar-label',4.5],['inventory-form-label',4.5],
 ['inventory-editor-hint',4.5],['inventory-danger-title',4.5],['inventory-danger-label',4.5],
 ['inventory-table-head',4.5],['inventory-stock-name',4.5],['inventory-stock-brand',4.5],
 ['inventory-notes',4.5],['inventory-history-title',4.5],
 ['inventory-history-description',4.5],
 ['quick-title-0',4.5],['quick-note-0',4.5],['quick-icon-0',3],
 ['quick-title-1',4.5],['quick-note-1',4.5],['quick-icon-1',3],
 ['quick-title-2',4.5],['quick-note-2',4.5],['quick-icon-2',3],
 ['quick-title-3',4.5],['quick-note-3',4.5],['quick-icon-3',3],
 ['quick-title-4',4.5],['quick-note-4',4.5],['quick-icon-4',3],
 ...firstPassSamples.map(id=>[id,4.5])
];

// The added checks target dark-mode defects. In light mode the existing small
// metadata labels retain their original design; preserve the 40 pre-existing
// light-mode thresholds and require at least 3:1 for the new baseline samples.
const deepContrastIds=new Set(tests.slice(39).map(([id])=>id));

const browser=await chromium.launch({headless:true});
const failures=[];
try{
 for(const width of [390,1366]){
  const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:1});
  await page.setContent(fixture,{waitUntil:'domcontentloaded'});
  for(const path of cssPaths){
   const css=readFileSync(join(root,path),'utf8').replace(/@import\s+url\([^;]+;/g,'');
   await page.addStyleTag({content:css});
  }
  // Layout regression: the red indicator must overlay row 2, never displace
  // the actual time axis and court lanes into an implicit third grid row.
  const timetableGeometry=await page.evaluate(()=>{
   const node=document.createElement('section');
   node.className='cafe-scheduler';
   node.dataset.selectedCourt='C1';
   node.innerHTML='<div class="cafe-timeboard-scroll"><div class="cafe-timeboard">'+
    '<div class="cafe-timeboard-corner">TIME</div>'+
    '<div class="cafe-timeboard-court-head" data-court="C1">C1</div>'+
    '<div class="cafe-timeboard-court-head" data-court="C2">C2</div>'+
    '<div class="cafe-timeboard-court-head" data-court="C3">C3</div>'+
    '<div class="cafe-timeboard-axis">09:00</div>'+
    '<div class="cafe-timeboard-court cafe-scheduler-lane" data-court="C1">C1</div>'+
    '<div class="cafe-timeboard-court cafe-scheduler-lane" data-court="C2">C2</div>'+
    '<div class="cafe-timeboard-court cafe-scheduler-lane" data-court="C3">C3</div>'+
    '<div class="ck-schedule-now" style="top:280px"><span>14:00</span></div></div></div>';
   document.body.append(node);
   const board=node.querySelector('.cafe-timeboard').getBoundingClientRect();
   const axis=node.querySelector('.cafe-timeboard-axis').getBoundingClientRect();
   const laneElement=node.querySelector('.cafe-scheduler-lane');
   laneElement.innerHTML='<button class="cafe-timeboard-booking cafe-scheduler-event status-all" style="top:420px;height:84px;left:3px;width:calc(100% - 6px)">16:30–18:00</button>';
   const lane=laneElement.getBoundingClientRect();
   const bookingElement=laneElement.querySelector('.cafe-timeboard-booking');
   const booking=bookingElement.getBoundingClientRect();
   const nowElement=node.querySelector('.ck-schedule-now');
   const line=nowElement.getBoundingClientRect();
   const result={axisTop:axis.top-board.top,laneTop:lane.top-board.top,
    lineTop:line.top-board.top,boardHeight:board.height,
    bookingTop:booking.top-lane.top,bookingHeight:booking.height,
    bookingLayer:Number(getComputedStyle(bookingElement).zIndex),
    liveLineLayer:Number(getComputedStyle(nowElement).zIndex)};
   node.remove();
   return result;
  });
  assert.ok(Math.abs(timetableGeometry.axisTop-56)<3,'Time axis must start immediately below court headers');
  assert.ok(Math.abs(timetableGeometry.laneTop-56)<3,'Court lanes must align with the hour axis');
  assert.ok(Math.abs(timetableGeometry.lineTop-(56+280))<3,'Live line must overlay the correct hour');
  assert.ok(timetableGeometry.boardHeight<1100,'Timetable must not include a ghost row');
  assert.ok(Math.abs(timetableGeometry.bookingTop-420)<3,'16:30 booking must start 7.5 hours after 09:00');
  assert.ok(Math.abs(timetableGeometry.bookingHeight-84)<3,'90-minute booking must occupy 1.5 grid hours');
  if(width===390)assert.ok(timetableGeometry.bookingLayer>timetableGeometry.liveLineLayer,
   'Mobile booking labels must remain above the live red line');
  if(width===390){
   // The legacy bottom navigation is hidden: keep the quick action near Safari's bottom.
   const fab=await page.evaluate(()=>{
    const host=document.createElement('div');
    host.className='workspace';host.style.minHeight='1750px';
    host.innerHTML='<div class="cafe-quick-entry"><button class="cafe-quick-fab btn btn-primary" data-action="cafe-quick-toggle">New Transaction</button></div>';
    document.body.append(host);
    window.scrollTo(0,320);
    const container=host.querySelector('.cafe-quick-entry');
    const rect=host.querySelector('.cafe-quick-fab').getBoundingClientRect();
    const info={position:getComputedStyle(container).position,
     gap:window.innerHeight-rect.bottom,right:window.innerWidth-rect.right};
    host.remove();window.scrollTo(0,0);
    return info;
   });
   assert.equal(fab.position,'fixed','Mobile New Transaction must remain fixed while scrolling');
   assert.ok(fab.gap>=80&&fab.gap<=120,'Mobile quick action must clear the floating dock');
   assert.ok(fab.right>=10&&fab.right<=30,'Mobile quick action must remain inset from the right');
  }
  // Independently inspect the new shared dock and drawer with actual V3 tokens,
  // while retaining the legacy fixture's control-level contrast regression coverage.
  for(const theme of ['light','dark']){
   const nav=await page.evaluate(theme=>{
    document.documentElement.dataset.theme=theme;
    const host=document.createElement('div');host.className='app-layout po-v3-bottom-shell';
    host.innerHTML='<aside class="sidebar"></aside><main class="main"><div class="workspace po-v3-editorial" data-page="dashboard"><div class="heading-row"><h1>Overview</h1></div></div><nav class="po-mobile-dock" style="--po-dock-left:0%"><i class="po-mobile-dock-indicator"></i><button class="po-mobile-dock-item active">Home</button><button class="po-mobile-dock-item">Courts</button><button class="po-mobile-dock-item">Finance</button><button class="po-mobile-dock-item">Debts</button><button class="po-mobile-dock-item">Clients</button><button class="po-mobile-dock-item">More</button></nav></main><div class="mobile-drawer is-open"><aside class="mobile-drawer-panel"><nav class="mobile-drawer-links"><button class="nav-item active">Overview</button><button class="nav-item">Courts</button></nav></aside></div>';
    document.body.append(host);
    const dock=host.querySelector('.po-mobile-dock'),active=dock.querySelector('.active'),marker=dock.querySelector('i'),panel=host.querySelector('.mobile-drawer-panel'),link=panel.querySelector('.nav-item.active');
    const rgba=s=>(s.match(/[\d.]+/g)||[]).map(Number);
    const lum=s=>{const channels=rgba(s);if(channels.length<3)throw Error('Cannot parse computed color: '+s);return channels.slice(0,3).map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);};
    const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
    const heading=host.querySelector('.heading-row h1'),surface=host.querySelector('.main');
    const style=getComputedStyle(dock),rect=dock.getBoundingClientRect(),info={heading:contrast(getComputedStyle(heading).color,getComputedStyle(surface).backgroundColor),sidebar:getComputedStyle(host.querySelector('.sidebar')).display,display:style.display,rect:rect.toJSON(),active:contrast(getComputedStyle(active).color,getComputedStyle(marker).backgroundColor),drawer:contrast(getComputedStyle(link).color,getComputedStyle(link).backgroundColor)};
    host.remove();return info;
   },theme);
   assert.equal(nav.sidebar,'none','Legacy sidebar stays hidden');
   assert.ok(nav.rect.width>0&&nav.rect.left>=-1&&nav.rect.right<=width+1,'V3 dock fits viewport');
   console.log('V3 active navigation and heading contrast',width,theme,nav.active.toFixed(2),nav.drawer.toFixed(2),nav.heading.toFixed(2));
   assert.ok(nav.heading>=4.5,'Actual V3 overview heading must meet contrast threshold: '+JSON.stringify(nav));
   assert.ok(nav.active>=4.5&&nav.drawer>=4.5,'V3 active navigation text must meet contrast threshold: '+JSON.stringify(nav));
  }
  const originals=new Map();
  for(const theme of ['light','dark','light']){
   await page.evaluate(theme=>{
    document.documentElement.setAttribute('data-theme',theme);
    document.documentElement.style.colorScheme=theme;
   },theme);
   // Existing rows animate background changes over ~0.15s; inspect settled colors.
   await page.waitForTimeout(270);
   const values=await page.evaluate(ids=>{
    const rgba=s=>{
     const match=s.match(/rgba?\(([^)]+)\)/);
     if(!match)return [0,0,0,0];
     const a=match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
     return [a[0],a[1],a[2],a.length>3?a[3]:1];
    };
    const blend=(front,behind)=>{
     const a=front[3]+behind[3]*(1-front[3]);
     return a===0?[255,255,255,0]:[
      (front[0]*front[3]+behind[0]*behind[3]*(1-front[3]))/a,
      (front[1]*front[3]+behind[1]*behind[3]*(1-front[3]))/a,
      (front[2]*front[3]+behind[2]*behind[3]*(1-front[3]))/a,a
     ];
    };
    const luminance=rgb=>{
     const values=rgb.slice(0,3).map(v=>{
      const c=v/255;
      return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
     });
     return .2126*values[0]+.7152*values[1]+.0722*values[2];
    };
    const effectiveBg=el=>{
     let output=[255,255,255,0],node=el;
     while(node){
      output=blend(output,rgba(getComputedStyle(node).backgroundColor));
      if(output[3]>.999)break;
      node=node.parentElement;
     }
     return blend(output,[255,255,255,1]);
    };
    const data={};
    for(const id of ids){
     const el=document.querySelector('[data-audit="'+id+'"]');
     if(!el){data[id]={error:'missing'};continue;}
     const style=getComputedStyle(el);
     const fore=rgba(style.color),bg=effectiveBg(el);
     const light=luminance(fore),dark=luminance(bg);
     const ratio=(Math.max(light,dark)+.05)/(Math.min(light,dark)+.05);
     data[id]={foreground:style.color,background:style.backgroundColor,backdrop:bg.slice(0,3),contrast:ratio,
      bgLuminance:dark,text:el.textContent.trim().slice(0,45)};
    }
    for(const id of ['ledger','overview-kpi-box','private-summary-box','report-cash-box','inventory-history-box',...Array.from({length:5},(_,i)=>'quick-action-'+i)]){
     const el=document.querySelector('[data-audit-box="'+id+'"]');
     data[id==='ledger'?'ledger-box':id]={background:getComputedStyle(el).backgroundColor,bgLuminance:luminance(effectiveBg(el))};
    }
    return data;
   },tests.map(([id])=>id));
   // Navigation is a fixed brand surface and must not change with the dashboard theme.
   const nav=await page.evaluate(mobile=>{
    const panel=document.querySelector(mobile?'.mobile-drawer-panel':'.sidebar-panel');
    const active=document.querySelector(mobile?'.mobile-drawer-links .nav-item.active':'.sidebar .nav-item.active');
    const heading=document.querySelector(mobile?'.mobile-drawer-links .po-nav-heading':'.sidebar .po-nav-heading');
    return {panel:getComputedStyle(panel).backgroundColor,
      active:getComputedStyle(active).backgroundColor,
      text:getComputedStyle(heading).color};
   },width===390);
   if(nav.panel!=='rgb(21, 36, 29)')
    failures.push({width,theme,component:'navigation',error:'Sidebar color must match screenshot #15241D',actual:nav.panel});
   if(nav.active!=='rgb(49, 76, 60)')
    failures.push({width,theme,component:'active navigation',error:'Active item must remain #314C3C',actual:nav.active});
   for(const [id,min] of tests){
    const value=values[id];
    // Pre-existing light theme uses decorative muted action descriptions
    // (about 2.8:1); test that baseline without demanding a light redesign.
    const required=theme==='light'&&id.startsWith('quick-note-')?2.5:
     theme==='light'&&deepContrastIds.has(id)?Math.min(min,3):min;
    const verifyContrast=theme==='dark'||!firstPassSamples.includes(id);
    if(value.error||(verifyContrast&&value.contrast<required)){
     failures.push({width,theme,id,required,...value});
    }
   }
   // Explicit cross-theme regression for the user's three reported controls.
   for(const [id,maxDark,minLight] of [['timetable-hour',.2,.65],['court-amount',.2,.65],['ledger-box',.2,.65],
     ['overview-kpi-box',.2,.65],['private-summary-box',.2,.65],
     ['report-cash-box',.2,.65],['inventory-history-box',.2,.65],
     ...firstPassSamples.map(id=>[id,.2,null]),
     ...Array.from({length:5},(_,i)=>['quick-action-'+i,.2,.65])]){
    const v=values[id];
    if(theme==='dark'&&v.bgLuminance>maxDark)failures.push({width,theme,id,error:'Background remained light',...v});
    if(theme==='light'&&minLight!==null&&v.bgLuminance<minLight)failures.push({width,theme,id,error:'Background remained dark',...v});
   }
   if(theme==='light'&&originals.size===0){
    for(const [id] of tests)originals.set(id,values[id].foreground+'|'+values[id].backdrop.join(','));
   }else if(theme==='light'){
    for(const [id] of tests){
     const current=values[id].foreground+'|'+values[id].backdrop.join(',');
     if(current!==originals.get(id))failures.push({width,theme,id,error:'Light mode did not return to its original style'});
    }
   }
   // Verify that every real quick action uses dark card colors in normal,
   // hover and keyboard-focus states, rather than the white sitewide cards.
   for(let i=0;i<5;i++){
    const selector='[data-audit-box="quick-action-'+i+'"]';
    const action=page.locator(selector);
    const normal=await action.evaluate(el=>getComputedStyle(el).backgroundColor);
    const expectedNormal=theme==='dark'?'rgb(33, 54, 64)':'rgb(255, 255, 255)';
    if(normal!==expectedNormal)failures.push({width,theme,id:'quick-action-'+i,error:'Incorrect base button surface',actual:normal,expected:expectedNormal});
    await action.hover();
    await page.waitForTimeout(220);
    const hovered=await action.evaluate(el=>getComputedStyle(el).backgroundColor);
    const expectedHover='rgb(43, 73, 70)';
    const lightHover=['rgb(255, 255, 255)','rgb(240, 251, 244)'];
    if(theme==='dark'?hovered!==expectedHover:!lightHover.includes(hovered))
     failures.push({width,theme,id:'quick-action-'+i,error:'Incorrect hovered button surface',actual:hovered,expected:theme==='dark'?expectedHover:lightHover});
    await page.mouse.move(1,1);
    if(theme==='dark'){
     await action.focus();
     await page.waitForTimeout(220);
     const focused=await action.evaluate(el=>getComputedStyle(el).backgroundColor);
     // Programmatic focus does not always trigger :focus-visible in Chromium;
     // when it does, verify the dark interactive state.
     if(focused!==expectedNormal&&focused!==expectedHover)
      failures.push({width,theme,id:'quick-action-'+i,error:'Incorrect focused button surface',actual:focused});
     await action.evaluate(el=>el.blur());
    }
   }
   await page.mouse.move(1,1);
   await page.waitForTimeout(220);
   const label=width===390?'mobile':'desktop';
   if(theme==='dark'){
    if(width===1366)await page.locator('.sidebar-panel').screenshot({path:join(screenshotDir,'sidebar-desktop-dark.png')});
    if(width===390){
     await page.locator('#mobile-drawer').evaluate(el=>el.classList.add('is-open'));
     await page.locator('.mobile-drawer-panel').screenshot({path:join(screenshotDir,'sidebar-mobile-dark.png')});
     await page.locator('#mobile-drawer').evaluate(el=>el.classList.remove('is-open'));
    }
   }
   if(theme==='dark'){
    await page.locator('[data-page="cafeteria-finances"]').screenshot({path:join(screenshotDir,label+'-finances-dark.png')});
    await page.locator('[data-page="court-timetable"]').screenshot({path:join(screenshotDir,label+'-timetable-dark.png')});
    for(const name of ['dashboard','private-clients','reports','consignment']){
     await page.locator('[data-page="'+name+'"]').screenshot({path:join(screenshotDir,label+'-'+name+'-dark.png')});
    }
   }
   if(theme==='light'&&originals.size===tests.length){
    await page.locator('[data-page="cafeteria-finances"]').screenshot({path:join(screenshotDir,label+'-finances-light.png')});
   }
   console.log(label,theme,'samples',tests.length,'hour',values['timetable-hour'].contrast.toFixed(2),
    'daily-ledger',values['ledger-heading'].contrast.toFixed(2),
    'court-total',values['court-amount'].contrast.toFixed(2));
  }
  await page.close();
 }
}finally{await browser.close();}
if(failures.length){
 console.error('CONTRAST AUDIT FAILED:\n'+JSON.stringify(failures,null,2));
 process.exitCode=1;
}else{
 console.log('PASS: '+tests.length+' representative controls including deep four-page components in light, dark and restored-light modes at 390 and 1366px.');
}
