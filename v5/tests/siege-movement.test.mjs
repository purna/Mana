import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/siege.js', import.meta.url), 'utf8');
const simulation = source.slice(source.indexOf('/* ---------- simulation ---------- */'), source.indexOf('/* end() supplied by the campaign adapter */'));

test('an advancing archer routes around a cliff toward an off-centre objective', () => {
  const squad = { side:'A', t:'archer', x:0.5, y:2.5, hp:30, max:30, adv:true, ac:0 };
  const objective = { t:'palace', x:2, y:2, hp:1000, max:1000, loot:0 };
  const G = { city:0 };
  runInNewContext(simulation + `
    CUR = {
      gtype: Array.from({length:N}, () => Array(N).fill(0)),
      ter: Array.from({length:N}, () => Array(N).fill(0))
    };
    CUR.ter[1][2] = 3;
    newSim([objective], [squad], 'attack', 0);
    G.sim.go = true;
    for(let i=0;i<120;i++) step(.025);
  `, {
    G, squad, objective, C:3, N:5, PI:Math.PI, BATTLE_LIMIT:240,
    hgAt:() => 0, S:{ palace:{ blk:1 } },
    T:{ archer:{ sp:1.6, r:1, d:1 } }, BM:{ archer:1 }, nn:() => 1
  });
  assert.equal(G.sim.pf[objective.x + objective.y*5], 0);
  assert.ok(squad.x > 1.5, 'squad travels around the cliff');
  assert.ok(objective.hp < 1000, 'archer reaches firing range and attacks');
});
