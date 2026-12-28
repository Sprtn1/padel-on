// Settings > Club setup: rendering and input checks only. The database checks
// permission and values again.
import {MAX_PADEL_COURTS,allPadelCourts,clockText} from './club-config.js';
import {CAFE_CATEGORIES} from './cafeteria-categories.js';

const HIDEABLE=CAFE_CATEGORIES.filter(c=>c.kind!=='court'&&c.kind!=='named');
const COURTS=[...allPadelCourts.map(c=>[c,'Padel '+c]),['P1','Pickleball'],['B1','Basketball']];
const clean=value=>String(value??'').trim().replace(/\s+/g,' ');
function nameList(text,label){
 const names=String(text??'').split('\n').map(clean).filter(Boolean),seen=new Set();
 if(names.length>12)throw Error(label+': use at most 12 names.');
 for(const name of names){
  if(name.length<2||name.length>60)throw Error(label+': names must have 2 to 60 characters.');
  if(seen.has(name.toLowerCase()))throw Error(label+': '+name+' is listed twice.');
  seen.add(name.toLowerCase());
 }
 return names;
}
export function setupPayload(data){
 const sizes=String(data.bundle_sizes??'').split(/[\s,;]+/).filter(Boolean).map(text=>/^\d{1,2}$/.test(text)?Number(text):0);
 if(!sizes.length||sizes.length>5||sizes.some(n=>n<2||n>50))throw Error('Enter 1 to 5 bundle sizes between 2 and 50, such as 6, 12.');
 if(new Set(sizes).size!==sizes.length)throw Error('A bundle size is listed twice.');
 const court_names={};
 for(const [code] of COURTS){const name=clean(data['court_'+code]);if(name.length>20)throw Error('Court names can have up to 20 characters.');if(name)court_names[code]=name;}
 return {open:Number(data.open),close:Number(data.close),padel_courts:Number(data.padel_courts),court_names,bundle_sizes:sizes.sort((a,b)=>a-b),
  // A form lists the categories to show, so an unticked one is hidden.
  hidden_categories:HIDEABLE.filter(c=>data['show_'+c.id]!=='on').map(c=>c.id),
  income_names:nameList(data.income_names,'Income categories'),expense_names:nameList(data.expense_names,'Expense categories')};
}
export function setupHTML({value,revision},{esc}){
 const select=(name,label,options,current)=>'<label class="form-field"><span>'+label+'</span><select class="form-input" name="'+name+'">'+options.map(([v,text])=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+text+'</option>').join('')+'</select></label>';
 const hours=(from,to)=>Array.from({length:to-from+1},(_,i)=>[(from+i)*60,clockText((from+i)*60)]);
 const list=(name,label,names)=>'<label class="form-field"><span>'+label+'</span><textarea class="form-input" name="'+name+'" rows="4" placeholder="One name per line">'+esc(names.join('\n'))+'</textarea></label>';
 const show=direction=>HIDEABLE.filter(c=>c.direction===direction).map(c=>'<label class="club-check"><input type="checkbox" name="show_'+c.id+'"'+(value.hidden_categories.includes(c.id)?'':' checked')+'> '+esc(c.label)+'</label>').join('');
 return '<form id="club-setup-form" class="settings-grid club-setup">'+
  '<article class="panel settings-box"><h3>Courts and opening hours</h3><p>The timetable, new bookings and occupancy follow these. A court with upcoming bookings cannot be removed.</p>'+
   '<div class="club-price-row">'+select('open','Opens',hours(6,12),value.open)+select('close','Closes',hours(18,25),value.close)+
   select('padel_courts','Padel courts',Array.from({length:MAX_PADEL_COURTS},(_,i)=>[i+1,i+1]),value.padel_courts)+'</div></article>'+
  '<article class="panel settings-box"><h3>Court names</h3><p>Optional. Leave a name empty to keep the usual one.</p><div class="club-price-row">'+
   COURTS.map(([code,label])=>'<label class="form-field"><span>'+label+'</span><input class="form-input" name="court_'+code+'" maxlength="20" autocomplete="off" value="'+esc(value.court_names[code]||'')+'"></label>').join('')+'</div></article>'+
  '<article class="panel settings-box"><h3>Income categories</h3><p>Untick a category to hide it from new entries. Days that already use it still show it.</p><div class="club-checks">'+show('income')+'</div>'+
   list('income_names','Your own income categories',value.income_names)+'<small class="form-hint">You choose these under Other Income, and reports count them there.</small></article>'+
  '<article class="panel settings-box"><h3>Expense categories</h3><p>Untick a category to hide it from new entries. Days that already use it still show it.</p><div class="club-checks">'+show('expense')+'</div>'+
   list('expense_names','Your own expense categories',value.expense_names)+'<small class="form-hint">You choose these under Other Payments, and reports count them there.</small></article>'+
  '<article class="panel settings-box"><h3>Private session bundles</h3><p>Number of sessions in each bundle you sell. Bundles already sold do not change.</p>'+
   '<label class="form-field"><span>Bundle sizes</span><input class="form-input" name="bundle_sizes" inputmode="text" required maxlength="30" autocomplete="off" value="'+esc(value.bundle_sizes.join(', '))+'"></label></article>'+
  '<article class="panel settings-box"><h3>Save club setup</h3><p>Changes reach every signed-in device.</p><button type="submit" class="btn btn-primary"'+(revision===null?' disabled':'')+'>Save club setup</button>'+
   (revision===null?'<div class="notice">Loading the saved setup… Refresh if this stays.</div>':'')+'</article></form>';
}

// MatchPoint names are read only when an administrator asks for them.
export function matchpointCourtsPayload(form){
 const names=form.getAll('name'),courts=form.getAll('court'),out=[];
 names.forEach((raw,i)=>{
  const name=String(raw).trim();
  if(!name)return;
  if(out.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw Error(name+' is listed twice.');
  out.push({name,court:courts[i]});
 });
 if(!out.length)throw Error('Enter at least one MatchPoint court name.');
 return out;
}
export function matchpointCourtsHTML(rows,{esc,btn}){
 const intro='<h3>MatchPoint court names</h3><p>The exact court names used in MatchPoint, and the court each one means here. Bookings on a name that is missing are skipped.</p>';
 if(!rows)return intro+btn('Show court names','matchpoint-courts-load');
 const row=({name,court})=>'<div class="club-court-map"><input class="form-input" name="name" maxlength="120" autocomplete="off" aria-label="Name in MatchPoint" placeholder="Name in MatchPoint" value="'+esc(name)+'">'+
  '<select class="form-input" name="court" aria-label="Court">'+COURTS.map(([code,label])=>'<option value="'+code+'"'+(code===court?' selected':'')+'>'+label+'</option>').join('')+'</select></div>';
 return intro+'<form id="matchpoint-courts-form">'+[...rows,{name:'',court:'C1'},{name:'',court:'C1'}].map(row).join('')+'<small class="form-hint">Clear a name to remove it.</small><button type="submit" class="btn btn-primary">Save court names</button></form>';
}
