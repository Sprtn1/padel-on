// Builds the staging copy into staging/dist: the current app plus a fake club.
// Never reads from or writes to the live database. See README.md.
import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {buildDatabase} from './build-database.mjs';
import {seedDatabase} from './seed.mjs';
import {FAKE_URL,assertIsolated,stagingConfig,stagingIndex,stagingWhatsApp} from './rewrite-app.mjs';

const path=relative=>fileURLToPath(new URL(relative,import.meta.url));
const dist=path('dist/'),app=path('../');
await rm(dist,{recursive:true,force:true});
await mkdir(dist+'staging',{recursive:true});

const db=await buildDatabase();
const anchor=await seedDatabase(db);
const club=Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer());
await db.close();

for(const name of ['app.js','bootstrap.js','sw.js','styles.css','styles','lib','assets','vendor','downloads'])
 await cp(app+name,dist+name,{recursive:true});
await rm(dist+'vendor/supabase-2.117.1.js'); // The live connection library is not needed here.
await cp(path('client/'),dist+'staging',{recursive:true});
await writeFile(dist+'staging/sample-club.bin',club);

// PGlite's browser files, used as published.
const pglite=path('node_modules/@electric-sql/pglite/dist/');
const files=(await readdir(pglite)).filter(name=>/^(index|initdb|chunk-\w+)\.js$|^pglite\.(wasm|data)$|^initdb\.wasm$|^pgcrypto\.tar\.gz$/.test(name));
for(const name of [...files,'contrib/pgcrypto.js'])await cp(pglite+name,dist+'staging/pglite/'+name);

await writeFile(dist+'config.js',stagingConfig());
const whatsapp=dist+'lib/whatsapp-reminders.js';
await writeFile(whatsapp,stagingWhatsApp(await readFile(whatsapp,'utf8')));

// Every published file decides the release id, so a browser never mixes two.
const hash=createHash('sha256');
const everyFile=(await readdir(dist,{recursive:true,withFileTypes:true})).filter(f=>f.isFile()).map(f=>`${f.parentPath.replace(/\/?$/,'/')}${f.name}`).sort();
for(const file of everyFile)hash.update(file.slice(dist.length)).update(await readFile(file));
const release='staging-'+hash.digest('hex').slice(0,12);
await writeFile(dist+'staging/release.js',`export const RELEASE='${release}';\nexport const ANCHOR='${anchor}';\n`);
await writeFile(dist+'index.html',stagingIndex(await readFile(app+'index.html','utf8'),release));
await writeFile(dist+'robots.txt','User-agent: *\nDisallow: /\n');

for(const file of [...everyFile,dist+'index.html'])
 if(/\.(js|html|css)$/.test(file)&&!file.includes('/pglite/'))assertIsolated(file.slice(dist.length),await readFile(file,'utf8'));
console.log(`Staging copy ${release}: ${everyFile.length} files, sample club ${(club.length/1e6).toFixed(1)} MB, dated ${anchor}, server address ${FAKE_URL}`);
process.exit();
