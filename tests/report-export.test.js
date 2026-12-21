import test from 'node:test';
import assert from 'node:assert/strict';
import {reportCSV,reportXLSX,selectedSections,reportFilename,col,section,usd,displayValue,comparisonSection,whishTransactionSection,comparisonExportReady,fullComparisonSections,accountPaymentSection} from '../lib/report-export.js';
const sample={mode:'weekly',start:'2026-12-07',end:'2026-12-13',generated:'07/12/2026, 14:00',sections:[
 section('summary','Executive summary',[col('Metric'),col('Value','number'),col('Unit')],[['Goods Sold',-12.34,'USD'],['Days',3,'days']],'Missing counts excluded.'),
 section('detail','Daily cash breakdown',[col('Date','date'),col('Name'),col('Amount','usd')],[['2026-12-07','=HYPERLINK("bad")',-1.25],['2026-12-08','عميل',null]])]};
test('all formats use one snapshot and section selections reject empty sets',()=>{
 assert.deepEqual(selectedSections(sample,['detail']).sections.map(s=>s.id),['detail']);
 assert.throws(()=>selectedSections(sample,[]),/at least one/);
 assert.equal(reportFilename(sample,'xlsx'),'Padel-On-weekly-2026-12-07-to-2026-12-13.xlsx');
 assert.equal(usd(null),null);assert.equal(usd(-1234),-12.34);assert.equal(displayValue(null,col('Money','usd')),'Not available');
});
test('CSV is rectangular UTF-8, formula-safe and preserves negative numeric values',()=>{
 const csv=reportCSV(sample);
 assert.ok(csv.startsWith('\ufeff"Report start"'));
 assert.match(csv,/"Goods Sold"/);assert.match(csv,/"-12.34","USD"/);
 assert.match(csv,/"-1.25","USD"/);assert.match(csv,/"'=HYPERLINK\(""bad""\)"/);
 assert.match(csv,/عميل/);assert.match(csv,/"Amount","","USD"/);
});
function unzipStored(bytes){
 const files={},v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder();let p=0;
 while(v.getUint32(p,true)===0x04034b50){
  const size=v.getUint32(p+18,true),n=v.getUint16(p+26,true),x=v.getUint16(p+28,true);
  const name=dec.decode(bytes.slice(p+30,p+30+n));const start=p+30+n+x;files[name]=dec.decode(bytes.slice(start,start+size));p=start+size;
 }
 assert.equal(v.getUint32(p,true),0x02014b50);return files;
}
test('Excel is a real OOXML workbook with typed money, freeze panes, filter and safe inline text',async()=>{
 const blob=reportXLSX(sample);assert.equal(blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 const files=unzipStored(new Uint8Array(await blob.arrayBuffer()));
 assert.ok(files['[Content_Types].xml']);assert.match(files['xl/workbook.xml'],/Executive summary/);
 assert.match(files['xl/worksheets/sheet1.xml'],/r="B5" s="5"><v>-12.34<\/v>/);
 assert.match(files['xl/worksheets/sheet2.xml'],/r="C5" s="5"><v>-1.25<\/v>/);
 assert.match(files['xl/worksheets/sheet2.xml'],/state="frozen"/);assert.match(files['xl/worksheets/sheet2.xml'],/autoFilter ref="A4:C6"/);
 assert.match(files['xl/worksheets/sheet2.xml'],/r="C6" s="4"\/>/);
 assert.match(files['xl/worksheets/sheet2.xml'],/t="inlineStr"/);assert.doesNotMatch(files['xl/worksheets/sheet2.xml'],/<f>/);
 assert.match(files['xl/worksheets/sheet2.xml'],/عميل/);
});

test('standalone reports group Whish payments in every period mode; comparisons retain totals and dates',async()=>{
 const t={start:'2026-11-01',end:'2026-11-30',whishDeposits:1250,whishWithdrawals:400,whishTransactions:[{date:'2026-11-02',description:'Court <A>',source:'Court payment',type:'deposit',amountCents:750},{date:'2026-11-03',description:'court <a>',source:'Manual wallet entry',type:'deposit',amountCents:500},{date:'2026-11-03',description:'Transfer',source:'Manual wallet entry',type:'withdrawal',amountCents:400}]};
 for(const mode of ['daily','weekly','monthly']){
  const ledger=whishTransactionSection(t);
  const wallet=section('whish','Whish wallet',[col('Movement'),col('Amount','usd')],[['Deposits',12.5],['Withdrawals',4],['Net movement',8.5]]);
  const single={...sample,mode,sections:[wallet,ledger]};
  const csv=reportCSV(single);assert.match(csv,/Court <A>/);assert.match(csv,/"Amount \(USD\)","12.5","USD"/);assert.match(csv,/"Direction","Money in"/);assert.doesNotMatch(csv,/Transfer|2026-11-02|Not available/);assert.deepEqual(ledger.rows,[['Court <A>','Money in',2,12.5],['Withdrawal','Money out',1,4]]);
  const files=unzipStored(new Uint8Array(await reportXLSX(single).arrayBuffer()));assert.match(files['xl/workbook.xml'],/Whish payment summary/);assert.match(files['xl/worksheets/sheet2.xml'],/Court &lt;A&gt;/);
  const metadata={...sample,mode,comparison:{start:t.start,end:t.end}};
  const overview=comparisonSection([{label:'Whish deposits',kind:'money',primary:2000,comparison:1250}],'Selected','Compared');
  const doc={...metadata,sections:fullComparisonSections([wallet,ledger],[wallet,ledger],overview,metadata)};
  assert.deepEqual(doc.sections.map(s=>s.id),['comparison','whish','compared-whish']);
  const compareCSV=reportCSV(doc);assert.match(compareCSV,/"Comparison start","Comparison end"/);assert.match(compareCSV,/"2026-11-01","2026-11-30"/);assert.match(compareCSV,/Whish deposits/);assert.doesNotMatch(compareCSV,/Court <A>|Whish payment summary|Transfer/);
  assert.match(reportFilename(doc,'pdf'),/-vs-2026-11-01-to-2026-11-30\.pdf$/);
  const compareFiles=unzipStored(new Uint8Array(await reportXLSX(doc).arrayBuffer()));assert.doesNotMatch(Object.values(compareFiles).join(' '),/Court &lt;A&gt;|Whish payment summary|Compared Whish transactions/);
 }
 const ready={enabled:true,loading:false,primary:{},compared:{},primaryCash:{},comparedCash:{}};
 assert.equal(comparisonExportReady(ready),true);for(const key of ['primary','compared','primaryCash','comparedCash','enabled'])assert.equal(comparisonExportReady({...ready,[key]:null}),false);
 assert.equal(comparisonExportReady({...ready,loading:true}),false);
});

test('full comparisons include all original sections except detailed Whish ledgers and shared live balances, with item-level deltas',async()=>{
 const metadata={mode:'monthly',start:'2026-12-01',end:'2026-12-31',generated:'now',comparison:{start:'2026-11-01',end:'2026-11-30'}};
 const sections=(v)=>[
  section('summary','Executive summary',[col('Metric'),col('Value','number'),col('Unit')],[['Income',v,'USD']]),
  section('daily','Daily cash breakdown',[col('Date')],[[v===100?'2026-12-01':'2026-11-01']]),
  section('categories','Income and expenses',[col('Category'),col('Type'),col('Total','usd')],[['Padel','Income',v],...(v===100?[['Only selected','Income',10]]:[])]),
  section('whish','Whish wallet',[col('Metric'),col('Value','usd')],[['Net',v]]),
  section('whish-details','Whish transaction details',[col('Description')],[[v===100?'Selected entry':'Compared entry']]),
  section('team','Team benefits',[col('Member'),col('Category'),col('Logged'),col('Free'),col('Half'),col('Used')],[['Demo','Team',v/10,1,2,3]]),
  section('matches','Match register',[col('Match')],[['Match '+v]]),
  section('club','Club financial overview',[col('Metric'),col('Amount','usd')],[['Charges',v],['Missing',null]]),
  section('accounts','Current account balances',[col('Balance')],[['Live']]),
  section('matchmaking','Matchmaking',[col('Name'),col('Games'),col('Revenue'),col('Rule'),col('Commission')],[['Demo',2,v,'Fixed',v/5],['Total',2,v,'',v/5]])
 ];
 const a=sections(100),b=sections(40),overview=comparisonSection([],'Dec','Nov');
 const result=fullComparisonSections(a,b,overview,metadata),doc={...metadata,sections:result};
 assert.equal(result.filter(s=>s.periodRole?.startsWith('Selected')).length,8);
 assert.equal(result.filter(s=>s.periodRole?.startsWith('Compared')).length,8);
 assert.equal(result.filter(s=>s.id==='accounts').length,1);
 assert.deepEqual(result.find(s=>s.id==='compare-categories').rows.find(r=>r[0]==='Padel · Income').slice(2),[100,40,60,'USD']);
 assert.deepEqual(result.find(s=>s.id==='compare-categories').rows.find(r=>r[0]==='Only selected · Income').slice(2),[10,0,10,'USD']);
 assert.deepEqual(result.find(s=>s.id==='compare-club').rows.find(r=>r[0]==='Missing').slice(2),[null,null,null,'USD']);
 assert.ok(!result.some(s=>['whish-details','whish-compare','compared-whish-details'].includes(s.id)));assert.ok(result.some(s=>s.id==='whish')&&result.some(s=>s.id==='compared-whish'));
 assert.equal(result.find(s=>s.id==='compare-matchmaking').rows.length,3);
 assert.ok(selectedSections(doc,['compared-daily']).comparison);
 const csv=reportCSV(doc);assert.match(csv,/Section period/);assert.doesNotMatch(csv,/Selected entry|Compared entry/);
 const files=unzipStored(new Uint8Array(await reportXLSX(doc).arrayBuffer()));
 const names=[...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(names).size,names.length);assert.ok(names.every(n=>n.length<=31));
 assert.ok(names.includes('A - Executive summary')&&names.includes('B - Executive summary'));
});

test('Account payment method section exports numeric channel totals and comparison deltas',async()=>{
 const doc={...sample,comparison:{start:'2026-11-30',end:'2026-12-06'}};
 const a=accountPaymentSection([{name:'Private balance top-ups',cash:1000,whish:90800,unknown:0,total:91800}]);
 const b=accountPaymentSection([{name:'Private balance top-ups',cash:0,whish:80000,unknown:0,total:80000}]);
 const sections=fullComparisonSections([a],[b],comparisonSection([],'A','B'),doc);
 assert.deepEqual(sections.find(s=>s.id==='compare-account-payments').rows.find(r=>r[1]==='Whish').slice(2),[908,800,108,'USD']);
 assert.match(reportCSV({...doc,sections}),/Account payment methods/);
 const files=unzipStored(new Uint8Array(await reportXLSX({...doc,sections}).arrayBuffer()));assert.match(files['xl/workbook.xml'],/Account payment comparison/);
});
