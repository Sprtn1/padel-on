import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261222080000_matchmaking_signal_only_on_change.sql',import.meta.url),'utf8');
test('reservation and payment changes touch matchmaking only when a game needs changing',()=>{
 // A statement-level realtime trigger fires even when an UPDATE matches no rows.
 const updates=[...sql.matchAll(/UPDATE public\.nazih_games/g)];
 assert.equal(updates.length,2);
 for(const m of updates)assert.match(sql.slice(0,m.index),/IF EXISTS\(SELECT 1 FROM public\.nazih_games[^;]*THEN\s*$/);
 assert.doesNotMatch(sql,/drop |delete from|truncate|grant /i);
});
