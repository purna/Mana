import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

test('muster shortcuts fill projected shortfalls using eligible idle crews', () => {
  const status = { textContent:'' };
  const context = createContext({
    window:{},
    document:{ getElementById:id => id === 'roleAssignmentStatus' ? status : { querySelector:() => null } },
    state:{ mode:'roles', day:1, manna:0, campWater:34, wood:0 },
    playSfx(){}
  });
  const run = source => runInContext(source, context);
  for (const file of ['01-boot-core.js','10-muster.js']){
    run(readFileSync(new URL('../js/game/' + file, import.meta.url), 'utf8'));
  }
  run("state.tribeRoles = emptyTribeRoles(); renderRoleMuster = () => {}; state.tribeRoles.Reuben.wood = 1;");
  run("assignMusterNeed('manna');");
  assert.equal(run('laborYields().manna'), 3);
  assert.equal(run('state.tribeRoles.Reuben.wood'), 1);
  assert.equal(run("musterNeeds().find(need => need.id === 'manna').met"), true);
  run("assignMusterNeed('wood');");
  assert.equal(run('laborYields().wood'), 2);
  assert.equal(run("musterNeeds().find(need => need.id === 'wood').crews"), 0);

  run("state.raidLog = [{day:1}]; state.tribeRoles = emptyTribeRoles(); for (const t of TRIBES) if (t.name !== 'Levi') state.tribeRoles[t.name].camp = tribeCrewCap(t.name);");
  run("assignMusterNeed('watch');");
  assert.equal(run('laborTotals().watch'), 0);
  run("state.tribeRoles.Judah.camp--; assignMusterNeed('watch');");
  assert.equal(run('state.tribeRoles.Levi.watch'), 0);
  assert.equal(run('state.tribeRoles.Judah.watch'), 1);
  assert.match(status.textContent, /1 more needed/);

  run("state.day = 7; state.tribeRoles = emptyTribeRoles(); assignMusterNeed('manna');");
  assert.equal(run('laborTotals().manna'), 0);
});

test('tribal materials are conserved and repeated heavy levies stall growth', () => {
  const context = createContext({ window:{}, state:{wood:0,stone:0,tribeStats:{}} });
  const run = source => runInContext(source, context);
  for (const file of ['01-boot-core.js','10-muster.js']){
    run(readFileSync(new URL('../js/game/' + file, import.meta.url), 'utf8'));
  }
  run(`state.tribeStats = seedTribeStats(); state.tribeRoles = emptyTribeRoles();
    state.tribeRoles.Reuben.wood = 2; state.tribeRoles.Reuben.stone = 1;
    state.tribeStats.Reuben.materialLevy = {wood:1,stone:0};
    collectTribalMaterials();
  `);
  assert.equal(run('state.wood'), 1);
  assert.equal(run('state.stone'), 0);
  assert.equal(run('state.tribeStats.Reuben.familyMaterials.wood'), 1);
  assert.equal(run('state.tribeStats.Reuben.familyMaterials.stone'), 1);
  assert.equal(run('state.tribeStats.Reuben.unrest'), 0);
  run(`state.tribeStats.Reuben.materialLevy = {wood:3,stone:1};
    collectTribalMaterials(); collectTribalMaterials(); collectTribalMaterials();`);
  assert.equal(run('state.wood'), 7);
  assert.equal(run('state.tribeStats.Reuben.unrest'), 12);
  assert.equal(run('advanceTribeProjects(state.tribeStats.Reuben)'), true);
  assert.equal(run('state.tribeStats.Reuben.levyHeavyDays'), 0);
  run('state.tribeStats.Reuben.familyMaterials.wood = 5;');
  assert.equal(run('advanceTribeProjects(state.tribeStats.Reuben)'), false);
  assert.equal(run('state.tribeStats.Reuben.familyProjects.tent'), 1);
  assert.equal(run('state.tribeStats.Reuben.familyMaterials.wood'), 0);
  assert.equal(run("buildingCapacity('granary',12,5)"), 1);
});
