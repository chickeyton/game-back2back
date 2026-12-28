'use strict';
// Fixed 5-tile lanes leave room for the full follower ring. X is a story
// target, + is a locker and S is the central deployment point.
const storyMarker = {boss:'BOSS',collect:'SEEDS',reach:'UPLINK',escort:'SOS',pumps:'PUMP'};
const storyArt = map => ({training:'joe',escort:'sana',reach:'uplink',collect:'seedcase',pumps:'pump',hold:'ash'})[map.task] || map.boss;
// B = sprint plate, W = flooded bed, G = ground plate, < > ^ v = belt direction.
const storyLayouts = [
  // Last Stop · two crossings between platforms and the engine hall.
  [
    '#############',
    '#..+.#...X..#',
    '#.##.#......#',
    '#....#.#....#',
    '#...........#',
    '##.###.#.##.#',
    '#..+..S..#..#',
    '#.##.#.###.##',
    '#...........#',
    '#.##.#.#.##.#',
    '#....#.#..+.#',
    '#.##...####.#',
    '#############',
  ],
  // Glass Gardens · three irrigated glasshouses around a raised hub.
  [
    '#############',
    '#X..#.+.#..X#',
    '#..W..#..W..#',
    '#W###.#.###W#',
    '#..#..#..#..#',
    '##.#.W.W.#.##',
    '#....#S#....#',
    '#.#W.....W#.#',
    '#.+.##W##.+.#',
    '#.#..#.#..#.#',
    '#.##.W.W.##.#',
    '#.....X.....#',
    '#############',
  ],
  // Survey Tower · suspended catwalks and three insulated decks.
  [
    '#############',
    '#..+........#',
    '#.#.####G..G#',
    '#.#.##...X..#',
    '#.#.####..G.#',
    '#...#...###.#',
    '###...S...#.#',
    '#...##.##.#.#',
    '#.#..#.#..#.#',
    '#.##.#.#.##.#',
    '#..+.#.#..+.#',
    '####.......##',
    '#############',
  ],
  // Training Ground · a running track, side loops and a central firing lane.
  [
    '#############',
    '#...+...+...#',
    '#.##..#..##.#',
    '#.#...#...#.#',
    '#...#...#...#',
    '##.#..B..#.##',
    '#...B.S.B.+.#',
    '##.#..B..#.##',
    '#...#...#...#',
    '#.#...#...#.#',
    '#.##..#..##.#',
    '#...........#',
    '#############',
  ],
  // Abandoned Hospital · ER, west ward and pharmacy.
  [
    '#############',
    '#...#..+....#',
    '#......##.#.#',
    '##..#..#..#.#',
    '#......#.##.#',
    '#..###...#..#',
    '#X.D..S.....#',
    '#..###.###..#',
    '#.##...#..#.#',
    '#.##.###.##.#',
    '#.+..#...#.+#',
    '#......#....#',
    '#############',
  ],
  // Robot Factory · two assembly lines with a twin belt to the west.
  [
    '#############',
    '#.<<<+.#.+..#',
    '#v^###^####.#',
    '#v^#..^#..#.#',
    '#v^#^####.#.#',
    '#..#.<<.#.#.#',
    '#.###.S...#.#',
    '#X..#..v###.#',
    '###^###.>>#.#',
    '#..^#..<#v#.#',
    '#^###v###v#.#',
    '#.<<<.+.#..+#',
    '#############',
  ],
  // Tideworks · the two banks drain independently. F is the north ferry.
  [
    '#############',
    '#...#.F.#..+#',
    '#.X.H...H.#.#',
    '#...##.##...#',
    '##H###.###H##',
    '#...#...#...#',
    '#.#.H.S.H.#.#',
    '#.+.#...#...#',
    '##H###.###H##',
    '#...##.##...#',
    '#.#.H...H.X.#',
    '#...#.+.#...#',
    '#############',
  ],
  // Cinder Mill · a service ring, four boiler aisles and a repair bay.
  [
    '#############',
    '#....+......#',
    '#.###...###.#',
    '#.#.......#.#',
    '#.#.##V##.#.#',
    '#...#...#...#',
    '#...V.S.V...#',
    '#...#...#...#',
    '#.#.##V##.#.#',
    '#.#.......#.#',
    '#.###...###.#',
    '#..+.....+..#',
    '#############',
  ],
  // Briar Abbey · twin cloisters flank the nave. C marks a bell.
  [
    '#############',
    '#.+.#...#.+.#',
    '#.....X.....#',
    '#.#.#...#.#.#',
    '#.C.##.##.C.#',
    '##.##...##.##',
    '#.....S.....#',
    '#.###...###.#',
    '#...#.#.#...#',
    '###.#.#.#.###',
    '#...#.+.#...#',
    '#...........#',
    '#############',
  ],
];
// A saved fight owns its layout. The old targets are in the same locations,
// but moving its walls would strand actors, drops or projectiles on resume.
const previousLayouts = [
  '############# #...#....X..# #.#.#.##....# #.#...##....# #.###.####.## #.+.#....#..# ###...S..##.# #...#..#....# #.###.#####.# #..+#.....#.# #.#.###.#.#.# #......+#...# #############'.split(' '),
  '############# #X..#.+...#X# ###.#.###.#.# #...#...#...# #.#####.###.# #...#...#...# #.#...S...#.# #.###...###.# #.+.#.#.#.+.# ###.#.#.#.### #...#.#.#...# #.....X.....# #############'.split(' '),
  '############# #....+......# #.####.#....# #.#....#.X..# #.#.####....# #...#...###.# #.#...S...#.# #.#.#...#.#.# #.#.#####.#.# #.#...#...#.# #.###.#.###.# #..+.....+..# #############'.split(' '),
  '############# #...........# #.###...###.# #...#...#...# #.#.##.##.#.# #.#.......#.# #.....S.+...# #.#.......#.# #.#.##.##.#.# #.+.#...#.+.# #.###...###.# #...........# #############'.split(' '),
  null,
  '############# #.....#....+# #.###.#.###.# #.#...#...#.# #.#.#####.#.# #.#.....#.#.# #.###.S...#.# #X..#...###.# ###.###...#.# #+..#...#.#.# #.###.###.#.# #.....+.#...# #############'.split(' '),
];
function previousDistrict(index,battle) {
  return !!battle && !battle.district && !!previousLayouts[index];
}
// A checkpoint from before the redesign stays on its original floor plan.
const originalHospital = [
    '#############',
    '#X..#...#..+#',
    '###.#.#.#.###',
    '#...#.#...#.#',
    '#.###.###.#.#',
    '#...#...#...#',
    '###...S...###',
    '#...#...#...#',
    '#.#.###.###.#',
    '#.#...#...#.#',
    '###.#.###.#.#',
    '#+..#..+....#',
    '#############',
  ];
const shutter = {x:17, y:30, height:5};
const wardDuration = 5;
const wardBeds = [{x:11,y:27},{x:11,y:37}];
function originalWard(index,battle) {
  return maps[index].task === 'escort' && !!battle && !battle.survival && !battle.ward;
}
function setShutter(grid, open) {
  for (let y=shutter.y;y<shutter.y+shutter.height;y++) grid[y*64+shutter.x] = open ? 0 : 4;
}
function terrain(index, battle) {
  const grid = new Uint8Array(4096);
  const material = [1,3,4,2,4,1,4,1,3][index];
  const legacy = originalWard(index,battle);
  const plan = legacy ? originalHospital : previousDistrict(index,battle) ? previousLayouts[index] : storyLayouts[index];
  for (let y=0;y<64;y++) for (let x=0;x<64;x++) {
    if (plan[Math.floor(y/5)][Math.floor(x/5)] === '#') grid[y*64+x] = material;
  }
  if (maps[index].task === 'escort' && !legacy) {
    setShutter(grid,battle?.survival || battle?.escorting);
    for (const {x,y} of wardBeds) grid.fill(material,y*64+x,y*64+x+3);
  }
  return grid;
}
function storyPoints(index, symbol) {
  const points = [];
  storyLayouts[index].forEach((row,y) => {
    for (let x=0;x<row.length;x++) if (row[x] === symbol) points.push({x:x*5+2.5,y:y*5+2.5});
  });
  return points;
}
// All terrain effects are local to new story runs. The same geometry drives
// the map preview, live rendering, collisions and the campaign replay tests.
const sprintPads = storyPoints(3,'B'), groundPads = storyPoints(2,'G');
const glasshouses = storyPoints(1,'X');
const tramTracks = [{y:22.5,sign:1,offset:0},{y:42.5,sign:-1,offset:5}];
const beltDirections = {'>':[1,0],'<':[-1,0],'^':[0,-1],v:[0,1]};
const groundRadius = 2.25, sprintRadius = 1.7, groundRecharge = 8, sprintRecharge = 10;
const terrainFeatures = storyLayouts.map((plan,index)=>{
  const tiles = [], features = [];
  plan.forEach((row,y)=>[...row].forEach((symbol,x)=>{
    if (symbol!=='W' && !beltDirections[symbol]) return;
    const p={x:x*5+2.5,y:y*5+2.5};
    if (symbol==='W') p.case = nextDestination(glasshouses,p);
    else [p.dx,p.dy]=beltDirections[symbol];
    features.push(p);
    tiles[y*13+x]=p;
  }));
  return {tiles,features};
});
const ferry=storyPoints(6,'F')[0], channels=storyPoints(6,'H');
const grates=storyPoints(7,'V'), bells=storyPoints(8,'C');
function highTide(p,battle) {
  // Opposite banks flood in turn. Draining one bank leaves the other on its clock.
  const west=p.x<32;
  return (battle.survival || battle.targets.some(q=>(q.x<32)===west)) &&
    (battle.t%10<5)===west;
}
function gratePhase(i,t) {
  return (t+i*2)%8;
}
function stepGrates() {
  grates.forEach((p,i)=>{
    if (gratePhase(i,run.t)<6) return;
    const pulse=Math.floor((run.t+i*2)/8)*4+i;
    for (const e of run.enemies) {
      if (e.hp<=0 || e.state==='spawn' || e.boss || e.elite || e.lastVent===pulse ||
          Math.abs(e.x-p.x)>2.5 || Math.abs(e.y-p.y)>2.5) continue;
      e.lastVent=pulse;
      stunEnemy(e,2);
    }
  });
}
// Any living squad can interact with a pickup, including its followers.
function missionCollector(p,radius) {
  return (run.groups ? liveUnits() : [run]).find(g=>canCollect(g,p,radius));
}
function stepBells() {
  bells.forEach((p,i)=>{
    if (!run.district.bells[i] || !missionCollector(p,1.5)) return;
    run.district.bells[i]=false;
    sound('loot');
    say(run.district.bells.some(Boolean) ? 'One bell left. Half as many reinforcements.' : 'Both bells silent. Attack after each volley!',3);
  });
}
function stepPumps(reached) {
  if (!run.targets.length) {
    run.won=reached(ferry);
    return;
  }
  const before=run.targets.length;
  run.targets=run.targets.filter(p=>!missionCollector(p,1.4));
  if (run.targets.length===before) return;
  sound('loot');
  if (run.targets.length) {
    say('One lock drained. The other pump is still running.',2.5);
    const p=run.targets[0];
    spawn('moth',{x:p.x,y:p.y},true);
  } else say('Locks drained. Board the ferry to the north.',3);
}
for (const p of channels) terrainFeatures[6].tiles[Math.floor(p.y/5)*13+Math.floor(p.x/5)]=p;
function featureUnder(p) {
  return terrainFeatures[profile.map].tiles[Math.floor(p.y/5)*13+Math.floor(p.x/5)];
}
function flooded(bed,battle) {
  return !battle || battle.survival || battle.targets.some(p=>p.x===bed.case.x && p.y===bed.case.y);
}
function beltPhase(t) {
  return Math.floor(t/8)%2 ? -1 : 1;
}
function terrainRate(p,dx,dy,squad) {
  if (!run.district) return 1;
  if (squad && run.district.sprintUntil>run.t) return 1.45;
  if (profile.map===6) {
    const channel=featureUnder(p);
    return channel && highTide(channel,run) ? (squad ? .56 : .32) : 1;
  }
  if (profile.map!==1 && profile.map!==5) return 1;
  const zone=featureUnder(p);
  if (!zone) return 1;
  if (zone.case) return flooded(zone,run) ? (squad ? 0.68 : 0.48) : 1;
  const along = (dx*zone.dx+dy*zone.dy) * beltPhase(run.t) / (Math.hypot(dx,dy)||1);
  return 1+along*(along>0 ? 0.65 : 0.45);
}
function chargedPad(f) {
  if (profile.map!==2 || !run.district) return -1;
  return groundPads.findIndex((p,i)=>run.district.ready[i]<=run.t && distance(p,f)<=groundRadius);
}
function tramAt(track,t) {
  const clock=t-track.offset;
  const cycle=Math.floor(clock/10);
  const phase=clock-cycle*10;
  const travel=(phase-2.5)*18;
  return {
    id:cycle*2+(track.sign===1 ? 1 : 2),
    warning:phase<2.5, active:travel>=0 && travel<=63,
    x:track.sign===1 ? 1+travel : 64-travel, y:track.y,
  };
}
function stepCrossing(track) {
  const tram=tramAt(track,run.t);
  if (!tram.active) return;
  const hit=(p,r)=>p.lastTram!==tram.id && Math.abs(tram.y-p.y)<1.06+r && Math.abs(tram.x-p.x)<4+r;
  const targets=run.groups ? liveUnits().flatMap(g=>[...g.members,...g.turrets]) : [...run.members,...run.turrets];
  for (const f of targets) {
    if (!hit(f,hitRadius(f))) continue;
    f.lastTram=tram.id;
    attackMember(f,14,tram,'tram');
  }
  for (const e of run.enemies) {
    if (e.state==='spawn' || e.hp<=0 || !hit(e,e.radius)) continue;
    e.lastTram=tram.id;
    e.hp-=Math.min(e.hp,90);
    e.flash=0.12;
    effect('burst',e,{color:'#ffc971'},0.22);
  }
}
function stepDistrict() {
  const d=run.district;
  if (!d) return;
  if (profile.map===7) stepGrates();
  else if (profile.map===8 && !run.survival) stepBells();
  else if (profile.map===0) {
    for (const track of tramTracks) stepCrossing(track);
  } else if (profile.map===3) {
    const i=sprintPads.findIndex(p=>distance(hero(),p)<=sprintRadius);
    if (i!==d.onPad && i>=0 && d.ready[i]<=run.t) {
      d.ready[i]=run.t+sprintRecharge;
      d.sprintUntil=run.t+2.5;
      effect('number',point(hero(),-Math.PI/2,1),{label:'SPRINT',color:'#6bffda'},0.85);
      sound('loot');
    }
    d.onPad=i;
  }
}
function districtState(i) {
  if (i===4) return;
  if (i===8) return {index:i,bells:bells.map(()=>true)};
  if (i===3) return {index:i,onPad:-1,sprintUntil:0,ready:sprintPads.map(()=>0)};
  if (i===2) return {index:i,ready:groundPads.map(()=>0)};
  return {index:i};
}
function validDistrict(r,i) {
  const d=r.district;
  if (d===undefined) return i<6;
  if (i===8 && (!Array.isArray(d?.bells) || d.bells.length!==bells.length || d.bells.some(b=>typeof b!=='boolean'))) return false;
  if (!d || d.index!==i || i===4) return false;
  const time=(t,limit)=>Number.isFinite(t) && t>=0 && t<=r.t+limit+1e-6;
  if (i===3 && (!Number.isInteger(d.onPad) || d.onPad< -1 || d.onPad>=sprintPads.length ||
      !time(d.sprintUntil,2.5))) return false;
  if (i!==3 && i!==2) return d.sprintUntil===undefined;
  return Array.isArray(d.ready) && d.ready.length===(i===3?sprintPads:groundPads).length &&
    d.ready.every(t=>time(t,i===3?sprintRecharge:groundRecharge));
}
function setupStory() {
  if (profile.map!==4) run.district=districtState(profile.map);
  const map = maps[profile.map];
  run.targets = run.survival ? [] : storyPoints(profile.map,'X');
  run.drops = storyPoints(profile.map,'+').map(p=>({...p,type:'locker'}));
  run.escorting = false;
  run.bossPhase = false;
  if (run.survival) {
    say('Survival · Stay alive as long as you can',4);
    return;
  }
  if (map.task === 'escort') {
    run.ward = {remaining:null, patrol:false};
    run.drops.push({type:'resupply',pharmacy:true,x:22.5,y:47.5},{type:'kit',x:7.5,y:51.5});
  }
  if (map.task === 'reach') {
    // The uplink guard can be bypassed. Killing it earns a normal elite drop.
    spawn('quill',run.targets[0],true);
    // Two patrols converge from the assembly lines, leaving the center open.
    for (const [x,y] of [[4,3],[5,9]]) {
      spawn('ironback',{x:x*5+2.5,y:y*5+2.5});
      if (run.density >= 5) spawn('quill',{x:x*5+3.5,y:y*5+2.5});
    }
  }
  say(map.hint,5);
  if (map.task === 'training' && controlled().members.length === 1) {
    const [main,side] = crew(hero().id).gear;
    if (main === 'rifle' && !side) {
      if (!profile.supplies.ammo) {
        run.drops.push({type:'resupply',x:center.x+3,y:center.y});
        say('Out of ammo. Move right to collect the teal supply crate.',5);
      } else if (profile.settings.holdFire.ammo) {
        say('Ammo is on hold. Press 1 or tap Ammo to allow rifle fire.',5);
      }
    }
  }
}
function validStory(r,index) {
  if (!validDistrict(r,index)) return false;
  if (!Array.isArray(r.targets) || typeof r.escorting !== 'boolean' || typeof r.bossPhase !== 'boolean') return false;
  if (r.survival) return !r.beacon && !r.ward && !r.stranded && !r.escorting &&
    !r.bossPhase && !r.won && !r.targets.length && (index===4 || !!r.district) &&
    r.enemies.filter(e=>e.boss).length<=1;
  if (originalWard(index,r)) return r.targets.length === 1 && r.targets[0]?.x === 7.5 && r.targets[0]?.y === 7.5;
  if (maps[index].task === 'escort') {
    const {remaining,patrol} = r.ward;
    if (typeof patrol !== 'boolean' || r.escorting !== (remaining === 0) ||
        (remaining !== null && (!Number.isFinite(remaining) || remaining < 0 || remaining > wardDuration))) return false;
  } else if (r.ward !== undefined) return false;
  // Factory saves from the original route keep their southeast uplink.
  if (maps[index].task === 'reach' && r.targets.length === 1 && r.targets[0]?.x === 57.5 && r.targets[0]?.y === 57.5) return true;
  const points = storyPoints(index,'X');
  if (!['collect','pumps'].includes(maps[index].task) && r.targets.length !== points.length) return false;
  return r.targets.length <= points.length && r.targets.every(p => {
    const i = points.findIndex(q=>q.x===p?.x && q.y===p?.y);
    if (i<0) return false;
    points.splice(i,1);
    return true;
  });
}
function storyGoals() {
  if (!run.survival && profile.map===6 && !run.targets.length) return [ferry];
  if (run.stranded) return [run.stranded];
  if (run.escorting) return [center];
  if (run.bossPhase) return run.enemies.filter(e=>e.boss && e.hp>0);
  return run.targets;
}
function nextDestination(goals = storyGoals(), from = hero()) {
  return goals.reduce((best,p)=>!best || distance(from,p)<distance(from,best) ? p : best, null);
}
function missionProgress() {
  if (run.survival) return 'Survival · Wave ' + Math.max(1,run.wave);
  const map = maps[profile.map];
  switch (map.task) {
    case 'pumps': return run.targets.length ? 'Pumps · '+(2-run.targets.length)+' / 2' : 'Board the ferry';
    case 'hold': return 'Bus repairs · '+timeText(Math.ceil(Math.max(0,map.duration-run.t)));
    case 'training': return 'Survive · ' + timeText(Math.ceil(Math.max(0,map.duration-run.t)));
    case 'collect': return 'Seed cases · ' + (3-run.targets.length) + ' / 3';
    case 'escort':
      if (run.stranded) return 'Pick up Sana';
      if (run.escorting) return run.groups ? callSigns[run.escortUnit]+' · Bring Sana to the bus' : 'Bring Sana to the start';
      if (run.ward?.remaining) return ((run.groups ? liveUnits().some(g=>inWard(g.members[0])) : inWard(hero())) ? 'Hold the ward' : 'Return to the ward') +
        ' · ' + Math.ceil(run.ward.remaining) + 's';
      return 'Find Sana in the west ward';
    case 'reach': return 'Reach the uplink';
    case 'boss': return (run.bossPhase ? 'Defeat ' : 'Find ') + map.title +
      (map.boss==='saint' ? ' · Bells '+run.district.bells.filter(Boolean).length : '');
  }
}
function inWard(p) {
  return p.x >= 5 && p.x < 15 && p.y >= 25 && p.y < 40;
}
function wardEnemy(id,x,y) {
  if (run.enemies.length < enemyLimits.get(run.density)) spawn(id,{x,y});
}
function stepHospital(dt, reached) {
  const ward = run.ward;
  const squads=run.groups ? liveUnits() : [run];
  const near=(g,p)=>distance(g.members[0],p)<=1.25 && clearLine(g.members[0],p);
  if (run.escorting) {
    if (!run.groups) { run.won=reached(center); return; }
    // Switching control must never teleport Sana to a team waiting at home.
    const escort=run.groups[run.escortUnit];
    if (!escort.hp) {
      run.stranded ??= {x:escort.members[0].x,y:escort.members[0].y};
      const rescue=squads.find(g=>near(g,run.stranded));
      if (!rescue) return;
      run.escortUnit=rescue.unit;
      delete run.stranded;
    }
    run.won=near(run.groups[run.escortUnit],center);
    return;
  }
  const h=hero();
  if (!ward) {
    if (reached(run.targets[0])) escortSana();
    return;
  }
  // Entering the open emergency room wakes its patrol once. The pharmacy bypasses it.
  if (!ward.patrol && h.y < 25 && h.x < 35) {
    ward.patrol = true;
    const left = h.x > 20;
    wardEnemy('quill',left ? 12.5 : 32.5,21.5);
    if (run.density >= 5) {
      wardEnemy('skitter',left ? 15.5 : 28.5,17.5);
      wardEnemy('ironback',left ? 23.5 : 26.5,22.5);
    }
  }
  if (ward.remaining === null) {
    if (!reached(run.targets[0])) return;
    ward.remaining = wardDuration;
    sound('warning');
    say('Sana is opening the shutter. Hold the ward!',3);
    // Keep the ambush outside both entrances, with the regular spawn delay.
    const pairs = run.density === 1 ? 1 : run.density === 5 ? 2 : 3;
    for (let i=0;i<pairs;i++) {
      const id = i === 1 ? 'skitter' : 'stray';
      wardEnemy(id,7.5+i,22.5-i);
      wardEnemy(id,7.5-i,42.5+i);
    }
    return;
  }
  const guard=squads.find(g=>inWard(g.members[0]));
  if (!guard) return;
  ward.remaining = Math.max(0,ward.remaining-dt);
  if (ward.remaining > 1e-9) return;
  ward.remaining = 0;
  setShutter(walls,true);
  navTarget = -1;
  flow();
  escortSana(guard.unit);
}
function escortSana(unit=run.active) {
  if (run.groups) run.escortUnit=unit;
  run.escorting = true;
  sound('loot');
  say(run.groups ? 'Shutter open! Escort Sana to the Survivor Bus.' : 'Sana is with you • Return to the start',3);
}
function stepMission(dt = 0) {
  if (run.survival) return;
  if (run.groups && (run.beacon?.hp===0 || !liveUnits().length)) { run.won=false; return; }
  const map = maps[profile.map], h = hero();
  const reached = p => distance(h,p) <= 1.25 && clearLine(h,p);
  if (map.task==='pumps') stepPumps(reached);
  if (map.task === 'training' || map.task==='hold') {
    run.won = run.t + 1e-9 >= map.duration;
    if (run.won) run.t = map.duration;
  }
  if (map.task === 'reach') run.won = reached(run.targets[0]);
  if (map.task === 'collect') {
    const before = run.targets.length;
    run.targets = run.targets.filter(p=>{
      const owner=missionCollector(p,1.25);
      if (!owner) return true;
      if (run.district) {
        if (run.groups) withUnit(owner,()=>healSquad(15));
        else healSquad(15);
      }
      return false;
    });
    if (before !== run.targets.length) {
      sound('loot');
      say((run.district?'Beds drained':'Seed case recovered') + ' · ' + (3-run.targets.length) + ' / 3',2);
    }
    run.won = !run.targets.length;
  }
  if (map.task === 'escort') stepHospital(dt,reached);
  if (map.task === 'boss' && !run.bossPhase && distance(h,run.targets[0]) <= 10 && clearLine(h,run.targets[0])) {
    run.bossPhase = true;
    spawn(map.boss,run.targets[0],false,true);
    sound('warning');
    say(map.title,2);
  }
}
