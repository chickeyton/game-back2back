const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function game(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    profile.map = 0;
    ${source}
  `, context);
}

test('density multiplies ordinary waves on every map without multiplying elites or bosses', () => {
  game(`
    assert.equal(profile.density, 5);
    for (const map of [0, 1, 2]) for (const factor of [1, 5, 10]) {
      profile.map = map;
      profile.density = factor;
      profile.run = null;
      deploy();
      let total = 0;
      for (let i = 0; i < 48; i++) {
        run.t = i * 10;
        waves();
        run.t += 6;
        waves();
        assert.equal(run.queue.length, 0);
        assert.equal(run.enemies.filter(e => e.elite).length, Number(i === 6 || i === 12));
        const ordinary = run.enemies.filter(e => !e.elite);
        const base = [3, 5, 7, 9][Math.min(3, Math.floor(i / 6))] + map - Number(map === 0 && i === 0);
        assert.equal(ordinary.length, base * factor);
        total += ordinary.length;
        run.enemies = [];
      }
      assert.equal(total, (360 + map * 48 - Number(map === 0)) * factor);
      if (maps[map].task !== 'boss') continue;
      Object.assign(hero(),run.targets[0]);
      stepMission();
      assert.equal(run.enemies.length, 1);
      assert.equal(run.enemies[0].id, maps[map].boss);
    }
  `);
});

test('full crowds drop excess spawns and keep the boss scheduled', () => {
  game(`
    for (const [density, cap] of [[1, 60], [5, 180], [10, 300]]) {
      profile.run = null;
      profile.density = density;
      deploy();
      for (let i = 0; i < 48; i++) {
        run.t = i * 10;
        waves();
        run.t += 7;
        waves();
        run.enemies = run.enemies.filter(e => !e.elite);
      }
      assert.equal(run.enemies.length, cap);
      assert.equal(run.queue.length, 0);
      Object.assign(hero(),run.targets[0]);
      stepMission();
      assert.equal(run.enemies.length, cap + 1);
      assert.ok(valid(profile));
    }
  `);
});

test('suspended waves retain their density and reject invalid densities', () => {
  game(`
    profile.density = 10;
    deploy();
    waves();
    const saved = restoreProfile(clone(profile));
    assert.equal(saved.run.queue.length, 19);
    assert.equal(saved.run.density, 10);
    saved.run.density = 999;
    assert.ok(!valid(saved));
    assert.throws(()=>restoreProfile(saved));
  `);
});
