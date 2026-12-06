// No production authentication or data: all non-local requests are intercepted.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const url='http://127.0.0.1:8765';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){
  try{if((await fetch(url)).ok)break;}catch{}
  await new Promise(r=>setTimeout(r,100));
 }
 browser=await chromium.launch({headless:true});
 for(const [width,height] of [[390,844],[768,1024],[1440,900]]){
  for(const colorScheme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce'});
   await context.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===url)return route.continue();
    return route.abort();
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   await page.locator('#login-form').waitFor({timeout:15000});
   const initial=await page.locator('html').getAttribute('data-theme');
   const theme=page.locator('.auth-card [data-action="theme-toggle"]');
   if(initial!==colorScheme&&await theme.count())await theme.click();
   await page.locator('#login-form input[name="email"]').fill('audit@example.invalid');
   await page.locator('#login-form input[name="password"]').fill('fixture-only');
   assert.equal(await page.locator('#login-form input[name="email"]').inputValue(),'audit@example.invalid');
   assert.equal(await page.locator('#login-form input[name="password"]').inputValue(),'fixture-only');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'login horizontal overflow');
   assert.equal(await page.locator('.po-frost-auth').evaluate(n=>getComputedStyle(n,'::before').animationName),'none');
   assert.deepEqual(errors,[]);
   console.log('PASS login smoke',width,height,colorScheme);
   await context.close();
  }
 }

 // Authenticated route smoke using only synthetic responses. Never contact a live backend.
 const routes=[
  ['overview','dashboard'],['court-timetable','court-timetable'],['cafeteria-finances','cafeteria-finances'],
  ['cafeteria-payments','cafeteria-payments'],['debts','debts'],['consignment','consignment'],
  ['private-clients','private-clients'],['team','team'],['other','other'],['matchmaking','finance'],
  ['tournament','tournament'],['activity','activity'],['reports','reports'],['settings','settings'],
  ['order-counter','order-counter'],['reem-items','reem-items']
 ];
 const staffId='11111111-1111-4111-8111-111111111111';
 const issues=[];
 for(const [width,height] of [[390,844],[1440,900]]){
  for(const colorScheme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce'});
   await context.addInitScript(({staffId})=>{
    localStorage.setItem('padelon_auth_v1',JSON.stringify({access_token:'audit-fixture-token',refresh_token:'audit-fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:staffId,email:'audit@example.invalid'}}));
    localStorage.setItem('padelon_staff_last_activity_v1',String(Date.now()));
    // Isolate live-sync transport while exercising the actual UI and mocked REST reads.
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});
   },{staffId});
   await context.routeWebSocket('**/*',ws=>ws.close({code:1000,reason:'Isolated UI audit'}));
   await context.route('**/*',async route=>{
    const u=new URL(route.request().url()),method=route.request().method();
    if(u.origin===url)return route.continue();
    if(!u.hostname.endsWith('.supabase.co'))return route.abort();
    const headers={'access-control-allow-origin':url,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers,body:''});
    let data=[];
    if(u.pathname.endsWith('/rest/v1/staff_profiles'))data=[{id:staffId,email:'audit@example.invalid',role:'admin',active:true}];
    if(u.pathname.endsWith('/rest/v1/team_members'))data=[{id:'22222222-2222-4222-8222-222222222222',name:'Fixture member',active:true,unlimited:false,weekly_allowance:3,team_category:'team'}];
    return route.fulfill({status:200,headers,body:JSON.stringify(data)});
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.goto(url+'/#overview');
    await page.locator('.workspace[data-page="dashboard"] .management-summary').waitFor({timeout:15000});
    if(await page.locator('html').getAttribute('data-theme')!==colorScheme)await page.locator('.topbar [data-action="theme-toggle"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),colorScheme);
    for(const [hash,tab] of routes){
     try{
      await page.evaluate(hash=>{location.hash=hash},hash);
      const workspace=page.locator('.workspace[data-page="'+tab+'"]');
      await workspace.waitFor({timeout:10000});
      await page.waitForTimeout(200);
      assert.equal(await page.locator('.topbar').isVisible(),true,'shared header is not visible');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'root horizontal overflow');
      assert.equal(await page.locator('.page-footer').count(),1);
      console.log('PASS staff route',width,colorScheme,tab);
     }catch(error){issues.push(width+' '+colorScheme+' '+tab+': '+error.message);}
    }
    if(width<=830){
     await page.locator('[data-action="mobile-menu-toggle"]').click();
     assert.equal(await page.locator('#mobile-drawer').getAttribute('aria-hidden'),'false');
     await page.locator('.mobile-menu-close').click();
     assert.equal(await page.locator('#mobile-drawer').getAttribute('aria-hidden'),'true');
    }
    assert.deepEqual(errors,[]);
   }catch(error){issues.push(width+' '+colorScheme+': '+error.message);}
   finally{await context.close();}
  }
 }
 assert.deepEqual(issues,[],'Authenticated route smoke failures');
}finally{await browser?.close();server.kill();}
