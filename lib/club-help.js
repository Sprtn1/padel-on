// Settings > Help: short guides and problem reports.
// Each guide shows only to people who can open the page it describes.
export const GUIDES=Object.freeze([
 {id:'booking',tab:'court-timetable',title:'Book a court',steps:['Open Court Timetable and choose the date and sport.','Tap an empty time on the court you want.','Enter the name, the start time and the length, then save.','To change a booking, tap it. MatchPoint bookings arrive by themselves.']},
 {id:'sell',tab:'cafeteria-finances',title:'Sell cafeteria items',steps:['Open Cafeteria Finances, then Sell.','Scan the item, search for it, or tap its button.','Choose how the client pays: Cash, Whish, both, or Debt.','Tap Complete sale. The next customer starts after 2 seconds.','On a computer, press F9 for Cash, F8 for Whish or F7 for Family debt to save the sale at once.']},
 {id:'closing',tab:'cafeteria-finances',title:'Close the day',steps:['Open Cafeteria Finances, then Daily summary.','Count the cash, enter it under End-of-day cash count and save it.','Tap Close day for review.','An administrator checks the day and approves it, or reopens it for corrections.']},
 {id:'debts',tab:'debts',title:'Record a debt payment',steps:['Open Cafeteria Debts and choose the person.','Record the payment, and choose Cash or Whish.','The balance changes at once. Never delete an old debt to clear it.']},
 {id:'private',tab:'private-clients',title:'Private sessions and bundles',steps:['Open Private Sessions and choose the client.','Record a session or a payment. Choose the bundle when the app asks.','Bundle Expiry shows bundles that end soon.']},
 {id:'login',title:'Password and two-step login',steps:['Open Settings, then My account.','Change your password there, and create a recovery code. Keep the code away from your phone.','If you forget your password, tap Forgot password on the sign-in page and enter that code.','Without a code, ask the Owner or an administrator to set a new password.']},
 {id:'staff',admin:true,title:'Add or remove staff',steps:['Open Users and create an account for each person. Do not share accounts.','Tick only the pages the person needs.','When someone leaves, suspend the account. Their past entries stay.','Only the Owner can add, suspend or remove administrators.']},
 {id:'settings',admin:true,title:'Prices, courts and hours',steps:['Open Settings, then Prices, to change court prices and racket rental.','Open Club setup to change courts, opening hours, categories and bundle sizes.','Open People to add or edit coaches and matchmakers.','Old records keep their old prices.']},
 {id:'matchpoint',admin:true,title:'MatchPoint bookings are missing',steps:['Open Cafeteria Finances, then Reservations, and read the import warning.','If it names a court, open Settings, Club setup, MatchPoint court names, and add that name exactly as written.','Tap Sync now, or wait for the next update. MatchPoint is read every 30 minutes from 09:00 to midnight.']}
]);
export function guidesFor({admin,canOpen}){return GUIDES.filter(g=>g.admin?admin:!g.tab||canOpen(g.tab));}
export function helpHTML({admin,canOpen,page,openReports=0,reports=null},{esc,btn}){
 return '<div class="settings-grid"><article class="panel settings-box club-guides"><h3>Short guides</h3>'+
  guidesFor({admin,canOpen}).map(g=>'<details><summary>'+esc(g.title)+'</summary><ol>'+g.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol></details>').join('')+'</article>'+
  '<article class="panel settings-box"><h3>Report a problem</h3><p>Administrators see your message with your name'+(page?', the last page you used ('+esc(page)+')':'')+' and your device type.</p>'+
  '<form id="problem-report-form"><label class="form-field"><span>What went wrong?</span><textarea class="form-input" name="message" rows="5" required minlength="5" maxlength="1000" placeholder="What did you tap, and what happened?"></textarea></label><button type="submit" class="btn btn-primary">Send report</button></form></article>'+
  (admin?'<article class="panel settings-box people-settings" id="club-problem-reports">'+reportsHTML(reports,openReports,{esc,btn})+'</article>':'')+'</div>';
}
export function reportsHTML(reports,count,{esc,btn}){
 const title='<h3>Open problem reports</h3>';
 if(!reports)return title+'<p>'+(count?count+' waiting.':'None waiting.')+'</p>'+(count?btn('Show reports','problem-reports-load'):'');
 if(!reports.length)return title+'<p>None waiting.</p>';
 return title+'<div class="people-list">'+reports.map(r=>'<div class="people-row"><div><strong>'+esc(r.message)+'</strong><small>'+esc([r.created_name,new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(r.created_at)),r.page].filter(Boolean).join(' · '))+'</small><small>'+esc(r.device)+'</small></div>'+
  btn('Mark solved','problem-report-solve','btn-light','data-id="'+esc(r.id)+'"')+'</div>').join('')+'</div>';
}
// Enough to repeat a problem, without the long browser text.
export function deviceText(nav,screen){
 const ua=String(nav?.userAgent||''),os=/iPhone|iPad|Android|Windows|Macintosh|Linux/.exec(ua)?.[0]||'Unknown device';
 const browser=/Edg|CriOS|Chrome|FxiOS|Firefox|Safari/.exec(ua)?.[0]||'browser';
 return (os+', '+browser+', '+(screen?.width||0)+' x '+(screen?.height||0)).slice(0,300);
}
