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
}finally{await browser?.close();server.kill();}
