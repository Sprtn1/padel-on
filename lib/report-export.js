// All exports are local, immutable snapshots of the same already-loaded report.
import {pdfFromCanvasPages} from './arabic-daily-pdf.js';
import {whishReportGroups} from './club-finance-insights.js';
export const REPORT_FORMATS=Object.freeze(['pdf','xlsx','csv']);
const html=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const xml=x=>html(String(x??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,''));
const utf8=new TextEncoder();
export const usd=c=>c===null||c===undefined?null:Number(c)/100;
export const col=(label,type='text',width=1)=>({label,type,width});
export function section(id,title,columns,rows,note=''){return {id,title,columns,rows,note};}
export function selectedSections(doc,ids){
 const chosen=doc.sections.filter(s=>ids.includes(s.id));
 if(!chosen.length)throw Error('Select at least one report section.');
 return {...doc,comparison:chosen.some(s=>s.id==='comparison'||s.id==='whish-compare'||s.periodRole||s.id.startsWith('compare-'))?doc.comparison:undefined,sections:chosen};
}
const numberFormat=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
export function reportColumn(s,row,j){const c=s.columns[j];return c.type==='number'&&row.at(-1)==='USD'?{...c,type:'usd'}:c;}
export function displayValue(v,c){return v===null||v===undefined?(c.type==='percent'?'—':'Not available'):c.type==='usd'&&typeof v==='number'?(v<0?'−'+numberFormat.format(-v):numberFormat.format(v)):c.type==='percent'&&typeof v==='number'?v.toFixed(1)+'%':String(v);}
export function reportFilename(doc,format){return 'Padel-On-'+doc.mode+'-'+doc.start+'-to-'+doc.end+(doc.comparison?'-vs-'+doc.comparison.start+'-to-'+doc.comparison.end:doc.sections.some(s=>s.id==='comparison')?'-comparison':'')+'.'+format;}
const csvCell=v=>{
 let s=String(v??'');
 // Numbers remain numbers, including negative amounts; untrusted text cannot execute formulas.
 if(typeof v!=='number'&&/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
};
export function reportCSV(doc){
 const rows=[['Report start','Report end','Generated Beirut','Section','Section note','Record number','Field','Value','Unit']];
 for(const s of doc.sections){
  if(!s.rows.length)rows.push([doc.start,doc.end,doc.generated,s.title,s.note,0,'Status','No records','text']);
  s.rows.forEach((r,i)=>s.columns.forEach((c,j)=>{
   const v=r[j],type=reportColumn(s,r,j).type;
   rows.push([doc.start,doc.end,doc.generated,s.title,s.note,i+1,c.label,v??'',type==='usd'?'USD':type==='number'?'count':type==='date'?'ISO date':'text']);
  }));
 }
 if(doc.comparison){rows[0].push('Comparison start','Comparison end','Section period');let offset=1;for(const s of doc.sections){const count=s.rows.length?s.rows.length*s.columns.length:1;for(const row of rows.slice(offset,offset+count))row.push(doc.comparison.start,doc.comparison.end,s.periodRole||'Comparison / shared');offset+=count;}}
 return '\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
// Small standards-compliant ZIP writer (stored entries, CRC32); no remote library or data transfer.
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(b){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function zipStored(files){
 const chunks=[],directory=[];let offset=0,size=0;
 for(const [name,data] of Object.entries(files)){
  const n=utf8.encode(name),b=typeof data==='string'?utf8.encode(data):data,crc=crc32(b);
  const local=new Uint8Array(30+n.length),v=new DataView(local.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);local.set(n,30);
  const central=new Uint8Array(46+n.length),z=new DataView(central.buffer);
  z.setUint32(0,0x02014b50,true);z.setUint16(4,20,true);z.setUint16(6,20,true);z.setUint16(8,0x800,true);z.setUint16(14,33,true);z.setUint32(16,crc,true);z.setUint32(20,b.length,true);z.setUint32(24,b.length,true);z.setUint16(28,n.length,true);z.setUint32(42,offset,true);central.set(n,46);
  chunks.push(local,b);directory.push(central);offset+=local.length+b.length;size+=central.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);
 v.setUint32(0,0x06054b50,true);v.setUint16(8,directory.length,true);v.setUint16(10,directory.length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);
 return new Blob([...chunks,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const letter=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
function cell(r,c,value,style){
 const ref=letter(c)+r;
 if(value===null||value===undefined)return '<c r="'+ref+'" s="'+style+'"/>';
 if(typeof value==='number'&&Number.isFinite(value))return '<c r="'+ref+'" s="'+style+'"><v>'+value+'</v></c>';
 // Inline strings, never formula elements, including names beginning with "=".
 return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
}
const styles=decl+'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;[Red](&quot;$&quot;#,##0.00);&quot;$&quot;0.00"/></numFmts><fonts count="4"><font><sz val="11"/><color rgb="FF233A30"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF536E60"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173D2E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF337A58"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F5F1"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="4" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="4" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
function sheetXML(doc,s){
 const n=s.columns.length,last=letter(n-1),widths=s.columns.map((c,i)=>Math.min(48,Math.max(c.type==='usd'?16:13,c.label.length+2,...s.rows.slice(0,200).map(r=>String(r[i]??'').length+2))));
 const row=(r,values,style,height)=>'<row r="'+r+'" ht="'+height+'" customHeight="1">'+values.map((v,i)=>cell(r,i,v,typeof style==='function'?style(i):style)).join('')+'</row>';
 const metadata='Period: '+doc.start+' to '+doc.end+(doc.comparison?' | Compared: '+doc.comparison.start+' to '+doc.comparison.end:'')+' | Generated: '+doc.generated+' Beirut';
 const title=row(1,['PADEL ON | '+s.title],1,30)+row(2,[metadata],2,doc.comparison?42:26)+row(3,[s.note||'All amounts in USD where indicated.'],2,38);
 const body=s.rows.map((values,i)=>{
  const h=Math.max(19,Math.min(180,Math.max(...values.map((v,j)=>Math.ceil(String(v??'').length/Math.max(8,widths[j]-3))))*15+5));
  return row(i+5,values,j=>reportColumn(s,values,j).type==='usd'&&typeof values[j]==='number'?(i%2?6:5):(i%2?4:7),h);
 }).join('');
 return decl+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="19"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+title+row(4,s.columns.map(c=>c.label),3,32)+body+'</sheetData><autoFilter ref="A4:'+last+Math.max(4,4+s.rows.length)+'"/>'+(n>1?'<mergeCells count="3"><mergeCell ref="A1:'+last+'1"/><mergeCell ref="A2:'+last+'2"/><mergeCell ref="A3:'+last+'3"/></mergeCells>':'')+'<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>';
}
export function reportXLSX(doc){
 const names=doc.sections.map(s=>(s.sheetName||s.title).replace(/[\[\]:*?/\\]/g,' ').slice(0,31));
 const files={
 '[Content_Types].xml':decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
 '_rels/.rels':decl+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':decl+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+names.map((name,i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
 'xl/_rels/workbook.xml.rels':decl+'<Relationships xmlns="'+pkg+'">'+names.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(names.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':styles
 };
 doc.sections.forEach((s,i)=>files['xl/worksheets/sheet'+(i+1)+'.xml']=sheetXML(doc,s));
 return zipStored(files);
}
const W=612,H=792,M=36,SW=W-2*M,BOTTOM=H-48;
const palette={ink:'#20382e',green:'#173d2e',accent:'#337a58',muted:'#60776b',pale:'#f0f5f1',line:'#dbe5de'};
function wrap(ctx,text,width){
 const out=[];
 for(const p of String(text).split(/\r?\n/)){
  let line='';
  for(const word of p.split(/\s+/)){
   const candidate=line?line+' '+word:word;
   if(ctx.measureText(candidate).width<=width){line=candidate;continue;}
   if(line){out.push(line);line='';}
   for(const ch of Array.from(word)){
    if(line&&ctx.measureText(line+ch).width>width){out.push(line);line='';}line+=ch;
   }
  }
  out.push(line);
 }
 return out.length?out:[''];
}
export async function reportPDF(doc,logoSrc){
 const logo=await new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=logoSrc;});
 const pages=[];let canvas,ctx,y;
 const font=(size,bold=false)=>{ctx.font=(bold?'700 ':'400 ')+size+'px Arial, sans-serif';};
 const text=(v,x,yy,color=palette.ink,align='left')=>{ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(v,x,yy);};
 function newPage(){
  canvas=document.createElement('canvas');canvas.width=W*2;canvas.height=H*2;ctx=canvas.getContext('2d');ctx.scale(2,2);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle=palette.green;ctx.fillRect(0,0,W,doc.comparison?124:108);
  if(logo){ctx.save();const r=Math.min(58/logo.width,38/logo.height);ctx.drawImage(logo,M,20,logo.width*r,logo.height*r);ctx.restore();}
  font(19,true);text('Padel On',logo?M+70:M,37,'#fff');
  font(9,true);text('MANAGEMENT REPORT',W-M,28,'#cce4d4','right');font(9);text('CONFIDENTIAL | INTERNAL USE',W-M,42,'#cce4d4','right');
  font(12,true);text(doc.title||(doc.mode[0].toUpperCase()+doc.mode.slice(1)+(doc.comparison?' period comparison':' operations & financial report')),M,72,'#fff');
  font(10);text(doc.start+' to '+doc.end+'  |  Generated '+doc.generated+' Beirut',M,92,'#d6e6dc');
  if(doc.comparison)text('Compared with: '+doc.comparison.start+' to '+doc.comparison.end,M,108,'#d6e6dc');
  y=doc.comparison?144:128;pages.push(canvas);
 }
 newPage();
 let group=null;
 const numericCol=c=>['usd','number','percent'].includes(c.type);
 for(const s of doc.sections){
  // A banner marks each part of the report (overview first, then details).
  if(s.group&&s.group!==group){
   group=s.group;
   if(y>H-200)newPage();
   ctx.fillStyle=palette.pale;ctx.fillRect(M,y,SW,26);ctx.fillStyle=palette.accent;ctx.fillRect(M,y,4,26);
   font(11,true);text(s.group.toUpperCase(),M+14,y+17,palette.green);y+=40;
  }
  if(s.kind==='kpis'){
   // Headline figures as tiles: label, large amount, short detail.
   font(14,true);text(s.title,M,y+15);y+=26;
   const cols=3,gap=10,tw=(SW-gap*(cols-1))/cols,th=66;
   s.rows.forEach((r,i)=>{
    const cx=M+(i%cols)*(tw+gap),cy=y+Math.floor(i/cols)*(th+gap);
    ctx.fillStyle=i===0?palette.green:palette.pale;ctx.fillRect(cx,cy,tw,th);
    const ink=i===0?'#fff':palette.ink,sub=i===0?'#cce4d4':palette.muted;
    font(9,true);text(String(r[0]),cx+10,cy+17,sub);
    font(17,true);text(displayValue(r[1],reportColumn(s,r,1)),cx+10,cy+40,ink);
    font(8);text(wrap(ctx,String(r[2]??''),tw-20)[0],cx+10,cy+56,sub);
   });
   y+=Math.ceil(s.rows.length/cols)*(th+gap)+4;
   if(s.note){font(9);for(const line of wrap(ctx,s.note,SW)){text(line,M,y+10,palette.muted);y+=12;}}
   y+=18;continue;
  }
  const weights=s.columns.map(c=>c.width||1),total=weights.reduce((a,b)=>a+b,0),widths=weights.map(w=>SW*w/total);
  function heading(continued=false){
   font(14,true);text(s.title+(continued?' (continued)':''),M,y+15);y+=23;
   if(!continued&&s.note){font(9);for(const line of wrap(ctx,s.note,SW)){text(line,M,y+10,palette.muted);y+=12;}y+=6;}
   font(9,true);const lines=s.columns.map((c,i)=>wrap(ctx,c.label,widths[i]-12));const h=Math.max(...lines.map(l=>l.length))*12+12;
   ctx.fillStyle=palette.accent;ctx.fillRect(M,y,SW,h);let x=M;
   lines.forEach((l,i)=>{const right=numericCol(s.columns[i]);l.forEach((v,j)=>text(v,right?x+widths[i]-6:x+6,y+13+j*12,'#fff',right?'right':'left'));x+=widths[i];});y+=h;
  }
  // Keep a short table on one page instead of leaving a row or two behind.
  const estimate=70+(s.note?24:0)+Math.max(1,s.rows.length)*22;
  if(y>H-160||(estimate<BOTTOM-150&&y+estimate>BOTTOM))newPage();heading();
  const data=s.rows.length?s.rows:[['No records']];
  data.forEach((r,i)=>{
   const isTotal=Boolean(s.totalRow&&s.rows.length&&i===data.length-1);
   if(isTotal){ctx.strokeStyle=palette.accent;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(M,y);ctx.lineTo(W-M,y);ctx.stroke();}
   font(9.5,isTotal);const lines=s.columns.map((c,j)=>wrap(ctx,j>=r.length?'':displayValue(r[j],reportColumn(s,r,j)),widths[j]-12));
   // Split very long cells into continuation rows rather than clip or overflow.
   let offset=0,maxLines=Math.max(...lines.map(l=>l.length));
   while(offset<maxLines){
    let capacity=Math.floor((BOTTOM-y-10)/12);
    if(capacity<1){newPage();heading(true);font(9.5,isTotal);capacity=Math.floor((BOTTOM-y-10)/12);}
    const count=Math.min(capacity,maxLines-offset),h=count*12+10;
    if(i%2===0&&!isTotal){ctx.fillStyle=palette.pale;ctx.fillRect(M,y,SW,h);}
    let x=M;
    lines.forEach((l,j)=>{const numeric=typeof r[j]==='number';l.slice(offset,offset+count).forEach((v,k)=>text(v,numeric?x+widths[j]-6:x+6,y+13+k*12,palette.ink,numeric?'right':'left'));x+=widths[j];});
    ctx.strokeStyle=palette.line;ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(M,y+h);ctx.lineTo(W-M,y+h);ctx.stroke();y+=h;offset+=count;
   }
  });y+=20;
 }
 pages.forEach((p,i)=>{ctx=p.getContext('2d');font(8);ctx.strokeStyle=palette.line;ctx.beginPath();ctx.moveTo(M,H-35);ctx.lineTo(W-M,H-35);ctx.stroke();text('PADEL ON | Internal management report | USD',M,H-20,palette.muted);text('Page '+(i+1)+' of '+pages.length,W-M,H-20,palette.muted,'right');});
 return pdfFromCanvasPages(pages);
}
export function downloadReportBlob(blob,filename){
 const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}

export function whishTransactionSection(t,{comparison=false}={}){
 const groups=t.whishGroups||whishReportGroups(t.whishTransactions);
 return section(comparison?'whish-compare':'whish-details','Whish payment summary',
  [col('Description','text',2.6),col('Direction','text',1),col('Payments','number',.8),col('Amount (USD)','usd',1.2)],
  groups.map(e=>[e.name,e.type==='deposit'?'Money in':'Money out',e.count,usd(e.amountCents)]),
  t.start+' to '+t.end+' | '+t.whishTransactions.length+' payments grouped by linked account source, description and direction. Unmatched manual descriptions are grouped as Deposit or Withdrawal. Deposits: '+displayValue(usd(t.whishDeposits),col('','usd'))+'; withdrawals: '+displayValue(usd(t.whishWithdrawals),col('','usd'))+'. Voided entries excluded.');
}
export function comparisonSection(rows,selected,compared){
 return section('comparison','Period comparison',[col('Metric','text',2.2),col(selected,'number',1.1),col(compared,'number',1.1),col('Difference (selected - comparison)','number',1.2),col('Unit','text',.6)],
  rows.map(r=>{const F=r.kind==='money'?usd:v=>v;return [r.label,F(r.primary),F(r.comparison),F(r.primary-r.comparison),r.kind==='money'?'USD':'count'];}),'Selected period minus comparison period. Cash-count-dependent totals exclude uncounted dates. Current periods may be incomplete.');
}
export function comparisonExportReady({enabled,loading,primary,compared,primaryCash,comparedCash}){
 return Boolean(enabled&&!loading&&primary&&compared&&primaryCash&&comparedCash);
}

export function fullComparisonSections(primary,compared,overview,doc){
 const A=doc.start+' to '+doc.end,B=doc.comparison.start+' to '+doc.comparison.end;
 const p=new Map(primary.map(s=>[s.id,s])),q=new Map(compared.map(s=>[s.id,s]));
 const out=[{...overview,group:'Comparison'}],shared=p.get('accounts');
 const compareRows=(id,title,columns,rows,note)=>({...section(id,title,columns,rows,note),group:'Comparison'});
 const difference=(a,b)=>a==null||b==null?null:Math.round((a-b)*100)/100;
 function aggregate(s,key,values){
  const result=new Map();
  for(const row of s?.rows||[]){
   if(s.id==='matchmaking'&&row[0]==='Total')continue;
   const k=key(row),old=result.get(k)||values.map(()=>0);
   result.set(k,values.map((j,i)=>row[j]==null||old[i]==null?null:old[i]+Number(row[j])));
  }
  return result;
 }
 const numeric=(label,kind)=>[col('Item','text',2.3),col('Measure','text',1.6),col(A,'number',1.2),col(B,'number',1.2),col('Difference','number',1),col('Unit','text',.65)];
 function paired(id,title,key,values,measures,units){
  if(!p.has(id)||!q.has(id))return;
  const x=aggregate(p.get(id),key,values),y=aggregate(q.get(id),key,values),keys=[...new Set([...x.keys(),...y.keys()])].sort();
  out.push(compareRows('compare-'+id,title,numeric(),keys.flatMap(k=>measures.map((label,i)=>{
   const a=x.has(k)?x.get(k)[i]:0,b=y.has(k)?y.get(k)[i]:0;return [k,label,a,b,difference(a,b),units[i]];
  })),'Selected minus compared. An absent item is zero recorded activity; missing amounts remain unavailable.'));
 }
 paired('business','Income by business comparison',r=>r[0],[1,2,3],['Cash','Whish','Total'],['USD','USD','USD']);
 paired('expense-breakdown','Expenses comparison',r=>r[0],[1,2,3],['Cash','Whish','Total'],['USD','USD','USD']);
 paired('categories','Cashbook category comparison',r=>r[0]+' · '+r[1],[2],['Total'],['USD']);
 paired('account-payments','Account payment comparison',r=>r[0],[1,2,3,4],['Cash','Whish','Unspecified','Total'],['USD','USD','USD','USD']);
 paired('club','Club finances comparison',r=>r[0],[1],['Amount'],['USD']);
 paired('team','Team member comparison',r=>r[0]+' · '+r[1],[2,3,4,5],['Logged games','Free','Half-price','Period used'],['count','count','count','count']);
 paired('private-coach-analytics','Private coaching by coach comparison',r=>r[0]+' · '+r[1],[2,3,4,5],['Sessions','Clients','Session charges','Payments at sessions'],['count','count','USD','USD']);
 paired('cafeteria-products','Recorded products and rentals comparison',r=>r[0],[1,2,3],['Recorded quantity','Transactions','Recorded amount'],['count','count','USD']);
 paired('matchmaking','Matchmaker comparison',r=>r[0],[1,2,4],['Games','Revenue','Commission'],['count','USD','USD']);
 // Keep daily and match registers for each period. Detailed Whish ledger is standalone-report only.
 for(const [role,sections,range,prefix] of [['Selected',primary,A,'A'],['Compared',compared,B,'B']]){
  for(const s of sections){
   if(['accounts','whish-details','whish-compare'].includes(s.id))continue;
   const id=role==='Selected'?s.id:'compared-'+s.id;
   out.push({...s,id,title:role+' | '+s.title,sheetName:prefix+' - '+s.title,periodRole:role+' ('+range+')',note:range+' | '+s.note,group:role+' period ('+range+')'});
  }
 }
 if(shared)out.push({...shared,group:'Live account balances',note:'Shared live snapshot, shown once; not a historical month-end comparison. '+shared.note});
 return out;
}

export function accountPaymentSection(rows){
 return section('account-payments','Account payment methods',[col('Account activity','text',2.5),col('Cash (USD)','usd',1),col('Whish (USD)','usd',1),col('Unspecified (USD)','usd',1),col('Total (USD)','usd',1)],rows.map(r=>[r.name,usd(r.cash),usd(r.whish),usd(r.unknown),usd(r.total)]),'Receipts and refunds are shown separately. Older cafeteria payments without a recorded method remain unspecified. Cafeteria account payments are excluded from Cafeteria Finances and its Whish totals; private account payments are not additional revenue or additional wallet movements.');
}
