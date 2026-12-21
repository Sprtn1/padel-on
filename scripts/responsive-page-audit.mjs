// Exercise the complete local app in Chromium using synthetic, read-only API data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from '@playwright/test';
import {tabs} from '../lib/navigation.js';
import {mkdirSync} from 'node:fs';
const site='http://127.0.0.1:8765';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const browser=await chromium.launch({headless:true});
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const uid='00000000-0000-4000-8000-000000000001';
const client='00000000-0000-4000-8000-000000000002';
const coach='00000000-0000-4000-8000-000000000003';
const booking='00000000-0000-4000-8000-000000000004';
const entry='00000000-0000-4000-8000-000000000005';
const rows={
 staff_profiles:[{id:uid,role:'admin',display_name:'Visual audit',name:'Visual audit'}],
 private_clients:[{id:client,name:'Example client with a long account name',client_code:'130',created_at:day+'T11:00:00Z',active:true,opening_balance_cents:-28000,notes:'A synthetic account for layout checking.'}],
 private_coaches:[{id:coach,name:'Example Coach',category:'C',active:true}],
 private_ledger_entries:[{id:entry,client_id:client,entry_date:day,created_at:day+'T10:00:00Z',entry_type:'session',coach_id:coach,session_fee_cents:4200,paid_cents:0,deposit_cents:0,notes:'Synthetic completed private training'}],
 padel_court_reservations:[{id:booking,business_date:day,sport:'padel',court_number:'C1',booking_start_time:'13:00:00',booking_end_time:'14:00:00',duration_minutes:60,booking_type:'reservation',status:'confirmed',customer_name:'Example client',private_client_id:client,private_coach_id:coach,private_session_fee_cents:4200,private_session_entry_id:entry,revision:1,checkmarks:[false,false,false,false]}],
 whish_wallet_settings:[{opening_balance_cents:60}],
 cafeteria_finance_days:[{day_date:day,closing_cash_cents:30000}],
 cafeteria_finance_entries:[{id:'demo-entry',entry_date:day,category:'grips',amount_cents:600,quantity:2,unit_price_cents:300,name:'Synthetic sale',created_at:day+'T10:00:00Z'},
 {id:'demo-linked-rental',entry_date:day,category:'racket_rental',amount_cents:400,quantity:2,unit_price_cents:200,name:'Reservation · Example client with a long name',rental_reservation_id:booking,created_at:day+'T11:00:00Z'},
 {id:'demo-linked-balls',entry_date:day,category:'balls',amount_cents:1200,quantity:1,unit_price_cents:1200,name:'Reservation · Another example with a long name',ball_reservation_id:booking,created_at:day+'T12:00:00Z'}]
};
mkdirSync('visual-audit-artifacts',{recursive:true});
const failures=[];
try{
 for(let i=0;i<40;i++){try{if((await fetch(site)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
 const page=await browser.newPage({viewport:{width:1366,height:850},reducedMotion:'reduce'});
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===site)return route.continue();
  if(!url.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  let body=[];
  if(url.pathname.includes('/auth/v1/token'))body={access_token:'synthetic',refresh_token:'synthetic',expires_in:3600,user:{id:uid,email:'audit@example.invalid'}};
  else if(url.pathname==='/rest/v1/rpc/staff_login_status')body='active';
  else if(url.pathname==='/rest/v1/rpc/list_staff_activity_feed')body=[{id:'log-demo',happened_at:day+'T10:00:00Z',actor_name:'Example Staff Member',kind:'create',area:'Cafeteria Debts',summary:'Recorded a debt of $5.00 for Example Customer with a long account name',detail:'Via Cash'}];
  else if(url.pathname==='/rest/v1/rpc/whish_wallet_balances')body={opening_cents:60,current_cents:60,through_day_cents:60};
  else if(url.pathname.startsWith('/rest/v1/rpc/'))body=[];
  else if(url.pathname.startsWith('/rest/v1/'))body=rows[url.pathname.split('/').at(-1)]||[];
  return route.fulfill({status:200,headers,body:JSON.stringify(body)});
 });
 page.on('pageerror',e=>failures.push('JS: '+e.message));
 await page.goto(site);
 await page.locator('#login-form').waitFor();
 await page.locator('#login-form [name=email]').fill('audit@example.invalid');
 await page.locator('#login-form [name=password]').fill('synthetic-only');
 await page.locator('#login-form button[type=submit]').click();
 await page.locator('.app-layout').waitFor();
 for(const width of [320,390,768,1024,1366,1920]){
  await page.setViewportSize({width,height:850});
  for(const theme of ['light','dark']){
   for(const [key] of [...tabs,['order-counter'],['reem-items']]){
    await page.evaluate(({key,theme})=>{document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;location.hash='#'+key;},{key,theme});
    try{await page.locator('.workspace[data-page="'+key+'"]').waitFor({timeout:4000});}
    catch{failures.push(width+' '+theme+' '+key+': route did not render');continue;}
    const views={'private-clients':['clients','history','schedule'],debts:['accounts','transactions'],'cafeteria-finances':['summary','reservations','transactions','whish'],reports:['overview','padel','club-a','cafeteria','finances','operations','accounts','analytics','compare'],settings:['club','accounts','commissions','ordering','diagnostics']}[key]||[''];
    for(const view of views){
    if(view){
     const nav=page.locator('.workspace .po-workspace-tabs');
     await nav.waitFor({state:'visible',timeout:15000});
     await nav.locator('button[data-view="'+view+'"]').click();
     // The workspace re-renders after the click; wait for it instead of reading the old tab bar.
     await nav.locator('button[data-view="'+view+'"][aria-pressed="true"]').waitFor({timeout:5000}).catch(()=>{});
     assert.equal(await nav.locator('button[aria-pressed="true"]').getAttribute('data-view'),view);
    }
    if(key==='reports'&&view==='analytics'){
     await page.getByRole('heading',{name:'Coach performance',exact:true}).waitFor({state:'visible',timeout:10000});
     await page.getByRole('heading',{name:'Recorded products and rentals',exact:true}).waitFor({state:'visible',timeout:10000});
     assert.match(await page.locator('[data-report-view="analytics"]').innerText(),/Example Coach/);
     if(width===390||width===1366){
      await page.locator('[data-action="occupancy-open"]').click();
      await page.locator('[data-action="occupancy-load"]').click();
      await page.getByRole('heading',{name:'By sport',exact:true}).waitFor({state:'visible',timeout:10000});
      assert.match(await page.locator('.workspace').innerText(),/Booked occupancy/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+3),false,'Occupancy must fit the viewport');
      await page.locator('[data-action="occupancy-close"]').click();
      await page.getByRole('heading',{name:'Coach performance',exact:true}).waitFor({state:'visible',timeout:10000});
     }
    }
    if(key==='logs'){
     const event=page.locator('.logs-event').first();await event.waitFor({state:'visible',timeout:10000});
     assert.match(await event.innerText(),/Recorded a debt of \$5\.00/);
     const metrics=await event.evaluate(el=>{const content=el.querySelector('.logs-event-content'),periods=document.querySelector('.logs-periods'),buttons=[...periods.querySelectorAll('button')],r=buttons[0].getBoundingClientRect(),next=buttons[1].getBoundingClientRect();return {content:content.getBoundingClientRect().width,gap:next.left-r.right,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+3}});
     assert.ok(metrics.content>=110,'Log descriptions must remain readable');assert.ok(metrics.gap<24,'Date controls must stay grouped');assert.equal(metrics.overflow,false,'Logs must not overflow the viewport');
    }
    if(key==='private-clients'&&view==='history')await page.locator('.private-history-filters #private-history-client').waitFor({state:'visible',timeout:10000});
    if(key==='private-clients'&&view==='clients'){
     await page.locator('.private-client-row').first().waitFor({state:'visible',timeout:10000});
     if(width<=830){await page.locator('[data-action="account-view"][data-view="detail"]').click();}
     await page.locator('.private-training-item:visible').first().waitFor({state:'visible',timeout:10000});
    }
    if(key==='cafeteria-finances'&&view==='transactions'){
     await page.locator('[data-search-transaction="demo-linked-rental"]').waitFor({state:'attached',timeout:10000});
     for(const fold of await page.locator('details.cafe-fold:visible').all())await fold.evaluate(el=>el.open=true);
    }
    if(key==='private-clients'&&view==='clients'&&width===390){
     await page.locator('[data-action="private-add-client"]').first().click();
     const idInput=page.locator('#modal-form [name="client_code"]');
     await idInput.waitFor();
     assert.equal(await idInput.inputValue(),'131');
     assert.equal(await idInput.getAttribute('inputmode'),'numeric');
     for(const invalid of ['', 'ABC','130','0','1.5','-1']){
      await idInput.fill(invalid);
      assert.equal(await idInput.evaluate(el=>el.checkValidity()),false,'invalid ID: '+invalid);
     }
     await idInput.fill('131');
     assert.equal(await idInput.evaluate(el=>el.checkValidity()),true);
     // This fixture deliberately edits the form: acknowledge the unsaved-change confirmation.
     const acceptDiscard=async dialog=>{assert.equal(dialog.type(),'confirm');assert.match(dialog.message(),/discard unsaved changes/i);await dialog.accept();};
     page.once('dialog',acceptDiscard);
     await page.locator('#modal-root .modal-close').click();
     await page.locator('#modal-root .modal').waitFor({state:'hidden',timeout:5000});
     page.off('dialog',acceptDiscard);
    }
    await page.waitForTimeout(90);
    const issues=await page.evaluate(({key,view})=>{
     const root=document.querySelector('.workspace[data-page="'+key+'"]'),problems=[];
     const rect=el=>el.getBoundingClientRect();
     const visible=el=>el.getClientRects().length&&rect(el).width>0&&rect(el).height>0;
     if(document.documentElement.scrollWidth>document.documentElement.clientWidth+3)problems.push('document horizontal overflow');
     if(root.scrollWidth>root.clientWidth+4)problems.push('workspace horizontal overflow');
     const brand=document.querySelector('.topbar .po-v3-header-brand'),logo=brand?.querySelector('img'),brandText=brand?.querySelector('strong');
     if(brandText?.textContent!=='Padel On'||!logo?.complete||!logo.naturalWidth||rect(logo).width<=0)problems.push('header brand or logo missing');
     if(brand&&rect(brand).right>rect(document.querySelector('.topbar')).right)problems.push('header brand overflow');
     if(key==='dashboard'){
      const grid=root.querySelector('.po-dashboard-command');
      const r=rect(grid),css=getComputedStyle(grid),columns=css.gridTemplateColumns.trim().split(/\s+/);
      const contentWidth=root.clientWidth-parseFloat(getComputedStyle(root).paddingLeft)-parseFloat(getComputedStyle(root).paddingRight);
      if(r.width<contentWidth*.95)problems.push('dashboard grid collapsed');
      if(window.innerWidth<=1100){
       if(columns.length!==1)problems.push('unexpected implicit dashboard column: '+css.gridTemplateColumns);
       const panels=[...grid.children].filter(visible);
       for(const panel of panels){
        const p=rect(panel);
        if(p.width<r.width*.95||Math.abs(p.left-r.left)>3)problems.push('collapsed dashboard region: '+panel.className+' ('+p.width+'/'+r.width+')');
       }
       for(const card of grid.querySelectorAll('.management-summary>.summary-card')){
        if(visible(card)&&rect(card).width<Math.min(110,r.width*.34))problems.push('unreadably narrow dashboard metric');
       }
      }else if(columns.length!==2)problems.push('unexpected desktop dashboard columns: '+css.gridTemplateColumns);
     }
     for(const el of root.querySelectorAll('.private-training-item,.private-history-filters,.private-calendar-days,.panel-head,.heading-actions,.toolbar')){
      if(!visible(el))continue;
      const r=rect(el);
      for(const child of el.children){if(!visible(child))continue;const c=rect(child);if(c.right>r.right+3||c.left<r.left-3)problems.push(el.className+': child overflows');}
     }
     for(const row of root.querySelectorAll('.cafe-ledger-row')){
      if(!visible(row))continue;
      const desc=row.querySelector('.cafe-entry-description'),actions=row.querySelector('.cafe-entry-actions');
      if(!desc||!actions)continue;
      const a=rect(desc),b=rect(actions),rr=rect(row);
      if(a.width<Math.min(100,rr.width*.4))problems.push('ledger description crushed');
      if(a.right>b.left+2&&b.right>a.left+2&&a.bottom>b.top+2&&b.bottom>a.top+2)problems.push('ledger description overlaps actions');
      if(b.right>rr.right+3||actions.scrollWidth>actions.clientWidth+4)problems.push('ledger actions overflow');
      if(window.innerWidth<=830&&b.top<a.bottom-2)problems.push('mobile ledger actions not stacked');
     }
     for(const row of root.querySelectorAll('.private-training-item')){
      const [description,fee,actions]=row.children;
      if(!description||!fee||!actions||!visible(row))continue;
      const a=rect(description),b=rect(fee),c=rect(actions);
      if(a.right>b.left+2&&a.bottom>b.top&&b.bottom>a.top)problems.push('training details overlap fee');
      if(c.height>0&&c.top<Math.max(a.bottom,b.bottom)-2)problems.push('training actions overlap details');
     }
     if(key==='private-clients'&&view==='history'){
      const filters=root.querySelector('.private-history-filters'),panel=root.querySelector('.private-daily-panel');
      const labels=[...filters.querySelectorAll(':scope > label')],fr=rect(filters),pr=rect(panel);
      if(fr.left-pr.left<10||pr.right-fr.right<10)problems.push('history filters missing outer inset');
      for(const label of labels){const lr=rect(label);if(lr.left-fr.left<10||fr.right-lr.right<10||lr.top-fr.top<10)problems.push('history filter missing inner padding');}
      if(fr.width>=700&&labels.length===2&&(Math.abs(rect(labels[0]).top-rect(labels[1]).top)>2||rect(labels[1]).left-rect(labels[0]).right<10))problems.push('desktop history filters must be spaced side by side');
      const calendar=root.querySelector('.private-calendar-days');
      if(calendar&&parseFloat(getComputedStyle(calendar).columnGap)<5)problems.push('calendar cells missing border gap');
     }
     const weekdays=[...root.querySelectorAll('.private-calendar-weekday')];
     if(weekdays.length===7&&weekdays.some(e=>Math.abs(rect(e).top-rect(weekdays[0]).top)>2))problems.push('weekday headers misaligned');
     return [...new Set(problems)];
    },{key,view});
    if(issues.length){failures.push(width+' '+theme+' '+key+'/'+view+': '+issues.join('; '));await page.screenshot({path:'visual-audit-artifacts/'+key+'-'+view+'-'+width+'-'+theme+'.png',fullPage:false});}
    else if([390,1366].includes(width))await page.screenshot({path:'visual-audit-artifacts/'+key+'-'+view+'-'+width+'-'+theme+'.png',fullPage:false});
    console.log(width,theme,key,view,issues.length?issues.join('; '):'OK');
    }
   }
  }
 }
 assert.deepEqual(failures,[],'Visual audit failures');
}finally{await browser.close();server.kill();}
