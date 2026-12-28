'use strict';
const keys = new Set();
const center = { x: 32, y: 32 };
// Base HP, movement speed, collision radius and sprite size in logical pixels.
const enemyTypes = {
  stray: [11, 1.6, 0.41, 12],
  skitter: [9, 3.8, 0.34, 11],
  quill: [72, 1.3, 0.47, 16],
  ox: [180, 1.1, 0.69, 23],
  scribe: [88, 1.5, 0.47, 17],
  ironback: [96, 1.35, 0.62, 22],
  blister: [38, 2.45, 0.47, 17],
  stitcher: [48, 1.85, 0.44, 18],
  brood: [65, 1.45, 0.56, 20],
  moth: [42, 2.65, 0.41, 19],
};
const specialists = ['blister', 'ironback', 'moth', 'brood', 'stitcher'];
const blastRadius = 2.2, fuseTime = 1.25, mendRange = 5;
const crossWindup = 1.8;
const biteDamage = { stray: 10, ironback: 19, brood: 12, stitcher: 6 };
// Rotate replacements independently of combat rolls, preserving wave counts.
function waveEnemy(index, pack, ordinal) {
  // The first two tower waves meet the squad in a narrow lane. Keep the crowd
  // size, but avoid stacking a firing line of Quills behind the boss encounter.
  if (maps[profile.map].boss === 'surveyor' && run.wave < 2 && enemyIds[index] === 'quill' && pack % 2)
    return 'stray';
  if (index || ordinal || pack % 4 || maps[profile.map].task === 'training') return enemyIds[index];
  const start = profile.map === 0 ? 3 : maps[profile.map].task === 'escort' ? 1 : 0;
  if (run.wave < start) return 'stray';
  const offset = profile.map * 2;
  return specialists[(offset + run.wave - start + pack / 4) % specialists.length];
}
const waveCounts = [
  [3, 0, 0, 0, 0],
  [3, 1, 1, 0, 0],
  [3, 2, 1, 1, 0],
  [4, 2, 1, 1, 1],
];
const enemyIds = Object.keys(enemyTypes);
const isSmallEnemy = id => id === 'stray' || id === 'skitter';
let walls,
  navTarget = -1,
  nav = new Int16Array(4096),
  run,
  activeMagic = [],
  fx = [],
  fightClock = null;
const controlled = () => run.groups ? run.groups[run.active] : run;
const hero = () => controlled().members[0];
// Keep eliminated squads in the total. Switching control never resets it.
const missionKills = () => run.groups ? run.groups.reduce((n,g)=>n+(g?.kills ?? 0),0) : run.kills;
const survivorRadius = 0.3;
const hitRadius = f => f.turret ? 0.52 : survivorRadius;
function enemyTarget(e) {
  if (run.beacon && e.raider && !run.members.some(f => f !== run.beacon && distance(f, e) < 2))
    return run.beacon;
  let nearest = null,
    best = Infinity;
  for (const f of run.members) {
    if (f===run.beacon && !e.raider && distance(f,e)>2) continue;
    const d = (e.x - f.x) ** 2 + (e.y - f.y) ** 2;
    if ((!f.turret || f.hp > 0) && (d < best || (f.turret && d === best)) && clearLine(e, f)) {
      nearest = f;
      best = d;
    }
  }
  // The shared navigation field leads around obstacles until a survivor comes into view.
  return nearest ?? (e.raider ? run.beacon : hero());
}
const point = (p, a, d) => ({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
function random() {
  run.seed = (Math.imul(run.seed, 1664525) + 1013904223) >>> 0;
  return run.seed / 4294967296;
}
const choose = (arr) => arr[Math.floor(random() * arr.length)];
function solid(x, y, grid = walls) {
  return x < 1 || x >= 63 || y < 1 || y >= 63 || grid[Math.floor(y) * 64 + Math.floor(x)] !== 0;
}
function blocked(x, y, r = 0.26, grid = walls) {
  return solid(x - r, y - r, grid) || solid(x + r, y - r, grid) || solid(x - r, y + r, grid) || solid(x + r, y + r, grid);
}
function slide(p, dx, dy, r = 0.26) {
  const x = p.x,
    y = p.y;
  if (!blocked(x + dx, y, r)) p.x += dx;
  if (!blocked(p.x, y + dy, r)) p.y += dy;
  return x !== p.x || y !== p.y;
}
function clearLine(a, b, radius = 0) {
  const steps = Math.ceil(distance(a, b) * 4);
  for (let n = 1; n < steps; n++) {
    const x = a.x + ((b.x - a.x) * n) / steps, y = a.y + ((b.y - a.y) * n) / steps;
    if (radius ? blocked(x, y, radius) : solid(x, y)) return false;
  }
  return true;
}
function flow(target = hero()) {
  const start = Math.floor(target.y) * 64 + Math.floor(target.x);
  if (start === navTarget) return;
  navTarget = start;
  fillDistances(nav,start);
}
function fillDistances(field,start) {
  field.fill(-1);
  field[start] = 0;
  const queue = [start];
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    for (const j of [i - 64, i + 64, i - 1, i + 1])
      if (!walls[j] && field[j] === -1) {
        field[j] = field[i] + 1;
        queue.push(j);
      }
  }
}

function setState(e, state, t) {
  e.state = state;
  e.timer = t;
}
function fan(e, count, step, shift = 0) {
  for (let i = 0; i < count; i++)
    run.bullets.push({
      x: e.x,
      y: e.y,
      angle: e.aim + shift + (i - (count - 1) / 2) * step,
      life: 3,
      source: e.id,
    });
}
// Travel extends past the locked target. Acquisition distance and windup stay independent.
const chargeMoves = {
  skitter: { length: 6, duration: 0.64 },
  ox: { length: 14, duration: 1.4 },
  conductor: { length: 18, duration: 2 },
};
function warnCharge(e, target = enemyTarget(e)) {
  e.aim = angle(e, target);
  e.length = chargeMoves[e.id].length;
  setState(e, 'wind', e.id === 'skitter' ? 0.6 : 1.2);
}
function cast(e, second = false, h = enemyTarget(e)) {
  e.origin = { x: h.x, y: h.y };
  e.second = second;
  e.lines = [];
  e.circles = [];
  if (e.id === 'surveyor') {
    for (let i = 0; i < 2; i++) e.lines.push((i * Math.PI) / 2 + (second ? Math.PI / 4 : 0));
  } else if (e.id === 'saint') {
    for (let i = -1; i <= 1; i++) e.circles.push(point(h, run.heading + (second ? Math.PI / 2 : 0), 3 * i));
  } else e.circles.push(e.origin);
  if (e.id === 'surveyor') {
    if (!second && !e.explainedCross) say('Move diagonally until the whole squad clears the beams.',2);
    if (second && !e.explainedTurn) say('Rotated cross! Move straight to escape.',2);
    if (second) e.explainedTurn = true;
    else e.explainedCross = true;
  }
  setState(e, 'cast', e.id === 'surveyor' ? crossWindup : e.boss ? 1.5 : 1.4);
}
function inBeam(e, f, a) {
  return Math.abs(Math.sin(angle(e.origin,f) - a) * distance(f,e.origin)) <= 0.5 + hitRadius(f);
}
function detonate(e) {
  const h = hero();
  let clear = true;
  const grounded = new Set();
  for (const a of e.lines) {
    for (const f of run.members) {
      if (inBeam(e,f,a)) {
        const pad = chargedPad(f);
        if (pad>=0) {
          grounded.add(pad);
          continue;
        }
        if (!f.turret) clear = false;
        attackMember(f, 26, point(e.origin, a, 18), e.id);
      }
    }
    effect('line', e.origin, { aim: a }, 0.18);
  }
  // Consume each plate once after resolving the entire cross for all survivors.
  for (const pad of grounded) {
    run.district.ready[pad]=run.t+groundRecharge;
    effect('number',groundPads[pad],{label:'GROUNDED',color:'#82ffef'},0.8);
  }
  for (const p of e.circles) {
    for (const f of run.members) {
      if (distance(p, f) <= 1.5 + hitRadius(f)) attackMember(f, e.boss ? 20 : 16, p, e.id);
    }
    effect('blast', p, {}, 0.25);
  }
  if (e.boss && e.hp < e.max / 2 && !e.second) {
    cast(e, true);
    return;
  }
  if (e.id === 'surveyor' && clear) {
    e.cracked = run.t + 2;
    if (!e.cleanDodge) say('Squad clear! Fire at the exposed core.',2);
    e.cleanDodge = true;
  }
  if (e.id === 'saint') {
    const count = 2 * run.district.bells.filter(Boolean).length;
    if (!count) e.cracked=run.t+2;
    for (let i=0;i<count && run.enemies.length<enemyLimits.get(run.density);i++)
      spawn('stray', freeSpot(h, i*TAU/count, 8, 11), false, false, true);
  }
  setState(e, 'rest', e.boss ? 2 : 2.6);
}
// Commit to a short flank so a turn can wrong-foot a Skitter.
function approach(e, h, d, dt) {
  const step = e.speed * dt * (e.slow > run.t ? 0.6 : 1);
  if (e.id === 'skitter' && !e.approached && d <= 8 && clearLine(e, h)) {
    e.approached = true;
    const side = deltaAngle(angle(h, e) - run.heading) >= 0 ? 1 : -1;
    const p = point(h, run.heading + (side * Math.PI) / 2, 3);
    if (d > 4 && !blocked(p.x, p.y) && clearLine(e, p)) {
      e.flank = p;
      e.flankUntil = run.t + 0.8;
    }
  }
  if (e.flank && e.flankUntil > run.t && walkEnemy(e, e.flank, step)) return;
  e.flank = null;
  pursue(e, step, h, walkEnemy);
}
// Resolve the swept hitboxes in travel order, even when the leader is first in the roster.
function chargeStep(e, dt) {
  const start = { x: e.x, y: e.y };
  // Consume only the remaining travel time, including the last partial frame.
  const step = (e.length * Math.min(dt, e.timer)) / e.duration;
  e.timer -= dt;
  const dxStep = Math.cos(e.aim) * step, dyStep = Math.sin(e.aim) * step;
  // The Conductor hits a wall head-on instead of sliding down it during a dash.
  const crash = e.id === 'conductor' && blocked(e.x + dxStep, e.y + dyStep, 0.26);
  if (crash || !slide(e, dxStep, dyStep)) e.timer = 0;
  const moved = distance(start, e);
  const dx = moved ? (e.x - start.x) / moved : Math.cos(e.aim);
  const dy = moved ? (e.y - start.y) / moved : Math.sin(e.aim);
  const strength = chargeStrength[e.id] + (e.elite ? eliteChargeBonus : 0);
  const contacts = [];
  let stopped = false;
  e.dashHits ??= [];
  for (const f of run.members) {
    if (e.dashHits.includes(f.id) || (f.turret && !f.hp)) continue;
    const entry = rayEntry(start, dx, dy, f, e.radius + hitRadius(f));
    if (entry > moved) continue;
    const impact = { x: start.x + dx * entry, y: start.y + dy * entry };
    if (!clearLine(impact, f)) continue;
    const guard = !f.turret && f !== run.beacon && !!items[crew(f.id).gear[0]]?.shield && f.attrs.strength >= strength;
    contacts.push({ f, entry, impact, guard });
  }
  contacts.sort((a, b) => a.entry - b.entry || b.guard - a.guard);
  for (const { f, impact, guard } of contacts) {
    e.dashHits.push(f.id);
    attackMember(f, e.id === 'skitter' ? 8 : 24, impact, e.id);
    if (!guard) continue;
    stopped = true;
    Object.assign(e, impact);
    e.timer = 0;
    if (e.elite) e.double = true; // A stopped charge also cancels the follow-up.
    effect('number', point(f, -Math.PI / 2, 0.8), { label: 'STOP', color: '#82ffdd' }, 0.65);
    sound('melee');
    break;
  }
  if (e.id === 'conductor' && e.timer <= 1e-9 &&
      (stopped || !e.dashHits.some(id => !id.startsWith('turret-')))) {
    e.cracked = run.t + 2.5;
    if (!e.crashSeen) say('Guard broken! Turn toward the Conductor and fire.', 2.5);
    e.crashSeen = true;
  }
}
// A Stitcher commits to a single target. Only its ID crosses a save boundary.
function stitchTarget(e) {
  return run.enemies.find(v => v.uid === e.patient && v.hp > 0 && v.hp < v.max &&
    distance(e,v) <= mendRange && clearLine(e,v));
}
function beginStitch(e) {
  if (e.scanAt > run.t) return false;
  e.scanAt = run.t + 0.35;
  let patient, missing = 0;
  for (const v of run.enemies) {
    if (v.hp <= 0 || v.max - v.hp <= missing || v.id === 'stitcher' || v.boss || v.elite ||
        v.state === 'spawn' || distance(e,v) > mendRange || !clearLine(e,v)) continue;
    patient = v;
    missing = v.max - v.hp;
  }
  if (!patient) return false;
  e.patient = patient.uid;
  setState(e, 'stitch', 1.2);
  return true;
}
function enemiesStep(dt) {
  // Include emplacements only during enemy targeting and collision resolution.
  const crewOnly = run.members;
  const turrets = run.groups ? run.groups.flatMap(g => g?.hp ? g.turrets : []) : run.turrets;
  if (turrets?.length) run.members = crewOnly.concat(turrets);
  try { advanceEnemies(dt); } finally {
    run.members = crewOnly;
    if (turrets?.some(t => !t.hp)) {
      for (const g of run.groups ?? [run]) if (g) g.turrets = g.turrets.filter(t => t.hp);
    }
  }
}
function advanceEnemies(dt) {
  let detonated = false;
  for (let i = 0; i < run.enemies.length; i++) {
    const e = run.enemies[i];
    e.flash -= dt;
    if (e.frozenUntil > run.t) continue;
    if (e.panic) {
      if (e.panic.until > run.t) {
        if (!(e.stunnedUntil > run.t)) {
          const away = distance(e.panic, e) < 0.001 ? e.panic.heading : angle(e.panic, e);
          const speed = Math.max(3, e.speed * 1.5) * (e.slow > run.t ? 0.6 : 1);
          slide(e, Math.cos(away) * speed * dt, Math.sin(away) * speed * dt);
        } else e.timer = Math.max(0, e.timer - dt);
        continue;
      }
      delete e.panic;
    }
    if (e.state !== 'dash') e.timer -= dt;
    if (e.state === 'fuse') {
      if (e.timer <= 0) {
        for (const f of run.members)
          if (distance(e,f) <= blastRadius + hitRadius(f) && clearLine(e,f))
            attackMember(f, 16, e, e.id);
        effect('explosion', e, {radius:blastRadius}, 0.3);
        e.hp = 0;
        e.selfDestruct=true;
        detonated = true;
      }
      continue;
    }
    if (e.state === 'stitch') {
      if (e.timer > 0) continue;
      const patient = stitchTarget(e);
      if (patient) {
        const gain = Math.min(patient.max - patient.hp, Math.ceil(patient.max * 0.25));
        patient.hp += gain;
        effect('number', patient, { label:'+' + gain, color:'#9bff92' }, 0.65);
      }
      setState(e, 'rest', 3);
      continue;
    }
    if ((e.id === 'quill' || e.id === 'moth') && e.state === 'rest' && e.strafeUntil > run.t) {
      const side = angle(e, enemyTarget(e)) + ((e.uid % 2 ? 1 : -1) * Math.PI) / 2;
      towards(e, point(e, side, 1), dt * e.speed);
    }
    if (e.state === 'spawn' || e.state === 'rest') {
      if (e.timer > 0) continue;
      setState(e, 'walk', 0);
    }
    if (e.state === 'wind' && e.timer <= 0) {
      e.dashHits = [];
      // A saved windup from an earlier version keeps the path already shown to the player.
      const move = chargeMoves[e.id];
      e.duration = move.duration * (e.length / move.length);
      setState(e, 'dash', e.duration);
    }
    if (e.state === 'dash') {
      chargeStep(e, dt);
      if (e.timer <= 1e-9) {
        if (e.boss) {
          e.aim = angle(e, enemyTarget(e));
          setState(e, 'aim', e.cracked > run.t ? 2.5 : 1);
        } else if (e.elite && !e.double) {
          e.double = true;
          warnCharge(e);
        } else {
          e.double = false;
          setState(e, 'rest', e.id === 'ox' ? 2 : 0.8);
        }
      }
      continue;
    }
    if (e.state === 'aim' && e.timer <= 0) {
      if (e.boss) {
        fan(e, 5, Math.PI / 12, e.second ? Math.PI / 24 : 0);
        if (e.hp < e.max / 2 && !e.second) {
          e.second = true;
          e.timer = 0.8;
        } else {
          e.second = false;
          setState(e, 'rest', 2);
        }
      } else if (e.id === 'moth') {
        fan(e, 3, Math.PI / 9);
        e.strafeUntil = run.t + 1.35;
        setState(e, 'rest', 2.5);
      } else {
        fan(e, e.elite ? 3 : 1, Math.PI / 12);
        e.strafeUntil = run.t + 0.9;
        setState(e, 'rest', 2.1);
      }
    }
    if (e.state === 'cast' && e.timer <= 0) detonate(e);
    if (e.state !== 'walk') continue;
    const h = enemyTarget(e),
      d = distance(e, h);
    if (h === center && d < 1.25) continue;
    if (e.id === 'ironback') e.facing = angle(e, h);
    if (e.id === 'stitcher' && beginStitch(e)) continue;
    if (e.id === 'blister' && d <= 1.65 && clearLine(e,h)) {
      setState(e, 'fuse', fuseTime);
      continue;
    }
    if (biteDamage[e.id] && d <= e.radius + hitRadius(h) && clearLine(e, h)) {
      attackMember(h, biteDamage[e.id], e, e.id);
      setState(e, 'rest', e.id === 'ironback' ? 1.6 : 1);
      continue;
    }
    const limit = { skitter: 3.2, quill: 7, moth: 6, ox: 7, scribe: 8, conductor: 9, saint: 9, surveyor: 9 }[e.id];
    if (d <= limit && clearLine(e, h)) {
      if (e.id === 'quill' || e.id === 'moth') {
        e.aim = angle(e, h);
        setState(e, 'aim', e.id === 'moth' ? 0.55 : 0.9);
      } else if (['skitter', 'ox', 'conductor'].includes(e.id)) warnCharge(e, h);
      else cast(e, false, h);
      continue;
    }
    approach(e, h, d, dt);
    for (let j = 0; j < i; j++) {
      const other = run.enemies[j],
        dx = e.x - other.x,
        dy = e.y - other.y,
        separation = (e.radius + other.radius) * 0.9,
        squared = dx * dx + dy * dy;
      if (squared > 0.000001 && squared < separation * separation) {
        const push = (dt * 0.8) / Math.sqrt(squared);
        slide(e, dx * push, dy * push);
      }
    }
  }
  // A self-detonation is not a player kill and cannot award loot or XP.
  if (detonated) run.enemies = run.enemies.filter(e => e.hp > 0);
  run.bullets = run.bullets.filter((b) => {
    const step = dt * 5,
      clear = unobstructed(b, b.angle, step);
    b.life -= dt;
    if (b.life <= 0) return false;
    const dx = Math.cos(b.angle),
      dy = Math.sin(b.angle);
    let target = null,
      first = Infinity;
    for (const f of run.members) {
      if (f.turret && !f.hp) continue;
      const entry = rayEntry(b, dx, dy, f, hitRadius(f) + 0.16);
      if (entry <= clear && entry < first) {
        target = f;
        first = entry;
      }
    }
    if (target) {
      attackMember(target, b.source === 'moth' ? 9 : 18, point(target, b.angle + Math.PI, 1), b.source);
      return false;
    }
    if (clear < step) return false;
    b.x += dx * step;
    b.y += dy * step;
    return true;
  });
}
function magicRemaining(key) {
  // Keep frame-time rounding from blocking a cast exactly at the cooldown boundary.
  const remaining = (run.magicReady[key] ?? 0) - run.t;
  return remaining > 1e-9 ? remaining : 0;
}
function healSquad(amount, firstAid = true, target = run) {
  const bonus = firstAid && run.members.some((f) => f.id === 'sana') ? 1.25 : 1;
  const healed = Math.min(target.max - target.hp, Math.ceil(amount * bonus));
  target.hp += healed;
  if (healed)
    effect(
      'number',
      point(target.members[0], -Math.PI / 2, 0.8),
      { label: '+' + healed, color: spells.mend.color },
      0.75
    );
  return healed;
}
function dealDamage(e, damage, record) {
  const applied = Math.min(Math.max(e.hp, 0), damage);
  record.damage += applied;
  e.hp -= damage;
  if (applied > 0 && e.hp <= 0 && !e.summon) {
    record.kills++;
    // Includes lingering fire and manually placed turrets firing off screen.
    if (run.unit!==undefined) run.kills++;
  }
  e.flash = 0.085;
  return applied;
}
function canStunOrFreeze(e) {
  return e.hp>0 && !e.elite && !e.boss;
}
function stunEnemy(e,seconds) {
  // Interrupt the current attack without shortening an existing recovery.
  e.stunnedUntil = Math.max(e.stunnedUntil || 0, run.t + seconds);
  e.strafeUntil = 0;
  setState(e, 'rest', Math.max(e.stunnedUntil-run.t, e.state==='rest' ? e.timer : 0));
}
function pulseShockwave(squads) {
  const spell=spells.shockwave;
  for (const g of squads)
    effect('magic',g.members[0],{color:spell.color,radius:spell.radius*16},0.36);
  run.bullets = run.bullets.filter(b => {
    if (!squads.some(g=>distance(g.members[0],b)<=spell.radius+1e-9)) return true;
    if (profile.settings.flash) effect('burst', b, { color: spell.color }, 0.16);
    return false;
  });
  // Resolve overlapping pulses once, away from the closest unobstructed leader.
  for (const e of run.enemies) {
    if (!canStunOrFreeze(e) || e.state==='spawn') continue;
    let source=null, nearest=Infinity;
    for (const g of squads) {
      const h=g.members[0], d=distance(h,e);
      if (d>spell.radius+1e-9 || d>=nearest || !clearLine(h,e)) continue;
      nearest=d;
      source=g;
    }
    if (!source) continue;
    stunEnemy(e,spell.duration);
    shoveEnemy(e,nearest<1e-8 ? source.heading : angle(source.members[0],e),spell.knockback,true,spell.color);
  }
}
function rushActive(squad=run) {
  return squad.rushUntil > squad.t + 1e-9;
}
// The same guard is used by the HUD, player input and autopilots. Cooldowns
// belong to the caster, but allies cannot refresh an active shared effect.
function spellBlock(key,squads=[run]) {
  if (key==='mend' && !squads.some(g=>g?.hp>0 && g.hp<g.max)) return 'Full HP';
  if (key==='frost' && !run.enemies.some(e=>canStunOrFreeze(e) && !(e.frozenUntil>run.t+1e-9))) return 'No targets';
  if (teamEffects.includes(key) &&
      squads.some(g=>g?.hp>0 && g[key+'Until']>g.t+1e-9)) return 'Active';
  return '';
}
function castMagic(index, spellsForUnit = activeMagic, squads = [run]) {
  if (run.groups) {
    const units=liveUnits();
    return withUnit(activeUnit(),()=>castMagic(index,spellsForUnit,units));
  }
  const key = spellsForUnit[index]?.key;
  if (!key) return;
  const spell = squadMagic(run.members).find(s => s.key === key);
  if (page !== 'combat' || modal.open || !spell || magicRemaining(spell.key) > 0 || run.won) return;
  const allies=squads.filter(g=>g?.hp>0);
  if (run.hp===0 || spellBlock(key,allies)) return;
  const h = hero();
  if (spell.key === 'turret') {
    // Oldest first. Only living guns occupy a caster's slot.
    run.turrets = run.turrets.filter(t => t.hp);
    if (run.turrets.length >= turretCapacity(spell.count)) run.turrets.shift();
    run.turrets.push({
      id: 'turret-' + (run.unit ?? 0) + '-' + (++run.turretSerial),
      turret: true, x: h.x, y: h.y, hp: 120, heading: run.heading,
      next: run.t, left: 0, hitUntil: 0,
    });
  } else if (key==='frost') {
    // Snapshot the current enemies only. Projectile travel and the wave queue
    // have their own clocks and never inherit this status.
    for (const e of run.enemies) if (canStunOrFreeze(e)) e.frozenUntil=run.t+spell.duration;
  } else if (key==='mend') {
    for (const ally of allies) {
      if (healSquad(run.max*0.3,true,ally)) ally.mendLabelUntil=ally.t+1.3;
    }
  } else {
    for (const ally of allies) {
      ally[key+'Until']=ally.t+spell.duration;
      if (key!=='shockwave') effect('magic',ally.members[0],{color:spell.color,radius:28},0.36);
    }
  }
  if (key==='shockwave') pulseShockwave(allies);
  run.magicReady[spell.key] = run.t + spell.cooldown;
  if (key==='turret' || key==='frost') effect('magic',h,{color:spell.color,radius:28},0.36);
  sound(spell.key === 'shockwave' ? 'melee' : 'loot');
  say(spell.name + (spell.key === 'barrier' ? ` • Protected for ${spell.duration}s` : ''), 1.3);
  if (spellsForUnit === activeMagic) updateMagicHUD(allies);
}
// Turrets borrow machine gun ballistics but never use inventory or weapon practice.
function stepTurrets(dt) {
  if (!run.turrets.length && !run.turretRounds.length) return;
  const gun = items.mg;
  for (const t of run.turrets) {
    if (rushActive() && t.next>run.t-dt) t.next-=dt*(spells.rush.factor-1);
    if (!t.hp || run.t + 1e-9 < t.next) continue;
    let target, closest=gun.range;
    for (const e of run.enemies) {
      if (e.hp<=0 || e.state==='spawn') continue;
      const d=distance(t,e);
      if (d<=closest && clearLine(t,e)) { closest=d; target=e; }
    }
    if (target) {
      if (!t.left) t.left=gun.burstSize;
      t.heading=angle(t,target);
      run.turretRounds.push({x:t.x,y:t.y,a:t.heading,range:gun.range});
      t.left--;
      const gap=t.left ? gun.burstGap : gun.cd*gun.burstSize - gun.burstGap*(gun.burstSize-1);
      t.next=Math.max(run.t-dt,t.next)+gap;
      sound('rifle');
    } else {
      t.left=0;
      t.next=run.t+0.1;
    }
  }
  // A discarded or destroyed gun cannot recall shots already in flight.
  run.turretRounds = run.turretRounds.filter(b=>{
    const dx=Math.cos(b.a), dy=Math.sin(b.a), step=Math.min(b.range,gun.projectileSpeed*dt);
    const clear=unobstructed(b,b.a,step);
    let first, nearest=clear;
    for (const e of run.enemies) {
      if (e.hp<=0 || e.state==='spawn') continue;
      const entry=rayEntry(b,dx,dy,e,e.radius);
      if (entry<=nearest) { first=e; nearest=entry; }
    }
    if (first) {
      const damage=Math.round(gun.dmg * enemyMultiplier(first,gun,b.a));
      dealDamage(first,damage,run.magicRecord);
      effect('number',first,{label:String(damage),color:'#ffc966'},0.4);
      return false;
    }
    b.x+=dx*step; b.y+=dy*step; b.range-=step;
    return clear===step && b.range>0;
  });
}
function stepSquad(dt, input) {
  const previous = run.t;
  run.t += dt;
  run.iframes = Math.max(0, run.iframes - dt);
  moveSquad(dt, input);
  const lead = leaderAbility(run.members);
  if (lead.healEvery && Math.floor((run.t + 1e-9) / lead.healEvery) > Math.floor((previous + 1e-9) / lead.healEvery))
    healSquad(run.max * lead.healFraction, false);
  if (run.shockwaveUntil<=run.t+1e-9) run.shockwaveUntil=0;
}
function stepGame(dt) {
  fx = fx.filter((v) => (v.life -= dt) > 0);
  const previous = run.t;
  if (run.groups) run.t+=dt;
  else stepSquad(dt);
  if (!run.survival && maps[profile.map].task === 'training' && !profile.clears[profile.map] && run.hintUntil <= run.t) {
    if (previous < 10 && run.t >= 10 && crew(hero().id).gear[0] === 'rifle') say('Turn to line up targets. A rifle round can hit two Strays.',3);
    if (previous < 35 && run.t >= 35) say('Ten seconds left. Keep an escape lane open!',2.5);
  }
  if (Math.floor(run.t / 30) > Math.floor(previous / 30)) dropSupplies();
  waves();
  stepDistrict();
  collect();
  if (run.groups) stepTeams(dt);
  else {
    for (const m of run.members) volley(m, dt);
    advanceShots(dt);
    stepTurrets(dt);
    dropsAndKills();
    enemiesStep(dt);
    resolveIncoming();
  }
  const lost = run.groups ? run.beacon?.hp===0 || !liveUnits().length : run.hp<=0;
  if (!lost) stepMission(dt);
  if (lost || run.won) {
    finish(lost ? 'defeat' : 'win');
    return;
  }
}
// Only one fight can own the clock. All missions advance in steps of at most 1/60s.
function stopFrames() {
  if (!fightClock) return;
  cancelAnimationFrame(fightClock.frame);
  clearTimeout(fightClock.timer);
  fightClock = null;
}
function startFrames(step, draw) {
  stopFrames();
  const mode = page;
  const clock = { last: performance.now() };
  fightClock = clock;
  function advance() {
    if (clock !== fightClock || page !== mode || document.hidden) return;
    const now = performance.now();
    let elapsed = Math.min(0.12, (now - clock.last) / 1000);
    clock.last = now;
    while (elapsed > 0 && page === mode) {
      const dt = Math.min(elapsed, 1 / 60);
      step(dt);
      elapsed -= dt;
    }
    if (page === mode) draw();
    if (page === mode && clock === fightClock) clock.frame = requestAnimationFrame(advance);
  }
  // A visible embedded browser can stop delivering frames when switching views.
  // Cancel the pending frame before each timer tick. Normal frames take over as
  // soon as the browser delivers one, without a catch-up burst or duplicate loop.
  function checkFrame(pending) {
    if (clock !== fightClock || page !== mode) return;
    const stalled = !document.hidden && pending === clock.frame;
    if (stalled) {
      cancelAnimationFrame(pending);
      advance();
    }
    if (clock === fightClock) clock.timer = setTimeout(checkFrame, stalled ? 33 : 750, clock.frame);
  }
  clock.frame = requestAnimationFrame(advance);
  clock.timer = setTimeout(checkFrame, 750, clock.frame);
}
function drawCombatFrame(initial = false) {
  try {
    if (initial) setupHUD();
    render();
    return true;
  } catch (error) {
    // Rebuild a failed canvas/HUD once, without advancing combat or spending supplies.
    console.warn('Retrying combat display', error);
    try {
      field.width = 640;
      delete backdrops[profile.map];
      setupHUD();
      render();
      return true;
    } catch (retryError) {
      console.error('Combat display unavailable', retryError);
      stopFrames();
      keys.clear();
      page = 'paused';
      save();
      panel('Fight paused', '<p>The battlefield could not be drawn. Your fight is paused.</p>' +
        btn('play','Retry','primary') + btn('reload','Reload game') + btn('title','Main menu'));
      return false;
    }
  }
}
function resume() {
  stopFrames();
  modal.close();
  keys.clear();
  run = profile.run;
  activeMagic = squadMagic(controlled().members);
  navTarget = -1;
  walls = terrain(profile.map,run);
  flow();
  field.hidden = false;
  page = 'combat';
  fx = [];
  if (drawCombatFrame(true)) startFrames(stepGame, drawCombatFrame);
}
function pause() {
  if (page !== 'combat') return;
  stopFrames();
  keys.clear();
  page = 'paused';
  save();
  pausePanel();
}
function pausePanel() {
  panel(
    'Paused',
    `<div class="row"><h3>${maps[profile.map].name}</h3><h3>${timeText(run.t)}</h3></div>
 ${leadershipPanel(hero().id, true)}
 <p class="green">${missionProgress()}</p>
 ${run.beacon ? '<p>Defend the bus · '+run.beacon.hp+' / 300 HP</p>' : ''}
 ${run.groups ? '<p>Switch with &lt; or &gt; or click a squad. Other squads '+(run.beacon?'guard the bus':'follow you')+', fight and cast spells automatically.</p>' : ''}
 <p>${run.density}× enemies · ${run.enemies.length} on the field · ${missionKills()} kills</p>
 <p>${run.scrap} scrap · ${run.loot.length} items stored</p>
 ${supplyReport(run)}
 <p>${
   controlled().buffs
     .map((n, i) => (n ? perks[i][0] + ' ×' + n : ''))
     .filter(Boolean)
     .join(' • ') || 'Collect diamonds for temporary upgrades.'
 }</p>
 <button id="resumeRun" class="primary" data-act="play">Resume</button>
 ${btn('settings', 'Settings')}${btn('retire', 'Return with loot')}
 <small>Leaving for the main menu or reloading discards this fight and restores your starting supplies.</small>
 ${btn('title', 'Abandon fight', 'danger')}`
  );
}
function weaponTable(members) {
  const totals = new Map();
  for (const f of members) {
    f.records.forEach((record, i) => {
      const key = crew(f.id).gear[i];
      if (!key || items[key].shield || !(f.shots[i] || record.damage || record.kills)) return;
      const row = totals.get(key) ?? { key, attacks: 0, ...emptyRecord() };
      row.attacks += f.shots[i];
      row.kills += record.kills;
      row.damage += record.damage;
      totals.set(key, row);
    });
  }
  const rows = [...totals.values()]
    .sort((a, b) => b.damage - a.damage)
    .map(
      (r) =>
        `<tr><td><div class="group">${portrait(r.key)}${items[r.key].name}</div></td><td>${r.attacks}</td><td>${r.kills}</td><td>${Math.round(r.damage)}</td></tr>`
    )
    .join('');
  return `<table class="weaponReport"><thead><tr><th>Weapon</th><th>Attacks</th><th>Kills</th><th>DMG</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function awardExperience(f, share) {
  const c = crew(f.id),
    before = c.lv,
    gains = [];
  c.xp += share;
  applyLevels(c);
  if (before < magicUnlockLevel && c.lv >= magicUnlockLevel && people[c.id].race !== 'Robot')
    gains.push(c.magic ? spells[c.magic].name + ' unlocked' : 'Magic unlocked');
  f.training.forEach((s, i) => {
    if (s.rank > c.skills[i].rank)
      gains.push(
        families[i] + ' ' + s.rank + (s.rank >= 2 && c.skills[i].rank < 2 ? ' • ' + techniques[i][0] : '')
      );
    else if (s.pts > c.skills[i].pts) gains.push(families[i] + ' +' + (s.pts - c.skills[i].pts));
  });
  c.skills = f.training;
  return { before, gains };
}
function retryHint(map) {
  const blocked = supplyWeapons(supplyMembers(run)).find(({w}) => profile.settings.holdFire[w.resource]);
  if (blocked) {
    const r = resources[blocked.w.resource];
    return r.name + ' is on hold. Press ' + r.hotkey + ' in combat to allow fire.';
  }
  if (map.task === 'training')
    return 'Try a wide loop. Turn to shoot down a clear lane, then move before the pack closes in.';
  if (run.cause==='tram') return 'Wait off the rails while the signals flash. Cross just behind the tram.';
  if (map.boss === 'conductor' && run.bossPhase)
    return 'Step sideways off the red line. Turn back and shoot while the Conductor recovers.';
  if (map.boss === 'surveyor' && run.bossPhase)
    return 'Step diagonally out of the cross. Below half health, watch for a second, rotated strike.';
  if (map.task === 'escort') {
    if (run.escorting) return 'Follow the HOME arrow with the escort squad. Keep one weapon covering your rear.';
    if (run.ward?.remaining) return 'Watch both ward entrances. Stay inside while Sana opens the shutter.';
    if (!run.ward) return 'Find Sana at the SOS marker and escort her to the start.';
  }
  return map.hint;
}
function finish(outcome) {
  if (!profile.run) return;
  run = profile.run;
  page = 'outcome';
  keys.clear();
  stopFrames();
  const win = !run.survival && outcome === 'win',
    index = profile.map,
    map = maps[index],
    first = !profile.clears[index];
  const arrivals = win ? enlist(map.rescue) : '';
  const previousBest = survivalRecord(index,run.density);
  if (run.survival) {
    const times = profile.survivalBest[run.density] ??= maps.map(()=>0);
    times[index] = Math.max(previousBest,run.t);
  }
  if (win) {
    run.scrap += 50;
    profile.clears[index]++;
    profile.best[index] = Math.min(profile.best[index] || Infinity, run.t);
    sound('success');
  }
  const deployed = supplyMembers(run);
  const squads=(run.groups ?? [run]).filter(Boolean);
  const share=g=>Math.floor(g.kills*xpUnits/g.members.length);
  const promoted=[];
  const xpReport=squads.map(g=>{
    const xp=share(g);
    for (const f of g.members) {
      const {before}=awardExperience(f,xp);
      if (crew(f.id).lv>before) promoted.push(people[f.id].name+' ↑ Lv '+crew(f.id).lv);
    }
    const i=g.unit ?? profile.activeSquad;
    return `<p class="xpRow"><strong style="color:${unitColors[i]}">${callSigns[i]}</strong>
      <span>${g.kills} ${g.kills===1?'kill':'kills'}</span><span>+${g.kills} XP · ${Number((xp/xpUnits).toFixed(2))} each</span></p>`;
  }).join('');
  profile.scrap += run.scrap;
  profile.bag.push(...run.loot);
  profile.run = null;
  save();
  selected = team()[0].id;
  const breached=run.beacon?.hp===0;
  const heading = run.survival ? 'Survival · Wave ' + Math.max(1,run.wave) : win ? 'Mission complete' : outcome === 'defeat' ? (breached ? 'Survivor Bus lost' : run.groups ? 'All squads down' : 'Squad down') : 'Back at base';
  const nextChapter = win ? chapters[chapters.indexOf(index) + 1] : undefined;
  const source = map.boss && run.cause === map.boss ? map.title.replace(/^The /,'the ') :
    ({tram:'a passing tram',ox:'a Bell ox',moth:'a Dart moth',brood:'a Brood carrier',ironback:'an Ironback'})[run.cause] ||
    (Object.hasOwn(enemyTypes,run.cause) ? 'a ' + run.cause : 'a monster');
  const result = run.survival ? (outcome === 'defeat' ? 'Squad down. ' : 'Squad withdrawn. ') + 'XP, scrap and permanent gear kept.'
    : win ? first ? map.clear : 'District clear.'
    : breached && map.task==='hold' ? 'The bus was destroyed. Cover the four lanes and intercept the armored raider before it reaches the repair bay.'
    : breached ? 'The bus was destroyed. Leave a squad covering the approaches while another completes the mission.'
    : outcome==='defeat' && run.groups ? 'All squads are down. Your survivors and equipment are safe.'
    : outcome === 'defeat' ? 'Squad HP depleted. ' + people[run.lastHit]?.name +
      ' took the final hit from ' + source + '. Your squad and gear are safe.'
    : 'Your squad has returned safely.';
  const report = `<section class="depot"><div class="bar"><h1>${heading}</h1>${btn('title', 'Main menu')}</div>
 <div class="work"><div class="grid debriefGrid">
 <div class="panel"><h2>${map.name} · ${run.density}× enemies</h2><div class="stats">${stat(run.survival ? 'Survived' : 'Time', timeText(run.t))}${stat('Kills', missionKills())}${stat('Scrap', '+' + run.scrap)}</div>
 <h3 class="${win ? 'green' : 'gold'}">${run.survival ?
   (run.t > previousBest ? 'New best' : 'Best time') + ' · ' + timeText(survivalRecord(index,run.density)) : map.objective}</h3>
 <p>${result}</p>
 ${!run.survival && outcome === 'defeat' ? '<div class="trait">' + retryHint(map) + '</div>' : ''}
 ${supplyReport(run)}
 ${arrivals ? '<p class="green">' + arrivals + ' joined the reserve.</p>' : ''}
 ${run.loot.map((k) => `<div class="group">${portrait(k)}${items[k].name}</div>`).join('')}
 </div><div class="debriefRight">${run.survival ? '' : debriefChoice()}<div class="panel"><h2>Combat report</h2>
 ${xpReport}
 ${promoted.length ? '<h3>Level up</h3><p class="green">'+promoted.join(' · ')+'</p>' : ''}
 <h3>Weapons used</h3>${weaponTable(deployed)}</div></div></div></div>
 <div class="bar footer">${btn('depot:maps', 'Map list')}<div class="group">${btn('play', 'Replay')}${btn('depot', 'Refit squad', nextChapter === undefined ? 'primary' : '')}${nextChapter === undefined ? '' : btn('nextChapter', 'Next chapter', 'primary')}</div></div></section>`;
  showOutcome({outcome,win,breached,map,source,report});
}
function towards(p, dest, step, r = 0.25) {
  const d = distance(p, dest);
  if (d < 0.001) return true;
  const scale = Math.min(1, step / d);
  return slide(p, (dest.x - p.x) * scale, (dest.y - p.y) * scale, r);
}
// Terrain follows the actual travel direction, including turns around walls.
// Followers catching up, knockback and committed charges keep their own speeds.
function walkEnemy(p,dest,step) {
  return towards(p,dest,step*terrainRate(p,dest.x-p.x,dest.y-p.y,false));
}
function pursue(p, step, target = hero(), move = towards) {
  const i = Math.floor(p.x) + 64 * Math.floor(p.y);
  if (clearLine(p, target, run.beacon ? 0.3 : 0) && move(p, target, step)) return;
  let best = i;
  for (const j of [i - 64, i + 64, i - 1, i + 1]) if (nav[j] >= 0 && nav[j] < nav[best]) best = j;
  move(p, { x: (best % 64) + 0.5, y: Math.floor(best / 64) + 0.5 }, step);
}
function freeSpot(origin, a, lo, hi, draw = random) {
  for (let i = 0; i < 150; i++) {
    const p = point(origin, a + (draw() - 0.5) * (0.4 + i * 0.1), lo + draw() * (hi - lo));
    if (!blocked(p.x, p.y, 0.5)) return p;
  }
  for (let y = 2; y < 62; y++)
    for (let x = 2; x < 62; x++) {
      const p = { x: x + 0.5, y: y + 0.5 },
        d = distance(origin, p);
      if (d >= lo && d <= hi && !solid(p.x, p.y)) return p;
    }
  return { ...center };
}
function say(msg, duration = 2.4) {
  run.hint = msg;
  run.hintUntil = run.t + duration;
}
function createSquad(squad) {
  const info = summary(squad);
  return {
    heading: 0,
    magicReady: {},
    magicRecord: emptyRecord(),
    turrets: [], turretRounds: [], turretSerial: 0,
    barrierUntil: 0,
    rushUntil: 0,
    shockwaveUntil: 0,
    formationRotation: 0,
    formationSpeed: 0,
    face: false,
    members: squad.map((p) => ({
      ...p,
      offset: { x: p.x, y: p.y },
      x: 32 + p.x,
      y: 32 + p.y,
      timers: [0, 0],
      shots: [0, 0],
      records: [emptyRecord(), emptyRecord()],
      hitUntil: 0,
      taken: 0,
      prevented: 0,
      assists: {},
      training: clone(crew(p.id).skills),
      attrs: stats(crew(p.id), squad),
      dealt: 0,
    })),
    salvos: [],
    hp: info.hp,
    max: info.hp,
    speed: info.speed,
    iframes: 0,
    hitSectors: Array(8).fill(0),
    buffs: [0, 0, 0, 0, 0, 0],
    trail: [],
  };
}
function deploy() {
  if (profile.run) return resume();
  profile.started = true;
  run = profile.run = {
    t: 0,
    seed: newSeed(),
    density: profile.density,
    wave: 0,
    survival: profile.mode === 'survival',
    ...(usesTeamDeployment() ? deployTeams() : createSquad(team())),
    enemies: [],
    bullets: [],
    drops: [],
    kills: 0,
    ordinary: 0,
    scrap: 0,
    loot: [],
    nextId: 1,
    queue: [],
  };
  run.cargo = supplyLog();
  setupStory();
  walls = terrain(profile.map,run);
  save();
  resume();
}
// The right of the editor is forward. Rotate all slots together so followers
// keep their spacing even when the leader reverses or changes course mid-turn.
function turnFormation(dt) {
  const target = run.heading;
  const gap = deltaAngle(target - run.formationRotation);
  const topSpeed = formationRate(run.members);
  const acceleration = 5 * topSpeed;
  const speedChange = acceleration * dt;
  if (Math.abs(gap) <= speedChange * dt && Math.abs(run.formationSpeed) <= speedChange) {
    run.formationRotation = target;
    run.formationSpeed = 0;
    return;
  }
  // Brake early enough to settle at the slot, retaining momentum if the player turns again.
  const halfChange = speedChange / 2;
  const brakingSpeed = Math.sqrt(2 * acceleration * Math.abs(gap) + halfChange ** 2) - halfChange;
  const desired = Math.sign(gap) * Math.min(topSpeed, brakingSpeed);
  run.formationSpeed += clamp(desired - run.formationSpeed, -speedChange, speedChange);
  run.formationRotation = deltaAngle(run.formationRotation + run.formationSpeed * dt);
}
function slotDirection(f) {
  return Math.atan2(f.offset.y, f.offset.x) + run.formationRotation;
}
function movementInput() {
  const x =
    Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const y =
    Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
  return { x, y };
}
function moveSquad(dt, input = movementInput()) {
  const h = hero(), { x, y } = input;
  const oldX = h.x,
    oldY = h.y;
  if (x || y) {
    const heading = Math.atan2(y, x);
    if (heading !== run.heading) {
      const joe = run.members.find((f) => f.id === 'joe');
      if (joe && Math.abs(deltaAngle(heading - (joe.drawHeading ?? 0))) >= Math.PI / 2 - 1e-9) {
        joe.drawHeading = heading;
        if (run.t >= (joe.drawReady ?? 0) && joe.timers.some((t) => t > 0)) {
          joe.timers = joe.timers.map((t) => Math.max(0, t - 0.3));
          joe.drawReady = run.t + 3;
        }
      }
    }
    run.heading = heading;
    if (x) run.face = x < 0;
    const step =
      (dt * run.speed * (input.pace ?? 1) * terrainRate(h,x,y,true) * (1 + run.buffs[3] * 0.1) * (rushActive() ? spells.rush.factor : 1)) / Math.hypot(x, y);
    slide(h,x*step,y*step,0.3);
  }
  h.walk = oldX !== h.x || oldY !== h.y;
  if (run.unit===undefined) flow();
  if (!run.trail.length || distance(h, run.trail[0]) > 0.16) {
    run.trail.unshift({ x: h.x, y: h.y });
    if (run.trail.length > 64) run.trail.pop();
  }
  // Hold the actual formation mid-turn, including when terrain blocks movement.
  if (!h.walk) {
    run.formationSpeed = 0;
    for (const f of run.members) f.walk = false;
    return;
  }
  turnFormation(dt);
  for (const f of run.members.slice(1)) {
    const prev = { x: f.x, y: f.y };
    const target = point(h, slotDirection(f), formationRadius);
    slide(f, h.x - oldX, h.y - oldY);
    if (blocked(target.x, target.y) || !clearLine(h, target) || !clearLine(f, target)) {
      const waypoint = run.trail.find((p) => clearLine(f, p));
      if (waypoint) towards(f, waypoint, dt * 6);
      else {
        flow();
        pursue(f, dt * 6);
      }
    } else {
      towards(f, target, dt * 6);
    }
    f.walk = distance(prev, f) > 0.002;
  }
}
function memberDefense(f, squad = run) {
  return f.attrs.defense + squad.buffs[4] * 4;
}
function attackMember(f, raw, origin, source) {
  if (f.turret) {
    if (!f.hp || f.hitUntil > run.t) return;
    const damage=Math.min(f.hp,raw);
    f.hp-=damage;
    f.hitUntil=run.t+0.25;
    effect('number',f,{label:'−'+damage,color:'#ffb469'},0.5);
    if (!f.hp) effect('burst',f,{color:'#ffbf54'},0.35);
    return;
  }
  if (f === run.beacon) {
    f.hp = Math.max(0, f.hp - raw);
    f.hitUntil = run.t + 0.25;
    effect('number', f, { label: '−' + raw, color: '#ff715c' }, 0.6);
    return;
  }
  const squad = run.groups?.[f.unit] ?? run;
  if (f.hitUntil > run.t || squad.barrierUntil > run.t) return;
  const dmg = Math.max(1, Math.ceil((raw * 20) / (20 + memberDefense(f, squad))));
  if (!f.pending || dmg > f.pending.dmg) {
    f.pending = { dir: sector(angle(f, origin)), raw, dmg, source };
  }
}
function resolveIncoming() {
  let hit = false;
  for (const f of run.members) {
    if (!f.pending) continue;
    const { dir, raw, dmg, source } = f.pending;
    f.pending = null;
    if (run.hp <= 0) continue;
    const loss = Math.min(run.hp, dmg);
    run.hp -= loss;
    f.taken += loss;
    f.prevented += raw - dmg;
    f.hitUntil = run.t + 0.45;
    run.hitSectors[dir] += loss;
    run.cause = source;
    run.lastHit = f.id;
    effect('number', f, { label: '−' + loss, color: '#ff715c' }, 0.6);
    hit = true;
  }
  if (hit) {
    run.iframes = 0.45; // Shared screen feedback only. Each survivor has their own immunity timer.
    sound('hit');
  }
}
function effect(type, p, data = {}, life = 0.16) {
  fx.push({ type, x: p.x, y: p.y, ...data, life, max: life });
}
function train(f, w) {
  const s = f.training[w.family];
  if (s.rank === 5) return;
  s.pts += Math.round(100 * w.cd) * (s.rank < 2 ? 2 : 1);
  if (s.pts >= practiceCost(s.rank)) {
    s.pts -= practiceCost(s.rank);
    s.rank++;
    if (s.rank === 5) s.pts = 0;
    say(people[f.id].name + ' • ' + families[w.family] + ' rank ' + s.rank);
  }
}
function aimDirection(f) {
  if (f === hero()) return run.heading;
  return distance(hero(), f) < 0.01 ? slotDirection(f) : angle(hero(), f);
}
function trace(f, w, slot, enemies) {
  if (w.shield || !canEquip(crew(f.id), w.id)) return [];
  const free=rushActive();
  if (!free && w.resource && profile.settings.holdFire[w.resource]) return [];
  const cost = free || (w.perBurst && f.burstLeft?.[slot]) ? 0 : (w.cost ?? 0);
  if (cost && supplyStock(run)[w.resource] < cost) return [];
  const axis = aimDirection(f);
  const halfArc = (f.attrs.aim * Math.PI) / 360;
  const inRange = enemies.filter(
    (e) =>
      distance(f, e) <= w.reach + 1e-9 &&
      (slot === 1 || Math.abs(deltaAngle(angle(f, e) - axis)) <= halfArc + 1e-9) &&
      (w.overCover || clearLine(f, e))
  );
  if (!inRange.length) return [];
  if (cost) {
    supplyStock(run)[w.resource] -= cost;
    run.cargo[w.resource].spent += cost;
  }
  function score(e) {
    const threat =
      slot === 0
        ? e.state === 'aim' || e.state === 'cast' || e.state === 'fuse' || e.state === 'stitch'
        : isHandgun(w) && e.id === 'skitter' && (e.state === 'wind' || e.state === 'dash');
    // Lob over the front line when a cluster behind it makes a better target.
    if (w.lob) {
      let grouped = 0;
      for (const other of inRange)
        if (distance(e, other) <= (w.burnRadius ?? w.blast) && clearLine(e, other)) grouped++;
      return -grouped * 100 - (threat ? 10 : 0) - distance(f, e);
    }
    return distance(slot && !w.melee ? hero() : f, e) - (threat ? 100 : 0);
  }
  let target = inRange[0], best = score(target);
  for (let i = 1; i < inRange.length; i++) {
    const priority = score(inRange[i]);
    if (priority < best) {
      target = inRange[i];
      best = priority;
    }
  }
  let aim = angle(f, target) + ((random() * 2 - 1) * w.deviation * Math.PI) / 180;
  if (w.overCover) {
    const landing = point(f, aim, distance(f, target));
    if (solid(landing.x, landing.y)) aim = angle(f, target);
  }
  f.timers[slot] = w.interval;
  f.shots[slot]++;
  f.aim = aim;
  f.firing = 0.16;
  f.activeWeapon = w.id;
  train(f, w);
  const hits = [];
  if (w.melee) {
    // Acquire in all directions, then resolve a single sweep around the chosen target.
    const halfSweep = (w.sweep * Math.PI) / 360;
    for (const e of inRange) {
      if (Math.abs(deltaAngle(angle(f, e) - aim)) <= halfSweep + 1e-9) hits.push(e);
    }
    effect('swing', f, { aim, halfSweep, length: w.reach, key: w.id }, 0.22);
    sound('melee');
  } else if (w.cone) {
    // Pay and train once. Each target starts its own damage clock on contact.
    const jet = { owner:f.id, key:w.id, damage:w.damage, remaining:w.reach, traveled:0,
      sprayLeft:w.sprayDuration, nextHeat:{}, rounds:[{x:f.x,y:f.y,a:aim,struck:[]}] };
    run.salvos.push(jet);
    return sprayHits(jet,w,enemies);
  } else if (w.beam) {
    // Damage and the visible beam both end at the first hitbox along the ray.
    const dx = Math.cos(aim), dy = Math.sin(aim);
    let length = unobstructed(f, aim, w.reach), first = null;
    for (const e of enemies) {
      const entry = rayEntry(f, dx, dy, e, e.radius);
      if (entry > length || (first && entry === length)) continue;
      first = e;
      length = entry;
    }
    if (first) hits.push(first);
    effect('beam', f, { aim, length }, 0.1);
    sound('rifle');
  } else {
    const count = w.pellets || 1;
    const rounds = Array.from({ length: count }, (_, i) => ({
      x: f.x,
      y: f.y,
      a: aim + ((i - (count - 1) / 2) * Math.PI) / 30,
      struck: [],
    }));
    run.salvos.push({
      owner: f.id,
      key: w.id,
      damage: w.damage,
      remaining: w.lob ? Math.max(0.01, distance(f, target)) : w.reach,
      fuse: w.fuse,
      traveled: 0,
      first: f.shots[slot] % 4 === 0,
      rounds,
    });
    sound(w.wave ? 'sonic' : 'rifle');
  }
  return hits.map((e, i) => ({ e, w, first: !i && f.shots[slot] % 4 === 0, many: hits.length >= 2 }));
}
function volley(f, dt) {
  f.firing = Math.max(0, (f.firing || 0) - dt);
  // Scale the weapon clock, including cooldowns already underway and gaps
  // between burst rounds. Projectiles and damage-over-time stay in real time.
  const weaponTime = dt * (rushActive() ? spells.rush.factor : 1);
  const enemies = run.enemies.filter((e) => e.hp > 0 && e.state !== 'spawn');
  const hits = [];
  for (let i = 0; i < 2; i++) {
    const remaining = f.timers[i] > 0 ? f.timers[i] - weaponTime : 0;
    f.timers[i] = remaining > 1e-9 ? remaining : 0;
    const key = crew(f.id).gear[i];
    if (!key || items[key].shield || f.timers[i] || (!enemies.length && !f.burstLeft?.[i])) continue;
    const w = weaponStats(crew(f.id), key, run.buffs, run.members);
    hits.push(...trace(f, w, i, enemies));
    if (!w.burstSize) {
      // Keep fractional cooldowns accurate when sustained fire spans many frames.
      if (f.timers[i]) f.timers[i] = Math.max(0, f.timers[i] + remaining);
      continue;
    }
    f.burstLeft ??= [0, 0];
    if (f.timers[i]) {
      f.burstLeft[i] = (f.burstLeft[i] || w.burstSize) - 1;
      // Carry the fractional frame so rapid shots keep their intended cadence.
      f.timers[i] = Math.max(0, (f.burstLeft[i] ? w.burstGap : w.burstCooldown) + remaining);
    } else if (f.burstLeft[i]) {
      // No eligible target. Cool down from the last round that actually fired.
      f.burstLeft[i] = 0;
      f.timers[i] = Math.max(0, w.burstCooldown - w.burstGap + remaining);
    }
  }
  resolveHits(f, hits);
}

// Check the whole path in short increments so fast rounds stop at thin walls.
function unobstructed(start, a, length) {
  const steps = Math.ceil(length / 0.08);
  for (let i = 1; i <= steps; i++) {
    const d = (i * length) / steps;
    if (solid(start.x + Math.cos(a) * d, start.y + Math.sin(a) * d)) return ((i - 1) * length) / steps;
  }
  return length;
}
// Distance to the near edge of a circular hitbox, including shots starting inside.
function rayEntry(start, dx, dy, target, radius) {
  const x = target.x - start.x,
    y = target.y - start.y;
  const along = x * dx + y * dy,
    across = x * dy - y * dx;
  if (Math.abs(across) > radius) return Infinity;
  const chord = Math.sqrt(radius * radius - across * across);
  return along + chord < 0 ? Infinity : Math.max(0, along - chord);
}
function explodeShot(f, s, w, b, direct) {
  effect('explosion', b, { radius: w.blast }, 0.36);
  sound('melee');
  const hits = [];
  for (const e of run.enemies) {
    if (e.hp <= 0 || e.state === 'spawn') continue;
    const fromCenter = distance(e, b);
    const d = e === direct ? 0 : fromCenter;
    if (d > w.blast + 1e-9 || !clearLine(b, e)) continue;
    // An exact center hit has no radial direction. Use the incoming shot's heading.
    const impactAngle = fromCenter < 1e-8 ? b.a : angle(b, e);
    hits.push({ e, travel: s.traveled, splashDistance: d, impactAngle });
  }
  hits.sort((a, b) => a.splashDistance - b.splashDistance);
  for (const [i, hit] of hits.entries()) {
    hit.first = s.first && i === 0;
    const scale = 1 - 0.5 * Math.min(1, hit.splashDistance / w.blast);
    hit.w = { ...w, damage: w.damage * scale, knockback: (w.knockback || 0) * scale };
  }
  resolveHits(f, hits);
}
function advanceGroundFire(f, s, w, dt) {
  const origin = s.rounds[0];
  // The landed bottle stays in its owner's salvo list. Resume between pulses
  // without repeating the impact hit or awarding additional weapon practice.
  const next = s.burnAge === undefined ? 0 : Math.floor((s.burnAge + 1e-9) / w.burnInterval) + 1;
  s.burnAge = (s.burnAge ?? 0) + dt;
  for (let at = next * w.burnInterval; at < w.burnDuration && at <= s.burnAge + 1e-9; at += w.burnInterval) {
    const hits = [];
    for (const e of run.enemies) {
      if (e.hp <= 0 || e.state === 'spawn' || distance(origin, e) > w.burnRadius || !clearLine(origin, e)) continue;
      hits.push({ e, w, first: s.first, travel: s.traveled });
      s.first = false;
    }
    resolveHits(f, hits);
  }
  return s.burnAge + 1e-9 < w.burnDuration;
}
function advanceExplosive(f, s, w, dt) {
  const b = s.rounds[0];
  const speed = w.projectileSpeed;
  let direct;
  if (s.remaining > 0) {
    const step = Math.min(s.remaining, speed * dt);
    let travel = w.overCover ? step : unobstructed(b, b.a, step);
    const dx = Math.cos(b.a), dy = Math.sin(b.a);
    if (!w.lob) {
      for (const e of run.enemies) {
        if (e.hp <= 0 || e.state === 'spawn') continue;
        const entry = rayEntry(b, dx, dy, e, e.radius);
        if (entry <= travel) {
          direct = e;
          travel = entry;
        }
      }
    }
    b.x += dx * travel;
    b.y += dy * travel;
    s.traveled += travel;
    s.remaining = direct || travel < step ? 0 : s.remaining - step;
    if (s.remaining > 0) return true;
    dt -= travel / speed;
  }
  if (w.burnRadius) return advanceGroundFire(f, s, w, dt);
  if (s.fuse > 0) {
    s.fuse -= Math.max(0, dt);
    if (s.fuse > 1e-9) return true;
  }
  explodeShot(f, s, w, b, direct);
  return false;
}
function advanceSoundWave(s, w, dt) {
  // The origin stays fixed. Sweep the expanding front once per enemy, without
  // producing damage events, combo marks or an extra attack for each contact.
  const origin = s.rounds[0], step = Math.min(s.remaining, dt * w.projectileSpeed);
  const half = w.wave * Math.PI / 360;
  for (const e of run.enemies) {
    if (e.hp <= 0 || e.state === 'spawn') continue;
    const d = distance(origin, e);
    if (d - e.radius > s.traveled + step || d + e.radius < s.traveled ||
        (d > e.radius && Math.abs(deltaAngle(angle(origin, e) - origin.a)) > half) ||
        origin.struck.includes(e.uid) || !clearLine(origin, e)) continue;
    origin.struck.push(e.uid);
    e.panic = { x: origin.x, y: origin.y, heading: origin.a, until: run.t + w.panic };
    e.strafeUntil = 0;
    e.flank = null;
    e.double = e.second = false;
    if (!(e.stunnedUntil > run.t)) setState(e, 'walk', 0);
  }
  s.traveled += step;
  s.remaining -= step;
  return s.remaining > 1e-9;
}
function sprayHits(jet,w,enemies) {
  const origin = jet.rounds[0], half = w.cone * Math.PI / 360;
  const reach2 = (jet.remaining + 1e-9) ** 2;
  const interval = w.sprayDuration / w.sprayTicks;
  const age = w.sprayDuration - jet.sprayLeft;
  const hits = [], pulse = {...w,damage:jet.damage / w.sprayTicks};
  // Older in-flight jets already dealt full damage to everyone in struck.
  jet.nextHeat ??= {};
  for (const e of enemies) {
    if (e.hp <= 0 || e.state === 'spawn' || origin.struck.includes(e.uid)) continue;
    let next = jet.nextHeat[e.uid] ?? age;
    if (next > age + 1e-9 || next >= w.sprayDuration - 1e-9) continue;
    if ((e.x-origin.x)**2 + (e.y-origin.y)**2 > reach2 ||
        Math.abs(deltaAngle(angle(origin,e)-origin.a)) > half + 1e-9 || !clearLine(origin,e)) {
      // A missed tick must not be applied later when the enemy returns.
      delete jet.nextHeat[e.uid];
      continue;
    }
    while (next <= age + 1e-9 && next < w.sprayDuration - 1e-9) {
      hits.push({e,w:pulse});
      next += interval;
    }
    jet.nextHeat[e.uid] = next;
  }
  return hits;
}
function advanceShots(dt) {
  run.salvos = run.salvos.filter((s) => {
    const f = run.members.find((m) => m.id === s.owner);
    const w = items[s.key];
    if (w.wave) return advanceSoundWave(s, w, dt);
    const tech = crew(f.id).tech;
    const weapon = { ...w, damage: s.damage, tech: tech?.key === w.id ? tech.index : -1 };
    if (w.cone) {
      s.sprayLeft -= dt;
      const origin = s.rounds[0];
      origin.x = f.x;
      origin.y = f.y;
      const hits = sprayHits(s,weapon,run.enemies);
      if (hits.length) resolveHits(f,hits);
      return s.sprayLeft > 1e-9;
    }
    if (w.blast || w.burnRadius) return advanceExplosive(f, s, weapon, dt);
    const pierce = pierceCount(crew(f.id), w, weapon.tech);
    const step = Math.min(s.remaining, dt * w.projectileSpeed);
    const hits = [];
    s.rounds = s.rounds.filter((b) => {
      const dx = Math.cos(b.a),
        dy = Math.sin(b.a);
      const clear = unobstructed(b, b.a, step);
      const contacts = [];
      for (const e of run.enemies) {
        if (e.hp <= 0 || e.state === 'spawn' || b.struck.includes(e.uid)) continue;
        const entry = rayEntry(b, dx, dy, e, e.radius);
        if (entry <= clear) contacts.push({ e, entry });
      }
      contacts.sort((a, b) => a.entry - b.entry);
      for (const { e, entry } of contacts) {
        hits.push({
          e,
          w: weapon,
          first: s.first,
          travel: s.traveled + entry,
          impactAngle: b.a,
          penetrations: b.struck.length,
        });
        s.first = false;
        b.struck.push(e.uid);
        if (b.struck.length === pierce) return false;
      }
      b.x += dx * clear;
      b.y += dy * clear;
      return clear === step;
    });
    if (hits.length) resolveHits(f, hits);
    s.traveled += step;
    s.remaining -= step;
    return s.remaining > 0 && s.rounds.length > 0;
  });
}
function teamHit(f, enemy) {
  if (run.members.length < 2) return false;
  const partner =
    enemy.lastAttacker !== f.id &&
    enemy.followUpUntil >= run.t &&
    !(enemy.comboReady > run.t) &&
    run.members.find((m) => m.id === enemy.lastAttacker);
  enemy.lastAttacker = f.id;
  enemy.followUpUntil = run.t + 1.5;
  if (!partner) return false;
  // One bonus per target window, independent of pellet count or weapon rate.
  enemy.comboReady = run.t + 1.5;
  partner.assists[f.id] = (partner.assists[f.id] || 0) + 1;
  effect('combo', enemy, { pair: people[partner.id].name + ' + ' + people[f.id].name }, 1.2);
  return true;
}
function shoveEnemy(e, a, distance, heavy, color) {
  // Sweep the full shove and clip the trail to the actual displacement.
  const steps = Math.ceil(distance / 0.1);
  let end = e;
  for (let i = 1; i <= steps; i++) {
    const p = point(e, a, (distance * i) / steps);
    if (blocked(p.x, p.y)) break;
    end = p;
  }
  if (end === e) return;
  effect('shove', e, { dx: end.x - e.x, dy: end.y - e.y, aim: a, heavy, color }, heavy ? 0.3 : 0.18);
  if (e.hp > 0) Object.assign(e, end);
}
function enemyMultiplier(e,w,direction) {
  if (e.cracked > run.t) return 1.25;
  if (e.id === 'ironback' && isFirearm(w) &&
      Math.cos(direction + Math.PI - (e.facing ?? direction + Math.PI)) >= 0) return 0.4;
  return e.id === 'moth' && w.family === 2 ? 1.5 : 1;
}
function resolveHits(f, hits) {
  const pushes = new Map(),
    cracks = new Set();
  for (const { e, w, first, many, travel, impactAngle, penetrations = 0 } of hits) {
    if (e.hp <= 0) continue;
    let amount = w.damage * 0.5 ** penetrations;
    if (f.id === 'relay' && !w.melee && (travel ?? distance(f, e)) > 6) amount *= 1.2;
    if (w.tech === 2 && first) amount *= 1.4;
    if (w.tech === 3 && (travel ?? distance(f, e)) <= 3) amount *= 1.25;
    if (w.tech === 7 && (e.elite || e.boss)) amount *= 1.2;
    amount *= enemyMultiplier(e,w,impactAngle ?? angle(f,e));
    let push = w.knockback || 0,
      stun = 0;
    if (w.family === 3 && isSmallEnemy(e.id)) {
      amount *= 1.5;
      push = 0.8;
    }
    if (w.family === 6 && many && e.id === 'stray') amount *= 1.5;
    if (isHandgun(w) && e.id === 'skitter' && (e.state === 'wind' || e.state === 'dash')) {
      amount *= 1.5;
      stun = 1;
    }
    if (w.family === 0 && e.id === 'quill' && e.state === 'aim') {
      amount *= 1.5;
      stun = 3;
    }
    if (w.family === 4 && e.id === 'scribe' && e.state === 'cast') stun = 3;
    if (e.id === 'ironback' && (w.family === 5 || w.blast)) cracks.add(e);
    if (e.id === 'stitcher' && e.state === 'stitch' && (w.family === 0 || w.beam)) stun = 3;
    if (e.id === 'blister' && w.family === 3) push = 1.3;
    if (w.family === 5 && e.id === 'ox' && e.state === 'wind') cracks.add(e);
    const heavy = isHeavyBlunt(w);
    if (heavy && profile.settings.flash) effect('hammerImpact', e, { aim: angle(f, e) }, 0.16);
    if (!e.elite && !e.boss) {
      if (w.family === 2 && e.id === 'ox') {
        e.recent = (e.recent || []).filter((t) => run.t - t <= 0.6);
        e.recent.push(run.t);
        if (e.recent.length >= 3) e.slow = run.t + 1.5;
      }
      if (stun) {
        e.state = 'rest';
        e.timer = stun;
        if (e.hp > 0)
          effect('number', point(e, -Math.PI / 2, 0.65), { label: 'INTERRUPT', color: '#82ffdd' }, 0.55);
      }
      if (push && (pushes.get(e)?.d || 0) < push)
        pushes.set(e, {
          d: push, a: impactAngle ?? angle(f, e),
          shove: w.family === 5 || !!w.blast, heavy: heavy || !!w.blast,
        });
    }
    const combo = teamHit(f, e);
    const comboMultiplier = combo ? 1 + teamHitBonus(run.members) / 100 : 1;
    amount *= comboMultiplier;
    const dmg = Math.round(amount);
    const record = f.records[w.slot];
    f.dealt += dealDamage(e, dmg, record);
    if (e.hp <= 0 && e.id === 'brood' && w.category === 'incendiary') e.scorched = true;
    if (w.stunChance && e.hp > 0 && !e.elite && !e.boss && random() < w.stunChance) {
      stunEnemy(e,w.stunSeconds);
    }
    if (e.hp <= 0 && !e.summon && f.id === 'moss' && w.melee && record.kills % 3 === 0) healSquad(2, false);
    effect(
      'number',
      e,
      {
        label: combo ? '×' + comboMultiplier + '  ' + dmg : String(dmg),
        color: combo ? '#7fffe4' : amount > w.damage ? '#ffd469' : '#fff5da',
      },
      0.4
    );
  }
  for (const e of cracks) e.cracked = run.t + 3;
  for (const [e, { d, a, shove, heavy }] of pushes) {
    if (shove) shoveEnemy(e, a, d, heavy);
    else if (e.hp > 0) towards(e, point(e, a, d), d);
  }
}
function spawn(id, p, elite = false, boss = false, summon = false) {
  const [hp, speed, radius] = boss ? [bossMaps.get(id).hp, 1.5, 1.1] : enemyTypes[id];
  const tier = [0, 1, 2, 0, 0, 1, 2, 2, 2][profile.map];
  const size = run.groups ? Math.max(...run.groups.map(g=>g?.members.length||0)) : run.members.length;
  const squadPercent = 100 + Math.round(100 * enemyHpPerFollower) * (size - 1);
  // Story keeps small targets within one assault rifle hit. Survival scales every type.
  const growth = run.survival ? Math.max(0,run.wave-1) : 0;
  const baseHP = !elite && !boss && isSmallEnemy(id) ? hp
    : Math.ceil((hp * (boss ? 1 : 1 + tier * 0.5) * squadPercent) / 100) * (elite ? 3 : 1);
  const max = baseHP + Math.ceil(growth * Math.max(1,baseHP * 0.08));
  const e = {
    ...p,
    id,
    uid: run.nextId++,
    elite,
    boss,
    summon,
    speed: speed * (1 + Math.min(0.55,growth * 0.018)),
    radius,
    hp: max,
    max,
    state: 'spawn',
    timer: 1,
    flash: 0,
  };
  run.enemies.push(e);
  return e;
}
const survivalMix = ['quill','blister','moth','brood','ironback','ox','stitcher','scribe'];
const survivalElites = ['quill','ironback','ox','scribe','brood'];
function survivalThreat(wave, start, cap) {
  const boss = wave%10===0 && !run.enemies.some(e=>e.boss);
  const id = boss ? (wave%20===0 ? 'surveyor' : 'conductor')
    : survivalElites[Math.floor(wave/10)%survivalElites.length];
  // At capacity a distant ordinary enemy transforms, preserving every existing
  // boss, elite and earned drop. Give the player space to react.
  let pos;
  if (run.enemies.length >= cap) {
    let farthest=0, index=-1;
    run.enemies.forEach((e,i)=>{
      if (e.boss || e.elite || e.hp<=0) return;
      const d=distance(hero(),e);
      if (d>farthest) { farthest=d; index=i; }
    });
    if (index<0) return;
    const [old]=run.enemies.splice(index,1);
    if (farthest>=12) pos={x:old.x,y:old.y};
  }
  spawn(id,pos ?? freeSpot(hero(),start,13,17),!boss,boss);
  sound('warning');
  say('Wave ' + wave + ' · ' + (boss ? bossMaps.get(id).title : 'Elite approaching'));
}
function survivalWave() {
  const wave = ++run.wave;
  const cap = enemyLimits.get(run.density);
  const size = Math.min(cap,(wave + 1) * run.density);
  const start = random() * TAU;
  if (wave % 5 === 0) survivalThreat(wave,start,cap);
  // Spread arrivals over six seconds. At capacity, miss a spawn instead of
  // accumulating a backlog that would be released all at once after a kill.
  const types = Math.min(survivalMix.length,wave-2);
  for (let n=0; n<size; n++) {
    const id = types > 0 && n%4===2 ? survivalMix[(Math.floor(n/4)+wave-3)%types]
      : (n+wave)%4===0 ? 'skitter' : 'stray';
    run.queue.push({id, t:run.t + n * 6 / size, a:start + n * 2.4 + random() * 0.5});
  }
}
function waves() {
  const map = maps[profile.map];
  if (run.survival) {
    if (run.t >= run.wave * 10) survivalWave();
  } else if (run.t >= run.wave * 10) {
    const counts = waveCounts[map.task === 'training' ? 0 : Math.min(3, Math.floor(run.wave / 6))].slice();
    if (profile.map === 1 || profile.map>=6) counts[1]++;
    if (map.task==='hold') {
      // Space out firing lines for a lone squad covering all four entrances.
      if (run.wave===4 || (run.wave===3 && liveUnits().length>1)) counts[2]++;
      if (run.wave===5) say('Ten seconds left. Keep the bus clear!',2.5);
    }
    if (profile.map === 2) {
      counts[0]++;
      counts[2]++;
    }
    // Give the first two lessons space. Keep the density setting meaningful at each stage.
    if (map.task === 'training') counts[0] = [1, 2, 2, 3, 3][run.wave] ?? 3;
    if (map.boss === 'conductor' && run.wave === 0) counts[0] = 2;
    if (run.bossPhase) {
      counts.fill(0);
      counts[0] = profile.map === 0 ? 1 : 2;
    }
    const start = random() * TAU;
    // Repeat the whole mix so specialists still get a turn when a crowd fills the map.
    const size = counts.reduce((sum, n) => sum + n, 0) * run.density;
    const spacing = run.density === 1 ? 0.31 : Math.min(0.18, 6 / size);
    let n = 0;
    for (let pack = 0; pack < run.density; pack++) {
      counts.forEach((count, i) => {
        for (let j = 0; j < count; j++)
          run.queue.push({
            t: run.t + n++ * spacing,
            id: waveEnemy(i, pack, j),
            a: start + random() * Math.PI * 1.43,
          });
      });
    }
    if (map.task !== 'training' && (run.wave === 6 || run.wave === 12)) {
      spawn(run.wave === 6 ? 'quill' : 'ox', freeSpot(hero(), start, 15, 20), true);
      sound('warning');
      say('Elite approaching');
    }
    run.wave++;
  }
  while (run.queue.length && run.queue[0].t <= run.t) {
    const q = run.queue.shift();
    if (run.enemies.length < enemyLimits.get(run.density)) {
      // The first pair demonstrate forward fire and rifle penetration in the open east lane.
      const demo = !run.survival && map.task === 'training' && run.wave === 1 && run.nextId <= 2;
      spawn(q.id, demo ? {x:center.x + (run.nextId === 1 ? 8 : 11), y:center.y} : freeSpot(hero(), q.a, 15, 21));
    }
  }

}
function dropsAndKills() {
  const broods = [];
  for (const e of run.enemies)
    if (e.hp <= 0) {
      effect('burst', e, {}, 0.3);
      if (e.summon || e.selfDestruct) continue;
      if (e.id === 'brood' && !e.scorched) broods.push(e);
      run.kills++;
      if (e.elite || e.boss) {
        // Keep the item for debrief, even if the squad falls on the same tick.
        const key = choose(maps[profile.map].loot);
        run.loot.push(key);
        say(items[key].name + ' stored • Equip at depot');
        sound('loot');
        if (e.boss && !run.survival) {
          run.won = true;
          continue;
        }
        run.scrap += 15;
        run.drops.push({ x: e.x, y: e.y, type: 'kit' });
        continue;
      }
      run.ordinary++;
      if (run.ordinary % 5 === 0) run.scrap++;
      if (run.ordinary % 15 === 0)
        run.drops.push({
          type: 'perk',
          x: e.x,
          y: e.y,
          index: run.ordinary === 15 ? 0 : Math.floor(random() * 6),
        });
    }
  run.enemies = run.enemies.filter((e) => e.hp > 0);
  // Release the young after cleanup so a full map can reuse the parent's slot.
  for (const parent of broods) {
    const cap = enemyLimits.get(run.density) ?? 60;
    for (const side of [-1,1]) {
      if (run.enemies.length >= cap) break;
      const p = point(parent, parent.uid + side * Math.PI / 2, 0.6);
      const pos = blocked(p.x,p.y) || !clearLine(parent,p) ? {x:parent.x,y:parent.y} : p;
      spawn('stray',pos,false,false,true).timer = 0.45;
    }
  }
}
function dropSupplies() {
  // Place the crate on an accessible stretch near the leader without advancing
  // the enemy/loot random stream. Leave any uncollected crate in place.
  if (run.drops.some(d => d.type === 'resupply' && !d.pharmacy)) return;
  const h = hero();
  let pos = { x: h.x, y: h.y };
  search: for (const range of [4, 3, 2, 1]) {
    for (let i = 0; i < 16; i++) {
      const p = point(h, run.heading + i * TAU / 16, range);
      if (!blocked(p.x,p.y,0.4) && clearLine(h,p,0.26)) {
        pos = p;
        break search;
      }
    }
  }
  run.drops.push({ ...pos, type: 'resupply' });
  say('Supply crate nearby • Collect to reload');
}
function canCollect(squad,drop,radius) {
  return squad.members.some(f=>distance(f,drop)<=radius && clearLine(f,drop));
}
function collect() {
  if (!run.drops.length) return;
  const squads=run.groups ? liveUnits() : [run];
  run.drops = run.drops.filter((d) => {
    const owner=squads.find(g=>canCollect(g,d,0.8+g.buffs[5]));
    if (!owner) return true;
    if (d.type === 'resupply') {
      say(resupply(run, run.density), 3);
    } else if (d.type === 'locker') {
      run.scrap += lockerScrap;
      say('Locker • +' + lockerScrap + ' scrap');
    } else if (d.type === 'perk' && owner.buffs[d.index] < perks[d.index][1]) {
      owner.buffs[d.index]++;
      say(perks[d.index][0] + ' • ' + perks[d.index][2]);
    } else {
      const healed = run.groups ? withUnit(owner,()=>healSquad(15)) : healSquad(15);
      say(healed ? 'Repair kit • +' + healed + ' HP' : 'Already at full HP');
    }
    sound('loot');
    return false;
  });
}
