'use strict';
// Steering is derived from the current world. Checkpoints store the squads,
// not stale paths, targets or decisions made before a change of control.
const pilotPlans=new WeakMap();
const postRoutes=new WeakMap();
const guardRadius=4.8;
const tileAt=p=>Math.floor(p.y)*64+Math.floor(p.x);
const tileCenter=i=>({x:i%64+0.5,y:Math.floor(i/64)+0.5});
const canWalk=(from,to)=>!blocked(to.x,to.y,0.3) && clearLine(from,to,0.3);

function pilotWaypoint(g,goal) {
  const h=g.members[0];
  if (canWalk(h,goal)) return goal;
  // Followers share the player's distance field. A bus post is fixed, so
  // cache its field until the maze changes or the hospital shutter opens.
  let field;
  if (!run.beacon) {
    flow();
    field=nav;
  } else {
    let route=postRoutes.get(g);
    if (route?.walls!==walls || route.open!==run.escorting) {
      route={walls,open:run.escorting,field:new Int16Array(4096)};
      fillDistances(route.field,tileAt(goal));
      postRoutes.set(g,route);
    }
    field=route.field;
  }
  let i=tileAt(h), dest=tileCenter(i);
  for (let n=0;n<6 && field[i]>0;n++) {
    const next=[i-64,i+64,i-1,i+1].find(j=>field[j]===field[i]-1);
    if (next===undefined || !canWalk(h,tileCenter(next))) break;
    i=next;
    dest=tileCenter(i);
  }
  return dest;
}

// Stagger the two supporting squads to the rear. Try nearby open lanes when
// the ideal slot is in a wall. In corridors, fall in behind the lead squad.
const followBearing=(unit,active)=>(unit-active+3)%3===1 ? 2.42 : -2.42;
function followPost(g) {
  const lead=hero();
  const bearing=activeUnit().heading+followBearing(g.unit,run.active);
  const ally=run.groups.find(a=>a?.hp && a!==g && a!==activeUnit());
  let best=Infinity, post=lead;
  for (const radius of [4.8,3.5]) for(let i=0;i<16;i++) {
    const p=point(lead,bearing+i*TAU/16,radius);
    const gap=ally ? Math.max(0,4-distance(p,ally.members[0])) : 0;
    const score=Math.min(i,16-i)+gap*2+(4.8-radius);
    if (score>=best || !canWalk(lead,p)) continue;
    best=score;
    post=p;
    if (score===0) return post;
  }
  return post;
}

function dodgePoint(g,origin,bearing,sideways=false) {
  const h=g.members[0];
  let best=-Infinity, target;
  const offsets=sideways ? [Math.PI/2,-Math.PI/2,1,-1,2,-2] : [0,0.6,-0.6,1.2,-1.2];
  for(const offset of offsets) {
    const a=bearing+offset;
    const p=point(h,a,1.5);
    if(!canWalk(h,p)) continue;
    const escape=sideways ? Math.abs(Math.sin(offset)) : Math.cos(offset);
    const score=escape*3-distance(p,origin)*0.15;
    if(score>best) { best=score; target=p; }
  }
  return target;
}
function pilotDodge(g,post) {
  const h=g.members[0];
  if (g.barrierUntil>run.t) return;
  for(const e of run.enemies) {
    if (e.hp<=0 || e.frozenUntil>run.t || e.stunnedUntil>run.t) continue;
    if (e.state==='wind' || e.state==='dash') {
      const dx=Math.cos(e.aim), dy=Math.sin(e.aim);
      const length=e.state==='wind' ? e.length : e.length*e.timer/e.duration;
      const hit=g.members.find(f=>rayEntry(e,dx,dy,f,e.radius+survivorRadius)<=length);
      if (!hit) {
        // Stay clear until the charger has passed instead of immediately
        // walking back into the lane that we just dodged.
        if (g.members.some(f=>rayEntry(e,dx,dy,f,e.radius+survivorRadius+1.2)<=length && clearLine(e,f))) return h;
        continue;
      }
      if (!clearLine(e,hit)) continue;
      const strength=chargeStrength[e.id]+(e.elite ? eliteChargeBonus : 0);
      if (items[crew(hit.id).gear[0]]?.shield && hit.attrs.strength>=strength) return h;
      return dodgePoint(g,post,e.aim,true);
    }
    if (e.state==='fuse' && g.members.some(f=>distance(f,e)<blastRadius+0.5))
      return dodgePoint(g,post,angle(e,h));
    if (e.state==='cast') {
      if (e.lines.some(a=>g.members.some(f=>inBeam(e,f,a))))
        return dodgePoint(g,post,e.lines[0]+Math.PI/4);
      const blast=e.circles.find(p=>g.members.some(f=>distance(f,p)<2));
      if (blast) return dodgePoint(g,post,angle(blast,h));
    }
  }
  for(const b of run.bullets) {
    if (distance(h,b)>5 || !g.members.some(f=>rayEntry(b,Math.cos(b.angle),Math.sin(b.angle),f,0.5)<3)) continue;
    if (clearLine(b,h)) return dodgePoint(g,post,b.angle,true);
  }
}

function pilotThreat(g,post) {
  const h=g.members[0];
  let best=Infinity, target;
  for (const e of run.enemies) {
    if (e.hp<=0 || e.state==='spawn' || e.state==='fuse' || e.panic?.until>run.t) continue;
    const d=distance(h,e);
    if (d>10) continue;
    const bus=run.beacon ? distance(run.beacon,e) : Infinity;
    if (run.beacon && distance(post,e)>9 && bus>4) continue;
    const score=d-(e.raider ? 4 : 0)-(bus<3 ? 5 : 0);
    if (score<best && clearLine(h,e)) { target=e; best=score; }
  }
  return target;
}
function decidePilot(g) {
  const h=g.members[0], anchor=!run.beacon ? hero() : busPost(g.unit);
  const gap=distance(h,anchor);
  const returning=gap>(!run.beacon ? 7 : guardRadius+0.2) || !canWalk(h,anchor);
  const dodge=pilotDodge(g,anchor);
  if (dodge) return {dest:dodge,dodge:dodge!==h,returning};
  if (returning) return {dest:pilotWaypoint(g,anchor),returning:true};
  const post=!run.beacon ? followPost(g) : anchor;
  const target=pilotThreat(g,post);
  if (target && (run.beacon || (gap>=2.8 && gap<6))) {
    const c=crew(h.id), main=items[c.gear[0]], side=items[c.gear[1]];
    const gun=main && !main.shield && (!main.resource ||
      rushActive(g) || (!profile.settings.holdFire[main.resource] && profile.supplies[main.resource]>=main.cost));
    const range=gun ? Math.min(6,main.range*0.75) : (side?.range ?? 1)*0.8;
    const facing=angle(h,target), d=distance(h,target);
    const advance=d>range || (gun && Math.abs(deltaAngle(facing-g.heading))>h.attrs.aim*Math.PI/360);
    if (!advance) return {dest:h};
    const step=point(h,facing,0.55);
    if (canWalk(h,step) && distance(step,anchor)<=(!run.beacon ? 6 : guardRadius) &&
        (run.beacon || distance(step,anchor)>2.6)) return {dest:step};
    // At the edge of the zone, hold a firing lane instead of pursuing.
    if (run.beacon || (gun && d<=main.range && Math.abs(deltaAngle(facing-g.heading))<=h.attrs.aim*Math.PI/360))
      return {dest:h};
  }
  if (distance(h,post)<(!run.beacon ? 0.65 : 0.2)) return {dest:h};
  return {dest:pilotWaypoint(g,post)};
}
function pilotInput(g) {
  let plan=pilotPlans.get(g);
  if (!plan || plan.until<=run.t || plan.active!==run.active) {
    plan=decidePilot(g);
    plan.until=run.t+(plan.dodge ? 0.32 : 0.12);
    plan.active=run.active;
    pilotPlans.set(g,plan);
  }
  const h=g.members[0], d=distance(h,plan.dest);
  // A catch-up allowance keeps slower teams in contact on a long march.
  const pace=!run.beacon && plan.returning ? Math.max(1,activeUnit().speed/g.speed)*1.18 : 1;
  return {x:d>0.08 ? plan.dest.x-h.x : 0,y:d>0.08 ? plan.dest.y-h.y : 0,
    pace,returning:plan.returning,dodge:plan.dodge};
}



// Unselected squads check for threats four times a second, in spell-name order.
function autoCast(squads,input) {
  const h = hero();
  const foes = run.enemies.filter(e => e.hp > 0 && e.state !== 'spawn' && !(e.frozenUntil > run.t));
  const incoming = run.bullets.some(b => distance(b,h) <= spells.shockwave.radius &&
    run.members.some(f => rayEntry(b, Math.cos(b.angle), Math.sin(b.angle), f, 0.5) < 4));
  const close = foes.filter(e => canStunOrFreeze(e) && distance(e,h) < 3.6);
  const danger = incoming || foes.some(e => run.members.some(f =>
    distance(f,e) < e.radius + 1.1 || (['wind','dash'].includes(e.state) &&
      rayEntry(e, Math.cos(e.aim), Math.sin(e.aim), f, e.radius + survivorRadius) <= e.length)));
  const list = squadMagic(run.members);
  for (const [i,s] of list.entries()) {
    if (magicRemaining(s.key) || spellBlock(s.key,squads)) continue;
    const use = {
      turret: s.key==='turret' && !input.returning && foes.some(e=>distance(h,e)<=items.mg.range && clearLine(h,e)) &&
        (run.turrets.length<turretCapacity(s.count) || distance(h,run.turrets[0])>items.mg.range),
      mend: s.key === 'mend' && squads.some(g => g.hp > 0 && g.hp <= g.max * 0.7),
      barrier: danger && !(run.shockwaveUntil > run.t),
      frost: s.key==='frost' && foes.filter(canStunOrFreeze).length >= 2,
      rush: input.returning || input.dodge,
      shockwave: incoming || close.length >= 2 || close.some(e => e.state === 'dash'),
    };
    if (!use[s.key]) continue;
    castMagic(i, list, squads);
    run.autoReady = run.t + 1;
    return;
  }
  run.autoReady = run.t + 0.25;
}
