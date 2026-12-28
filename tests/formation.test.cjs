const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function formation(followers = 1) {
  const context = vm.createContext({ followers });
  for (const name of ['data.js', 'missions.js', 'combat.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  return vm.runInContext(
    `
    save = resume = () => {};
    profile.settings.muted = true;
    profile.roster.unit6 = recruit('unit6');
    const squad=team();
    squad.push({id:'unit6', x:0, y:-formationRadius});
    for (const id of ['lin','moss','sana','relay','brick'].slice(0, followers - 1)) {
      profile.roster[id] = recruit(id);
      squad.push({id, ...ringOffset(squad.length - 2)});
    }
    writeFormation(profile.defensePlan[0],squad);
    deploy();
    walls.fill(0);
    ({
      get state() { return run; },
      aimAt(id, level) { return stats(recruit(id, level)).aim; },
      canTarget(index, key, degrees) {
        const f = run.members[index], w = weaponStats(crew(f.id), key);
        const target = spawn('stray', point(f, aimDirection(f) + degrees * Math.PI / 180, 2));
        target.state = 'walk';
        f.timers[w.slot] = 0;
        trace(f, w, w.slot, [target]);
        return f.timers[w.slot] > 0;
      },
      move(key, frames) {
        keys.clear();
        if (key) keys.add(key);
        for (let i=0; i<frames; i++) moveSquad(1/60);
      },
      blockEast() {
        hero().x = 32.7;
        walls[32 * 64 + 33] = 1;
      },
      reload() {
        profile = restoreProfile(clone(profile));
        run = profile.run;
      },
      snapshot() {
        return [run.formationRotation, ...run.members.slice(1).flatMap(f => [f.x, f.y, aimDirection(f)])];
      }
    })
  `,
    context
  );
}

test('Aim is halved at every level, including fractional values and capped growth', () => {
  const f = formation();
  for (const [id, base, growth] of [
    ['joe', 60, 2], ['lin', 65, 3], ['unit6', 84, 3], ['moss', 0, 0],
    ['sana', 54, 2], ['relay', 90, 2], ['brick', 0, 0],
  ]) {
    for (let level = 1; level <= 10; level++) {
      assert.equal(f.aimAt(id, level), Math.min(100, base + (level - 1) * growth) / 2);
    }
  }
});

test('resuming a fight refreshes main weapon sectors and keeps side weapons omnidirectional', () => {
  const f = formation();
  f.state.members[0].attrs.aim = 60;
  f.state.members[1].attrs.aim = 84;
  f.reload();
  f.reload();
  assert.equal(f.canTarget(0, 'rifle', 15), true);
  assert.equal(f.canTarget(0, 'rifle', 15.1), false);
  assert.equal(f.canTarget(1, 'rifle', -21), true);
  assert.equal(f.canTarget(1, 'rifle', -21.1), false);
  assert.equal(f.canTarget(0, 'pistol', 180), true);
});

test('each extra follower costs 18 degrees per second, with no delay to leader heading', () => {
  for (const [i, rate] of [180, 162, 144, 126, 108, 90].entries()) {
    const f = formation(i + 1);
    f.move('KeyS', 1);
    assert.equal(f.state.heading, Math.PI / 2);
    f.move('KeyS', 14);
    assert.equal(Math.round(f.state.formationSpeed * 180 / Math.PI), rate);
    f.move('KeyS', 30);
    if (i === 0) assert.equal(f.state.formationRotation, Math.PI / 2);
    if (i === 5) assert.ok(f.state.formationRotation < Math.PI / 3);
    f.move('KeyS', 35);
    assert.equal(f.state.formationRotation, Math.PI / 2);
  }
});

test('resuming an older full squad mid-turn preserves direction at the new speed limit', () => {
  const f = formation(6);
  for (const sign of [-1, 1]) {
    f.state.formationSpeed = sign * 0.75 * Math.PI;
    f.reload();
    assert.equal(f.state.formationSpeed, sign * Math.PI / 2);
  }
});

test('a mid-turn stop holds follower position and aim, then accelerates from rest', () => {
  const f = formation();
  assert.equal(f.state.heading, 0);
  f.move('KeyS', 15);
  const stopped = f.snapshot();
  assert.ok(stopped[0] > 0 && stopped[0] < Math.PI / 2);
  f.move(null, 120);
  assert.deepEqual(f.snapshot(), stopped);
  assert.equal(f.state.formationSpeed, 0);
  assert.ok(f.state.members.every((m) => !m.walk));
  f.reload();
  f.move(null, 60);
  assert.deepEqual(f.snapshot(), stopped);
  f.move('KeyS', 1);
  assert.ok(f.state.formationSpeed > 0 && f.state.formationSpeed < Math.PI / 5);
  f.move('KeyS', 60);
  assert.equal(f.state.formationRotation, Math.PI / 2);
});

test('pushing into a wall cannot rotate the formation, but moving away can', () => {
  const f = formation();
  f.blockEast();
  const stopped = f.snapshot();
  f.move('ArrowRight', 90);
  assert.equal(f.state.members[0].walk, false);
  assert.deepEqual(f.snapshot(), stopped);
  f.move('ArrowLeft', 15);
  assert.ok(Math.abs(f.state.formationRotation) > 0);
});
