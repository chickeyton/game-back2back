// Run with node tests/playthrough.cjs [seed] [advance|react] [bat|pistol].
// Deterministic movement trials for comparing balance changes. No browser save is touched.
// "react" sidesteps immediate threats. "advance" makes room for followers and closes on the boss.
const fs = require('node:fs'),
  path = require('node:path');
const code = ['data', 'missions', 'combat', 'depot', 'defense','autopilot', 'squads']
  .map((name) => fs.readFileSync(path.join(__dirname, '../dist', name + '.js'), 'utf8'))
  .join('\n');
function play(options) {
  // Only the presentation and persistence layer is stubbed. Use the live game clock,
  // inventory, mission gates, attacks, AI, debrief rewards and save validation.
  let page = 'combat',
    selected = 'joe',
    modal = { open: false, close() {} },
    screenEl = {},
    field = {};
  function btn() {
    return '';
  }
  function portrait() {
    return '';
  }
  function icon() {
    return '';
  }
  function paintIcons() {}
  function showOutcome(){ page="results"; }
  function updateMagicHUD() {}
  function selectUnit(i) {
    run.active = i;
    keys.clear();
  }
  save = resume = sound = () => {};
  function pilot(caseName, tick) {
    const h = hero();
    keys.clear();
    function turn(x, y, threshold = 0.414) {
      if (Math.abs(x) > Math.abs(y) * threshold) keys.add(x > 0 ? 'KeyD' : 'KeyA');
      if (Math.abs(y) > Math.abs(x) * threshold) keys.add(y > 0 ? 'KeyS' : 'KeyW');
    }
    function toward(p) {
      turn(p.x - h.x, p.y - h.y);
    }
    function dir(a) {
      turn(Math.cos(a), Math.sin(a));
    }
    if (caseName === 'square') {
      if (run.t >= 1.6) dir((Math.floor((run.t - 1.6) / 3.3) * Math.PI) / 2);
      return;
    }
    const boss = run.enemies.find((e) => e.boss);
    if (boss) {
      const a = angle(h, boss),
        d = distance(h, boss);

      // Only react to visible telegraphs, live bolts and the boss's current position.
      if (boss.state === 'wind' || (boss.state === 'dash' && d < 5)) {
        const cross = Math.sin(angle(boss, h) - boss.aim) * d;
        if (Math.abs(cross) < 2.1) {
          let side = boss.aim + (Math.PI / 2) * (cross < -0.15 ? -1 : 1);
          if (!clearLine(h, point(h, side, 1.8), 0.3)) side += Math.PI;
          return dir(side);
        }
      }
      if (boss.state === 'cast' && boss.lines.length) {
        const r = distance(boss.origin, h),
          alpha = angle(boss.origin, h);
        if (boss.lines.some((t) => Math.abs(Math.sin(t - alpha)) * r < (caseName === 'advance' ? 2.6 : 1.65))) {
          const opts = [0, 1, 2, 3]
            .map((k) => boss.lines[0] + Math.PI / 4 + (k * Math.PI) / 2)
            .map((t) => point(boss.origin, t, 4.5))
            .filter((p) => clearLine(h, p, 0.3));
          if (opts.length) {
            const score = (p) => distance(p, h) + (caseName === 'advance' ? distance(p, boss) * 0.9 : 0);
            return toward(opts.sort((p, q) => score(p) - score(q))[0]);
          }
        }
      }
      if (boss.state==='cast' && boss.circles.length) {
        const safety=p=>Math.min(...boss.circles.map(c=>distance(c,p)));
        const choices=Array.from({length:8},(_,k)=>point(h,k*Math.PI/4,2.5))
          .filter(p=>clearLine(h,p,.35)).sort((p,q)=>safety(q)-safety(p));
        if (choices.length && safety(h)<3.6) return toward(choices[0]);
        return;
      }
      if (caseName === 'advance' && boss.state === 'cast') return;
      const bolt = run.bullets.find((b) => distance(b, h) < 3.4);
      if (bolt) return dir(angle(h, bolt) + Math.PI / 2);
      if (d < 1.8) return dir(a + Math.PI);
      if (d < (caseName === 'advance' ? 3 : 8) && Math.abs(deltaAngle(a - run.heading)) < 0.24) return;
      return dir(a);
    }
    if (maps[profile.map].task==='hold') {
      if (distance(h,center)>4) return toward(center);
      const threats=run.enemies.filter(e=>clearLine(h,e)).sort((a,b)=>distance(a,center)-distance(b,center));
      if (threats.length && Math.abs(deltaAngle(angle(h,threats[0])-run.heading))>.3) toward(threats[0]);
      return;
    }
    if (run.ward?.remaining && inWard(h)) {
      const attacker = run.enemies.filter(e=>clearLine(h,e)).sort((a,b)=>distance(h,a)-distance(h,b))[0];
      if (attacker && distance(h,attacker)<10 && Math.abs(deltaAngle(angle(h,attacker)-run.heading))>.22)
        return toward(attacker);
      return;
    }
    const optional = profile.map===8 && caseName==='react' ? bells.filter((p,i)=>run.district.bells[i]) : [];
    const goals = optional.length ? optional : storyGoals();
    const direct = goals
      .filter((p) => distance(h,p) < 10 && clearLine(h,p,.38))
      .sort((a,b) => distance(h,a)-distance(h,b))[0];
    if (direct) return toward(direct);
    // Route through the centers of five-tile lanes, as if following the map preview.
    const tile = (p) => Math.floor(p.x / 5) + 13 * Math.floor(p.y / 5);
    const pos = (i) => ({ x: (i % 13) * 5 + 2.5, y: Math.floor(i / 13) * 5 + 2.5 });
    const start = tile(h),
      queue = [start],
      previous = new Map([[start, null]]);
    for (let i = 0; i < queue.length; i++) {
      let u = queue[i];
      const goal = goals.find((p) => tile(p) === u);
      if (goal) {
        if (u === start) return toward(goal);
        while (previous.get(u) !== start) u = previous.get(u);
        const next = pos(u),
          mid = pos(start);
        if (!clearLine(h, next, 0.31)) return toward(mid);
        if (next.x === mid.x && Math.abs(next.x - h.x) > 0.6) return turn(next.x - h.x, Math.sign(next.y - h.y));
        if (next.y === mid.y && Math.abs(next.y - h.y) > 0.6) return turn(Math.sign(next.x - h.x), next.y - h.y);
        return toward(next);
      }
      for (const j of [u - 13, u - 1, u + 13, u + 1])
        if (!previous.has(j) && !solid(pos(j).x, pos(j).y)) {
          previous.set(j, u);
          queue.push(j);
        }
    }
  }

  function campaign({
    seed = 1,
    mode = 'advance',
    side = 'bat',
    gear = true,
    dt = 1 / 60,
    delay = 12,
    maxRuns = 3,
    density = 5,
  }) {
    let rnd = seed,
      log = [];
    const nextSeed = () => (rnd = (Math.imul(1664525, rnd) + 1013904223) >>> 0);
    profile = newProfile();
    profile.settings.muted = true;
    profile.density = density;
    function take(id, k) {
      const item = items[k],
        c = crew(id);
      if (!c || !canEquip(c, k) || c.gear[item.slot]) return;
      if (!profile.bag.includes(k)) {
        if (!stock().includes(k) || profile.scrap < item.price) return;
        profile.scrap -= item.price;
        profile.bag.push(k);
      }
      equip(c, profile.bag.indexOf(k));
    }
    function record(name, ok, hp) {
      const row = [
        name,
        ok ? 'pass' : 'loss',
        Math.round(run.t),
        run.kills,
        hp,
        crew('joe').lv,
        profile.scrap,
        profile.supplies.ammo,
        profile.defensePlan.map((p) => p.ids.length).join('/'),
      ];
      log.push(row);
      if (!valid(profile)) throw Error('bad save after ' + name);
      profile = restoreProfile(clone(profile));
    }
    for (const map of chapters) {
      if (!mapOpen(map)) throw Error('blocked ' + map);
      profile.map = map;
      if (map === 0 && side) take('joe', side);
      if (map === 4) assignMember('lin', 0);
      if (map === 1) {
        assignMember('sana', 0);
        if (gear) {
          take('sana', 'bat');
          take('lin', 'rifle');
        }
      }
      if (map === 5) {
        assignMember('brick', 0);
        if (gear) {
          take('brick', 'shield');
          take('joe', 'helmet');
        }
      }
      if (map === 2) {
        assignMember('unit6', 0);
        if (gear) {
          take('unit6', 'pistol');
          take('lin', 'vest');
        }
      }
      let pass = false;
      for (let i = 0; i < maxRuns && !pass; i++) {
        if (profile.supplies.ammo < 75) buyPack('ammo');
        page = 'combat';
        deploy();
        run.seed = nextSeed();
        keys.clear();
        fx = [];
        navTarget = -1;
        flow();
        for (let tick = 0; page === 'combat' && run.t < 120; tick++) {
          if (tick % delay === 0) pilot(map === 3 ? 'square' : mode, tick);
          stepGame(dt);
        }
        if (page === 'combat') finish('retreat');
        pass = !!profile.clears[map];
        record(maps[map].name, pass, controlled().hp);
      }
      if (!pass) break;
    }
    return { log, done: profile.clears[chapters.at(-1)] > 0 };
  }
  return campaign(options);
}
// Keep test doubles and game declarations in one script scope, as in the browser.
const driver = play.toString();
const simulate = require('node:vm').compileFunction(
  code + '\n' + driver.slice(driver.indexOf('{') + 1, driver.lastIndexOf('}')),
  ['options'],
);
if (require.main === module) {
  const [seed = '4321', mode = 'advance', side = 'bat'] = process.argv.slice(2);
  if (
    !['advance', 'react'].includes(mode) ||
    !['bat', 'pistol'].includes(side) ||
    !Number.isSafeInteger(Number(seed))
  )
    throw Error('Expected a seed, advance or react, and bat or pistol.');
  const result = simulate({ seed: Number(seed), mode, side });
  console.log('Mission / outcome / seconds / kills / squad or Survivor Bus HP / Joe level / scrap / ammo / squad sizes');
  for (const row of result.log) console.log(row.join('  '));
  console.log(result.done ? 'Campaign cleared' : 'Stopped after three attempts at the same stage');
}
module.exports = { simulate };
