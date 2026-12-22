// Validate real CSS animation timing in a browser using only public startup markup.
// This is intentionally unauthenticated and never reads private data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const html=readFileSync(join(root,'index.html'),'utf8');
const css=readFileSync(join(root,'styles/startup-splash.css'),'utf8');
const start=html.indexOf('<div id="app">');
const end=html.indexOf('<div id="toast-host"',start);
assert.ok(start>=0&&end>start,'Missing startup markup');
const fragment=html.slice(start,end);

const browser=await chromium.launch({headless:true});
async function fixture({warm=false,reducedMotion='no-preference'}={}){
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion});
 await page.setContent('<!doctype html><html><body>'+fragment+'</body></html>',{waitUntil:'domcontentloaded'});
 if(warm)await page.evaluate(()=>document.documentElement.classList.add('po-startup-warm'));
 await page.addStyleTag({content:css});
 return page;
}
async function isVisible(page){return page.locator('#app>.startup').evaluate(el=>{
 const s=getComputedStyle(el);
 return s.visibility!=='hidden'&&Number(s.opacity)>.95;
});}
try{
 const cold=await fixture();
 assert.equal(await isVisible(cold),false,'Cold splash should not flash on immediate paint');
 await cold.waitForTimeout(1020);
 assert.equal(await isVisible(cold),true,'Slow cold start should show splash');
 await cold.close();

 const warm=await fixture({warm:true});
 const warmDimensions=await warm.locator('#app>.startup').evaluate(node=>{
  const bar=getComputedStyle(node),mark=node.querySelector('.startup-brand-mark');
  return {height:node.getBoundingClientRect().height,visible:bar.visibility!=='hidden',
   brandVisible:mark.getClientRects().length>0};
 });
 assert.ok(warmDimensions.visible,'Returning tabs should show a compact loading indicator');
 assert.ok(warmDimensions.height<=5,'Returning tabs must never show a full-screen splash');
 assert.equal(warmDimensions.brandVisible,false,'Returning tabs should not flash the splash logo');
 await warm.waitForTimeout(1900);
 assert.ok((await warm.locator('#app>.startup').boundingBox()).height<=5,
  'Even slow warm connections keep a compact non-blocking indicator');
 await warm.close();

 const quick=await fixture({warm:true});
 await quick.waitForTimeout(220);
 await quick.evaluate(()=>{document.getElementById('app').innerHTML='<main data-test="loaded">Dashboard ready</main>'});
 await quick.waitForTimeout(1730);
 assert.equal(await quick.locator('#app>.startup').count(),0,'Ready app must never reveal splash later');
 assert.equal(await quick.locator('[data-test="loaded"]').count(),1);
 await quick.evaluate(()=>{document.getElementById('app').innerHTML='<main data-test="next-tab">Cafeteria Finances</main>'});
 assert.equal(await quick.locator('#app>.startup').count(),0,'SPA navigation must never return splash');
 await quick.close();

 const reduced=await fixture({reducedMotion:'reduce'});
 await reduced.waitForTimeout(850);
 assert.equal(await isVisible(reduced),true,'Reduced-motion loading remains visible when needed');
 await reduced.close();

 // Exercise the real sign-in page without logging in or contacting the database.
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
 const server=createServer((req,res)=>{
  try{
   const pathname=new URL(req.url,'http://127.0.0.1').pathname;
   const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
   if(!path.startsWith(root+'/')){res.writeHead(403);res.end();return;}
   const ext=path.slice(path.lastIndexOf('.'));
   const body=readFileSync(path);
   res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream'});
   res.end(body);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  for(const width of [320,390,768,1366]){
   const page=await browser.newPage({viewport:{width,height:850},reducedMotion:width===320?'reduce':'no-preference'});
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin,{waitUntil:'domcontentloaded'});
   await page.locator('.po-frost-auth #login-form').waitFor({state:'visible'});
   await page.locator('.po-frost-auth .auth-card').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
   assert.equal(await page.locator('#login-form input[name="email"]').count(),1);
   assert.equal(await page.locator('#login-form input[name="password"]').count(),1);
   assert.equal(await page.locator('#login-form button[type="submit"]').isEnabled(),true);
   for(const theme of ['light','dark']){
    const current=await page.locator('html').getAttribute('data-theme');
    if(current!==theme)await page.locator('.auth-card [data-action="theme-toggle"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    const layout=await page.evaluate(()=>{
     const card=document.querySelector('.auth-card'),rect=card.getBoundingClientRect();
     return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,left:rect.left,right:rect.right,animation:getComputedStyle(card).animationName};
    });
    assert.ok(layout.scroll<=layout.client+2,'Login page horizontal overflow at '+width+'px');
    assert.ok(layout.left>=-1&&layout.right<=layout.client+1,'Login card outside viewport at '+width+'px');
    if(width===320)assert.equal(layout.animation,'none','Reduced-motion sign-in must not animate');
   }
   assert.deepEqual(errors,[],'Sign-in JavaScript errors at '+width+'px');
   await page.close();
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
 console.log('PASS: real sign-in at 320, 390, 768 and 1366px, light/dark mode, reduced motion, form controls and overflow.');

 const appSource=readFileSync(join(root,'app.js'),'utf8');
 // Verify the actual motion code in a privacy-safe synthetic workspace.
 const engineSource=readFileSync(join(root,'lib/motion-engine.js'),'utf8').replace(/\bexport\s+/g,'');
 const motionSource=engineSource+'\n'+
  "let dashboardChartAnimated=false,dashboardChartObserver=null;const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');const motionReduced=()=>reducedMotion.matches;const motionEngine=createMotionEngine({reduced:motionReduced});function playMotion(node,frames,duration,delay=0){return motionEngine.play(node,frames,duration,delay);}\n"+
  appSource.slice(appSource.indexOf('function animateWorkspaceEntry(){'),appSource.indexOf('function render(){'));
 assert.ok(motionSource.includes('observeDashboardChart'));
 for(const reducedMotion of ['no-preference','reduce']){
  const motionPage=await browser.newPage({viewport:{width:390,height:844},reducedMotion});
  await motionPage.setContent('<div id="app"><div class="workspace" data-page="dashboard"><div class="heading-row">Overview</div><div class="summary"><article class="summary-card">42</article></div><button class="quick-link">Court timetable</button><section class="po-activity-panel" style="height:150px"><div class="po-chart-bar" style="height:100px;width:15px;transform-origin:bottom"> </div><div class="po-chart-count">7</div></section><div class="cafe-timeboard"><button class="cafe-timeboard-booking">Reservation</button></div></div></div>');
  const motionErrors=[];motionPage.on('pageerror',e=>motionErrors.push(e.message));
  await motionPage.addScriptTag({content:"const app=document.getElementById('app');"+motionSource+";animateWorkspaceEntry();observeDashboardChart();"});
  if(reducedMotion==='no-preference'){
   assert.ok(await motionPage.locator('.summary-card').evaluate(el=>el.getAnimations().some(a=>{const frames=a.effect.getKeyframes();return a.effect.getTiming().duration===340&&frames.length>=2&&Number(frames[0].opacity)<1&&Number(frames.at(-1).opacity)===1;})),'Card entrance must use visible motion');
   await motionPage.waitForFunction(()=>document.querySelector('.po-chart-bar').getAnimations().length>0);
  }else{
   assert.equal(await motionPage.locator('.summary-card').evaluate(el=>el.getAnimations().length),0);
   assert.equal(await motionPage.locator('.po-chart-bar').evaluate(el=>el.getAnimations().length),0);
  }
  assert.equal(await motionPage.locator('.cafe-timeboard-booking').evaluate(el=>el.getAnimations().length),0);
  assert.equal(await motionPage.locator('.summary-card').textContent(),'42');
  assert.equal(await motionPage.locator('.po-chart-count').textContent(),'7');
  assert.deepEqual(motionErrors,[],'Motion fixture must execute without JavaScript errors');
  await motionPage.close();
 }
 console.log('PASS: staggered card motion, chart reveal, reduced motion, unchanged booking geometry and displayed values.');
 assert.match(appSource,/const \[[\s\S]*?\] = await Promise\.all\(\[/,
  'Independent app modules must download in parallel');
 assert.ok(appSource.indexOf('if(earlyPaint){')>=0&&appSource.indexOf('if(earlyPaint){')<appSource.indexOf("readDataset('team_members'")&&appSource.indexOf("readDataset('team_members'")>=0,
  'Authenticated page shell must render before unrelated shared queries finish');
 console.log('PASS: cold start, compact returning-tab progress, concurrent imports, early shell, navigation, reduced motion.');
}finally{await browser.close();}
