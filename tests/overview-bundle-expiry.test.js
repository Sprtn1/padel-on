import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../styles/v3-desktop-workspaces.css',import.meta.url),'utf8');
const start=app.indexOf('function overviewBundleExpiryPanel()'),end=app.indexOf('function overviewExtra(',start);
function fixture(){
 const state={privateLoaded:true,privateError:null};
 let allowed=true,rows=Array.from({length:6},(_,i)=>({client:{name:'Test '+i},group:{sessions:2,size:6},expiry:{expires:'2027-01-01',status:i===0?'review':i===1?'grace':'expiring',daysLeft:5,graceDaysLeft:4}}));
 const panel=new Function('state','staffPermission','privateBundleExpiryRows','esc','niceDay','tag','icon',app.slice(start,end)+'\nreturn overviewBundleExpiryPanel;')(state,()=>allowed,()=>rows,String,String,s=>s,()=> 'arrow');
 return {state,panel,setRows:value=>rows=value,setAllowed:value=>allowed=value};
}
test('Overview expiry shows four urgent rows and links to the full existing workspace',()=>{
 const h=fixture().panel();assert.match(h,/Test 0/);assert.doesNotMatch(h,/Test 4/);assert.match(h,/\+2 more/);
 for(const label of ['Grace ended','4 grace days left','5 days left','overview-bundle-expiry'])assert.ok(h.includes(label));
 assert.match(app,/po-attention-side">\$\{commissions\}\$\{overviewBundleExpiryPanel\(\)\}/);
 assert.match(css,/grid-auto-rows:max-content/);
});
test('Overview expiry uses existing data and respects loading, errors and staff permissions',()=>{
 const f=fixture();f.setRows([]);assert.match(f.panel(),/No bundles expiring/);
 f.state.privateLoaded=false;assert.match(f.panel(),/Loading bundle expirations/);
 f.state.privateError='error';assert.match(f.panel(),/unavailable/);
 f.setAllowed(false);assert.equal(f.panel(),'');
 assert.doesNotMatch(app.slice(start,end),/api\.|fetch\(|setInterval|setTimeout/);
});
