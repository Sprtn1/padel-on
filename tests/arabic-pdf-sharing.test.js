import test from 'node:test';
import assert from 'node:assert/strict';
import {arabicPdfShareFile,canShareArabicPdf,shareArabicPdfFile} from '../lib/arabic-daily-pdf.js';
import {createCafeteriaFinances as createCafeteriaFinancesReal} from '../lib/cafeteria-finances.js';
import {mockWhishBalances} from './whish-balance-mock.js';
const createCafeteriaFinances=options=>createCafeteriaFinancesReal(mockWhishBalances(options));
const day='2026-12-18';
const pdf=()=>new Blob(['%PDF-1.4 synthetic fixture'],{type:'application/pdf'});
test('Native sharing passes the original PDF bytes and dated filename without URLs',async()=>{
 const blob=pdf(),file=arabicPdfShareFile(blob,day),calls=[];
 const nav={canShare:({files})=>files[0]===file,share:async payload=>{calls.push(payload);}};
 assert.equal(file.name,'padel-on-daily-sheet-'+day+'.pdf');
 assert.equal(file.type,'application/pdf');
 assert.equal(await file.text(),await blob.text());
 assert.equal(canShareArabicPdf(file,nav),true);
 const promise=shareArabicPdfFile(file,nav);
 assert.equal(calls.length,1);
 assert.deepEqual(calls,[{files:[file]}]);
 assert.equal(await promise,'handed-off');
});
test('Unsupported, cancelled and rejected native shares do not claim a send',async()=>{
 const file=arabicPdfShareFile(pdf(),day);
 assert.equal(arabicPdfShareFile(pdf(),day,null),null);
 assert.equal(await shareArabicPdfFile(file,{}),'unsupported');
 assert.equal(await shareArabicPdfFile(file,{canShare:()=>false,share:()=>{throw Error('unexpected');}}),'unsupported');
 assert.equal(await shareArabicPdfFile(file,{canShare:()=>true,share:async()=>{throw Object.assign(Error('cancel'),{name:'AbortError'});}}),'cancelled');
 assert.equal(await shareArabicPdfFile(file,{canShare:()=>true,share:async()=>{throw Error('blocked');}}),'unavailable');
});
test('Prepare once, share twice and use download fallback without another API read',async()=>{
 const calls=[],generated=[],shares=[],downloads=[],web=[];
 let pending=[],signedIn=true;
 const finance=createCafeteriaFinances({
  api:{getSession:()=>signedIn?{access_token:'fixture'}:null,listAll:async table=>{calls.push(table);return [];},rpc:async name=>{calls.push(name);return pending;}},
  heading:()=>'',icon:()=>'',amount:String,today:()=>day,addDays:(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);},rerender:()=>{},toast:()=>{},isAdmin:()=>false,
  desktopWhatsApp:()=>true,openPdfWhatsAppWeb:()=>web.push('opened'),prepareArabicPdf:input=>{generated.push(input);return {pdf:pdf(),pages:1};},makeArabicShareFile:arabicPdfShareFile,canShareArabicPdf:()=>true,shareArabicPdf:async file=>{shares.push(file);return 'handed-off';},downloadArabicPdf:(blob,date)=>downloads.push({blob,date})
 });
 const action=name=>finance.action({dataset:{action:name}});
 await finance.load();
 const before=calls.length;
 await action('cafe-pdf-share-menu');assert.equal(calls.length,before);
 await action('cafe-prepare-pdf-share');assert.equal(generated.length,1);assert.equal(generated[0].date,day);
 const verified=calls.length;assert.ok(verified>before);
 assert.match(finance.page(),/Download &amp; open WhatsApp Web/);
 await action('cafe-share-pdf-web');assert.deepEqual(web,['opened']);assert.equal(downloads.length,1);
 await action('cafe-share-pdf-native');await action('cafe-share-pdf-native');await action('cafe-share-pdf-download');
 assert.equal(calls.length,verified);assert.equal(shares.length,2);assert.equal(shares[0],shares[1]);assert.equal(downloads[0].date,day);
 await finance.load(true);await assert.rejects(action('cafe-share-pdf-native'),/Prepare the current PDF again/);
 pending=[{client:'Fixture',date:day,start:'12:00'}];await finance.load(true);
 await assert.rejects(action('cafe-prepare-pdf-share'),/Wait for the financial records/);
 finance.cancelPdfShare();signedIn=false;
 await assert.rejects(action('cafe-share-pdf-download'),/Prepare the current PDF again/);
});
