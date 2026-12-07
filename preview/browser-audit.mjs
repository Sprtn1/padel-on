import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const routes=['overview','court-timetable','cafeteria-finances','debts','private-clients','team','other','matchmaking','tournament','activity','reports','settings','consignment','cafeteria-payments','order-counter','reem-items'];
const profiles=[['desktop',1440,900],['mobile',390,844],['small-mobile',320,640]];
const base='http://127.0.0.1:8765';
const results=[],failures=[];
await mkdir('audit-results',{recursive:true});
for(const [engine,browserType] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await browserType.launch({headless:true});
 try{
 for(const [profile,width,height] of profiles){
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
     await page.waitForTimeout(450);
     const info=await page.evaluate(()=>{
      const r=document.querySelector('.po-mobile-dock').getBoundingClientRect(),h=document.querySelector('.topbar').getBoundingClientRect();
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,dock:r.toJSON(),header:h.toJSON(),sidebar:getComputedStyle(document.querySelector('.sidebar')).display,identity:window.auditHeader===document.querySelector('.topbar')&&window.auditDock===document.querySelector('.po-mobile-dock'),text:document.querySelector('.workspace').innerText.slice(0,300),loading:/^Loading/.test(document.querySelector('.workspace').innerText.trim())};
     });
     const label=[engine,profile,theme,route].join('/');
     results.push({label,...info});
     if(!info.identity||info.sidebar!=='none'||info.dock.width<=0||info.dock.bottom>height+2||info.dock.left<0||info.dock.right>width+2||info.scrollWidth>width+2)failures.push({label,reason:'shell or horizontal overflow',info});
     if(route==='overview'||route==='debts'||route==='private-clients'||route==='court-timetable')await page.screenshot({path:'audit-results/'+label.replaceAll('/','-')+'.png'});
    }
   }
   // Explicit account selection and scroll on long directories.
   await page.locator('.po-mobile-dock [data-tab="private-clients"]').click();
   const last=page.locator('.private-client-row').last();await last.waitFor();
   await last.scrollIntoViewIfNeeded();await last.click();
   assert.ok(await page.locator('.private-detail h2').textContent());
   if(profile!=='desktop'){
    await page.locator('[data-action="account-view"][data-view="directory"]').click();
    assert.ok(await last.isVisible());
   }
   await page.locator('.po-mobile-dock [data-tab="debts"]').click();
   const debt=page.locator('.debt-person-item').last();await debt.waitFor();await debt.scrollIntoViewIfNeeded();await debt.click();
   assert.ok(await page.locator('.debt-details h2').textContent());
   if(profile!=='desktop')await page.locator('[data-action="account-view"][data-view="directory"]').click();
   await page.locator('.topbar [data-action="global-search-open"]').click();
   await page.locator('#global-search-input').fill('Demo');
   await page.keyboard.press('Escape');
   await page.locator('.global-search-dialog').waitFor({state:'hidden'});
   if(errors.length||external.length)failures.push({engine,profile,errors,external});
  }catch(e){failures.push({engine,profile,error:e.message,errors,external});await page.screenshot({path:'audit-results/'+engine+'-'+profile+'-error.png'}).catch(()=>{});}
  await page.close();
 }
 }finally{await browser.close();}
}
await writeFile('audit-results/results.json',JSON.stringify({results,failures},null,2));
console.log(JSON.stringify({routeChecks:results.length,failures},null,2));
assert.equal(failures.length,0,'Browser audit found issues');
