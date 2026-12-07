import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('editorial motion follows workspace styles, precedes the brand color lock and is screen-only',()=>{
 const boot=read('bootstrap.js'),css=read('styles/editorial-motion.css');
 assert.ok(boot.indexOf('styles/editorial-motion.css')>boot.indexOf('styles/responsive-audit.css'));
 assert.ok(boot.indexOf('styles/global-search.css')>boot.indexOf('styles/editorial-motion.css'));
 assert.ok(boot.indexOf('styles/sidebar-forest-fixed.css')>boot.indexOf('styles/global-search.css'));
 assert.ok(boot.indexOf('styles/fluid-workspace.css')>boot.indexOf('styles/sidebar-forest-fixed.css'));
 assert.match(read('styles/fluid-workspace.css'),/@media screen and \(prefers-reduced-motion:reduce\)/);
 assert.match(css,/@media screen and \(prefers-reduced-motion:no-preference\)/);
 assert.match(css,/@media screen and \(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(css,/\.cafe-timeboard|\.cafe-booking|\.cafe-scheduler-lane/);
 assert.match(css,/\.panel\.po-frost-quick \{background:transparent; border:0|\.panel\.po-frost-quick \{background:transparent;border:0/);
});
test('navigation entry animations cover operational modules without repeating on polling',()=>{
 const app=read('app.js');
 for(const name of ['private-directory','debt-directory','cpay-card','inv-editor','tm-browser-card','other-card','report-comparison-panel']) assert.ok(app.includes('.'+name));
 assert.match(app,/if\(navigationChanged\)animateWorkspaceEntry\(\);/);
 assert.match(app,/routeMotionAllowed\(\{changed:pageChanged,refresh:autoRefreshRunning,reduced:!motionAllowed,initial:regionChanges.mounted\}\)/);
 assert.match(app,/const selected=new Set\(candidates\)/);
 assert.match(app,/node\.closest\('\.cafe-timeboard,\.cafe-scheduler-overlay/);
});
