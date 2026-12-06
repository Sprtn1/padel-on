import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
mkdirSync('audit-screenshots',{recursive:true});
import {chromium,webkit} from 'playwright';
const url='http://127.0.0.1:8766';
const server=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1','--directory','preview-dist'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}

 const tabs=[['overview','dashboard'],['court-timetable','court-timetable'],['cafeteria-finances','cafeteria-finances'],['cafeteria-payments','cafeteria-payments'],['debts','debts'],['consignment','consignment'],['private-clients','private-clients'],['team','team'],['other','other'],['matchmaking','finance'],['tournament','tournament'],['activity','activity'],['reports','reports'],['settings','settings'],['order-counter','order-counter'],['reem-items','reem-items']];
 for(const [engine,width,height,colorScheme,motion='reduce'] of [['chromium',390,844,'light'],['chromium',768,1024,'dark'],['chromium',1440,900,'light'],['webkit',375,812,'dark'],['webkit',430,932,'light'],['webkit',320,568,'light','no-preference'],['webkit',430,932,'dark','no-preference'],['chromium',1440,900,'dark','no-preference']]){
  browser=await (engine==='webkit'?webkit:chromium).launch({headless:true});
  const context=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:motion,...(width<=830?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{})});
  const requests=[],errors=[],failedAssets=[];
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===url)return route.continue();
   if(!['fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname))requests.push(u.origin);
   return route.abort();
  });
  await context.routeWebSocket('**/*',ws=>{requests.push('websocket');ws.close()});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.url().startsWith(url+'/')&&response.status()>=400)failedAssets.push(response.status()+' '+response.url())});
  page.on('requestfailed',request=>{if(request.url().startsWith(url+'/')&&request.failure()?.errorText!=='net::ERR_ABORTED')failedAssets.push(request.url())});
  await page.goto(url);
  await page.locator('#login-form').waitFor();
  if(await page.locator('html').getAttribute('data-theme')!==colorScheme)await page.locator('.auth-card [data-action="theme-toggle"]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(link=>link.sheet));
  if(width<=830)assert.equal(await page.locator('#login-form input[name="email"]').evaluate(n=>getComputedStyle(n).fontSize),'16px','Mobile input zoom guard');
  await page.locator('#login-form input[name="email"]').fill('demo@example.invalid');
  await page.locator('#login-form input[name="password"]').fill('preview');
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('.workspace[data-page="dashboard"] .management-summary').waitFor({timeout:15000});
  await page.waitForFunction(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(link=>link.sheet));
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).margin),'0px','Base CSS missing');
  assert.equal(await page.locator('html').getAttribute('data-theme'),colorScheme);
  const mobileToken=await page.locator('html').evaluate(n=>getComputedStyle(n).getPropertyValue('--po-mobile-touch').trim());
  assert.equal(mobileToken,width<=830?'44px':'','Mobile rules leaked across breakpoint');
  assert.equal(await page.locator('.topbar').evaluate(n=>getComputedStyle(n).display),'flex','Header layout missing');
  assert.equal(await page.locator('.top-right').evaluate(n=>getComputedStyle(n).display),'flex','Header actions layout missing');
  assert.equal(await page.locator('.quick-link').first().evaluate(n=>getComputedStyle(n).display),'flex','Quick action layout missing');
  assert.equal(await page.locator('.topbar').evaluate(n=>{const bounds=n.getBoundingClientRect();return [...n.querySelectorAll('.top-right button')].filter(b=>b.getClientRects().length).every(b=>{const r=b.getBoundingClientRect();return r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1&&r.left>=bounds.left-1&&r.right<=bounds.right+1})}),true,'Header actions overflow their container');
  const command=page.locator('.po-dashboard-command');
  assert.equal(await command.count(),1,'New dashboard composition missing');
  assert.equal(await command.evaluate(n=>getComputedStyle(n).display),'grid');
  const metrics=command.locator('.management-summary'), shortcuts=command.locator('.po-dashboard-shortcuts'),agenda=command.locator('.po-dashboard-agenda');
  assert.equal(await metrics.locator('.summary-card').count(),4);
  assert.equal(await shortcuts.locator('.quick-link').count(),8);
  assert.equal(await agenda.count(),1);
  assert.equal(await metrics.evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length),width<=830?2:4);
  assert.equal(await shortcuts.evaluate(n=>getComputedStyle(n.querySelector('.po-frost-quick-grid')).gridTemplateColumns.split(' ').length),width<=350?2:width<=1100?4:2);
  assert.equal(await metrics.evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector('.po-dashboard-shortcuts').getBoundingClientRect().top+1),true,'Metrics must precede shortcuts visually');
  assert.match(await page.locator('[role="note"]').first().textContent(),/STAGING PREVIEW [0-9a-f]+/);
  console.log('PASS dashboard composition',engine,width,colorScheme);
  assert.equal(await page.locator('.po-mobile-dock').isVisible(),width<=830,'Dock must be mobile-only');
  if(width<=830){
   const dock=page.locator('.po-mobile-dock');
   assert.equal(await dock.locator('button').count(),5);
   assert.equal(await dock.locator('[aria-current="page"]').getAttribute('data-tab'),'dashboard');
   assert.equal(await dock.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&[...n.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)}),true,'Dock geometry and touch targets');
   assert.equal(await page.locator('.po-sync-indicator>span').evaluate(n=>getComputedStyle(n).clipPath),'none');
   await page.evaluate(()=>window.scrollTo(0,Math.min(600,document.documentElement.scrollHeight-innerHeight)));
   await page.waitForTimeout(120);
   assert.equal(await page.locator('.topbar').evaluate(n=>n.getBoundingClientRect().top>=-1&&n.getBoundingClientRect().top<100),true,'Sticky header lost');
   await dock.locator('[data-tab="court-timetable"]').click();
   await page.locator('.workspace[data-page="court-timetable"]').waitFor();
   await page.waitForTimeout(250);
   assert.equal(await dock.locator('[aria-current="page"]').getAttribute('data-tab'),'court-timetable');
   await dock.locator('[data-action="mobile-menu-toggle"]').click();
   await page.waitForFunction(()=>document.querySelector('#mobile-drawer').getAttribute('aria-hidden')==='false');
   assert.equal(await page.locator('.app-layout>.main').evaluate(n=>n.inert),true,'Background must be inert');
   assert.equal(await page.locator('.mobile-menu-close').evaluate(n=>n===document.activeElement),true,'Sheet focus');
   await page.waitForFunction(()=>Math.abs(document.querySelector('.mobile-drawer-panel').getBoundingClientRect().bottom-innerHeight)<=2);
   assert.equal(await page.locator('.mobile-drawer-panel').evaluate(n=>Math.abs(n.getBoundingClientRect().bottom-innerHeight)<=2),true,'More sheet must open at bottom');
   await page.locator('.mobile-drawer-links [data-tab="reem-items"]').click();
   await page.locator('.workspace[data-page="reem-items"]').waitFor();
   await page.waitForTimeout(250);
   assert.equal(await page.locator('#mobile-drawer').getAttribute('aria-hidden'),'true');
   assert.equal(await dock.locator('[data-action="mobile-menu-toggle"]').evaluate(n=>n.classList.contains('active')),true);
   await dock.locator('[data-action="mobile-menu-toggle"]').click();
   await page.locator('.mobile-menu-close').click();
   assert.equal(await page.locator('.app-layout>.main').evaluate(n=>n.inert),false);
   assert.equal(await dock.locator('[data-action="mobile-menu-toggle"]').getAttribute('aria-expanded'),'false');
   console.log('PASS mobile navigation',engine,width,colorScheme);
  }
  await page.evaluate(()=>{location.hash='private-clients'});
  await page.locator('.workspace[data-page="private-clients"] [data-action="private-add-client"]').waitFor();
  await page.locator('.workspace[data-page="private-clients"] [data-action="private-add-client"]').click();
  const dialog=page.locator('#modal-root .modal');
  await dialog.waitFor();
  assert.equal(await page.locator('.app-layout').evaluate(n=>n.inert),true);
  assert.equal(await dialog.locator('.modal-body').evaluate(n=>getComputedStyle(n).overflowY),'auto');
  assert.equal(await dialog.locator('.modal-actions').evaluate(n=>getComputedStyle(n).position),'sticky');
  assert.equal(await dialog.evaluate(n=>getComputedStyle(n).animationName),motion==='reduce'?'none':width<=830?'po-native-sheet-in':'po-native-dialog-in','Motion preference respected');
  if(motion!=='reduce')await page.waitForTimeout(400);
  if(width<=830){
   assert.equal(await dialog.locator('.modal-close').evaluate(n=>n===document.activeElement),true);
   assert.equal(await dialog.evaluate(n=>Math.abs(n.getBoundingClientRect().bottom-innerHeight)<=2),true);
  }
  const name=dialog.locator('input[name="name"]');
  await name.fill('Unsaved demo client');
  page.once('dialog',d=>d.dismiss());
  await dialog.locator('.modal-close').click();
  assert.equal(await dialog.isVisible(),true,'Cancel discard must preserve the form');
  assert.equal(await name.inputValue(),'Unsaved demo client');
  page.once('dialog',d=>d.accept());
  await dialog.locator('.modal-close').click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.locator('.app-layout').evaluate(n=>n.inert),false);
  console.log('PASS M6 modal discard and focus',engine,width,colorScheme);
  console.log('PASS M7 motion preference',engine,width,colorScheme,motion);
  for(const [hash,tab] of tabs){
   await page.evaluate(hash=>{location.hash=hash},hash);
   await page.locator('.workspace[data-page="'+tab+'"]').waitFor();
   await page.waitForTimeout(180);
   assert.equal(await page.locator('.topbar').isVisible(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,tab+' overflow');
   if(tab==='court-timetable'){
    const scheduler=page.locator('.cafe-scheduler');
    await scheduler.waitFor();
    await scheduler.locator('[data-action="cafe-schedule-view"][data-view="agenda"]').click();
    await page.waitForFunction(()=>document.querySelector('.cafe-scheduler')?.dataset.scheduleView==='agenda');
    assert.equal(await scheduler.locator('.cafe-timeboard-scroll').isVisible(),false);
    const rows=scheduler.locator('.po-schedule-agenda-row');
    assert.equal(await rows.count(),2);
    assert.match(await rows.first().textContent(),/Demo court booking/);
    assert.match(await rows.last().textContent(),/Demo late booking/);
    await rows.first().click();
    await page.locator('.ck-detail-close').waitFor();
    await page.locator('.ck-detail-close').click();
    await scheduler.locator('[data-action="cafe-schedule-view"][data-view="grid"]').click();
    await scheduler.locator('.cafe-timeboard-scroll').waitFor();
    console.log('PASS M4 timetable',engine,width,colorScheme);
   }
   if(tab==='cafeteria-finances'){
    const nav=page.locator('.po-ledger-shortcuts');
    await nav.waitFor();
    assert.equal(await nav.locator('button').count(),6);
    await nav.locator('[data-index="1"]').click();
    assert.equal(await page.locator('[data-cafe-fold="Products & rentals"]').evaluate(n=>n.open),true);
    assert.equal(await page.locator('.po-ledger-close-workspace').count(),1);
    console.log('PASS M4 cashbook',engine,width,colorScheme);
   }
   if(tab==='private-clients'||tab==='debts'){
    const privatePage=tab==='private-clients';
    const layout=page.locator('.po-account-layout');
    const directory=layout.locator(privatePage?'.private-directory':'.debt-directory');
    const detail=layout.locator(privatePage?'.po-private-account-panel':'.debt-details');
    await directory.waitFor();
    assert.equal(await detail.isVisible(),width>830);
    if(width<=830){
     const rows=directory.locator(privatePage?'.private-client-row':'.debt-person-item');
     assert.equal(await rows.count(),106);
     assert.equal(await directory.evaluate(n=>getComputedStyle(n).maxHeight),'none','Directory height must be uncapped');
     assert.equal(await directory.evaluate(n=>n.scrollHeight<=n.clientHeight+2),true,'Directory content must not be clipped');
     await rows.last().evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
     assert.equal(await rows.last().evaluate(n=>{const r=n.getBoundingClientRect(),dock=document.querySelector('.po-mobile-dock').getBoundingClientRect();return scrollY>0&&r.top>=document.querySelector('.topbar').getBoundingClientRect().bottom-1&&r.bottom<=dock.top+1&&n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));}),true,'Last client must be visible and reachable');
     await rows.last().click();
     await detail.waitFor();
     await page.locator('.po-account-view-switch [data-view="directory"]').click();
     await directory.waitFor();
     console.log('PASS long directory',engine,width,colorScheme,tab);
    }
    await directory.locator(privatePage?'.private-client-row':'.debt-person-item').first().click();
    await detail.waitFor();
    assert.equal(await directory.isVisible(),width>830);
    if(width<=830){
     await page.locator('.po-account-view-switch [data-view="directory"]').click();
     await directory.waitFor();
     assert.equal(await detail.isVisible(),false);
    }
    console.log('PASS M4 accounts',engine,width,colorScheme,tab);
   }
   if(tab==='team'){
    await page.locator('.po-roster-summary').waitFor();
    assert.equal(await page.locator('.po-roster-summary article').count(),3);
    await page.locator('#team-search').fill('Alex');
    assert.equal(await page.locator('.team-sections .member-card').count(),1);
    await page.locator('#team-search').fill('');
    console.log('PASS M5 roster',engine,width,colorScheme);
   }
   if(tab==='activity'){
    const table=page.locator('.workspace[data-page="activity"] .data-table');
    await table.waitFor();
    assert.equal(await table.evaluate(n=>n.classList.contains('po-mobile-card-table')),true);
    assert.equal(await table.evaluate(n=>getComputedStyle(n).display),width<=650?'block':'table');
    console.log('PASS M5 activity',engine,width,colorScheme);
   }
   if(tab==='reports'){
    await page.locator('.report-mode').waitFor();
    assert.equal(await page.locator('.report-mode button').count(),3);
    console.log('PASS M5 reports',engine,width,colorScheme);
   }
   if(tab==='other'){
    await page.locator('.ob-toolbar').waitFor();
    assert.equal(await page.locator('#other-filter').isVisible(),true);
    console.log('PASS M5 benefits',engine,width,colorScheme);
   }
   if(tab==='finance'){
    await page.locator('.matchmaking-streak-grid').waitFor();
    assert.equal(await page.locator('.matchmaking-streak-grid .summary-card').count(),4);
    console.log('PASS M5 matchmaking',engine,width,colorScheme);
   }
   if(tab==='tournament'){
    await page.locator('[data-action="tm-create-show"]').first().waitFor();
    console.log('PASS M5 tournament',engine,width,colorScheme);
   }
   if(tab==='consignment'){
    await page.locator('.inv-toolbar').waitFor();
    assert.equal(await page.locator('#consign-search').isVisible(),true);
    console.log('PASS M5 inventory',engine,width,colorScheme);
   }
   if(tab==='settings'){
    const shortcuts=page.locator('.po-section-shortcuts');
    await shortcuts.waitFor();
    await shortcuts.locator('[data-section="po-settings-orders"]').click();
    assert.equal(await page.locator('#po-settings-orders h3').evaluate(n=>n===document.activeElement),true);
    console.log('PASS M5 settings',engine,width,colorScheme);
   }
   if(tab==='cafeteria-payments'){
    await page.locator('[data-section="po-task-workspace"]').click();
    assert.equal(await page.locator('#po-task-workspace h2').evaluate(n=>n===document.activeElement),true);
    console.log('PASS M5 administration',engine,width,colorScheme);
   }
   if(tab==='order-counter'||tab==='reem-items'){
    const prefix=tab==='order-counter'?'order':'reem';
    const layout=page.locator('.order-layout'),catalog=layout.locator('.order-panel:not(.order-preview-panel)'),preview=layout.locator('.order-preview-panel');
    await catalog.waitFor();
    assert.equal(await preview.isVisible(),width>830);
    const input=catalog.locator('[data-'+prefix+'-input="quantity"]').first();
    await input.fill('2');
    if(width<=830){
     await page.locator('.po-order-view-switch [data-view="message"]').click();
     await preview.waitFor();
     assert.equal(await catalog.isVisible(),false);
    }
    assert.match(await page.locator('#'+prefix+'-result').inputValue(),/x2|2\s*[x×]/i);
    if(width<=830){
     await page.locator('.po-order-view-switch [data-view="catalog"]').click();
     await catalog.waitFor();
     assert.equal(await input.inputValue(),'2');
    }
    console.log('PASS M5 ordering',engine,width,colorScheme,tab);
   }
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.waitForTimeout(400);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,tab+' settled overflow');
   await page.screenshot({path:'audit-screenshots/'+[engine,width,colorScheme,motion,tab].join('-')+'.png',animations:'disabled'});
   console.log('PASS isolated preview',engine,width,colorScheme,tab);
  }
  const blocked=await page.evaluate(async()=>{const api=await import('/lib/api.js');try{await api.insert('team_members',{name:'not saved'});return false}catch(e){return e.message.includes('Read-only demo')}});
  assert.equal(blocked,true);
  assert.deepEqual(failedAssets,[],'Local assets failed to load');
  assert.deepEqual(requests,[],'Unexpected external request');
  assert.deepEqual(errors,[]);
  const infinite=await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations===Infinity).map(a=>a.animationName||'WAAPI'));
  assert.deepEqual(infinite,[],'Unexpected perpetual animation');
  console.log('PASS M7 isolated network and asset checks',engine,width,colorScheme,motion);
  await context.close();await browser.close();browser=null;
 }
}finally{await browser?.close();server.kill()}
