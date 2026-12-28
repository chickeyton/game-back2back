const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function game(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js', 'depot.js', 'defense.js', 'autopilot.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  vm.runInContext(
    `
    save = resume = () => {};
    profile.settings.muted = true;
    let selected='joe';
    function start(index) {
      profile.run=null;
      profile.map=index;
      deploy();
      navTarget=-1;
      flow();
    }
    ${source}
  `, context);
}

test('every floor tile, objective and locker connects to the starting Survivor Bus in every maze',()=>{
  game(`
    assert.deepEqual(chapters,[3,0,4,1,5,2,6,7,8]);
    assert.equal(maps.length,9);
    assert.equal(new Set(maps.map(m=>m.task)).size,7);
    for (const index of chapters) {
      start(index);
      const map=maps[index];
      assert.equal(run.targets.length, ({training:0,hold:0,pumps:2,collect:3})[map.task]??1);
      assert.equal(walls[32*64+32],0);
      for(let i=0;i<4096;i++) if(!walls[i]) assert.ok(nav[i]>=0,map.name+' unreachable '+i);
      for(const p of [...run.targets,...run.drops]) assert.ok(nav[Math.floor(p.y)*64+Math.floor(p.x)]>0);
      assert.equal(typeof objectiveTrail, "undefined");
      assert.deepEqual(terrain(index),walls);
      assert.ok(valid(profile));
    }
  `);
});

test('a six-map save keeps its in-progress fight, records and unlocks the coast in sequence',()=>{
  game(`
    start(2);
    profile.clears=Array(6).fill(1);
    profile.best=Array(6).fill(39);
    profile.survivalBest={5:[51,52,53,54,55,56]};
    run.t=13;
    profile=restoreProfile(clone(profile));
    assert.equal(profile.run.t,13);
    assert.deepEqual(profile.survivalBest[5],[51,52,53,54,55,56,0,0,0]);
    assert.deepEqual(profile.best,[39,39,39,39,39,39,0,0,0]);
    assert.ok(mapOpen(6) && !mapOpen(7) && !mapOpen(8));
    profile.clears[6]++;
    assert.ok(mapOpen(7) && !mapOpen(8));
    profile.clears[7]++;
    assert.ok(mapOpen(8));
  `);
});

test('Tideworks takes either pump first and keeps the ferry locked until both banks drain',()=>{
  game(`
    for (const first of [0,1]) {
      start(6);
      const [west,east]=channels;
      assert.ok(terrainRate(west,0,1,true)<1 && terrainRate(east,0,1,true)===1);
      run.t=5;
      assert.ok(terrainRate(west,0,1,false)===1 && terrainRate(east,0,1,false)<1);
      Object.assign(hero(),ferry);stepMission();
      assert.ok(!run.won && run.targets.length===2);
      Object.assign(hero(),run.targets[first]);stepMission();stepMission();
      assert.equal(run.enemies.filter(e=>e.elite).length,1);
      assert.equal(run.targets.length,1);
      profile=restoreProfile(clone(profile));run=profile.run;
      run.t=first*5;
      assert.equal(terrainRate(channels[first],0,1,true),1);
      Object.assign(hero(),run.targets[0]);stepMission();
      assert.ok(!run.won && nextDestination()===ferry);
      assert.equal(restoreProfile(clone(profile)).run.targets.length,0);
      Object.assign(hero(),ferry);stepMission();
      assert.ok(run.won);
    }
  `);
});

test('Cinder Mill vents interrupt once per pulse, and losing the bus overrides repair completion',()=>{
  game(`
    start(7);
    assert.ok(run.beacon && run.groups && !run.targets.length);
    const regular=spawn('ox',grates[0]),elite=spawn('ironback',grates[0],true);
    for(const e of [regular,elite])setState(e,'walk',0);
    run.t=6;stepDistrict();
    assert.equal(regular.stunnedUntil,8);
    assert.equal(elite.stunnedUntil,undefined);
    profile=restoreProfile(clone(profile));run=profile.run;
    run.t=7;stepDistrict();
    assert.equal(run.enemies[0].stunnedUntil,8);
    run.t=14;stepDistrict();
    assert.equal(run.enemies[0].stunnedUntil,16);
    run.t=59.9;stepMission();assert.ok(!run.won);
    run.t=60;stepMission();assert.ok(run.won);
    run.beacon.hp=0;stepMission();assert.ok(!run.won);
  `);
});

test('Briar Abbey bells persist and each silenced bell removes two summons per volley',()=>{
  game(`
    for (let silent=0;silent<=2;silent++) {
      start(8);
      for(const p of bells.slice(0,silent)) {
        Object.assign(hero(),p);stepDistrict();
      }
      profile=restoreProfile(clone(profile));run=profile.run;
      Object.assign(hero(),{x:32.5,y:18});stepMission();
      const saint=run.enemies.find(e=>e.boss);
      assert.ok(saint && run.bossPhase);
      cast(saint);assert.equal(saint.circles.length,3);
      saint.hp=saint.max/3;
      detonate(saint);
      assert.ok(saint.second && !run.enemies.some(e=>e.summon));
      detonate(saint);
      assert.equal(run.enemies.filter(e=>e.summon).length,4-silent*2);
      assert.equal(saint.cracked>run.t,silent===2);
      assert.ok(valid(profile));
      run.district.bells=[false];assert.ok(!valid(profile));
    }
  `);
});

test('only the current story format can be resumed, including during a partial collection',()=>{
  game(`
    assert.throws(()=>restoreProfile({...profile,version:13}));
    assert.ok(!mapOpen(6));
    start(1);
    stepMission();
    assert.equal(run.targets.length,3);
    for(let i=2;i>=0;i--){
      Object.assign(hero(),run.targets[0]);
      stepMission();
      assert.equal(run.targets.length,i);
      assert.equal(run.won,i===0);
      profile=restoreProfile(clone(profile));
      run=profile.run;
    }
    run.targets.push(center);
    assert.equal(valid(profile),false);
  `);
});

test('survival, rescue and reach objectives each require their own completion condition',()=>{
  game(`
    start(3);
    run.t=44.99;
    run.kills=99;
    stepMission();
    assert.ok(!run.won);
    run.t=45;
    stepMission();
    assert.ok(run.won);
    start(4);
    stepMission();
    assert.ok(!run.won && !run.escorting);
    Object.assign(hero(),run.targets[0]);
    stepMission();
    assert.ok(!run.won && !run.escorting && run.ward.remaining === wardDuration);
    stepMission(wardDuration);
    assert.ok(!run.won && run.escorting);
    assert.ok(restoreProfile(clone(profile)).run.escorting);
    assert.deepEqual(storyGoals(),[center]);
    Object.assign(hero(),center);
    stepMission();
    assert.ok(run.won);
    start(5);
    run.t=500;
    stepMission();
    assert.ok(!run.won);
    Object.assign(hero(),run.targets[0]);
    stepMission();
    assert.ok(run.won);
  `);
});

test('all story bosses appear once when approached and award equipment only on defeat',()=>{
  game(`
    for (const index of [0,2,8]) {
      start(index);
      run.t=480;
      stepMission();
      assert.ok(!run.bossPhase && !run.won);
      Object.assign(hero(),run.targets[0]);
      stepMission();
      stepMission();
      assert.ok(!run.won && run.bossPhase);
      assert.equal(run.enemies.length,1);
      assert.equal(run.enemies[0].id,maps[index].boss);
      assert.ok(valid(profile));
      run.enemies[0].hp=0;
      dropsAndKills();
      assert.ok(run.won);
      assert.equal(run.loot.length,1);
      assert.ok(maps[index].loot.includes(run.loot[0]));
    }
  `);
});

test('ordinary kills and lockers yield scrap while elite equipment persists once',()=>{
  game(`
    start(0);
    for(let i=0;i<15;i++) spawn('stray',center).hp=0;
    spawn('stray',center,false,false,true).hp=0;
    dropsAndKills();
    assert.equal(run.loot.length,0);
    assert.equal(run.scrap,3);
    assert.equal(run.kills,15);
    assert.ok(run.drops.some(d=>d.type==='perk'));
    Object.assign(hero(),run.drops.find(d=>d.type==='locker'));
    collect();
    assert.equal(run.scrap,3+lockerScrap);
    spawn('quill',center,true).hp=0;
    dropsAndKills();
    dropsAndKills();
    assert.equal(run.loot.length,1);
    assert.equal(run.drops.filter(d=>d.type==='kit').length,1);
    assert.deepEqual(restoreProfile(clone(profile)).run.loot,run.loot);
  `);
});

test('training stages forward targets, ramps with density and gives a dry starter rifle a recovery route',()=>{
  game(`
    for (const density of [1,5,10]) {
      profile.density=density;
      start(3);
      for (const [wave,count] of [1,2,2,3,3].entries()) {
        run.t=wave*10;waves();run.t+=7;waves();
        assert.equal(run.enemies.length,count*density);
        assert.ok(run.enemies.every(e=>e.id==='stray'));
        if (!wave) for (const e of run.enemies.slice(0,2)) {
          assert.ok(e.x>hero().x && e.y===hero().y && clearLine(hero(),e));
        }
        run.enemies=[];
      }
    }
    profile.supplies.ammo=0;
    profile.settings.holdFire.ammo=true;
    start(3);
    const pack=run.drops.find(d=>d.type==='resupply');
    assert.ok(clearLine(hero(),pack));
    Object.assign(hero(),pack);
    collect();
    assert.ok(profile.supplies.ammo>0 && profile.settings.holdFire.ammo && valid(profile));
  `);
});

test('the factory allows bypassing the elite or earning one item, including after a reload',()=>{
  game(`
    start(5);
    const tile=p=>Math.floor(p.y)*64+Math.floor(p.x);
    assert.ok(nav[tile(run.targets[0])]>=80);
    assert.equal(run.enemies.filter(e=>e.elite).length,1);
    const previous=clone(profile);
    previous.run.targets=[{x:57.5,y:57.5}];
    assert.deepEqual(restoreProfile(previous).run.targets,previous.run.targets);
    Object.assign(hero(),run.targets[0]);stepMission();
    assert.ok(run.won && !run.loot.length);
    start(5);
    profile=restoreProfile(clone(profile));run=profile.run;
    run.enemies.find(e=>e.elite).hp=0;
    dropsAndKills();dropsAndKills();
    assert.equal(run.loot.length,1);
    assert.ok(maps[5].loot.includes(run.loot[0])&&!run.won);
  `);
});

test('missed charges and clean beam dodges expose bosses for a limited counterattack',()=>{
  game(`
    start(0);walls.fill(0);
    const boss=spawn('conductor',{x:24,y:28},false,true);
    warnCharge(boss,{x:40,y:28});boss.timer=0;
    do {run.t+=1/60;advanceEnemies(1/60)} while(boss.state==='dash');
    assert.equal(boss.state,'aim');
    assert.equal(boss.timer,2.5);
    assert.equal(enemyMultiplier(boss,items.rifle,0),1.25);
    run.t+=2.51;
    assert.equal(enemyMultiplier(boss,items.rifle,0),1);
    start(2);
    const surveyor=spawn('surveyor',{x:35,y:31},false,true);
    cast(surveyor);
    assert.ok(surveyor.lines.some(a=>inBeam(surveyor,hero(),a)));
    detonate(surveyor);
    assert.ok(hero().pending && !surveyor.cracked);
    hero().pending=null;
    cast(surveyor);
    hero().x+=3;hero().y+=3;
    assert.ok(surveyor.lines.every(a=>!inBeam(surveyor,hero(),a)));
    detonate(surveyor);
    assert.ok(!hero().pending && surveyor.cracked===run.t+2);
    const gun = {turret:true,x:hero().x,y:hero().y,hp:120};
    run.members.push(gun);
    run.t=5;
    cast(surveyor);
    hero().x+=3;hero().y+=3;
    detonate(surveyor);
    assert.ok(gun.hp<120 && surveyor.cracked===run.t+2);
  `);
});

test('legacy XP carries into levels exactly once without altering gear or losing a checkpoint',()=>{
  game(`
    start(3);
    const old=clone(profile);
    delete old.xpCurve;
    old.roster.joe.xp=31*xpUnits;
    const upgraded=restoreProfile(clone(old));
    assert.equal(upgraded.roster.joe.lv,3);
    assert.equal(upgraded.roster.joe.xp,4*xpUnits);
    assert.deepEqual(upgraded.roster.joe.gear,old.roster.joe.gear);
    assert.ok(valid(upgraded) && upgraded.run);
    assert.deepEqual(restoreProfile(clone(upgraded)),upgraded);
    old.roster.joe.xp=100*xpUnits;
    assert.throws(()=>restoreProfile(old));
  `);
});

test('the hospital has two entrances, an interruptible rescue and a gated return lane',()=>{
  game(`
    start(4);
    const goal=run.targets[0];
    const idx=p=>Math.floor(p.y)*64+Math.floor(p.x);
    const gate=32*64+shutter.x;
    for (const bed of wardBeds) {
      assert.ok(!clearLine({x:bed.x+1,y:bed.y-1},{x:bed.x+1,y:bed.y+2}));
    }
    assert.ok(walls[gate] && !clearLine(hero(),goal));
    assert.ok(nav[idx(goal)]>distance(hero(),goal));
    const doors=[{x:32,y:26},{x:32,y:38}];
    for (const p of doors) {
      const backup=walls.slice();
      for(let x=30;x<35;x++)walls[p.y*64+x]=4;
      navTarget=-1;flow();
      assert.ok(nav[idx(goal)]>0);
      walls=backup;
    }
    Object.assign(hero(),{x:32,y:22});stepMission();
    assert.ok(run.ward.patrol && run.enemies.some(e=>e.id==='quill'));
    const count=run.enemies.length;
    stepMission();assert.equal(run.enemies.length,count);
    Object.assign(hero(),goal);stepMission();stepMission(2);
    assert.ok(run.enemies.length>count);
    const ambush=run.enemies.length;
    Object.assign(hero(),center);stepMission(10);
    assert.ok(!run.escorting && !run.won && run.ward.remaining===3);
    profile=restoreProfile(clone(profile));run=profile.run;
    walls=terrain(4,run);assert.ok(walls[gate]);
    Object.assign(hero(),goal);stepMission(2.99);
    assert.ok(!run.escorting);
    stepMission(.01);
    assert.equal(run.enemies.length,ambush);
    assert.ok(run.escorting && !walls[gate] && clearLine(hero(),center));
    assert.equal(nav[idx(center)],25);
    assert.deepEqual(terrain(4,restoreProfile(clone(profile)).run),walls);
    const invalid=clone(profile);invalid.run.ward.remaining=3;
    assert.throws(()=>restoreProfile(invalid));
    Object.assign(hero(),center);stepMission();assert.ok(run.won);
  `);
});

test('an older hospital checkpoint keeps its original terrain and rescue objective',()=>{
  game(`
    start(4);
    // Before combined objectives, story saves stored a single squad directly.
    Object.assign(run,activeUnit());
    delete run.ward;delete run.beacon;delete run.groups;delete run.unit;
    run.targets=[{x:7.5,y:7.5}];
    profile=restoreProfile(clone(profile));run=profile.run;
    walls=terrain(4,run);
    assert.ok(!solid(7.5,7.5) && !solid(17.5,32.5));
    Object.assign(hero(),run.targets[0]);stepMission();
    assert.ok(run.escorting);
    Object.assign(hero(),center);stepMission();assert.ok(run.won);
  `);
});

test('sprint pads need a fresh step after recharging and keep their timers on resume',()=>{
  game(`
    start(3);
    const p=sprintPads[0];
    Object.assign(hero(),p);
    stepDistrict();
    assert.equal(terrainRate(hero(),1,0,true),1.45);
    assert.equal(terrainRate(hero(),1,0,false),1);
    profile=restoreProfile(clone(profile));run=profile.run;
    assert.equal(run.district.ready[0],10);
    run.t=2.5;
    assert.equal(terrainRate(hero(),0,-1,true),1);
    run.t=10;stepDistrict();
    assert.equal(run.district.sprintUntil,2.5);
    Object.assign(hero(),center);stepDistrict();
    Object.assign(hero(),p);stepDistrict();
    assert.equal(run.district.sprintUntil,12.5);
  `);
});

test('each tram warns, strikes once per pass, and credits kills for enemies caught on the rails',()=>{
  game(`
    start(0);
    const track=tramTracks[0];
    run.t=4;
    const tram=tramAt(track,run.t);
    Object.assign(hero(),{x:tram.x,y:tram.y});
    const victim=spawn('stray',hero());
    victim.state='walk';
    const before=run.hp;
    run.t=1;
    assert.ok(tramAt(track,run.t).warning);
    stepDistrict();resolveIncoming();
    assert.equal(run.hp,before);
    run.t=4;stepDistrict();resolveIncoming();dropsAndKills();
    assert.ok(run.hp<before && run.cause==='tram');
    assert.equal(run.kills,1);
    const after=run.hp;
    profile=restoreProfile(clone(profile));run=profile.run;
    hero().hitUntil=0;stepDistrict();resolveIncoming();
    assert.equal(run.hp,after);
    run.t+=10;stepDistrict();resolveIncoming();
    assert.ok(run.hp<after);
    assert.ok(tramAt(tramTracks[1],9).x>tramAt(tramTracks[1],9.1).x);
  `);
});

test('seed pickups drain only their beds, heal the squad and preserve the other ponds on resume',()=>{
  game(`
    start(1);
    const beds=terrainFeatures[1].features;
    const first=beds[0],other=beds.find(b=>b.case!==first.case);
    assert.equal(terrainRate(first,0,1,true),0.68);
    assert.equal(terrainRate(first,0,1,false),0.48);
    run.hp-=20;
    Object.assign(hero(),first.case);stepMission();
    assert.equal(run.hp,run.max-5);
    profile=restoreProfile(clone(profile));run=profile.run;
    assert.equal(terrainRate(first,0,1,true),1);
    assert.equal(terrainRate(other,0,1,true),0.68);
    assert.equal(run.targets.length,2);
  `);
});

test('factory belts reverse, respect transverse movement and leave idle formations still',()=>{
  game(`
    start(5);
    for(const b of terrainFeatures[5].features) {
      run.t=0;
      assert.equal(terrainRate(b,b.dx,b.dy,true),1.65);
      assert.equal(terrainRate(b,-b.dy,b.dx,true),1);
      assert.equal(terrainRate(b,0,0,true),1);
      run.t=8;
      assert.equal(terrainRate(b,b.dx,b.dy,false),0.55);
    }
  `);
});

test('one plate absorbs a full cross for everyone on it, then has to recharge',()=>{
  game(`
    start(2);run.t=4;
    const p=groundPads[0];
    Object.assign(hero(),p);
    const other={...hero(),x:p.x+1},outside={...hero(),x:p.x+3};
    run.members.push(other,outside);
    const boss=spawn('surveyor',{x:47.5,y:17.5},false,true);
    Object.assign(boss,{origin:p,lines:[0,Math.PI/2],circles:[]});
    detonate(boss);
    assert.ok(!hero().pending && !other.pending && outside.pending);
    assert.equal(run.district.ready[0],12);
    assert.equal(chargedPad(p),-1);
    detonate(boss);
    assert.ok(hero().pending);
    run.t=12;
    assert.equal(chargedPad(p),0);
  `);
});

test('older suspended battles keep their original walls, without new hazards',()=>{
  game(`
    for(const i of [0,1,2,3,5]) {
      start(i);
      delete run.district;
      assert.ok(validStory(run,i));
      assert.equal(terrainRate(hero(),1,0,true),1);
      const old=terrain(i,run),fresh=terrain(i);
      assert.ok(old.some((v,k)=>v!==fresh[k]));
      for(let y=0;y<64;y++)for(let x=0;x<64;x++)
        assert.equal(!!old[y*64+x],previousLayouts[i][Math.floor(y/5)][Math.floor(x/5)]==='#');
    }
  `);
});

test('Survival uses every maze with the selected squad leading all squads and no story triggers',()=>{
  game(`
    profile.mode='survival';
    profile.roster.lin=recruit('lin');
    profile.defensePlan[1].ids=['lin'];
    profile.activeSquad=1;
    for (const index of chapters) {
      start(index);
      assert.deepEqual(activeUnit().members.map(m=>m.id),['lin']);
      assert.deepEqual(liveUnits().map(g=>g.members[0].id),['joe','lin']);
      assert.ok(run.survival && !run.beacon && !run.ward);
      assert.equal(run.enemies.length,0);
      assert.equal(nextDestination(),null);
      if (index===4) assert.equal(walls[shutter.y*64+shutter.x],0);
      for(const p of [...storyPoints(index,'X'),center]) {
        Object.assign(hero(),p);
        run.t=600;
        stepMission(10);
        assert.ok(!run.won && !run.bossPhase && !run.escorting && !run.enemies.length);
        assert.deepEqual(storyGoals(),[]);
      }
      assert.ok(valid(profile));
      assert.deepEqual(terrain(index,restoreProfile(JSON.parse(JSON.stringify(profile))).run),walls);
      assert.ok(!valid({...profile,mode:'story'}));
      run.targets.push(center);
      assert.ok(!valid(profile));
    }
  `);
});

test('Survival adds larger, tougher waves, elite loot and bounded crowds at all densities',()=>{
  game(`
    profile.mode='survival';
    for(const [density,cap] of enemyLimits) {
      profile.density=density;
      start(3);
      const mix=new Set();
      let hp=0,speed=0;
      for(let i=1;i<=12;i++) {
        run.t=(i-1)*10;
        waves();
        assert.equal(run.wave,i);
        run.t+=7;
        waves();
        assert.equal(run.queue.length,0);
        assert.equal(run.enemies.length,(i+1)*density + Number(i%5===0));
        run.enemies.filter(e=>!e.boss).forEach(e=>mix.add(e.id));
        const stray=run.enemies.find(e=>e.id==='stray');
        assert.ok(stray.max>hp && stray.speed>speed);
        hp=stray.max;
        speed=stray.speed;
        const threat=run.enemies.find(e=>e.elite || e.boss);
        if(i%5===0) {
          assert.ok(threat);
          assert.equal(threat.boss,i%10===0);
          threat.hp=0;
          dropsAndKills();
          assert.equal(run.loot.length,i/5);
          assert.ok(maps[3].loot.includes(run.loot.at(-1)));
          assert.ok(!run.won);
        } else assert.ok(!threat);
        run.enemies=[];
      }
      assert.equal(mix.size,Object.keys(enemyTypes).length);
      for(let i=13;i<=35;i++) {
        run.t=i*10-1;
        waves();
        run.t+=0.5;
        waves();
        assert.ok(run.enemies.length<=cap && run.queue.length<=cap);
      }
      assert.equal(run.enemies.length,cap);
      assert.ok(run.enemies.some(e=>e.elite));
      const restored=restoreProfile(JSON.parse(JSON.stringify(profile))).run;
      assert.deepEqual(restored.enemies,run.enemies);
      assert.deepEqual(restored.queue,run.queue);
      assert.equal(restored.wave,35);
      run.enemies=[];
      run.queue=[];
      run.wave=1000;
      run.t=10000;
      waves();
      assert.equal(run.wave,1001);
      assert.ok(run.enemies[0].max>hp && run.queue.length<cap);
    }
  `);
});

test('a follower collects a seed case while the leader is outside pickup range',()=>{
  game(`
    profile.roster.lin=recruit('lin');
    profile.defensePlan[0].ids=['joe','lin'];
    start(1);
    const target=run.targets[0];
    Object.assign(run.members[1],target);
    assert.ok(distance(hero(),target)>1.25);
    stepMission();
    assert.equal(run.targets.length,2);
    assert.ok(!run.targets.includes(target));
    assert.ok(valid(profile));
  `);
});
