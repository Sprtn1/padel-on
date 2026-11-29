import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getMatchmakingFinance,getMatchmakingCurrentStreak} from '../lib/logic.js';

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const styles=readFileSync(new URL('../styles.css',import.meta.url),'utf8');

test('Matchmaking page shows independent current streak, rate and per-entry commission details',()=>{
 assert.match(app,/getMatchmakingCurrentStreak/);
 assert.match(app,/Current streak/);
 assert.match(app,/Current commission/);
 assert.match(app,/<th>Streak day<\/th><th>Rate<\/th><th>Commission<\/th>/);
 assert.match(app,/Rolling seven-day schedule: 15%, 15%, 20%, 20%, 25%, 25%, 30%/);
 assert.match(styles,/\.matchmaking-streak-grid/);
});

test('Commission mode can be changed per matchmaker by an administrator; streak explanation remains accurate',()=>{
 assert.doesNotMatch(app,/data-save="save-matchmaker-rate"/);
 assert.match(app,/state\.staff\?\.role==='admin'\?btn\('Edit Commission','edit-matchmaker-commission'/);
 assert.match(app,/data-save="save-matchmaker-commission"/);
 assert.match(app,/selectField\('commission_mode','Commission type',\[\['streak','Streak'\],\['fixed','Fixed percentage'\]\]/);
 assert.match(app,/if\(state\.staff\?\.role!=='admin'\|\|!state\.matchmakers\.some/);
 assert.match(app,/api\.patch\('matchmakers',m\.id,\{commission_mode:mode,commission_bps:Math\.round\(rate\*100\)\}\)/);
 assert.match(app,/Multiple matches on one day share one rate; a missed day or completed cycle resets it/);
 assert.match(app,/Previous games retain their assigned commission policy/);
 assert.doesNotMatch(app,/new Monday resets/);
});

test('Historical fixed commissions retain their recorded rate when a matchmaker switches to streak mode',()=>{
 const person={id:'one',commission_mode:'streak',commission_policy_started_at:'2026-11-27T00:00:00Z'};
 const base={matchmaker_id:'one',amount_cents:3000};
 const rows=[
  {...base,id:'old',played_on:'2026-11-26',commission_mode:'fixed',commission_rate_bps:2000},
  {...base,id:'new',played_on:'2026-11-27',commission_mode:'streak',commission_policy_started_at:person.commission_policy_started_at},
  {...base,id:'next',played_on:'2026-11-28',commission_mode:'streak',commission_policy_started_at:person.commission_policy_started_at}
 ];
 const ledger=getMatchmakingFinance(rows,'2026-11');
 assert.equal(ledger.total,9000);
 assert.equal(ledger.fee,1500);
 assert.equal(ledger.rows.find(r=>r.id==='old').commission_cents,600);
 assert.equal(ledger.rows.find(r=>r.id==='new').streakDay,1);
 assert.equal(ledger.rows.find(r=>r.id==='next').streakDay,2);
 assert.equal(getMatchmakingCurrentStreak(rows,'2026-11-29',person).currentCommissionBps,2000);
 assert.equal(getMatchmakingCurrentStreak(rows,'2026-11-29',{...person,commission_mode:'fixed',commission_bps:2500}).currentCommissionBps,2500);
});
