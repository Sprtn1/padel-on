import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceOptions} from '../lib/operational-layout.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('Lite mode is a per-device Settings switch for every user',()=>{
 const app=read('app.js');
 assert.match(app,/const LITE_KEY='padelon_lite_v1';/);
 assert.match(app,/liteOn=themeStorage\?\.getItem\(LITE_KEY\)==='1'/,'kept in this browser only, never on the server');
 assert.match(app,/document\.documentElement\.dataset\.lite='on'/);
 assert.match(app,/case 'lite-toggle':toggleLite\(\);break;/);
 assert.match(app,/section\('device',liteModeCard\(\)\)/);
 assert.match(app,/const motionEngine=motionEngineModule\.createMotionEngine\(\{reduced:motionReduced\}\)/);
 for(const opts of [{admin:false,ordering:false},{admin:true,ordering:true}])
  assert.ok(workspaceOptions('settings',opts).some(([k,l])=>k==='device'&&l==='This device'));
});

test('Lite mode CSS turns off blur, shadows, gradients and animation',()=>{
 const css=read('styles/v3-microinteractions.css');
 const lite=css.slice(css.indexOf('/* Lite mode'));
 for(const rule of ['animation:none!important','transition:none!important','backdrop-filter:none!important','box-shadow:none!important','background-image:none!important'])
  assert.ok(lite.includes(rule),rule);
});
