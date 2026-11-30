import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {THEME_KEY,normalizeTheme,nextTheme,readTheme,writeTheme,themeActionLabel,solarTimes,solarTheme,readOverride,resolveTheme} from '../lib/theme-preference.js';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Light is the safe default; only dark and light values are accepted',()=>{
 assert.equal(normalizeTheme(undefined),'light');
 assert.equal(normalizeTheme('invalid'),'light');
 assert.equal(normalizeTheme('dark'),'dark');
 assert.equal(normalizeTheme('light'),'light');
 assert.equal(nextTheme('light'),'dark');
 assert.equal(nextTheme('dark'),'light');
 assert.equal(nextTheme('invalid'),'dark');
 assert.match(THEME_KEY,/padelon-theme/);
});
test('Sunrise and sunset follow Sidon solar time across the seasons',()=>{
 const winter=solarTimes(Date.UTC(2026,10,30));
 const summer=solarTimes(Date.UTC(2026,5,21));
 const hour=t=>new Date(t).getUTCHours()+new Date(t).getUTCMinutes()/60;
 assert.ok(hour(winter.sunrise)>4&&hour(winter.sunrise)<5);
 assert.ok(hour(winter.sunset)>14&&hour(winter.sunset)<15);
 assert.ok(hour(summer.sunrise)>2&&hour(summer.sunrise)<3);
 assert.ok(hour(summer.sunset)>16&&hour(summer.sunset)<17);
 assert.equal(solarTheme(winter.sunrise-1).theme,'dark');
 assert.equal(solarTheme(winter.sunrise).theme,'light');
 assert.equal(solarTheme(winter.sunset-1).theme,'light');
 assert.equal(solarTheme(winter.sunset).theme,'dark');
 assert.equal(solarTheme(winter.sunset).nextChange,solarTimes(Date.UTC(2026,11,1)).sunrise);
 assert.equal(solarTheme(Date.UTC(2026,10,30,22,30)).theme,'dark');
 assert.equal(solarTheme(Date.UTC(2026,5,21,21,30)).theme,'dark');
});
test('Manual override survives reload only until the next solar boundary',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 const {sunrise,sunset}=solarTimes(Date.UTC(2026,10,30)),noon=Date.UTC(2026,10,30,10);
 assert.equal(readTheme(storage,noon),'light');
 const o=writeTheme(storage,'dark',noon);
 assert.deepEqual(o,{theme:'dark',expiresAt:sunset});
 assert.equal(readTheme(storage,noon+1000),'dark');
 assert.equal(resolveTheme(o,sunset),'dark');
 assert.equal(readOverride(storage,sunset),null);
 assert.equal(readTheme(storage,solarTimes(Date.UTC(2026,11,1)).sunrise),'light');
 assert.equal(writeTheme(storage,'light',noon),null);
 assert.equal(readTheme(storage,noon),'light');
 assert.equal(writeTheme(storage,'light',sunrise-1000).expiresAt,sunrise);
 assert.equal(readOverride(storage,sunrise),null);
});
test('Blocked storage falls back to solar schedule and in-memory overrides work',()=>{
 const now=Date.UTC(2026,10,30,10);
 assert.equal(readTheme(null,now),'light');
 assert.equal(readTheme({getItem:()=>{throw Error('blocked')}},now),'light');
 const override=writeTheme({setItem:()=>{throw Error('blocked')}},'dark',now);
 assert.equal(resolveTheme(override,now),'dark');
 assert.equal(readTheme(null,Date.UTC(2026,10,30,20)),'dark');
});
test('Accessible toggle label and icon change with state',()=>{
 assert.equal(themeActionLabel('dark'),'Switch to light mode');
 assert.equal(themeActionLabel('light'),'Switch to dark mode');
 const app=source('app.js'),icons=source('lib/icons.js');
 assert.match(icons,/sun:/);
 assert.match(icons,/moon:/);
 assert.match(app,/data-action="theme-toggle"/);
 assert.match(app,/case 'theme-toggle':toggleManualTheme\(\);break;/);
 assert.match(app,/aria-pressed/);
 assert.match(app,/themeButton\(\)/);
 assert.match(app,/function renderAuth\(/);
 assert.match(app,/auth-top-actions/);
 assert.match(app,/document\.documentElement\.dataset\.theme=currentTheme/);
 assert.match(app,/document\.documentElement\.style\.colorScheme=currentTheme/);
});
test('Theme is applied before dynamic app CSS; dark overrides load last',()=>{
 const boot=source('bootstrap.js'),style=source('styles/theme-dark.css');
 assert.ok(boot.indexOf('const initialTheme=readTheme(startupStorage)')<
  boot.indexOf('for (const path of'));
 assert.ok(boot.indexOf('styles/theme-dark.css')>boot.indexOf('styles/court-kinetic-sitewide.css'));
 assert.match(boot,/document\.documentElement\.dataset\.theme=initialTheme/);
 assert.match(style,/html\[data-theme="dark"\]/);
 assert.match(style,/\.auth-top-actions/);
 assert.match(style,/color-scheme:dark/);
 assert.match(style,/@media print/);
});
test('Dark coverage includes every feature area, mobile and the editor overlays',()=>{
 const css=source('styles/theme-dark.css');
 const groups=['.sidebar-panel','.mobile-drawer-panel','.topbar','.summary-card',
 '.data-table td','.cafe-scheduler-dialog','.cafe-timeboard-court',
 '.ck-detail-drawer','.cafe-fold','.whish-section','.shift-section',
 '.private-directory','.debt-directory','.member-card','.other-card',
 '.matchmaker-tabs','.tm-v2-participant','.tm-bracket',
 '.cpay-card','.inv-table-panel','.settings-box','.report-comparison-panel',
 '.modal','.auth-card'];
 for(const selector of groups)assert.ok(css.includes(selector),'Missing '+selector);
 assert.ok(css.length>18000,'An accent-only dark mode is not enough');
});
test('Changing theme only updates DOM attributes and toggle content, not app state',()=>{
 const app=source('app.js');
 const start=app.indexOf('function applyTheme(theme){');
 const end=app.indexOf('\nfunction syncSolarTheme()',start);
 assert.ok(start>=0&&end>start);
 const action=app.slice(start,end);
 assert.doesNotMatch(action,/render\(|rerender\(|location\.reload|window\.scroll|api\.|\.rpc\(/);
 assert.match(action,/document\.querySelectorAll\('\[data-action="theme-toggle"\]'\)/);
 assert.doesNotMatch(action,/writeTheme\(/);
 assert.match(app,/themeOverride=writeTheme\(themeStorage,nextTheme\(currentTheme\)\)/);
 assert.match(app,/setTimeout\(syncSolarTheme,/);
 assert.match(app,/window\.addEventListener\('focus',syncSolarTheme\)/);
});
