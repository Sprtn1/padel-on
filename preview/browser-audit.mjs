import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const routes=['overview','court-timetable','cafeteria-finances','debts','private-clients','team','other','matchmaking','tournament','activity','reports','settings','consignment','cafeteria-payments','order-counter','reem-items'];
const profiles=[['desktop',1440,900],['mobile',390,844],['small-mobile',320,640]];
const base='http://127.0.0.1:8765';
const results=[],failures=[],interactions=[];
await mkdir('audit-results',{recursive:true});
for(const [engine,browserType] of [['chromium',chromium],['webkit',webkit]].filter(([name])=>!process.env.AUDIT_ENGINE||name===process.env.AUDIT_ENGINE)){
 const browser=await browserType.launch({headless:true});
 try{
 for(const [profile,width,height] of profiles.filter(([name])=>!process.env.AUDIT_PROFILE||name===process.env.AUDIT_PROFILE)){
  const page=await browser.newPage({viewport:{width,height},isMobile:profile!=='desktop',hasTouch:profile!=='desktop'});
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort();});
  try{
   await page.goto(base+'/app/');
   await page.locator('#login-form input[name="email"]').fill('demo@example.invalid');
   await page.locator('#login-form input[name="password"]').fill('preview');
   await page.locator('#login-form button[type="submit"]').click();
   await page.locator('.workspace[data-page="dashboard"]').waitFor({timeout:15000});
   await page.evaluate(()=>{window.auditHeader=document.querySelector('.topbar');window.auditDock=document.querySelector('.po-mobile-dock');});
   for(const theme of ['light','dark']){
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('.topbar [data-action="theme-toggle"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    for(const route of routes){
     const tab=route==='overview'?'dashboard':route==='matchmaking'?'finance':route;
     const direct=page.locator('.po-mobile-dock [data-tab="'+tab+'"]');
     if(await direct.count())await direct.click();
     else{
      await page.locator('.po-mobile-dock [data-action="mobile-menu-toggle"]').click();
      await page.locator('#mobile-drawer .nav-item[data-tab="'+tab+'"]').click();
     }
     await page.locator('.workspace[data-page="'+tab+'"]').waitFor();
     if(tab==='dashboard')await page.locator('.workspace[data-page="dashboard"] .po-dashboard-command').waitFor({state:'visible',timeout:15000});
     const choices={'private-clients':['clients','schedule','history'],debts:['accounts','transactions'],'cafeteria-finances':['summary','reservations','transactions','whish'],reports:['summary','finances','operations','accounts','compare'],settings:['club','accounts','commissions','ordering','diagnostics']}[tab];
     if(choices){
      const nav=page.locator('.workspace .po-workspace-tabs');await nav.waitFor({state:'visible',timeout:15000});
      for(const choice of choices){
       const b=nav.locator('button[data-view="'+choice+'"]');await b.click();
       assert.equal(await b.getAttribute('aria-pressed'),'true',tab+'/'+choice);
       assert.equal(await nav.locator('button[aria-pressed="true"]').count(),1);
       if(tab==='private-clients')await page.locator(choice==='clients'?'.private-directory':choice==='history'?'.private-daily-panel':'.po-workspace-content').waitFor();
       if(tab==='debts')await page.locator(choice==='accounts'?'.debt-directory':'.po-workspace-content').waitFor();
       if(tab==='cafeteria-finances'){
        const selector={summary:'.po-ledger-close-workspace',reservations:'[data-cafe-fold="Court bookings"]',transactions:'[data-cafe-fold="Products & rentals"]',whish:'[data-cafe-fold="Whish wallet"]'}[choice];
        await page.locator(selector).waitFor({state:'visible'});
       }
       if(tab==='reports'){
        if(choice!=='compare')await page.locator('[data-report-view="'+choice+'"]').waitFor({state:'visible',timeout:15000});
        else await page.locator('[data-report-view="compare"]').waitFor({state:'visible'});
       }
       const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,nav:document.querySelector('.po-workspace-tabs').getBoundingClientRect().width,buttons:[...document.querySelectorAll('.po-workspace-tabs button')].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}))}));
       assert.ok(layout.scroll<=layout.width+2&&layout.nav>=layout.width*.75&&layout.buttons.every(b=>b.w>=60&&b.h>=44),'workspace navigation layout '+tab+'/'+choice+': '+JSON.stringify(layout));
       interactions.push({engine,profile,theme,check:tab+'/'+choice,passed:true});
      }
      await nav.locator('button[data-view="'+choices[0]+'"]').click();
      if(tab==='reports'&&theme==='light'&&engine==='chromium'&&profile==='desktop'){
       const open=page.locator('[data-action="report-export-open"]');
       await page.waitForFunction(()=>{const b=document.querySelector('[data-action="report-export-open"]');return b&&!b.disabled;},{},{timeout:15000});
       for(const format of ['pdf','xlsx','csv']){
        await open.click();const dialog=page.locator('#modal-root .modal');
        assert.equal(await dialog.locator('[name="report-section"][value="whish-details"]').isChecked(),true);
        await dialog.locator('[name="report-format"][value="'+format+'"]').check();
        const [download]=await Promise.all([page.waitForEvent('download'),dialog.locator('[data-action="report-export-generate"]').click()]);
        const filename='audit-results/export-'+format+'.'+format;await download.saveAs(filename);
        const bytes=await readFile(filename);
        if(format==='pdf'){assert.ok(bytes.subarray(0,8).toString().startsWith('%PDF-1.4'));assert.ok(bytes.includes(Buffer.from('/Count ')));}
        if(format==='xlsx')assert.equal(bytes.readUInt32LE(0),0x04034b50);
        if(format==='csv'){const csv=bytes.toString('utf8');assert.ok(csv.includes('"Report start"'));assert.match(csv,/Whish payment summary/);assert.match(csv,/Private account balance top-ups/);assert.match(csv,/Cafeteria account payments/);assert.match(csv,/Account payment methods/);assert.match(csv,/"Description","Padel Courts","text"/);assert.match(csv,/"Deposit \(USD\)","50","USD"/);assert.doesNotMatch(csv,/Demo Whish court payment|Demo Whish transfer/);}
        await dialog.waitFor({state:'hidden'});interactions.push({engine,profile,check:'actual '+format+' report download',passed:true});
       }
       for(const mode of ['day','week','month']){
        await page.locator('[data-action="report-mode-'+mode+'"]').click();
        await page.locator('[data-action="report-compare-open"]').click();
        const compare=page.locator('[data-action="report-comparison-export"]');
        await page.waitForFunction(()=>{const b=document.querySelector('[data-action="report-comparison-export"]');return b&&!b.disabled;},{},{timeout:15000});
        await page.locator('.po-compare-whish').waitFor({state:'visible'});
        for(const format of ['pdf','xlsx','csv']){
         await compare.click();const dialog=page.locator('#modal-root .modal');
         await dialog.locator('[name="report-format"][value="'+format+'"]').check();
         assert.equal(await dialog.locator('[name="report-section"][value="comparison"]').isChecked(),true);
         assert.equal(await dialog.locator('[name="report-section"][value="whish-compare"],[name="report-section"][value="whish-details"],[name="report-section"][value="compared-whish-details"]').count(),0);
         for(const id of ['summary','daily','categories','whish','team','matches','compared-summary','compared-daily','compared-categories','compared-whish','compared-team','compared-matches','compare-categories','compare-team',...(mode==='month'?['club','compared-club','accounts','matchmaking','compared-matchmaking','compare-club','compare-matchmaking']:[])]){
          assert.equal(await dialog.locator('[name="report-section"][value="'+id+'"]').isChecked(),true,mode+' '+id);
         }
         const [download]=await Promise.all([page.waitForEvent('download'),dialog.locator('[data-action="report-export-generate"]').click()]);
         assert.match(download.suggestedFilename(),/-vs-/);
         const filename='audit-results/comparison-'+mode+'.'+format;await download.saveAs(filename);
         const bytes=await readFile(filename);
         if(format==='pdf')assert.equal(bytes.subarray(0,8).toString(),'%PDF-1.4');
         if(format==='xlsx')assert.equal(bytes.readUInt32LE(0),0x04034b50);
         if(format==='csv'){const csv=bytes.toString('utf8');assert.match(csv,/Comparison start/);assert.match(csv,/Selected \| Executive summary/);assert.match(csv,/Compared \| Executive summary/);assert.match(csv,/Income and expense comparison/);assert.doesNotMatch(csv,/Demo Whish court payment|Demo Whish transfer|Whish payment summary|Compared Whish transactions/);assert.match(csv,/Whish deposits/);assert.match(csv,/Whish withdrawals/);if(mode==='month')assert.match(csv,/Compared \| Club financial overview/);}
         await dialog.waitFor({state:'hidden'});interactions.push({engine,profile,check:mode+' '+format+' comparison export',passed:true});
        }
       }
       await page.locator('[data-action="report-compare-toggle"]').click();
       await nav.locator('button[data-view="summary"]').click();

      }
     }
     await page.waitForTimeout(450);
     const info=await page.evaluate(()=>{
      const r=document.querySelector('.po-mobile-dock').getBoundingClientRect(),h=document.querySelector('.topbar').getBoundingClientRect();
      const workspace=document.querySelector('.workspace'),grid=workspace.querySelector('.po-dashboard-command');
      const dashboard=grid?{width:grid.getBoundingClientRect().width,columns:getComputedStyle(grid).gridTemplateColumns,children:[...grid.children].filter(el=>el.getClientRects().length).map(el=>({name:el.className,width:el.getBoundingClientRect().width,left:el.getBoundingClientRect().left-grid.getBoundingClientRect().left}))}:null;
      return {dashboard,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,dock:r.toJSON(),header:h.toJSON(),sidebar:getComputedStyle(document.querySelector('.sidebar')).display,identity:window.auditHeader===document.querySelector('.topbar')&&window.auditDock===document.querySelector('.po-mobile-dock'),text:document.querySelector('.workspace').innerText.slice(0,300),loading:/^Loading/.test(document.querySelector('.workspace').innerText.trim())};
     });
     const label=[engine,profile,theme,route].join('/');
     results.push({label,...info});
     if(!info.identity||info.sidebar!=='none'||info.dock.width<=0||info.dock.bottom>height+2||info.dock.left<0||info.dock.right>width+2||info.scrollWidth>width+2)failures.push({label,reason:'shell or horizontal overflow',info});
     if(route==='overview'&&width<=1100){const d=info.dashboard;if(!d||d.width<width*.85||d.columns.trim().split(/\s+/).length!==1||d.children.some(c=>c.width<d.width*.95||Math.abs(c.left)>3))failures.push({label,reason:'dashboard collapsed or unexpected implicit columns',dashboard:d});}
     if(route==='overview'||route==='debts'||route==='private-clients'||route==='court-timetable')await page.screenshot({path:'audit-results/'+label.replaceAll('/','-')+'.png'});
    }
   }
   // Explicit account selection and scroll on long directories.
   await page.locator('.po-mobile-dock [data-tab="private-clients"]').click();
   await page.locator('.po-workspace-tabs [data-view="clients"]').waitFor();
   const last=page.locator('.private-client-row').last();await last.waitFor();
   await last.scrollIntoViewIfNeeded();
   const clientName=await last.locator('.private-client-heading strong').textContent(),clientId=await last.getAttribute('data-id');
   const previousClientScroll=await page.evaluate(()=>window.scrollY);
   await last.click();
   assert.equal(await page.locator('.private-detail-header h2').textContent(),clientName);
   interactions.push({engine,profile,check:'last client selected',passed:true});
   if(profile!=='desktop'){
    await page.locator('[data-action="account-view"][data-view="directory"]').click();
    assert.ok(await last.isVisible());
    assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-previousClientScroll)<=24,'client directory should restore its prior document scroll');
    interactions.push({engine,profile,check:'client directory scroll restored',passed:true});
   }
   if(await page.locator('.po-account-view-switch [data-view="detail"]:visible').count())await page.locator('.po-account-view-switch [data-view="detail"]:visible').click();
   await page.locator('[data-action="private-client-history"]').click();
   await page.locator('.private-daily-panel').waitFor({state:'visible'});
   assert.equal(await page.locator('#private-history-client').inputValue(),clientId);
   assert.equal(await page.locator('.po-workspace-tabs [data-view="history"]').getAttribute('aria-pressed'),'true');
   await page.locator('.po-mobile-dock [data-tab="debts"]').click();
   const debt=page.locator('.debt-person-item').last();await debt.waitFor();await debt.scrollIntoViewIfNeeded();
   const debtName=await debt.locator('strong').textContent(),previousDebtScroll=await page.evaluate(()=>window.scrollY);
   await debt.click();
   assert.equal(await page.locator('.debt-person-header h2').textContent(),debtName);
   interactions.push({engine,profile,check:'last debt account selected',passed:true});
   if(profile!=='desktop'){
    await page.locator('[data-action="account-view"][data-view="directory"]').click();
    assert.ok(await debt.isVisible());
    assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-previousDebtScroll)<=24,'debt directory should restore its prior document scroll');
    interactions.push({engine,profile,check:'debt directory scroll restored',passed:true});
   }
   await page.locator('.topbar [data-action="global-search-open"]').click();
   await page.locator('#global-search-input').fill('Demo');
   await page.keyboard.press('Escape');
   await page.locator('.global-search-dialog').waitFor({state:'hidden'});
   interactions.push({engine,profile,check:'global search open, type and dismiss',passed:true});
   const timing=await page.evaluate(async()=>{
    const targets=[...document.querySelectorAll('.po-mobile-dock [data-tab]')].filter(n=>!n.disabled);
    const header=document.querySelector('.topbar'),dock=document.querySelector('.po-mobile-dock');
    const times=[];let frame=0,lastTime=performance.now(),sampling=true;
    function record(t){if(!sampling)return;times.push(t-lastTime);lastTime=t;frame=requestAnimationFrame(record);}
    frame=requestAnimationFrame(record);
    const feedback=[];
    for(let i=0;i<20;i++){
     const target=targets[i%targets.length],expected=target.dataset.tab,start=performance.now();
     target.click();
     feedback.push({ms:performance.now()-start,route:expected,correct:document.querySelector('.workspace').dataset.page===expected});
     await new Promise(r=>requestAnimationFrame(r));
    }
    await new Promise(r=>setTimeout(r,350));sampling=false;cancelAnimationFrame(frame);
    const sorted=times.filter(x=>x>=0).sort((a,b)=>a-b);
    return {routes:feedback.length,correct:feedback.every(x=>x.correct),maxSyncMs:Math.round(Math.max(...feedback.map(x=>x.ms))*10)/10,frameSamples:sorted.length,p95FrameMs:Math.round((sorted[Math.floor((sorted.length-1)*.95)]||0)*10)/10,identity:header===document.querySelector('.topbar')&&dock===document.querySelector('.po-mobile-dock')};
   });
   assert.ok(timing.correct&&timing.identity,'rapid navigation must retain final route and shell');
   interactions.push({engine,profile,check:'rapid navigation',passed:true,timing});
   if(errors.length||external.length)failures.push({engine,profile,errors,external});
  }catch(e){failures.push({engine,profile,error:e.message,errors,external});await page.screenshot({path:'audit-results/'+engine+'-'+profile+'-error.png'}).catch(()=>{});}
  await page.close();
 }
 }finally{await browser.close();}
}
await writeFile('audit-results/results.json',JSON.stringify({results,interactions,failures},null,2));
console.log(JSON.stringify({routeChecks:results.length,interactions,failures},null,2));
assert.equal(results.length,16*2*(process.env.AUDIT_ENGINE?1:2)*(process.env.AUDIT_PROFILE?1:3),'all selected route checks must execute');
assert.equal(failures.length,0,'Browser audit found issues');
