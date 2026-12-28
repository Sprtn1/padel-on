// Owner download of every club record: one CSV file per table inside a ZIP.
const PAGE=1000;
export function csvCell(value){
 if(value===null||value===undefined)return '';
 let text=typeof value==='object'?JSON.stringify(value):String(value);
 // A spreadsheet must show typed text such as "=A1" and never run it.
 if(typeof value==='string'&&/^[=+\-@\t\r]/.test(text))text="'"+text;
 return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;
}
export const tableCSV=(columns,rows)=>'\uFEFF'+[columns,...rows.map(row=>columns.map(c=>row[c]))].map(line=>line.map(csvCell).join(',')).join('\r\n')+'\r\n';
const readme=(day,tables)=>['PADEL ON: all club data, downloaded '+day,'',
 'Each CSV file is one list from the app. Open it in Excel, Numbers or Google Sheets.',
 'Columns ending in _cents are US dollar cents: 2500 means $25.00.',
 'Times ending in +00:00 are UTC. Beirut is 2 hours ahead in winter and 3 in summer.',
 'A record with a voided_at or deleted_at date was cancelled or removed in the app.',
 "Text starting with = + - or @ has a ' in front, so a spreadsheet does not run it.",
 'Passwords and connection keys are not included.','',
 'This file holds client names, phone numbers and money records. Keep it private.','','Files:',
 ...tables.map(t=>t.table+'.csv: '+t.count+' records')].join('\r\n');
export async function exportClubData({api,zip,day,progress=()=>{},active=()=>true}){
 const tables=await api.rpc('club_export_start'),files={},done=[];
 const total=tables.reduce((n,t)=>n+Number(t.rows),0);let read=0;
 for(const {table,columns} of tables){
  const rows=[];
  for(;;){
   const page=await api.rpc('club_export_rows',{p_table:table,p_offset:rows.length});
   if(!active())throw Error('Download stopped.');
   rows.push(...page);read+=page.length;
   progress(total?Math.min(99,Math.floor(100*read/total)):99);
   if(page.length<PAGE)break;
  }
  files[table+'.csv']=tableCSV(columns,rows);done.push({table,count:rows.length});
 }
 files['README.txt']=readme(day,done);
 return {blob:new Blob([zip(files)],{type:'application/zip'}),filename:'Padel-On-all-data-'+day+'.zip',records:read};
}
export const exportHTML=({btn})=>'<article class="panel settings-box"><h3>Download all club data</h3><p>One ZIP file with every record: clients, bookings, payments, debts, products and history. Only the Owner can do this. Keep the file private.</p>'+btn('Download all data','club-export','btn-primary')+'</article>';
