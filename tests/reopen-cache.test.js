import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('sw.js');
// sw.js is a classic worker; load its functions without the worker event wiring.
const sw=vm.runInNewContext(source+';({releaseFromBootstrap,cacheable,currentCacheName,startRelease,respond})',{URL,Set,Promise,self:{}});
const SCOPE='https://padelon.example/';

function fakeCaches(){
 const stores=new Map();
 return {
  stores,
  async keys(){return [...stores.keys()];},
  async delete(name){return stores.delete(name);},
  async open(name){
   if(!stores.has(name))stores.set(name,new Map());
   const store=stores.get(name);
   return {async match(request){return store.get(request.url);},async put(request,response){store.set(request.url,response);}};
  }
 };
}
const request=(path,destination='script',extra={})=>({url:SCOPE+path,method:'GET',mode:'cors',destination,...extra});
function fakeFetch(body='network'){
 const calls=[];
 const fetcher=async(req,init)=>{calls.push({url:req.url,init});return {ok:true,type:'basic',body,clone(){return this;}};};
 return {calls,fetcher};
}

test('Only same-origin app files are cached; pages, Supabase and fonts are left alone',()=>{
 assert.equal(sw.cacheable(request('app.js?v=r1'),SCOPE),true);
 assert.equal(sw.cacheable(request('styles.css?v=r1','style'),SCOPE),true);
 assert.equal(sw.cacheable(request('assets/logo.svg','image'),SCOPE),true);
 assert.equal(sw.cacheable(request('','document',{mode:'navigate'}),SCOPE),false);
 assert.equal(sw.cacheable(request('index.html','document'),SCOPE),false);
 assert.equal(sw.cacheable(request('sw.js'),SCOPE),false);
 assert.equal(sw.cacheable(request('rest/v1/x','',{}),SCOPE),false);
 assert.equal(sw.cacheable({...request('app.js?v=r1'),method:'POST'},SCOPE),false);
 assert.equal(sw.cacheable({url:'https://qonscbdbawmvhcdfcvlo.supabase.co/rest/v1/padel_court_reservations',method:'GET',mode:'cors',destination:''},SCOPE),false);
 assert.equal(sw.cacheable({url:'https://fonts.gstatic.com/s/inter.woff2',method:'GET',mode:'cors',destination:'font'},SCOPE),false);
});

test('A release is served from the device after its first load',async()=>{
 const cacheStorage=fakeCaches(),net=fakeFetch();
 await sw.respond(request('bootstrap.js?v=r1'),{cacheStorage,fetcher:net.fetcher});
 await sw.respond(request('lib/date.js'),{cacheStorage,fetcher:net.fetcher});
 assert.equal(net.calls.length,2);
 await sw.respond(request('bootstrap.js?v=r1'),{cacheStorage,fetcher:net.fetcher});
 await sw.respond(request('lib/date.js'),{cacheStorage,fetcher:net.fetcher});
 assert.equal(net.calls.length,2,'second visit uses no network for app files');
});

test('A new release drops every cached file, including unversioned modules',async()=>{
 const cacheStorage=fakeCaches(),old=fakeFetch('old'),state={};
 await sw.respond(request('bootstrap.js?v=r1'),{cacheStorage,fetcher:old.fetcher,state});
 await sw.respond(request('lib/date.js'),{cacheStorage,fetcher:old.fetcher,state});
 const fresh=fakeFetch('new');
 await sw.respond(request('bootstrap.js?v=r2'),{cacheStorage,fetcher:fresh.fetcher,state});
 const date=await sw.respond(request('lib/date.js'),{cacheStorage,fetcher:fresh.fetcher,state});
 assert.equal(date.body,'new');
 assert.deepEqual([...cacheStorage.stores.keys()],['padelon-assets-r2']);
 // Unversioned files bypass the browser's 10-minute cache when fetched.
 assert.equal(fresh.calls.find(c=>c.url.endsWith('lib/date.js')).init.cache,'no-cache');
});

test('Failed responses are never cached',async()=>{
 const cacheStorage=fakeCaches();
 const fetcher=async()=>({ok:false,type:'basic',status:404,clone(){return this;}});
 await sw.respond(request('bootstrap.js?v=r1'),{cacheStorage,fetcher});
 assert.equal(cacheStorage.stores.get('padelon-assets-r1').size,0);
});

test('Bootstrap registers the worker only for release loads, after the app starts',()=>{
 const boot=read('bootstrap.js');
 const app=boot.indexOf('await import(`./app.js?v=${v}`);');
 const reg=boot.indexOf("navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'})");
 assert.ok(app>=0&&reg>app);
 assert.match(boot,/searchParams\.has\('v'\) && 'serviceWorker' in navigator/);
 assert.doesNotMatch(source,/^\s*(export|import)\s/m,'classic worker: no module syntax');
 assert.match(read('.github/workflows/tests.yml'),/app\.js bootstrap\.js config\.js sw\.js styles\.css lib\/ styles\/ assets\/ vendor\//);
});
