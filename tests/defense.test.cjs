// Run with node --test tests/defense.test.cjs from the game directory.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the same scripts as the browser, skipping storage and the animation loop.
function fight({ brickLeads = false, vest = true } = {}) {
  const context = vm.createContext({ brickLeads, vest });
  for (const name of ['data.js', 'missions.js', 'combat.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  return vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    profile.map = 0;
    profile.roster.brick = recruit('brick');
    if (!vest) crew('brick').gear[3] = null;
    writeFormation(profile.defensePlan[0],(brickLeads ? ['brick', 'joe'] : ['joe', 'brick'])
      .map((id, i) => ({id, x: i * formationRadius, y: 0})));
    deploy();
    walls.fill(0);
    const joe = run.members.find(m => m.id === 'joe');
    const brick = run.members.find(m => m.id === 'brick');
    ({
      run, joe, brick,
      bolt(fromRight) {
        const origin = fromRight ? run.members[1] : run.members[0];
        const angle = fromRight ? Math.PI : 0;
        run.bullets.push({...point(origin, angle + Math.PI, 1), angle, life: 3, source: 'quill'});
        for (let i = 0; i < 40 && run.bullets.length; i++) {
          run.t += 1 / 60;
          enemiesStep(1 / 60);
          resolveIncoming();
        }
      },
      blast() {
        detonate({id: 'scribe', lines: [], circles: [{x: 32.875, y: 32}]});
        resolveIncoming();
      }
    })
  `, context);
}

test('the first survivor struck determines the cost of a bolt, in either formation', () => {
  for (const brickLeads of [true, false]) {
    const { run, joe, brick, bolt } = fight({ brickLeads });
    assert.equal(run.hp, 76);
    assert.equal(joe.attrs.strength, 50);
    assert.equal(joe.attrs.defense, brickLeads ? 18 : 10);
    assert.equal(brick.attrs.strength, 120);
    assert.equal(brick.attrs.defense, brickLeads ? 46 : 38);
    bolt(!brickLeads);
    assert.equal(brick.taken, brickLeads ? 6 : 7);
    assert.equal(joe.taken, 0);
    assert.equal(run.hp, brickLeads ? 70 : 69);
    // Brick's hit protection must not shield Joe.
    bolt(brickLeads);
    assert.equal(joe.taken, brickLeads ? 10 : 12);
    assert.equal(run.hp, brickLeads ? 60 : 57);
  }
});

test('removing the vest affects only the wearer when a blast hits both', () => {
  for (const vest of [true, false]) {
    const { run, joe, brick, blast } = fight({ vest });
    assert.equal(brick.attrs.defense, vest ? 38 : 32);
    blast();
    assert.equal(joe.taken, 11);
    assert.equal(brick.taken, vest ? 6 : 7);
    assert.equal(run.hp, vest ? 59 : 58);
    blast();
    assert.equal(run.hp, vest ? 59 : 58);
  }
});

test('Ward adds to each individual defense and Barrier protects both members', () => {
  const { run, joe, brick, blast } = fight();
  run.buffs[4] = 1;
  run.barrierUntil = 5;
  blast();
  assert.equal(run.hp, 76);
  run.t = 5;
  blast();
  assert.equal(joe.taken, 10);
  assert.equal(brick.taken, 6);
  assert.equal(run.hp, 60);
});
