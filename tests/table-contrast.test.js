import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=read('styles/table-contrast.css'),shell=read('styles/v3-native-workspace.css');
const vars=(source,theme)=>Object.fromEntries([...source.match(new RegExp('html\\[data-theme="'+theme+'"\\]\\{(--[^}]+)\\}'))[1].matchAll(/(--[\w-]+):(#[0-9a-f]+)/g)].map(m=>[m[1],m[2]]));
const luminance=hex=>{
 const h=hex.length===4?[...hex.slice(1)].map(c=>c+c).join(''):hex.slice(1,7);
 const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
};
const contrast=(a,b)=>{const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+.05)/(lo+.05);};

test('tables stand out from the page background in light and dark mode',()=>{
 for(const theme of ['light','dark']){
  const page=vars(shell,theme)['--v3-page'],t=vars(css,theme);
  assert.ok(contrast(t['--table-head'],page)>=2.5,theme+' header vs page');
  assert.ok(contrast(t['--table-row'],page)>=1.2,theme+' rows vs page');
  assert.ok(contrast(t['--table-head-ink'],t['--table-head'])>=4.5,theme+' header text');
 }
});

test('the table contrast styles load after every other page style',()=>{
 const list=read('bootstrap.js').match(/APP_STYLESHEETS=\[([^\]]+)\]/)[1];
 assert.match(list,/'\.\/styles\/table-contrast\.css', '\.\/styles\/v3-microinteractions\.css'$/);
});
