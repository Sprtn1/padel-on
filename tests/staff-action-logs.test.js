import test from 'node:test';
import assert from 'node:assert/strict';
import {tabs,NAV_SECTIONS,renderNavigation} from '../lib/navigation.js';
import {canAccessTab,hashForTab,tabFromHash} from '../lib/hash-routing.js';
test('Logs is below Settings and admin-only',()=>{const system=NAV_SECTIONS.find(s=>s.id==='system').tabs;assert.equal(system[system.indexOf('settings')+1],'logs');assert.ok(tabs.some(t=>t[0]==='logs'));assert.equal(canAccessTab('logs','staff'),false);assert.equal(canAccessTab('logs','admin'),true);assert.equal(tabFromHash(hashForTab('logs')),'logs');assert.doesNotMatch(renderNavigation('dashboard',()=>'',false,false),/data-tab="logs"/);assert.match(renderNavigation('logs',()=>'',false,true),/data-tab="logs"/);});

import {readFileSync} from 'node:fs';
test('Logs defaults to 24 hours and sends date ranges to server without loading full history',()=>{const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');assert.match(source,/period:'24h'/);assert.match(source,/api\.rpc\('list_staff_action_logs_period'/);assert.match(source,/p_period:logsWorkspace\.period/);assert.match(source,/p_from:logsWorkspace\.period==='custom'\?logsWorkspace\.from:null/);assert.match(source,/p_to:logsWorkspace\.period==='custom'\?logsWorkspace\.to:null/);assert.match(source,/if\(period==='custom'\)\{logsWorkspace\.customOpen=!logsWorkspace\.customOpen;render\(\);break;\}/);assert.match(source,/if\(tab==='logs'&&state\.tab!==tab\)resetLogsWorkspace\(\)/);assert.match(source,/from>to\|\|to>today\(\)/);});
