// PADEL ON reopen cache.
// GitHub Pages lets browsers keep files for only 10 minutes, so reopening the app
// later re-checks ~100 files one round trip after another. This worker keeps the
// app's own files for the current release and serves them straight from the phone.
//
// Safety rules:
// - Only same-origin GET requests for scripts, styles, images and fonts are cached.
//   Pages (index.html), Supabase, MatchPoint, Google Fonts and every other site go
//   straight to the network untouched.
// - Files are cached per release. index.html loads `bootstrap.js?v=<release>`; when
//   that release is new, the old cache is deleted and every file is fetched fresh.
//   CI requires a new release id whenever app files change, so a cached file is
//   never older than the release the page asked for.
// - To turn the cache off, replace this file with one that deletes the caches and
//   calls self.registration.unregister().
const PREFIX='padelon-assets-';
const CACHED_DESTINATIONS=new Set(['script','style','image','font']);

function releaseFromBootstrap(url){
 if(!url.pathname.endsWith('/bootstrap.js'))return null;
 return url.searchParams.get('v')||null;
}

function cacheable(request,scope){
 if(request.method!=='GET'||request.mode==='navigate')return false;
 const url=new URL(request.url);
 if(url.origin!==new URL(scope).origin)return false;
 if(url.pathname.endsWith('/sw.js')||url.pathname.endsWith('.html'))return false;
 return CACHED_DESTINATIONS.has(request.destination);
}

// The newest release cache; release caches are deleted when a newer one starts,
// so normally there is exactly one.
async function currentCacheName(cacheStorage){
 const names=(await cacheStorage.keys()).filter(name=>name.startsWith(PREFIX));
 return names.at(-1)||null;
}

async function startRelease(cacheStorage,release){
 const name=PREFIX+release;
 const names=(await cacheStorage.keys()).filter(n=>n.startsWith(PREFIX));
 if(names.at(-1)===name)return name;
 await Promise.all(names.map(n=>cacheStorage.delete(n)));
 await cacheStorage.open(name);
 return name;
}

// `state` remembers the open cache while the worker is alive, so most requests
// skip listing and opening caches.
async function respond(request,{cacheStorage,fetcher,state={}}){
 const url=new URL(request.url);
 const release=releaseFromBootstrap(url);
 const name=release?await startRelease(cacheStorage,release):state.name||await currentCacheName(cacheStorage);
 if(name&&state.name!==name){state.name=name;state.cache=await cacheStorage.open(name);}
 const cache=name?state.cache:null;
 const hit=cache&&await cache.match(request);
 if(hit)return hit;
 // Unversioned files must be re-checked with the server, never taken from the
 // browser's own 10-minute cache, so a new release never mixes in an old file.
 const response=await fetcher(request,url.searchParams.has('v')?{}:{cache:'no-cache'});
 if(cache&&response.ok&&response.type==='basic')await cache.put(request,response.clone());
 return response;
}

// Classic worker (no ES module syntax) so older phone browsers can run it.
if(typeof ServiceWorkerGlobalScope!=='undefined'&&self instanceof ServiceWorkerGlobalScope){
 self.addEventListener('install',()=>self.skipWaiting());
 self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
 const state={};
 self.addEventListener('fetch',event=>{
  if(!cacheable(event.request,self.registration.scope))return;
  event.respondWith(respond(event.request,{cacheStorage:caches,state,fetcher:(request,init)=>fetch(request,init)})
   .catch(()=>fetch(event.request)));
 });
}
