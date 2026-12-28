'use strict';
const callSigns = ['Alpha', 'Bravo', 'Charlie'];
const unitColors = ['#69ffcf', '#ffca58', '#aeb5ff'];
const liveUnits = () => run.groups.filter(g => g?.hp > 0);
const activeUnit = () => run.groups[run.active];

function makeUnit(p, unit) {
  if (!p.ids.length) return null;
  const roster = postFormation(p);
  const g = createSquad(roster);
  g.heading = g.formationRotation = p.heading;
  g.face = Math.cos(p.heading) < 0;
  g.t = 0;
  g.kills = 0;
  g.unit = unit;
  for (const [i, f] of g.members.entries()) {
    const a = Math.atan2(f.offset.y, f.offset.x) + p.heading;
    Object.assign(f, point(p, a, i ? formationRadius : 0), { unit, drawHeading: p.heading });
  }
  return g;
}
function deployTeams() {
  const active=profile.activeSquad;
  const origin=storyPoints(profile.map,'S')[0];
  const groups=profile.defensePlan.map((post,unit)=>{
    if (!post.ids.length) return null;
    return makeUnit({...post,...origin,heading:0},unit);
  });
  const field={groups,active,heading:groups[active].heading};
  // Each maze has a different set of open lanes. Fit the entire formation
  // before placing it, so nobody starts inside a wall or another squad.
  const grid=terrain(profile.map);
  const placed=[groups[active]];
  for(const g of groups) {
    if (!g || g.unit===active) continue;
    let best=Infinity, offset;
    const ideal=point(origin,followBearing(g.unit,active),4.8);
    for(let y=-10;y<=10;y+=0.5) for(let x=-10;x<=10;x+=0.5) {
      const p={x:origin.x+x,y:origin.y+y}, score=distance(p,ideal);
      if (score>=best || placed.some(a=>distance(a.members[0],p)<4.5)) continue;
      if (g.members.some(f=>blocked(f.x+x,f.y+y,0.31,grid))) continue;
      best=score;
      offset={x,y};
    }
    if (!offset) throw new Error('No open deployment lane in '+maps[profile.map].name);
    for (const f of g.members) { f.x+=offset.x; f.y+=offset.y; }
    placed.push(g);
  }
  return field;
}

// Squads own health, cooldowns, effects and projectiles. Supply balances live
// on the profile, and a single world owns combatants, cargo and random state.
function withUnit(g,action) {
  const world=run;
  run=g;
  g.enemies=world.enemies;
  g.bullets=world.bullets;
  g.cargo=world.cargo;
  g.district=world.district;
  g.survival=world.survival;
  g.seed=world.seed;
  try {
    return action();
  } finally {
    world.bullets=g.bullets;
    world.seed=g.seed;
    if (g.hint && g.unit===world.active) {
      world.hint=g.hint;
      world.hintUntil=g.hintUntil;
    }
    delete g.hint;
    delete g.hintUntil;
    delete g.enemies;
    delete g.bullets;
    delete g.cargo;
    delete g.district;
    delete g.survival;
    delete g.seed;
    run=world;
  }
}

function switchTeam(unit) {
  if (!run.groups?.[unit]?.hp || unit===run.active) return;
  pilotPlans.delete(activeUnit());
  run.active=unit;
  pilotPlans.delete(activeUnit());
  run.heading=activeUnit().heading;
  activeMagic=squadMagic(activeUnit().members);
  navTarget=-1;
  flow();
  // Refresh camera-relative click targets and spell locks together. A second
  // selection can arrive before the next animation frame.
  if (typeof setupHUD==='function') drawCombatFrame(true);
}
function cycleTeam(direction) {
  for (let step=1;step<run.groups.length;step++) {
    const i=(run.active+step*direction+run.groups.length)%run.groups.length;
    if (run.groups[i]?.hp) return switchTeam(i);
  }
}
function stepTeams(dt) {
  const living=liveUnits();
  // Synchronize all clocks first. A spell cast by the last squad must apply
  // to the first squad's weapons and incoming damage on this very tick.
  const inputs=living.map(g=>g===activeUnit() ? movementInput() : pilotInput(g));
  living.forEach((g,i)=>withUnit(g,()=>stepSquad(dt,inputs[i])));
  // Test contact at the new positions, including the final tick before extraction.
  collect();
  living.forEach((g,i)=>{
    if (g!==activeUnit() && !(g.autoReady>g.t)) withUnit(g,()=>autoCast(living,inputs[i]));
  });
  for (const g of living) withUnit(g,()=>{
    for (const f of g.members) volley(f,dt);
    advanceShots(dt);
    stepTurrets(dt);
  });
  run.heading=activeUnit().heading;
  dropsAndKills();
  // Resolve every projectile and charge once, in physical contact order.
  flow();
  run.members=living.flatMap(g=>g.members);
  try { enemiesStep(dt); } finally { delete run.members; }
  for(const squad of living) withUnit(squad,resolveIncoming);
  if (!liveUnits().length) return;
  if (!activeUnit().hp) cycleTeam(1);
}

function validTeamMission(p) {
  const b=p.run, plan=p.defensePlan;
  if (!validMission(b,p.map) || !enemyLimits.has(b.density) ||
      !Array.isArray(b.groups) || b.groups.length!==plan.length ||
      ![0,1,2].includes(b.active) || !(b.groups[b.active]?.hp>0) ||
      ![b.wave,b.kills,b.ordinary,b.scrap,b.nextId,b.seed].every(countValue) ||
      !Number.isFinite(b.t) || b.t<0 ||
      !Array.isArray(b.loot) || !b.loot.every(k=>Object.hasOwn(items,k)) ||
      !Array.isArray(b.drops) || !b.drops.every(d=>pointValid(d) && validDrop(d)) ||
      !Array.isArray(b.queue) || !b.queue.every(q=>Object.hasOwn(enemyTypes,q.id)) ||
      !Array.isArray(b.enemies) || !b.enemies.every(e=>pointValid(e) && validPanic(e) &&
        (e.boss ? (b.survival ? bossMaps.has(e.id) : maps[p.map].boss===e.id) : Object.hasOwn(enemyTypes,e.id)) && Number.isFinite(e.hp) && (e.dashHits==null || Array.isArray(e.dashHits))) ||
      !Array.isArray(b.bullets) || !b.bullets.every(v=>pointValid(v) && Number.isFinite(v.angle))) return false;
  return b.groups.every((g,i)=>plan[i].ids.length ? validUnit(g,i,plan,p.roster) : g===null);
}
function validUnit(g,i,plan,roster) {
  return g?.unit === i && countValue(g.kills) && validEffects(g) && validTurrets(g,postFormation(plan[i]),roster,i) && Number.isFinite(g.hp) && g.hp >= 0 && g.hp <= g.max &&
      [g.t,g.speed,g.heading,g.formationSpeed,g.formationRotation].every(Number.isFinite) &&
      !g.order && g.drillStock==null && validRecord(g.magicRecord) && Array.isArray(g.members) && g.members.length === plan[i].ids.length &&
      g.members.every((f,j) => f.unit === i && f.id === plan[i].ids[j] && pointValid(f) && pointValid(f.offset) &&
        checkTraining(f.training) && checkList(f.timers,2) && checkList(f.shots,2) && f.attrs && f.assists &&
        Array.isArray(f.records) && f.records.length === 2 && f.records.every(validRecord)) &&
      checkList(g.buffs,6) && checkList(g.hitSectors,8) && Array.isArray(g.trail) && g.trail.every(pointValid) && g.magicReady &&
      Object.entries(g.magicReady).every(([k,t])=>Object.hasOwn(spells,k) && Number.isFinite(t) && t>=0 && t<=g.t+spells[k].cd+1e-6) &&
      Array.isArray(g.salvos) && g.salvos.every(s => plan[i].ids.includes(s.owner) && validSalvo(s));
}
