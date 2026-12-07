import test from 'node:test';
import assert from 'node:assert/strict';
import {reportCSV,reportXLSX,selectedSections,reportFilename,col,section,usd,displayValue,comparisonSection,whishTransactionSection,comparisonExportReady} from '../lib/report-export.js';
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

test('comparison-only exports include both exact periods and separate individual Whish payments',async()=>{
 const t={start:'2026-11-01',end:'2026-11-30',whishDeposits:1250,whishWithdrawals:400,whishTransactions:[{date:'2026-11-02',description:'Court <A>',source:'Court payment',type:'deposit',amountCents:1250},{date:'2026-11-03',description:'Transfer',source:'Manual wallet entry',type:'withdrawal',amountCents:400}]};
 for(const mode of ['daily','weekly','monthly']){
  const doc={...sample,mode,comparison:{start:t.start,end:t.end},sections:[comparisonSection([{label:'Whish deposits',kind:'money',primary:2000,comparison:1250}],'Selected','Compared'),whishTransactionSection(t,{comparison:true})]};
  const csv=reportCSV(doc);assert.match(csv,/"Comparison start","Comparison end"/);assert.match(csv,/"2026-11-01","2026-11-30"/);assert.match(csv,/Court <A>/);assert.match(csv,/"Deposit \(USD\)","12.5","USD"/);
  assert.match(reportFilename(doc,'pdf'),/-vs-2026-11-01-to-2026-11-30\.pdf$/);
  const files=unzipStored(new Uint8Array(await reportXLSX(doc).arrayBuffer()));assert.match(files['xl/workbook.xml'],/Compared Whish transactions/);assert.match(files['xl/worksheets/sheet2.xml'],/Court &lt;A&gt;/);
 }
 const ready={enabled:true,loading:false,primary:{},compared:{},primaryCash:{},comparedCash:{}};
 assert.equal(comparisonExportReady(ready),true);for(const key of ['primary','compared','primaryCash','comparedCash','enabled'])assert.equal(comparisonExportReady({...ready,[key]:null}),false);
 assert.equal(comparisonExportReady({...ready,loading:true}),false);
});
