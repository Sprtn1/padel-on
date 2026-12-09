import test from 'node:test';
import assert from 'node:assert/strict';
import {tabs,NAV_SECTIONS,renderNavigation} from '../lib/navigation.js';
import {canAccessTab,hashForTab,tabFromHash} from '../lib/hash-routing.js';
test('Logs is below Settings and admin-only',()=>{const system=NAV_SECTIONS.find(s=>s.id==='system').tabs;assert.equal(system[system.indexOf('settings')+1],'logs');assert.ok(tabs.some(t=>t[0]==='logs'));assert.equal(canAccessTab('logs','staff'),false);assert.equal(canAccessTab('logs','admin'),true);assert.equal(tabFromHash(hashForTab('logs')),'logs');assert.doesNotMatch(renderNavigation('dashboard',()=>'',false,false),/data-tab="logs"/);assert.match(renderNavigation('logs',()=>'',false,true),/data-tab="logs"/);});
