import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareArabicDailySheet,makeArabicDailySheetPdf,downloadArabicDailySheet,downloadArabicPdfBlob,previewArabicDailySheet,formatArabicPdfAmount,arabicDailyEntryNumber} from '../lib/arabic-daily-pdf.js';

const DAY='2026-10-21';
const sample=()=>({
 date:DAY,
 rows:[
  {entry_date:DAY,category:'padel_courts',name:'Padel A',amount_cents:13400},
  {entry_date:DAY,category:'basketball_courts',name:'Match',amount_cents:1000},
  {entry_date:DAY,category:'gymnastics',name:'Class',amount_cents:10000},
  {entry_date:DAY,category:'grips',name:'Grip',amount_cents:1400,quantity:3},
  {entry_date:DAY,category:'balls',name:'Balls',amount_cents:2000,quantity:2},
  {entry_date:DAY,category:'racket_rental',name:'Rental',amount_cents:200},
  {entry_date:DAY,category:'cafeteria_stock',name:'Water',amount_cents:23900},
  {entry_date:DAY,category:'coaches',name:'Coach',amount_cents:3600},
  {entry_date:DAY,category:'padel_courts',name:'Voided court',amount_cents:99999,voided_at:'x'},
  {entry_date:'2026-10-20',category:'padel_courts',name:'Yesterday',amount_cents:5000}
 ],
 privatePayments:[
  {entry_date:DAY,type:'Session payment',clientName:'Client 1',clientCode:'PS-42',amount_cents:2500},
  {entry_date:DAY,type:'Deposit / top-up',clientName:'Client 2',clientCode:'PS-72',amount_cents:1000}
 ],
 privateSessions:[
  {entry_date:DAY,clientName:'Jana Bleibel',clientCode:'2',sessionFeeCents:3000,paidAtSessionCents:0},
  {entry_date:DAY,clientName:'Ali Akhdar',clientCode:'49',sessionFeeCents:2500,paidAtSessionCents:0}
 ],
 whishRows:[
  {entry_date:DAY,entry_type:'deposit',name:'Goods Sold',amount_cents:1180},
  {entry_date:DAY,entry_type:'deposit',name:'Basketball',amount_cents:1000},
  {entry_date:DAY,entry_type:'deposit',name:'Pickleball',amount_cents:400},
  {entry_date:DAY,entry_type:'withdrawal',name:'Whish withdrawal',amount_cents:200},
  {entry_date:'2026-10-20',entry_type:'deposit',name:'Old',amount_cents:900},
  {entry_date:DAY,entry_type:'deposit',name:'Voided',amount_cents:9999,voided_at:'x'}
 ],
 whishOpening:60,closingCash:null
});

test('Arabic sheet matches the numbered account structure without inventing missing cash values',()=>{
 const sheet=prepareArabicDailySheet(sample());
 assert.equal(sheet.dateArabic,'21 / 10 / 2026');
 assert.equal(sheet.amountRows.find(x=>x[0]==='ملعب بادل')[1],13400);
 assert.equal(sheet.amountRows.find(x=>x[0]==='ملعب باسكت')[1],1000);
 assert.equal(sheet.amountRows.find(x=>x[0]==='صف تدريب جمناستك')[1],10000);
 assert.deepEqual(sheet.amountRows.find(x=>x[0]==='طابات (2)'),['طابات (2)',2000,'701']);
 assert.deepEqual(sheet.amountRows.find(x=>x[0]==='جربات (3)'),['جربات (3)',1400,'701']);
 assert.ok(!sheet.amountRows.some(x=>x[0].includes(' / جربات')));
 assert.equal(sheet.amountRows.find(x=>x[0].includes('Client 1')&&x[0].includes('PS-42'))[2],'401');
 assert.equal(sheet.amountRows.find(x=>x[0].includes('Client 2')&&x[0].includes('PS-72'))[1],1000);
 assert.equal(sheet.trainingRows[0].clientName,'جانا بليبل');
 assert.equal(sheet.trainingRows[0].clientCode,'2');
 assert.equal(sheet.trainingRows[0].sessionFeeCents,3000);
 assert.equal(sheet.trainingRows[1].clientName,'علي أخضر');
 assert.equal(sheet.trainingRows[1].clientCode,'49');
 assert.equal(sheet.trainingRows[1].sessionFeeCents,2500);
 assert.equal(sheet.expenseRows.find(x=>x[0]==='مدرب')[2],'631');
 assert.equal(sheet.expenseRows.find(x=>x[0]==='مشتريات بوظة / ماء')[1],23900);
 assert.equal(sheet.whishDepositsToday,2580);
 assert.equal(sheet.walletBalance,3340);
 assert.equal(sheet.closingCash,null);
 assert.equal(sheet.goodsSold,null);
 assert.equal(sheet.totalGenerated,null);
 assert.ok(sheet.missingFields.includes('الصندوق القديم'));
 assert.ok(sheet.details.some(x=>x.identifier==='PS-42'));
 assert.ok(!sheet.details.some(x=>x.name==='Voided court'));
 assert.ok(!sheet.details.some(x=>x.name==='Yesterday'));
});

test('Arabic daily PDF renders separate balls and grips rows with each quantity and amount',()=>{
 const previousDocument=globalThis.document,printed=[];
 const context={
  save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(value){printed.push(String(value))}
 };
 try{
  globalThis.document={createElement:()=>({
   width:1346,height:1742,getContext:()=>context,
   toDataURL:()=>'data:image/jpeg;base64,/9j/2Q=='
  })};
  const sheet=prepareArabicDailySheet(sample());
  const ballsIndex=sheet.amountRows.findIndex(r=>r[0]==='طابات (2)');
  const gripsIndex=sheet.amountRows.findIndex(r=>r[0]==='جربات (3)');
  assert.equal(gripsIndex,ballsIndex+1,'Separate rows are adjacent');
  assert.equal(sheet.amountRows.length,18,'Original one-page income table size is preserved');
  const {pages}=makeArabicDailySheetPdf(sample());
  assert.equal(pages,1);
  for(const value of ['طابات (2)','جربات (3)','20','14'])
   assert.ok(printed.includes(value),'Missing balls/grips quantity or amount in rendered PDF: '+value);
  assert.ok(!printed.some(x=>x.includes(' / جربات')),'Combined line must not render');
 }finally{globalThis.document=previousDocument;}
});

test('Separated balls and grips rows aggregate transactions without changing day totals or overflowing data',()=>{
 const data=sample();
 data.rows.push(
  {entry_date:DAY,category:'balls',name:'Extra balls',amount_cents:750,quantity:3},
  {entry_date:DAY,category:'grips',name:'Extra grips',amount_cents:400,quantity:2},
  {entry_date:DAY,category:'balls',amount_cents:9999,quantity:7,voided_at:'x'},
  {entry_date:'2026-10-20',category:'grips',amount_cents:9999,quantity:9}
 );
 const sheet=prepareArabicDailySheet(data);
 assert.deepEqual(sheet.amountRows.find(x=>x[0]==='طابات (5)'),['طابات (5)',2750,'701']);
 assert.deepEqual(sheet.amountRows.find(x=>x[0]==='جربات (5)'),['جربات (5)',1800,'701']);
 assert.equal(sheet.ballsQuantity,5);
 assert.equal(sheet.gripsQuantity,5);
 assert.equal(sheet.receipts,32650,'Total income still includes both sales exactly once');
 assert.equal(sheet.amountRows.length,18);
 assert.equal(sheet.amountRows.find(x=>x[0].includes('Client 1'))[1],2500);
 assert.equal(sheet.amountRows.find(x=>x[0].includes('Client 2'))[1],1000);
 const empty=sample();
 empty.rows=empty.rows.filter(x=>!['balls','grips'].includes(x.category));
 const sheetEmpty=prepareArabicDailySheet(empty);
 assert.deepEqual(sheetEmpty.amountRows.find(x=>x[0]==='طابات (0)'),['طابات (0)',0,'701']);
 assert.deepEqual(sheetEmpty.amountRows.find(x=>x[0]==='جربات (0)'),['جربات (0)',0,'701']);
});

test('Arabic sheet derives Goods Sold from known daily cash and appends per-entry detail',()=>{
 const x=sample();
 x.closingCash=15000;
 const sheet=prepareArabicDailySheet(x);
 assert.equal(sheet.expenses,27500);
 // Received: 134+10+100+14+20+2+25+10 = $315.
 assert.equal(sheet.receipts,31500);
 assert.equal(sheet.totalGenerated,42500);
 assert.equal(sheet.goodsSold,11000);
 assert.equal(sheet.amountRows.find(x=>x[0]==='مبيع مشتريات')[1],11000);
 assert.equal(sheet.details.filter(x=>x.section==='دفعات المشتركين').length,2);
});

test('All Whish transactions are kept separate from the cash drawer',()=>{
 const original=sample(),sheet=prepareArabicDailySheet(original);
 const extra=sample();
 extra.whishRows.push({entry_date:DAY,entry_type:'deposit',name:'Extra Whish',amount_cents:20000});
 const changed=prepareArabicDailySheet(extra);
 assert.equal(sheet.receipts,changed.receipts);
 assert.equal(sheet.expenses,changed.expenses);
 assert.equal(sheet.goodsSold,changed.goodsSold);
 assert.equal(changed.walletBalance-sheet.walletBalance,20000);
});

test('Local PDF preserves overflow in letter-sized continuation pages without uploads',async()=>{
 const prev=globalThis.document;
 const calls=[];
 // This tiny JPEG payload is only for mocking the canvas API in the PDF unit test.
 const mockJpeg='data:image/jpeg;base64,/9j/2Q==';
 const fakeContext={
  save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(str){calls.push(String(str));}
 };
 try{
  globalThis.document={createElement(kind){
   assert.equal(kind,'canvas');
   return {getContext:()=>fakeContext,toDataURL:()=>mockJpeg,width:1346,height:1742};
  }};
  const x=sample();
  // All additional income entries must be rendered, even across pages.
  for(let i=0;i<95;i++)x.rows.push({entry_date:DAY,category:'other_income',name:'Extra '+i,amount_cents:100});
  const {pdf,pages}=makeArabicDailySheetPdf(x);
  assert.ok(pages>1);
  for(let i=0;i<95;i++)assert.ok(calls.some(label=>label==='Extra '+i||label.endsWith(' - Extra '+i)), 'Missing Extra '+i);
  assert.equal(pdf.type,'application/pdf');
  const data=Buffer.from(await pdf.arrayBuffer());
  const content=data.toString('latin1');
  assert.ok(content.startsWith('%PDF-1.4\n'));
  assert.ok(content.endsWith('%%EOF\n'));
  assert.match(content,/\/MediaBox \[0 0 612 792\]/);
  assert.ok(content.includes('/Count '+pages+' '));
  assert.match(content,/startxref\n\d+\n%%EOF/);
  assert.ok(calls.some(label=>label.includes('مبيعات في الصندوق')));
  assert.ok(calls.some(label=>label.includes('مجموع خروج صندوق وش')));
  assert.ok(calls.some(label=>label.includes('الصندوق القديم')));
  assert.ok(!calls.some(label=>label.includes('تفاصيل القيود النقدية')));
  assert.ok(!calls.some(label=>label.includes('تفاصيل صندوق وش')));
  assert.ok(!calls.some(label=>label.includes('توجد قيود إضافية في صفحات التفاصيل')));
 }finally{globalThis.document=prev;}
});

test('Download uses a browser-only Blob URL and never invokes an HTTP upload',()=>{
 const saved={document:globalThis.document,URL:globalThis.URL,setTimeout:globalThis.setTimeout};
 let name='',clicked=0,urlCreated=0;
 const ctx={
  save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},
  moveTo(){},lineTo(){},stroke(){},fillText(){}
 };
 try{
  globalThis.document={
   body:{append(){}},
   createElement(tag){
    if(tag==='canvas')return {getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742};
    return {set download(v){name=v},set href(v){},click(){clicked++},remove(){}};
   }
  };
  globalThis.URL={createObjectURL:()=>{urlCreated++;return 'blob:local'},revokeObjectURL(){}};
  globalThis.setTimeout=fn=>fn();
  const pages=downloadArabicDailySheet(sample());
  assert.equal(pages,1);
  assert.equal(clicked,1);
  assert.equal(urlCreated,1);
  assert.equal(name,'padel-on-daily-sheet-2026-10-21.pdf');
 }finally{
  globalThis.document=saved.document;
  globalThis.URL=saved.URL;
  globalThis.setTimeout=saved.setTimeout;
 }
});

test('Arabic daily sheet opens in a browser PDF tab instead of forcing a download',()=>{
 const saved={document:globalThis.document,URL:globalThis.URL,open:globalThis.open,setTimeout:globalThis.setTimeout};
 const opened=[],revoked=[];
 const ctx={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}};
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742})};
  globalThis.URL={createObjectURL:()=> 'blob:arabic-daily-sheet',revokeObjectURL:url=>revoked.push(url)};
  globalThis.open=(url,target)=>{opened.push([url,target]);return {opener:{}}};
  globalThis.setTimeout=fn=>fn();
  assert.equal(previewArabicDailySheet(sample()),1);
  assert.deepEqual(opened,[['blob:arabic-daily-sheet','_blank']]);
  assert.deepEqual(revoked,['blob:arabic-daily-sheet']);
 }finally{
  globalThis.document=saved.document;globalThis.URL=saved.URL;globalThis.open=saved.open;globalThis.setTimeout=saved.setTimeout;
 }
});

test('Arabic PDF preview explains when the browser blocks the new tab',()=>{
 const saved={document:globalThis.document,URL:globalThis.URL,open:globalThis.open};
 const ctx={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}};
 let revoked=0;
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742})};
  globalThis.URL={createObjectURL:()=> 'blob:blocked',revokeObjectURL:()=>revoked++};
  globalThis.open=()=>null;
  assert.throws(()=>previewArabicDailySheet(sample()),/Allow pop-ups/);
  assert.equal(revoked,1);
 }finally{globalThis.document=saved.document;globalThis.URL=saved.URL;globalThis.open=saved.open}
});

test('special named income and expense categories map only to their own lines',()=>{
 const x=sample();
 x.rows.push(
  {entry_date:DAY,category:'classes',amount_cents:2200},
  {entry_date:DAY,category:'pt_gym',amount_cents:1700},
  {entry_date:DAY,category:'gym_membership',amount_cents:2100},
  {entry_date:DAY,category:'padel_academy',amount_cents:2600},
  {entry_date:DAY,category:'pickleball_courts',amount_cents:1200},
  {entry_date:DAY,category:'other_income',name:'Basketball Academy',amount_cents:2900},
  {entry_date:DAY,category:'other_income',name:'Summer Course',amount_cents:3200},
  {entry_date:DAY,category:'other_income',name:'Shoes',amount_cents:1800},
  {entry_date:DAY,category:'other_income',name:'Unlisted Income',amount_cents:400},
  {entry_date:DAY,category:'racket_sold',name:'New racket',amount_cents:7000},
  {entry_date:DAY,category:'other_expense',name:'Family Debt',amount_cents:1400},
  {entry_date:DAY,category:'other_expense',name:'Stationery',amount_cents:320},
  {entry_date:DAY,category:'general_payment',amount_cents:500}
 );
 const sheet=prepareArabicDailySheet(x);
 const row=label=>sheet.amountRows.find(r=>r[0]===label);
 const paid=label=>sheet.expenseRows.find(r=>r[0]===label);
 assert.equal(row('ملعب بيكل بول')[1],1200);
 assert.equal(row('صف تدريب طابق أول')[1],2200);
 assert.equal(row('صف جم')[1],3800,'Retired membership revenue is included in Gym');
 assert.equal(row('اشتراك جم'),undefined);
 assert.equal(row('أكاديمية باسكت'),undefined);
 assert.equal(row('إيرادات أخرى')[1],2900,'Retired Basketball Academy remains in other income');
 assert.equal(row('اكاديمية بادل')[1],2600);
 assert.equal(sheet.amountRows.findIndex(r=>r[0]==='اكاديمية بادل'),sheet.amountRows.findIndex(r=>r[0]==='صف جم')+1);
 assert.deepEqual(sheet.amountRows.slice(0,4).map(r=>r[0]),['ملعب بادل','ملعب بيكل بول','ملعب باسكت','مبيع مشتريات']);
 assert.equal(row('دورة الصيف')[1],3200);
 assert.equal(row('أحذية')[1],1800);
 assert.equal(row('طاولة بينغ بونغ'),undefined);
 assert.equal(row('مبيع مشتريات')[1],null);
 assert.equal(paid('دين عائلة')[1],1400);
 assert.equal(paid('صرف متفرقات / نادي')[1],500);
 assert.equal(paid('Stationery')[1],320);
 assert.ok(sheet.details.some(r=>r.section==='إيرادات أخرى'&&r.name==='Unlisted Income'));
 assert.ok(sheet.details.some(r=>r.section==='بيع راكات'&&r.name==='New racket'));
 assert.equal(sheet.receipts,31500+2200+1700+2100+2600+1200+2900+3200+1800+400+7000);
 assert.equal(sheet.expenses,27500+1400+320+500);
});
test('extra client payments and miscellaneous entries survive overflow into details',()=>{
 const x=sample();
 for(let i=0;i<12;i++){
  x.privatePayments.push({entry_date:DAY,type:'Deposit / top-up',clientName:'Person '+i,clientCode:String(i+10),amount_cents:100+i});
  x.privateSessions.push({entry_date:DAY,clientName:'Training '+i,clientCode:String(100+i),sessionFeeCents:3000+i,paidAtSessionCents:0});
  x.rows.push({entry_date:DAY,category:'other_expense',name:'Expense '+i,amount_cents:500+i});
 }
 const sheet=prepareArabicDailySheet(x);
 assert.equal(sheet.amountRows.length,18);
 assert.equal(sheet.expenseRows.length,8);
 assert.equal(sheet.trainingRows.length,14);
 assert.ok(sheet.overflowIncome.length>0);
 assert.ok(sheet.overflowExpenses.length>0);
 assert.equal(sheet.overflowTraining.length,6);
 assert.ok(sheet.details.some(d=>d.section==='ساعات تدريب'&&d.identifier==='111'&&/[ء-ي]/.test(d.name)));
 assert.ok(sheet.details.some(d=>d.name==='Expense 11'));
 assert.ok(sheet.details.some(d=>d.name.includes('Person 11')));
});
test('Whish balance reflects the complete wallet, but its daily rows use selected date only',()=>{
 const x=sample();
 const old=prepareArabicDailySheet(x);
 x.whishRows.push({entry_date:'2026-10-22',entry_type:'deposit',name:'Later transfer',amount_cents:3000});
 const now=prepareArabicDailySheet(x);
 assert.equal(now.walletBalance,old.walletBalance+3000);
 assert.equal(now.whishDepositsToday,old.whishDepositsToday);
 assert.ok(!now.whishIn.some(e=>e.name==='Later transfer'));
 assert.equal(now.expenses,old.expenses);
 assert.equal(now.totalGenerated,old.totalGenerated);
});
test('PDF paints opening cash headers and only the prescribed bottom closing-cash value',async()=>{
 const save=globalThis.document;
 const paints=[];
 const ctx={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(value,x,y){paints.push({value:String(value),x,y});}};
 try{
  globalThis.document={createElement:()=>({
   width:1346,height:1742,getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q=='
  })};
  const x=sample();x.closingCash=15000;
  makeArabicDailySheetPdf(x);
  // Cash header: whole dollars display without decimals.
  assert.ok(paints.some(p=>p.value==='275'&&p.y===86));
  assert.ok(paints.some(p=>p.value==='425'&&p.y===86));
  // Closing cash only goes in نقداً بعد صرف اليوم on the right.
  assert.ok(paints.some(p=>p.value==='150'&&p.y===709&&p.x>300));
  assert.ok(!paints.some(p=>p.value==='150'&&p.y===709&&p.x<300));
  assert.ok(paints.some(p=>p.value==='جانا بليبل'));
  assert.ok(paints.some(p=>p.value==='علي أخضر'));
 }finally{globalThis.document=save;}
});

test('Whish overflowing groups remain in prepared data and render on a continuation page',async()=>{
 const sheetInput=sample();
 sheetInput.whishRows.push(
  {entry_date:DAY,entry_type:'deposit',name:'Goods Sold',amount_cents:300},
  {entry_date:DAY,entry_type:'deposit',name:'Other A',amount_cents:100},
  {entry_date:DAY,entry_type:'deposit',name:'Other B',amount_cents:200},
  {entry_date:DAY,entry_type:'deposit',name:'Other C',amount_cents:300}
 );
 const sheet=prepareArabicDailySheet(sheetInput);
 assert.equal(sheet.whishDetailPageRequired,true);
 assert.ok(sheet.whishDetails.length>sheet.whishIn.length+sheet.whishOut.length);
 assert.doesNotMatch(JSON.stringify(sheet.details),/Whish withdrawal/);
 assert.match(JSON.stringify(sheet.whishDetails),/Whish withdrawal/);
 const prev=globalThis.document,labels=[];
 const ctx={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(v){labels.push(String(v));}};
 try{
  globalThis.document={createElement:()=>({
   getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742
  })};
  const {pages}=makeArabicDailySheetPdf(sheetInput);
  assert.equal(pages,2);
  assert.ok(labels.some(v=>v.startsWith('تابع القيد:')));
  // Overflow continues as Whish boxes (not flat cash lines) on the extra page.
  assert.ok(labels.includes('تابع دخول صندوق وش'));
  for(const row of [...sheet.whishIn.slice(5),...sheet.whishOut.slice(4)])
   assert.ok(labels.includes(row.name), 'Overflow group must be printed: '+row.name);
  assert.ok(!labels.some(v=>v==='تفاصيل القيود النقدية'));
  assert.ok(!labels.some(v=>v==='تفاصيل صندوق وش'));
 }finally{globalThis.document=prev}
});

test('dedicated categories and older miscellaneous entries share their matching Arabic PDF rows',()=>{
 const x=sample();
 x.rows.push(
  {entry_date:DAY,category:'summer_camp',amount_cents:1200},
  {entry_date:DAY,category:'summer_camp',amount_cents:600},
  {entry_date:DAY,category:'shoes',amount_cents:2700},
  {entry_date:DAY,category:'basketball_academy',amount_cents:900},
  {entry_date:DAY,category:'family_debt',amount_cents:400},
  {entry_date:DAY,category:'family_debt',amount_cents:500},
  {entry_date:DAY,category:'other_income',name:'Summer Camp',amount_cents:200},
  {entry_date:DAY,category:'other_income',name:'Shoes',amount_cents:300},
  {entry_date:DAY,category:'other_income',name:'Basketball Academy',amount_cents:100},
  {entry_date:DAY,category:'other_expense',name:'Family Debt',amount_cents:250}
 );
 const sheet=prepareArabicDailySheet(x);
 assert.equal(sheet.amountRows.find(r=>r[0]==='دورة الصيف')[1],2000);
 assert.equal(sheet.amountRows.find(r=>r[0]==='أحذية')[1],3000);
 assert.equal(sheet.amountRows.find(r=>r[0]==='أكاديمية باسكت'),undefined);
 assert.equal(sheet.amountRows.find(r=>r[0]==='إيرادات أخرى')[1],1000);
 assert.equal(sheet.expenseRows.find(r=>r[0]==='دين عائلة')[1],1150);
 assert.equal(sheet.receipts,31500+1800+2700+900+600);
 assert.equal(sheet.expenses,27500+900+250);
 assert.ok(sheet.details.some(e=>e.section==='دورة الصيف'));
 assert.ok(sheet.details.some(e=>e.section==='أحذية'));
 assert.ok(sheet.details.some(e=>e.section==='إيرادات أخرى'&&e.name==='Basketball Academy')||sheet.details.some(e=>e.section==='إيرادات أخرى'&&e.name==='Academy'));
 assert.ok(sheet.details.some(e=>e.section==='دين عائلة'));
 assert.ok(!sheet.amountRows.some(e=>e[0]==='Summer Camp'||e[0]==='Shoes'));
});
test('Whish PDF converts Goods Sold and cash-box transfer only and keeps data independent',()=>{
 const input=sample();
 input.whishRows.push(
  {entry_date:DAY,entry_type:'deposit',name:'goods sold',amount_cents:175},
  {entry_date:DAY,entry_type:'deposit',name:'مبيع متفرقات',amount_cents:225},
  {entry_date:DAY,entry_type:'withdrawal',name:'Transfer from Whish to Miscellaneous Cash Box',amount_cents:560},
  {entry_date:DAY,entry_type:'withdrawal',name:'خروج إلى صندوق متفرقات',amount_cents:140},
  {entry_date:DAY,entry_type:'withdrawal',name:'Other withdrawal',amount_cents:300}
 );
 const before=JSON.parse(JSON.stringify(input));
 const sheet=prepareArabicDailySheet(input);
 assert.equal(sheet.whishIn.find(e=>e.name==='مبيع مشتريات').amount_cents,880);
 assert.equal(sheet.whishOut.find(e=>e.name==='خروج من Whish إلى Cash'),undefined);
 assert.equal(sheet.whishPdfDepositsToday,sheet.whishDepositsToday-700);
 assert.equal(sheet.whishPdfWithdrawalsToday,sheet.whishWithdrawalsToday-700);
 assert.ok(sheet.whishOut.some(e=>e.name==='Other withdrawal'));
 assert.ok(sheet.whishDetails.some(e=>e.name==='خروج من Whish إلى Cash'));
 assert.ok(!sheet.whishDetails.some(e=>e.name==='Transfer from Whish to Miscellaneous Cash Box'));
 assert.ok(!sheet.whishDetails.some(e=>e.name==='Goods Sold'));
 assert.ok(!sheet.details.some(e=>e.name==='خروج من Whish إلى Cash'));
 assert.deepEqual(input,before);
 const noWhish=prepareArabicDailySheet(sample());
 assert.equal(sheet.receipts,noWhish.receipts);
 assert.equal(sheet.expenses,noWhish.expenses);
 assert.equal(sheet.totalGenerated,noWhish.totalGenerated);
});

test('Training hours prefers corrected Arabic spelling but never changes client IDs or paid cash',()=>{
 const input=sample();
 input.privateSessions[0].clientArabicName='جنى بليبل';
 input.privateSessions[0].isNewClient=true;
 input.privateSessions[1].clientArabicName='';
 const prepared=prepareArabicDailySheet(input);
 assert.equal(prepared.trainingRows[0].clientName,'جنى بليبل (مشترك جديد)');
 assert.equal(prepared.trainingRows[1].clientName,'علي أخضر');
 assert.deepEqual(prepared.trainingRows.map(s=>[s.clientCode,s.sessionFeeCents]),[['2',3000],['49',2500]]);
 assert.equal(prepared.receipts,31500);
 assert.equal(prepared.whishDepositsToday,2580);
 assert.equal(prepared.details.filter(e=>e.section==='ساعات تدريب')[0].name,'جنى بليبل (مشترك جديد)');
});

test('Arabic PDF shows integer amounts without decimals and rounds fractional dollars to one decimal',()=>{
 const cases=[
  [null,''],[undefined,''],[0,'0'],[1,'0'],[4,'0'],[5,'0.1'],
  [9,'0.1'],[10,'0.1'],[14,'0.1'],[15,'0.2'],[95,'1'],
  [100,'1'],[104,'1'],[105,'1.1'],[124,'1.2'],[125,'1.3'],
  [12340,'123.4'],[12344,'123.4'],[12345,'123.5'],
  [12349,'123.5'],[12355,'123.6'],[12999,'130'],
  [100000,'1,000'],[-1005,'-10.1'],[-4,'0'],[-5,'-0.1']
 ];
 for(const [cents,shown] of cases)assert.equal(formatArabicPdfAmount(cents),shown);
});

test('Arabic PDF applies rounded optional decimal format to cash, Whish and training amounts',()=>{
 const prev=globalThis.document,shown=[];
 const ctx={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},
  moveTo(){},lineTo(){},stroke(){},fillText(v){shown.push(String(v))}};
 try{
  globalThis.document={createElement:()=>({
   getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742
  })};
  const x=sample();
  x.rows[0].amount_cents=13455;     // $134.55 -> 134.6
  x.rows[6].amount_cents=23905;     // $239.05 -> 239.1
  x.privateSessions[0].sessionFeeCents=3055; // $30.55 -> 30.6
  x.whishRows[0].amount_cents=1185; // $11.85 -> 11.9
  x.closingCash=15005;            // $150.05 -> 150.1
  makeArabicDailySheetPdf(x);
  for(const expected of ['134.6','239.1','30.6','11.9','150.1','100'])
   assert.ok(shown.includes(expected),'Expected rounded PDF amount '+expected);
  for(const raw of ['134.55','239.05','30.55','11.85','150.05','100.00'])
   assert.ok(!shown.includes(raw),'Unrounded amount leaked into PDF: '+raw);
  // Source cents stay unchanged for reconciliation even when the PDF rounds their display.
  const sheet=prepareArabicDailySheet(x);
  assert.equal(sheet.amountRows.find(r=>r[0]==='ملعب بادل')[1],13455);
  assert.equal(sheet.whishIn.find(r=>r.name==='مبيع مشتريات').amount_cents,1185);
  assert.equal(sheet.closingCash,15005);
 }finally{globalThis.document=prev}
});

test('One generated PDF Blob can be downloaded and reused for WhatsApp without rerendering or saving remotely',()=>{
 const before=globalThis.document,oldURL=globalThis.URL;
 const pixels={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},
  moveTo(){},lineTo(){},stroke(){},fillText(){}};
 const clicked=[],urls=[];
 try{
  globalThis.URL={createObjectURL:file=>{urls.push(file);return 'blob:local-file'},
   revokeObjectURL:()=>{}};
  globalThis.document={body:{append:()=>{}},createElement:tag=>
   tag==='canvas'?{getContext:()=>pixels,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742}:
   {click(){clicked.push(this.download)},remove(){}}};
  const result=makeArabicDailySheetPdf(sample());
  const fileName=downloadArabicPdfBlob(result.pdf,DAY);
  assert.equal(clicked.length,1);
  assert.equal(fileName,'padel-on-daily-sheet-'+DAY+'.pdf');
  assert.equal(urls[0],result.pdf);
  assert.equal(result.pdf.type,'application/pdf');
 }finally{globalThis.document=before;globalThis.URL=oldURL}
});

test('Arabic ledger number is anchored at 1150 on October 24, 2026',()=>{
 const expected=[
  ['2026-10-21',1147],
  ['2026-10-22',1148],
  ['2026-10-23',1149],
  ['2026-10-24',1150],
  ['2026-10-25',1151],
  ['2026-11-01',1158],
  ['2027-01-01',1219]
 ];
 for(const [day,number] of expected){
  assert.equal(arabicDailyEntryNumber(day),number,day);
  const sheet=prepareArabicDailySheet({...sample(),date:day});
  assert.equal(sheet.entryNumber,number);
  assert.ok(!sheet.missingFields.includes('رقم القيد'));
 }
 // Each export of the same date must have the same number, without storing a counter.
 assert.equal(arabicDailyEntryNumber('2026-10-23'),arabicDailyEntryNumber('2026-10-23'));
});

test('Arabic ledger numbers follow calendar days across leap days and reject invalid dates',()=>{
 const a=arabicDailyEntryNumber('2028-02-28');
 assert.equal(arabicDailyEntryNumber('2028-02-29'),a+1);
 assert.equal(arabicDailyEntryNumber('2028-03-01'),a+2);
 for(const invalid of ['','2026-02-30','2025-02-29','2026-13-01','2026-00-10','2026-10-32','2026-1-23']){
  assert.throws(()=>arabicDailyEntryNumber(invalid),/تاريخ المحاسبة غير صالح/);
 }
});

test('Arabic daily PDF prints the calculated entry number in its top-right header',()=>{
 const previousDocument=globalThis.document,painted=[];
 const context={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(value,x,y){painted.push({value:String(value),x,y});}};
 try{
  globalThis.document={createElement:()=>({
   width:1346,height:1742,getContext:()=>context,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q=='
  })};
  for(const [day,number] of [['2026-10-22',1148],['2026-10-23',1149],['2026-10-24',1150]]){
   painted.length=0;
   const {sheet,pages}=makeArabicDailySheetPdf({...sample(),date:day});
   assert.equal(sheet.entryNumber,number);
   assert.equal(pages,1);
   assert.ok(painted.some(item=>
    item.value==='رقم القيد: '+number && item.y===47 && item.x>500
   ),'PDF header should display entry number '+number+' for '+day);
   assert.ok(!painted.some(item=>item.value.includes('................')));
  }
 }finally{globalThis.document=previousDocument;}
});

test('Arabic PDF offsets Whish transfer larger than Goods Sold without changing actual accounting',()=>{
 const day='2026-10-25';
 const data={...sample(),date:day,rows:[],privatePayments:[],privateSessions:[],closingCash:45500,whishOpening:60,whishRows:[
  {entry_date:day,entry_type:'deposit',name:'Padel Courts',amount_cents:10500},
  {entry_date:day,entry_type:'deposit',name:'Goods Sold',amount_cents:2000},
  {entry_date:day,entry_type:'deposit',name:'goods sold',amount_cents:2470},
  {entry_date:day,entry_type:'deposit',name:'مشترك: مصطفى الدهان (91)',amount_cents:20000},
  {entry_date:day,entry_type:'withdrawal',name:'Transfer from Whish to Miscellaneous Cash Box',amount_cents:6500},
  {entry_date:day,entry_type:'withdrawal',name:'خروج إلى صندوق متفرقات',amount_cents:2500},
  {entry_date:'2026-10-24',entry_type:'deposit',name:'Goods Sold',amount_cents:10000},
  {entry_date:day,entry_type:'deposit',name:'Goods Sold',amount_cents:9900,voided_at:'void'}
 ]};
 const before=structuredClone(data),sheet=prepareArabicDailySheet(data);
 assert.equal(sheet.whishDepositsToday,34970);
 assert.equal(sheet.whishWithdrawalsToday,9000);
 assert.equal(sheet.whishPdfDepositsToday,30500);
 assert.equal(sheet.whishPdfWithdrawalsToday,4530);
 assert.equal(sheet.walletBalance,36030);
 assert.ok(!sheet.whishIn.some(x=>x.name==='مبيع مشتريات'));
 assert.equal(sheet.whishOut.find(x=>x.name==='خروج من Whish إلى Cash').amount_cents,4530);
 assert.equal(sheet.whishIn.find(x=>x.name==='Padel Courts').amount_cents,10500);
 assert.equal(sheet.whishIn.find(x=>x.name==='مشترك: مصطفى الدهان (91)').amount_cents,20000);
 assert.ok(sheet.whishDetails.some(x=>x.name==='مبيع مشتريات'&&x.amount_cents===2000));
 // The 45.30 left after the offset is Whish money in the drawer, not a sale.
 assert.equal(sheet.whishToCash,4530);
 assert.equal(sheet.goodsSold,40970);
 assert.equal(sheet.receipts,0);
 assert.deepEqual(data,before);
 assert.equal(sheet.whishIn.reduce((n,x)=>n+x.amount_cents,0),sheet.whishPdfDepositsToday);
 assert.equal(sheet.whishOut.reduce((n,x)=>n+x.amount_cents,0),sheet.whishPdfWithdrawalsToday);
});
test('Arabic PDF handles larger Goods Sold, equal values, or missing counterparty',()=>{
 const data=sample();
 data.whishRows=[
  {entry_date:DAY,entry_type:'deposit',name:'Goods Sold',amount_cents:9000},
  {entry_date:DAY,entry_type:'withdrawal',name:'Transfer from Whish to Miscellaneous Cash Box',amount_cents:4470},
  {entry_date:DAY,entry_type:'deposit',name:'Other deposit',amount_cents:200},
  {entry_date:DAY,entry_type:'withdrawal',name:'Other withdrawal',amount_cents:100}
 ];
 let sheet=prepareArabicDailySheet(data);
 assert.equal(sheet.whishIn.find(x=>x.name==='مبيع مشتريات').amount_cents,4530);
 assert.ok(!sheet.whishOut.some(x=>x.name==='خروج من Whish إلى Cash'));
 assert.equal(sheet.whishPdfDepositsToday,4730);
 assert.equal(sheet.whishPdfWithdrawalsToday,100);
 assert.equal(sheet.whishDepositsToday,9200);
 assert.equal(sheet.whishWithdrawalsToday,4570);
 data.whishRows[0].amount_cents=4470;
 sheet=prepareArabicDailySheet(data);
 assert.ok(!sheet.whishIn.some(x=>x.name==='مبيع مشتريات'));
 assert.ok(!sheet.whishOut.some(x=>x.name==='خروج من Whish إلى Cash'));
 assert.equal(sheet.whishPdfDepositsToday,200);
 assert.equal(sheet.whishPdfWithdrawalsToday,100);
 data.whishRows=data.whishRows.filter(x=>x.name!=='Transfer from Whish to Miscellaneous Cash Box');
 sheet=prepareArabicDailySheet(data);
 assert.equal(sheet.whishIn.find(x=>x.name==='مبيع مشتريات').amount_cents,4470);
 assert.equal(sheet.whishPdfDepositsToday,sheet.whishDepositsToday);
 assert.equal(sheet.whishPdfWithdrawalsToday,sheet.whishWithdrawalsToday);
});
test('Rendered Arabic PDF shows only the adjusted Whish totals, not the raw amounts',()=>{
 const data={...sample(),whishRows:[
  {entry_date:DAY,entry_type:'deposit',name:'Padel Courts',amount_cents:10500},
  {entry_date:DAY,entry_type:'deposit',name:'Goods Sold',amount_cents:4470},
  {entry_date:DAY,entry_type:'deposit',name:'مشترك: مصطفى الدهان (91)',amount_cents:20000},
  {entry_date:DAY,entry_type:'withdrawal',name:'Transfer from Whish to Miscellaneous Cash Box',amount_cents:9000}
 ]};
 const old=globalThis.document,paints=[];
 const context={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(value,x,y){paints.push({value:String(value),x,y})}};
 try{
  globalThis.document={createElement:()=>({
   width:1346,height:1742,getContext:()=>context,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q=='
  })};
  const result=makeArabicDailySheetPdf(data);
  assert.equal(result.pages,1);
  assert.equal(result.sheet.whishPdfDepositsToday,30500);
  assert.equal(result.sheet.whishPdfWithdrawalsToday,4530);
  assert.equal(result.sheet.whishDepositsToday,34970);
  assert.equal(result.sheet.whishWithdrawalsToday,9000);
  assert.ok(paints.some(x=>x.value==='305'&&x.y===524.5&&x.x>300));
  assert.ok(paints.some(x=>x.value==='45.3'&&x.y===524.5&&x.x<300));
  assert.ok(!paints.some(x=>x.value==='349.7'&&x.y===524.5));
  assert.ok(!paints.some(x=>x.value==='90'&&x.y===524.5));
  assert.ok(!paints.some(x=>x.value==='مبيع مشتريات'&&x.y>539&&x.y<655));
  assert.ok(paints.some(x=>x.value==='خروج من Whish إلى Cash'&&x.y>539&&x.y<655));
 }finally{globalThis.document=old}
});


test('retired PDF categories never take dedicated rows and still reconcile old receipts',()=>{
 const x=sample();
 x.closingCash=40000;
 x.rows.push(
  {entry_date:DAY,category:'gym_membership',amount_cents:2500,name:'Old Gym Subscription'},
  {entry_date:DAY,category:'pt_gym',amount_cents:1000,name:'Gym Training'},
  {entry_date:DAY,category:'basketball_academy',amount_cents:1800,name:'Historic Academy'}
 );
 const sheet=prepareArabicDailySheet(x);
 assert.equal(sheet.amountRows.find(r=>r[0]==='صف جم')[1],3500);
 assert.equal(sheet.amountRows.find(r=>r[0]==='إيرادات أخرى')[1],1800);
 assert.ok(!sheet.amountRows.some(r=>['اشتراك جم','أكاديمية باسكت'].includes(r[0])));
 assert.deepEqual(sheet.amountRows.slice(0,4).map(r=>r[0]),['ملعب بادل','ملعب بيكل بول','ملعب باسكت','مبيع مشتريات']);
 assert.equal(sheet.receipts,31500+2500+1000+1800);
 assert.equal(sheet.totalGenerated,67500);
 assert.equal(sheet.goodsSold,67500-sheet.receipts);
 assert.ok(sheet.details.some(r=>r.name==='Historic Academy'&&r.section==='إيرادات أخرى'));
 assert.ok(sheet.details.some(r=>r.name==='Old Gym Subscription'&&r.section==='صف جم'));
});

test('Training header total sums all daily session fees, not payments or previous dates',()=>{
 const x=sample();
 x.privateSessions.push(
  {entry_date:DAY,clientName:'Extra',sessionFeeCents:1525,paidAtSessionCents:1000},
  {entry_date:DAY,clientName:'Voided',sessionFeeCents:99999,voided_at:'x'},
  {entry_date:'2026-10-20',clientName:'Yesterday',sessionFeeCents:99999}
 );
 const before=prepareArabicDailySheet(sample());
 const sheet=prepareArabicDailySheet(x);
 assert.equal(sheet.trainingTotalCents,7025);
 assert.equal(sheet.receipts,before.receipts);
 assert.equal(sheet.expenses,before.expenses);
 for(let i=0;i<10;i++)x.privateSessions.push({entry_date:DAY,clientName:'Training '+i,sessionFeeCents:1000});
 assert.equal(prepareArabicDailySheet(x).trainingTotalCents,17025);
 assert.equal(prepareArabicDailySheet({...x,privateSessions:[]}).trainingTotalCents,0);
});
test('Training total is bold on white in the header amount column without adding a page',()=>{
 const previousDocument=globalThis.document,paints=[],fills=[];
 const ctx={save(){},restore(){},scale(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
  fillRect(x,y,w,h){fills.push({x,y,w,h,color:this.fillStyle});},
  fillText(value,x,y){paints.push({value:String(value),x,y,font:this.font,align:this.textAlign});}};
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742})};
  const {pages}=makeArabicDailySheetPdf(sample());
  assert.equal(pages,1);
  assert.ok(fills.some(f=>f.x===222&&f.y===303&&f.w===76&&f.h===31&&f.color==='#fff'));
  assert.ok(paints.some(p=>p.value==='55'&&p.x===260&&p.y===319&&p.align==='center'&&p.font.startsWith('bold ')));
  assert.ok(paints.some(p=>p.value==='ساعات تدريب'&&p.x===214&&p.y===319));
 }finally{globalThis.document=previousDocument;}
});

test('Cafeteria account receipts are excluded from the daily PDF and its wallet balance',()=>{
 const data=sample();const before=prepareArabicDailySheet(data);data.whishRows.push({entry_date:DAY,entry_type:'deposit',name:'Cafeteria account: Test',amount_cents:700,source_cafeteria_debt_entry_id:'d1'});const after=prepareArabicDailySheet(data);assert.deepEqual(after,before);
});


test('Whish accounting marks match the reference on totals, every row and balance',()=>{
 const previous=globalThis.document;
 const marks=[];
 const ctx={
  save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},
  lineTo(){},stroke(){},fillText(value,x,y){
   if((value==='C'||value==='D')&&y>=510&&y<654)marks.push([value,x,y]);
  }
 };
 try{
  globalThis.document={createElement(){return {getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742};}};
  for(const input of [sample(),{...sample(),whishRows:[]}]){
   marks.length=0;
   const {pages}=makeArabicDailySheetPdf(input);
   assert.equal(pages,1);
   const rows=Array.from({length:5},(_,i)=>550.5+i*23);
   assert.deepEqual(marks,[
    ['C',294,524.5],...rows.map(y=>['D',294,y]),
    ['D',578,524.5],...rows.map(y=>['C',578,y])
   ]);
  }
 }finally{globalThis.document=previous;}
});

test('scanned cafeteria sales land on the Arabic Goods Sold lines (cash, Whish part, family debt)',()=>{
 const base=sample();
 const plain=prepareArabicDailySheet(base);
 // What the barcode checkout writes: a Whish deposit named "Goods Sold" linked to the sale,
 // and a Family debt finance entry. The cash part is only in the cash count (closing cash).
 const withScans=prepareArabicDailySheet({...base,
  whishRows:[...base.whishRows,{entry_date:DAY,entry_type:'deposit',name:'Goods Sold',amount_cents:350,source_pos_sale_id:'s1'}],
  rows:[...base.rows,{entry_date:DAY,category:'family_debt',name:'Sale #3 (Staff, cost price): 2× Water',amount_cents:120}],
  closingCash:base.closingCash==null?null:base.closingCash});
 const goodsIn=s=>s.whishIn.find(r=>r.name==='مبيع مشتريات')?.amount_cents||0;
 assert.equal(goodsIn(withScans)-goodsIn(plain),350,'Whish part of a scanned sale prints as مبيع مشتريات');
 assert.ok(!withScans.whishIn.some(r=>/Goods Sold|Sale #/.test(r.name)),'no English sale names in the Whish box');
 const family=s=>s.expenseRows.find(r=>r[0]==='دين عائلة')?.[1]||0;
 assert.equal(family(withScans)-family(plain),120,'family-debt sales print on the دين عائلة line');
 if(plain.goodsSold!=null)assert.equal(withScans.goodsSold-plain.goodsSold,120,'cash Goods Sold (مبيع مشتريات) still comes from the cash count');
 assert.ok(withScans.amountRows.some(r=>r[0]==='مبيع مشتريات'));
});

test('main page keeps every blank printed line; every table continues as the same table on new pages',async()=>{
 const {paginateColumn}=await import('../lib/arabic-daily-pdf.js');
 const prev=globalThis.document;
 const pages=[];let current=null;
 const ctx={save(){},restore(){},scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(v){current.push(String(v));}};
 try{
  globalThis.document={createElement:()=>{current=[];pages.push(current);return {getContext:()=>ctx,toDataURL:()=>'data:image/jpeg;base64,/9j/2Q==',width:1346,height:1742};}};
  makeArabicDailySheetPdf(sample());
  const mainLabels=[...pages[0]];
  pages.length=0;
  const x=sample();
  for(let i=0;i<40;i++)x.rows.push({entry_date:DAY,category:'other_income',name:'Extra '+i,amount_cents:100});
  for(let i=0;i<30;i++)x.rows.push({entry_date:DAY,category:'other_expense',name:'Spend '+i,amount_cents:100});
  for(let i=0;i<20;i++)x.privateSessions.push({...x.privateSessions[0],id:'s'+i,clientName:'Trainee '+i,clientCode:'T'+i,sessionFeeCents:2000});
  for(let i=0;i<40;i++)x.whishRows.push({entry_date:DAY,entry_type:'deposit',name:'Client '+i,amount_cents:100+i});
  for(let i=0;i<10;i++)x.whishRows.push({entry_date:DAY,entry_type:'withdrawal',name:'Payout '+i,amount_cents:50+i});
  const {pages:count,sheet}=makeArabicDailySheetPdf(x);
  assert.equal(count,pages.length);
  // Every fixed label of the normal main page is still printed (no blank line removed).
  for(const label of mainLabels.filter(v=>!/^[\d.,\s-]+$/.test(v)))assert.ok(pages[0].includes(label),'Main page lost: '+label);
  const rest=pages.slice(1).flat();
  for(const title of ['تابع مبيعات في الصندوق','تابع شراء من الصندوق','تابع ساعات تدريب','تابع دخول صندوق وش','تابع خروج صندوق وش'])
   assert.ok(rest.includes(title),'Missing continued table '+title);
  const all=pages.flat();
  for(const r of sheet.overflowIncome)assert.ok(rest.includes(r[0]),'Missing income '+r[0]);
  for(const r of sheet.overflowExpenses)assert.ok(rest.includes(r[0]),'Missing expense '+r[0]);
  for(const r of sheet.overflowTraining)assert.ok(rest.includes(r.clientName),'Missing training '+r.clientName);
  for(const r of [...sheet.whishIn.slice(5),...sheet.whishOut.slice(4)])assert.ok(rest.includes(r.name),'Missing Whish '+r.name);
  for(let i=0;i<40;i++)assert.ok(all.includes('Extra '+i));
  // Pagination never overflows the page and never drops a row.
  const sections=[{title:'A',rows:Array.from({length:70},(_,i)=>i)},{title:'B',rows:Array.from({length:5},(_,i)=>i)}];
  const split=paginateColumn(sections);
  assert.equal(split.flat().reduce((n,p)=>n+p.rows.length,0),75);
  for(const page of split)for(const part of page)assert.ok(part.y+29+part.rows.length*23<=770);
 }finally{globalThis.document=prev;}
});

test('Whish money moved to the cash box prints on its own cash line, not inside Goods Sold',()=>{
 const LABEL='خروج من Whish إلى Cash';
 const transfer=cents=>({entry_date:DAY,entry_type:'withdrawal',name:'Transfer from Whish to Miscellaneous Cash Box',amount_cents:cents});
 const goods=s=>s.amountRows.find(r=>r[0]==='مبيع مشتريات')[1];
 const line=s=>s.amountRows.find(r=>r[0]===LABEL);
 const cashTotal=s=>[...s.amountRows,...s.overflowIncome].reduce((n,r)=>n+Number(r[1]||0),0);
 const before=prepareArabicDailySheet({...sample(),closingCash:15000});
 assert.equal(line(before),undefined,'No line on days without a transfer');
 // Sample day: 11.80 Goods Sold by Whish. Moving 50 leaves 38.20 that is not a sale.
 const input={...sample(),closingCash:20000};
 input.whishRows.push(transfer(5000));
 const sheet=prepareArabicDailySheet(input);
 assert.deepEqual(line(sheet),[LABEL,3820,'']);
 assert.equal(sheet.whishOut.find(r=>r.name==='خروج من Whish إلى Cash').amount_cents,3820,'Same amount as the Whish box');
 assert.equal(goods(sheet),goods(before)+1180,'Goods Sold grows only by the part sold through Whish');
 assert.equal(sheet.totalGenerated,42500+5000);
 assert.equal(cashTotal(sheet),sheet.totalGenerated,'Lines still add up to the printed cash total');
 assert.equal(sheet.amountRows.length,18);
 assert.deepEqual(sheet.amountRows.slice(0,12).map(r=>r[0]),before.amountRows.slice(0,12).map(r=>r[0]),'Printed lines keep their place');
 assert.equal(sheet.receipts,before.receipts);
 // A transfer fully covered by Whish Goods Sold leaves nothing to print.
 const covered={...sample(),closingCash:16180};
 covered.whishRows.push(transfer(1180));
 assert.equal(line(prepareArabicDailySheet(covered)),undefined);
 assert.equal(prepareArabicDailySheet(covered).goodsSold,before.goodsSold+1180);
 // Without a cash count the transfer is known but Goods Sold stays blank.
 const open=sample();open.whishRows.push(transfer(5000));
 assert.equal(line(prepareArabicDailySheet(open))[1],3820);
 assert.equal(goods(prepareArabicDailySheet(open)),null);
});

test('Arabic PDF wording: Goods Sold and Whish-to-cash read the same in the Cash and Whish sections',()=>{
 const GOODS='مبيع مشتريات',MOVED='خروج من Whish إلى Cash';
 // Old saved names, English or Arabic, all print with the new wording.
 for(const [goods,transfer] of [['Goods Sold','Transfer from Whish to Miscellaneous Cash Box'],['مبيع متفرقات','خروج إلى صندوق متفرقات']]){
  const input={...sample(),closingCash:20000,whishRows:[
   {entry_date:DAY,entry_type:'deposit',name:goods,amount_cents:1000},
   {entry_date:DAY,entry_type:'withdrawal',name:transfer,amount_cents:5000}]};
  const sheet=prepareArabicDailySheet(input);
  assert.ok(sheet.amountRows.some(r=>r[0]===GOODS));
  assert.deepEqual(sheet.amountRows.find(r=>r[0]===MOVED),[MOVED,4000,'']);
  assert.deepEqual(sheet.whishOut,[{name:MOVED,amount_cents:4000}]);
  assert.deepEqual(sheet.whishDetails.map(r=>r.name),[GOODS,MOVED]);
  input.whishRows.pop();
  assert.deepEqual(prepareArabicDailySheet(input).whishIn,[{name:GOODS,amount_cents:1000}]);
  assert.doesNotMatch(JSON.stringify(sheet),/مبيع متفرقات|صندوق متفرقات/);
 }
});

test('Padel Academy and Summer Course lines print only when they have an amount',()=>{
 const ACADEMY='اكاديمية بادل',SUMMER='دورة الصيف';
 const names=s=>s.amountRows.map(r=>r[0]);
 const empty=prepareArabicDailySheet(sample());
 assert.ok(!names(empty).includes(ACADEMY)&&!names(empty).includes(SUMMER));
 assert.equal(empty.amountRows.length,18);
 const input=sample();
 input.rows.push({entry_date:DAY,category:'padel_academy',name:'Academy',amount_cents:4000},
  {entry_date:DAY,category:'other_income',name:'Summer Course',amount_cents:2500});
 const sheet=prepareArabicDailySheet(input);
 assert.deepEqual(sheet.amountRows.find(r=>r[0]===ACADEMY),[ACADEMY,4000,'701']);
 assert.deepEqual(sheet.amountRows.find(r=>r[0]===SUMMER),[SUMMER,2500,'701']);
 assert.equal(names(sheet).indexOf(ACADEMY),names(sheet).indexOf('صف جم')+1,'Keeps its usual place');
 assert.equal(sheet.amountRows.length,18);
 assert.equal(sheet.receipts,empty.receipts+6500);
});
