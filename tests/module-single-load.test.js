import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

// Browsers treat `lib/x.js` and `lib/x.js?v=...` as two different modules, so a
// module referenced both ways is downloaded and evaluated twice on every visit.
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const sources=['app.js','bootstrap.js',...readdirSync(new URL('lib/',root)).filter(f=>f.endsWith('.js')).map(f=>'lib/'+f)];

function specifiers(file){
 const src=read(file),dir=file.includes('/')?file.slice(0,file.lastIndexOf('/')+1):'';
 const found=[];
 const add=(raw)=>{
  if(!raw.startsWith('.'))return;
  const [path,query='']=raw.split('?');
  const target=new URL(path,new URL(dir,'file:///repo/')).pathname.replace('/repo/','');
  // `?v=${...}` follows the release; any fixed text is a pinned version.
  const form=!query?'unversioned':/^v=\$\{/.test(query)?'release':'pinned:'+query;
  found.push({target,form});
 };
 for(const m of src.matchAll(/^\s*import\s[^;]*?from\s*['"]([^'"]+)['"]/gm))add(m[1]);
 for(const m of src.matchAll(/import\(\s*[`'"]([^`'"]+)[`'"]\s*\)/g))add(m[1]);
 return found;
}

test('Every module is requested through one URL form so it loads only once',()=>{
 const forms=new Map();
 for(const file of sources)for(const {target,form} of specifiers(file)){
  if(!forms.has(target))forms.set(target,new Map());
  forms.get(target).set(form,[...(forms.get(target).get(form)||[]),file]);
 }
 const duplicates=[...forms].filter(([,byForm])=>byForm.size>1)
  .map(([target,byForm])=>target+': '+[...byForm].map(([form,files])=>form+' ('+files.join(', ')+')').join(' vs '));
 assert.deepEqual(duplicates,[]);
});

test('The scanner sees the startup imports it guards',()=>{
 const app=specifiers('app.js').map(s=>s.target);
 assert.ok(app.includes('lib/date.js'));
 assert.ok(app.includes('lib/api.js'));
 assert.ok(specifiers('lib/report-export.js').some(s=>s.target==='lib/arabic-daily-pdf.js'));
});
