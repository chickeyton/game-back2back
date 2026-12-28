const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function firingLane(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    profile.roster.unit6 = recruit('unit6');
    function fire(id, key, extra = false) {
      writeFormation(profile.defensePlan[0],[{id, x: 0, y: 0}]);
      const c = crew(id);
      c.gear[0] = key;
      if (extra) {
        c.skills[4].rank = 2;
        c.tech = {key, index: 4};
      }
      deploy();
      walls.fill(0);
      // Insert rear targets first to check that contact distance decides the order.
      for (const d of [5, 4, 3, 2, 1])
        spawn('ox', point(hero(), run.heading, d)).state = 'walk';
      volley(hero(), 1/60);
    }
    const damage = () => run.enemies.map(e => e.max - e.hp).reverse();
    ${source}
  `, context);
}

test('one rifle shot deals full then half damage and stops at its normal limit', () => {
  firingLane(`
    fire('joe', 'rifle');
    advanceShots(0.5);
    assert.deepEqual(damage(), [36,18,0,0,0]);
    assert.equal(hero().records[0].damage, 54);
    assert.equal(run.salvos.length, 0);
  `);
});

test('the sniper rifle hits three enemies and Rail shot plus Overpenetration extend it to five', () => {
  firingLane(`
    fire('joe','sniper');
    advanceShots(0.5);
    assert.deepEqual(damage(),[80,40,20,0,0]);
    assert.equal(run.salvos.length,0);
  `);
  firingLane(`
    fire('unit6','sniper',true);
    advanceShots(0.5);
    assert.deepEqual(damage(),[80,40,20,10,5]);
  `);
});

test('the anti-materiel rifle halves damage across four targets and stops before a fifth', () => {
  firingLane(`
    fire('joe','amr');
    assert.equal(run.salvos[0].remaining,15);
    assert.ok(valid(profile));
    advanceShots(0.5);
    assert.deepEqual(damage(),[144,72,36,18,0]);
    assert.equal(run.salvos.length,0);
    assert.equal(hero().training[0].pts,300); // Joe starts at rank 2.
    assert.equal(weaponStats(crew('unit6'),'amr').pierce,5);
  `);
});

test('a sniper can fire at 18 tiles, save in flight and interrupt a Quill on impact', () => {
  firingLane(`
    random = () => 0.5;
    crew('joe').gear[0]='sniper';
    deploy();
    walls.fill(0);
    const target=spawn('quill',point(hero(),0,18.1));
    Object.assign(target,{state:'aim',hp:180,max:180});
    volley(hero(),0);
    assert.equal(run.salvos.length,0);
    Object.assign(target,point(hero(),0,18));
    volley(hero(),0);
    assert.equal(run.salvos[0].remaining,18);
    assert.ok(valid(profile));
    profile=restoreProfile(clone(profile));
    run=profile.run;
    advanceShots(1);
    assert.equal(run.enemies[0].hp,60);
    assert.equal(run.enemies[0].state,'rest');
    assert.equal(run.salvos.length,0);
  `);
});

test('Rail shot and Overpenetration halve damage repeatedly across frames and save reload', () => {
  firingLane(`
    fire('unit6', 'rifle', true);
    advanceShots(1/20);
    assert.deepEqual(damage(), [36,0,0,0,0]);
    profile = restoreProfile(clone(profile));
    run = profile.run;
    assert.ok(valid(profile));
    for (let i = 0; i < 40; i++) advanceShots(1/60);
    assert.deepEqual(damage(), [36,18,9,5,0]);
  `);
});

test('each pellet tracks its own penetrations and rounds damage only after modifiers', () => {
  firingLane(`
    fire('joe', 'shotgun', true);
    const shell = run.salvos[0];
    shell.rounds = shell.rounds.slice(0, 2);
    for (const pellet of shell.rounds) pellet.a = run.heading;
    run.enemies.at(-2).cracked = 3;
    advanceShots(0.5);
    // Each second hit rounds 7 × 0.5 × 1.25 to 4.
    assert.deepEqual(damage(), [14,8,0,0,0]);
  `);
});

test('the laser carbine hits only the first enemy and its beam ends on the hitbox', () => {
  firingLane(`
    fire('unit6', 'laser');
    assert.deepEqual(damage(), [24,0,0,0,0]);
    const beam = fx.find(v => v.type === 'beam');
    const nearest = run.enemies.at(-1);
    assert.ok(Math.abs(distance(point(hero(), beam.aim, beam.length), nearest) - nearest.radius) < 1e-8);
    assert.equal(hero().records[0].damage, 24);
    assert.equal(run.salvos.length, 0);
  `);
});

test('neither Rail shot nor a forced Overpenetration bonus lets energy shots pierce', () => {
  firingLane(`
    fire('unit6', 'laser', true);
    assert.equal(canUse(crew('unit6'), 4, 'laser'), false);
    assert.equal(weaponStats(crew('unit6'), 'laser').pierce, 1);
    assert.deepEqual(damage(), [24,0,0,0,0]);
  `);
});
