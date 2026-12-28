const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fight(front, { shield = true, side = null, level = 1 } = {}) {
  const ctx = vm.createContext({ front, shield, side, level });
  for (const file of ['data.js', 'missions.js', 'combat.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', file), 'utf8'), ctx, { filename: file });
  }
  return vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    profile.map = 0;
    const c = profile.roster[front] = recruit(front);
    c.lv = level;
    const before = stats(c);
    if (shield) {
      profile.bag.push('shield');
      equip(c, 0);
      c.gear[1] = side;
    }
    writeFormation(profile.defensePlan[0],[{id:'joe', x:0, y:0}, {id:front, x:formationRadius, y:0}]);
    profile = restoreProfile(clone(profile));
    deploy();
    walls.fill(0);
    const [rear, bearer] = run.members;
    ({
      before, bearer, rear, run, fx,
      canTrain: techniques.some((_, i) => canUse(crew(front), i, 'shield')),
      attack() {
        const target = spawn('ox', point(bearer, Math.PI / 2, 0.5));
        setState(target, 'walk', 0);
        volley(bearer, 1 / 60);
        return target;
      },
      charge(id, elite = false, gap = 1.6) {
        const e = spawn(id, point(bearer, 0, gap), elite, id === 'conductor');
        warnCharge(e, bearer);
        e.timer = 0;
        do {
          run.t += 1 / 60;
          enemiesStep(1 / 60);
          resolveIncoming();
        } while (e.state === 'dash');
        return e;
      }
    })
  `, ctx);
}

test('a full charge crosses the aimed survivor and reaches the rest of the formation at the original speed', () => {
  for (const [id, gap, length, duration] of [
    ['skitter', 3, 6, 0.64], ['ox', 7, 14, 1.4], ['conductor', 9, 18, 2],
  ]) {
    const open = fight('brick', { shield: false });
    const start = open.bearer.x + gap;
    const e = open.charge(id, false, gap);
    assert.equal(e.length, length);
    assert.equal(e.duration, duration);
    assert.ok(Math.abs(start - e.x - length) < 1e-8);
    assert.ok(Math.abs(open.run.t - duration) < 1 / 60);
    assert.deepEqual([...e.dashHits], ['brick', 'joe']);
    assert.ok(open.bearer.taken > 0 && open.rear.taken > 0);

    const guarded = fight('brick');
    const stopped = guarded.charge(id, false, gap);
    assert.deepEqual([...stopped.dashHits], ['brick']);
    assert.ok(stopped.x > guarded.bearer.x);
    assert.equal(guarded.rear.taken, 0);
  }
});

test('a shield adds its fixed Armor only to the wearer, regardless of Strength', () => {
  for (const id of ['lin', 'relay', 'moss', 'brick']) {
    const { before, bearer, rear, canTrain } = fight(id);
    assert.equal(bearer.attrs.defense - before.defense, 30);
    assert.equal(bearer.attrs.armor - before.armor, 30);
    assert.equal(rear.attrs.defense, 10);
    assert.equal(canTrain, false);
  }
});

test('shield alone never attacks, earns practice, or deals retaliatory damage', () => {
  const { bearer, attack, run } = fight('brick');
  const training = JSON.stringify(bearer.training);
  const target = attack();
  assert.equal(target.hp, target.max);
  assert.equal(bearer.dealt, 0);
  assert.deepEqual([...bearer.shots], [0, 0]);
  assert.equal(run.salvos.length, 0);
  assert.equal(JSON.stringify(bearer.training), training);
});

test('the side slot still attacks independently with a shield', () => {
  for (const [id, side] of [['lin', 'pistol'], ['moss', 'bat']]) {
    const { bearer, attack } = fight(id, { side });
    attack();
    assert.deepEqual([...bearer.shots], [0, 1]);
  }
});

test('a successful stop takes one mitigated hit, cancels the elite follow-up and protects the leader', () => {
  const { bearer, rear, charge, run } = fight('brick');
  const e = charge('ox', true);
  assert.equal(e.state, 'rest');
  assert.equal(e.hp, e.max);
  assert.equal(bearer.taken, 6);
  assert.equal(rear.taken, 0);
  assert.equal(run.max - run.hp, 6);
  assert.ok(e.x > bearer.x);
});

test('Strength gates interception, independent of Ward, immunity, and ordinary Defense', () => {
  const weak = fight('lin');
  weak.run.buffs[4] = 3;
  weak.charge('ox');
  assert.ok(weak.bearer.taken > 0 && weak.rear.taken > 0);
  const unarmedGuard = fight('brick', { shield: false });
  unarmedGuard.charge('ox');
  assert.ok(unarmedGuard.rear.taken > 0);
  const strong = fight('lin');
  strong.run.barrierUntil = 5;
  const leap = strong.charge('skitter');
  assert.ok(leap.x > strong.bearer.x);
  assert.equal(strong.bearer.taken, 0);
});

test('a 120 Strength tie stops the Conductor, 110 fails, and leveling up changes the outcome', () => {
  for (const [id, level, stops] of [['brick', 1, true], ['moss', 1, false], ['moss', 4, true]]) {
    const { charge, rear, bearer } = fight(id, { level });
    const boss = charge('conductor');
    assert.equal(boss.state, 'aim');
    assert.equal(boss.x > bearer.x, stops);
    assert.equal(boss.timer, stops ? 2.5 : 1);
    assert.equal(!!boss.cracked, stops);
    assert.equal(rear.taken === 0, stops);
  }
});

test('swept contact resolves the front shield first even with overlapping squad hitboxes', () => {
  const { charge, rear, bearer } = fight('brick');
  rear.x = bearer.x - 0.01;
  charge('ox');
  assert.equal(rear.taken, 0);
  assert.equal(bearer.taken, 6);
});
