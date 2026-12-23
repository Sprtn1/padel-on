import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {assertIsolated,stagingConfig,stagingIndex,stagingWhatsApp} from '../staging/rewrite-app.mjs';

const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');

test('the staging page can only connect to itself and never loads the live startup',async()=>{
 const html=stagingIndex(await read('index.html'),'staging-test');
 assert.match(html,/connect-src 'self';/);
 assert.doesNotMatch(html,/supabase\.co/);
 assert.doesNotMatch(html,/src="\.\/bootstrap\.js/);
 assert.match(html,/noindex/);
 assertIsolated('index.html',html);
});
test('the staging configuration points to no real project',()=>{
 assertIsolated('config.js',stagingConfig());
});
test('staging reminders open a local page instead of WhatsApp',async()=>{
 const source=stagingWhatsApp(await read('lib/whatsapp-reminders.js'));
 assertIsolated('lib/whatsapp-reminders.js',source);
 assert.doesNotMatch(source,/https:\/\/(web\.whatsapp|wa\.me)/);
 assert.match(source,/staging\/whatsapp\.html/);
});
test('the staging build refuses a file that names the live project or its key',async()=>{
 const config=await read('config.js');
 assert.throws(()=>assertIsolated('config.js',config),/still contains/);
 assert.throws(()=>assertIsolated('x.js',"fetch('https://another.supabase.co/rest')"),/still contains/);
});
test('Vercel never deploys staging by itself on a push',async()=>{
 const config=JSON.parse(await read('vercel.json'));
 assert.equal(config.git.deploymentEnabled,false);
 assert.equal(config.outputDirectory,'staging/dist');
 const policy=config.headers[0].headers.find(h=>h.key==='Content-Security-Policy').value;
 assert.match(policy,/connect-src 'self';/);
});
test('the staging database stand-in knows every related table the app reads',async()=>{
 const standIn=await read('staging/client/database-api.js');
 for(const name of (await readdir(new URL('../lib/',import.meta.url))).filter(n=>n.endsWith('.js'))){
  const source=await read('lib/'+name);
  for(const [,table] of source.matchAll(/[',]([a-z]+(?:_[a-z]+)+)\([a-z_]+(?:,[a-z_]+)+\)'/g))
   assert.ok(standIn.includes(` ${table}:{link:`),`${name} reads ${table}: add it to RELATED in staging/client/database-api.js`);
 }
});
