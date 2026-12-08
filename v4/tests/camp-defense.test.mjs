import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

test('raid damage carries back to defenses and repairs charge only for a damaged target', () => {
  const tower = { kind:'tower', x:4, y:4 };
  const post = { kind:'sentry', x:8, y:4 };
  const tent = { kind:'tent', x:10, y:4 };
  const context = createContext({
    structures:[tower, post, tent],
    state:{ wood:1, stone:1 },
    BUILD_LABELS:{ tower:'Watchtower', sentry:'Sentry post' },
    dist:(a,b) => Math.hypot(a.x-b.x,a.y-b.y),
    clamp:(v,min,max) => Math.max(min,Math.min(max,v)),
    markRebuild(){}, playSfx(){}, say(){}, saveGame(){}
  });
  for (const file of ['06-encounters.js','10-muster.js']){
    runInContext(readFileSync(new URL('../js/game/' + file, import.meta.url), 'utf8'), context);
  }
  runInContext('cancelBuild = () => {}; applyRaidDefenseDamage([{index:0,integrity:.5},{index:1,integrity:0}]);', context);
  assert.equal(tower.integrity, .5);
  assert.deepEqual([...context.structures], [tower,tent]);
  runInContext('repairCampDefense(4,4); repairCampDefense(4,4);', context);
  assert.equal(runInContext('defenseCondition(structures[0])', context), 1);
  assert.deepEqual(context.state, { wood:0, stone:0 });
});
