import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const url='http://127.0.0.1:8766';
const server=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1','--directory','preview-dist'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true});
 const tabs=[['overview','dashboard'],['court-timetable','court-timetable'],['cafeteria-finances','cafeteria-finances'],['cafeteria-payments','cafeteria-payments'],['debts','debts'],['consignment','consignment'],['private-clients','private-clients'],['team','team'],['other','other'],['matchmaking','finance'],['tournament','tournament'],['activity','activity'],['reports','reports'],['settings','settings'],['order-counter','order-counter'],['reem-items','reem-items']];
 for(const [width,height] of [[390,844],[1440,900]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  const requests=[],errors=[];
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===url)return route.continue();
   if(!['fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname))requests.push(u.origin);
   return route.abort();
  });
  await context.routeWebSocket('**/*',ws=>{requests.push('websocket');ws.close()});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url);
  await page.locator('#login-form input[name="email"]').fill('demo@example.invalid');
  await page.locator('#login-form input[name="password"]').fill('preview');
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('.workspace[data-page="dashboard"] .management-summary').waitFor({timeout:15000});
  for(const [hash,tab] of tabs){
   await page.evaluate(hash=>{location.hash=hash},hash);
   await page.locator('.workspace[data-page="'+tab+'"]').waitFor();
   await page.waitForTimeout(180);
   assert.equal(await page.locator('.topbar').isVisible(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,tab+' overflow');
   console.log('PASS isolated preview',width,tab);
  }
  const blocked=await page.evaluate(async()=>{const api=await import('/lib/api.js');try{await api.insert('team_members',{name:'not saved'});return false}catch(e){return e.message.includes('Read-only demo')}});
  assert.equal(blocked,true);
  assert.deepEqual(requests,[],'Unexpected external request');
  assert.deepEqual(errors,[]);
  await context.close();
 }
}finally{await browser?.close();server.kill()}
