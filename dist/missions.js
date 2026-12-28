'use strict';
// The map IDs and five-tile lanes are shared with the terrain renderer.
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
  [], // Retired map ID.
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
const wardBeds = [{x:11,y:27},{x:11,y:37}];
function terrain(index) {
  const grid = new Uint8Array(4096);
  const material = [1,3,4,2,4,1,4,1,3][index];
  const plan=storyLayouts[index];
  for (let y=0;y<64;y++) for (let x=0;x<64;x++) {
    if (plan[Math.floor(y/5)][Math.floor(x/5)] === '#') grid[y*64+x] = material;
  }
  if (index===4) {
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
const groundPads = storyPoints(2,'G');
const tramTracks = [{y:22.5,sign:1,offset:0},{y:42.5,sign:-1,offset:5}];
const beltDirections = {'>':[1,0],'<':[-1,0],'^':[0,-1],v:[0,1]};
const groundRadius = 2.25, groundRecharge = 8;
const terrainFeatures = storyLayouts.map((plan,index)=>{
  const tiles = [], features = [];
  plan.forEach((row,y)=>[...row].forEach((symbol,x)=>{
    if (symbol!=='W' && !beltDirections[symbol]) return;
    const p={x:x*5+2.5,y:y*5+2.5};
    if (symbol==='W') p.water=true;
    else [p.dx,p.dy]=beltDirections[symbol];
    features.push(p);
    tiles[y*13+x]=p;
  }));
  return {tiles,features};
});
const ferry=storyPoints(6,'F')[0], channels=storyPoints(6,'H');
const grates=storyPoints(7,'V'), bells=storyPoints(8,'C');
function highTide(p,battle) {
  return (battle.t%10<5)===(p.x<32);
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
function featureUnder(p) {
  return terrainFeatures[profile.map].tiles[Math.floor(p.y/5)*13+Math.floor(p.x/5)];
}
function beltPhase(t) {
  return Math.floor(t/8)%2 ? -1 : 1;
}
function terrainRate(p,dx,dy,squad) {
  if (!run.district) return 1;
  if (profile.map===6) {
    const channel=featureUnder(p);
    return channel && highTide(channel,run) ? (squad ? .56 : .32) : 1;
  }
  if (profile.map!==1 && profile.map!==5) return 1;
  const zone=featureUnder(p);
  if (!zone) return 1;
  if (zone.water) return squad ? 0.68 : 0.48;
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
  else if (profile.map===8) stepBells();
  else if (profile.map===0) {
    for (const track of tramTracks) stepCrossing(track);
  }
}
function districtState(i) {
  if (i===4) return;
  if (i===8) return {index:i,bells:bells.map(()=>true)};
  if (i===2) return {index:i,ready:groundPads.map(()=>0)};
  return {index:i};
}
function validDistrict(r,i) {
  const d=r.district;
  if (d===undefined) return i<6;
  if (i===8 && (!Array.isArray(d?.bells) || d.bells.length!==bells.length || d.bells.some(b=>typeof b!=='boolean'))) return false;
  if (!d || d.index!==i || i===4) return false;
  const time=(t,limit)=>Number.isFinite(t) && t>=0 && t<=r.t+limit+1e-6;
  if (i!==2) return true;
  return Array.isArray(d.ready) && d.ready.length===groundPads.length &&
    d.ready.every(t=>time(t,groundRecharge));
}
// Positions are centers of open cells in the five-tile layout. One survivor is
// active at a time. A guard belongs only to that survivor, never to a timed wave.
const rescuePosts = {
  lin:   [7,6,[], 'I’m Lin, a mechanic. Thanks for stopping. I can fix that rattle in your radio.'],
  sana:  [1,6,['quill'], 'I’m Sana, the ward medic. You got me out. Now let me look at that cut.'],
  tess:  [11,3,['skitter'], 'Tess, field medic. Thanks for coming back for me. I saved the last roll of bandages.'],
  moss:  [6,11,['ironback'], 'I’m Moss, the gardener. Mind the seedlings. They’re next spring’s dinner.'],
  brick: [11,1,['quill','skitter'], 'Name’s Brick. I worked demolition. You got me out, so the next wall’s on me.'],
  unit6: [1,7,['ironback'], 'Unit 6, fare inspector. Rescue acknowledged. You may ride without a ticket.'],
  kit:   [9,3,['quill','skitter'], 'Kit, rail guard on the west line. I owe you one. I’ll watch our backs.'],
  relay: [9,3,['scribe'], 'I’m Relay, a surveyor. Thank you for answering. I’ve mapped a safe way down.'],
  flint: [2,2,['ox'], 'I’m Flint, a dock porter. Pass me the heavy pack. It’s the least I can do.'],
  ash:   [3,3,['quill'], 'Ash here. I’m a mechanic. Thanks for the lift. Got a spare wrench?'],
  slag:  [9,9,['ironback','scribe'], 'I’m Slag, a foundry worker. First time I’ve seen daylight in a week. Thank you.'],
  vale:  [6,2,['ox','quill'], 'I’m Vale, the abbey lookout. I saw you coming from the tower. I’ll take first watch.'],
};
function rescuePost(id) {
  const [x,y]=rescuePosts[id];
  return {id,x:x*5+2.5,y:y*5+2.5};
}
function nextRescue() {
  const id=maps[profile.map].rescue.find(id=>!crew(id));
  run.rescue=id ? rescuePost(id) : null;
  if (!id) return;
  const {x,y}=run.rescue;
  rescuePosts[id][2].forEach((type,i)=>{
    makeRoomForThreat();
    const guard=spawn(type,{x:x+(i ? 1.25 : -1.25),y},true);
    guard.guard=id;
    guard.post={x:guard.x,y:guard.y};
  });
}
function guardsRemaining() {
  return run.rescue ? run.enemies.filter(e=>e.guard===run.rescue.id && e.hp>0).length : 0;
}
function setupSurvival() {
  run.district=districtState(profile.map);
  run.drops=storyPoints(profile.map,'+').map(p=>({...p,type:'locker'}));
  run.rescued=[];
  nextRescue();
  say('Survive until the boss arrives',3);
  if (!profile.supplies.ammo && hero().id==='joe' && !crew('joe').gear[1]) dropSupplies();
}
function validMission(r,index) {
  return !!maps[index] && r.survival && !r.beacon && validDistrict(r,index) &&
    Array.isArray(r.enemies) && r.enemies.filter(e=>e.boss).length<=1 &&
    timeLimits.includes(r.limit/60) && (!r.rescue ||
      (maps[index].rescue.includes(r.rescue.id) && pointValid(r.rescue)));
}
function validDrop(d) {
  return d.type==='gear' ? Object.hasOwn(items,d.key) : ['locker','kit','perk','resupply'].includes(d.type);
}
function nextDestination(goals, from = hero()) {
  return goals.reduce((best,p)=>!best || distance(from,p)<distance(from,best) ? p : best, null);
}
function missionClock() {
  const until=run.lootUntil ?? run.limit;
  return timeText(Math.max(0,Math.ceil(until-run.t-1e-8)));
}
function missionProgress() {
  if (run.lootUntil) return 'Collect gear · '+missionClock();
  if (run.bossPhase) return 'Defeat '+bossMaps.get(maps[profile.map].boss).title;
  return 'Survival · Wave '+Math.max(1,run.wave);
}
function stepMission() {
  if (run.lootUntil && run.t+1e-8>=run.lootUntil) {
    run.won=true;
    return;
  }
  if (!run.rescue || guardsRemaining() || !canCollect(controlled(),run.rescue,0.8)) return;
  const {id}=run.rescue;
  enlist([id]);
  run.rescued.push(id);
  run.rescue=null;
  // The recruit is permanent on contact. Only Depot state is journaled.
  save();
  showRescue(id);
}
