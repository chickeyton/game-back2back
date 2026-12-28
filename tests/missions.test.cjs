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

test('all eight mazes connect the start, gear and twelve rescue posts',()=>{
  game(`
    assert.deepEqual(chapters,[0,4,1,5,2,6,7,8]);
    assert.equal(mapOpen(3),false);
    assert.deepEqual(chapters.flatMap(i=>maps[i].rescue).sort(),Object.keys(people).filter(id=>id!=='joe').sort());
    for(const index of chapters){
      start(index);
      assert.equal(run.beacon,undefined);
      assert.ok(run.survival && valid(profile));
      for(let i=0;i<4096;i++) if(!walls[i]) assert.ok(nav[i]>=0,maps[index].name+' unreachable '+i);
      for(const id of maps[index].rescue) {
        const p=rescuePost(id);
        assert.ok(!blocked(p.x,p.y,1.75),id);
        assert.ok(nav[Math.floor(p.y)*64+Math.floor(p.x)]>0,id);
      }
      assert.ok(maps[index].loot.length && maps[index].loot.every(k=>items[k]));
    }
  `);
});

test('a full single squad starts on the map spawn with room for every follower',()=>{
  game(`
    profile=newProfile(true);
    profile.settings.muted=true;
    const [alpha,bravo,charlie]=profile.defensePlan;
    alpha.ids=Object.keys(people).slice(0,7);
    bravo.ids=[];charlie.ids=[];
    for(const i of chapters) for(let turn=0;turn<6;turn++){
      alpha.angles=alpha.ids.slice(1).map((_,slot)=>slot*Math.PI/3+turn*Math.PI/18);
      start(i);
      assert.equal(distance(hero(),storyPoints(i,'S')[0]),0);
      assert.equal(run.members.length,7);
      for(const f of run.members) assert.ok(!blocked(f.x,f.y,0.3),maps[i].name+' '+f.id);
    }
  `);
});

test('only a controlled member rescues, one at a time, after every assigned guard falls',()=>{
  game(`
    let announced=[];
    assert.ok(!crew("lin"));
    start(0);
    assert.equal(guardsRemaining(),0);
    Object.assign(hero(),{x:run.rescue.x,y:run.rescue.y});
    announced.push(stepMission());assert.ok(!stepMission());
    assert.deepEqual(announced,['lin']);
    assert.ok(crew('lin') && mapOpen(4));
    profile.defensePlan[0].ids=['joe','lin'];
    for(const i of chapters.slice(1)){
      start(i);
      for(const id of maps[i].rescue){
        const p=run.rescue;
        assert.equal(p.id,id);
        const guards=run.enemies.filter(e=>e.guard===id);
        assert.ok(guards.length && guards.every(e=>e.elite && distance(e,p)<2));
        const f=controlled().members[1];
        Object.assign(f,{x:p.x,y:p.y});
        for(const e of guards){
          stepMission();assert.ok(!crew(id));
          e.hp=0;dropsAndKills();
        }
        announced.push(stepMission());
        assert.ok(crew(id));
        assert.equal(announced.at(-1),id);
        nextRescue();
      }
      assert.equal(run.rescue,null);
      start(i);assert.equal(run.rescue,null);
    }
    assert.equal(new Set(announced).size,12);
    assert.equal(announced.length,12);
  `);
});

test('support squads can pick up gear but cannot rescue until selected',()=>{
  game(`

    profile.roster.moss=recruit('moss');
    profile.defensePlan[1].ids=['moss'];
    start(0);
    const f=run.groups[1].members[0];
    Object.assign(f,{x:run.rescue.x,y:run.rescue.y});
    run.drops.push({x:f.x,y:f.y,type:'gear',key:'bat'});
    collect();stepMission();
    assert.deepEqual(run.loot,['bat']);assert.ok(!crew('lin'));
    switchTeam(1);stepMission();assert.ok(crew('lin'));
  `);
});

test('guards pursue beyond the post, then return to their own side after squads withdraw',()=>{
  game(`
    for(const i of chapters.slice(1)) {
      for(const id of maps[i].rescue) {
        start(i);
        const p=run.rescue;
        const guards=run.enemies.filter(e=>e.guard);
        run.barrierUntil=90;
        Object.assign(hero(),{x:p.x+1,y:p.y});flow();
        for(let n=0;n<360;n++){run.t+=1/60;enemiesStep(1/60)}
        assert.ok(guards.every(e=>e.engaged),id);
        Object.assign(hero(),center);flow();
        for(let n=0;n<1800;n++){run.t+=1/60;enemiesStep(1/60)}
        for(const g of guards)assert.ok(distance(g,g.post)<0.1,id+' '+g.id);
        enlist([id]);
      }
    }
  `);
});

test('an Ironback pursues through a lane, disengages beyond the survivor and navigates home around walls',()=>{
  game(`
    start(1);
    const g=run.enemies.find(e=>e.guard);
    const p=run.rescue;
    const tick=seconds=>{flow();for(let n=0;n<seconds*60;n++){run.t+=1/60;enemiesStep(1/60)}};
    Object.assign(hero(),{x:p.x,y:p.y-11});
    tick(7);
    assert.ok(g.engaged && distance(g,p)>4);
    Object.assign(hero(),{x:p.x,y:p.y-16});tick(0.2);
    assert.ok(g.engaged);
    Object.assign(hero(),center);tick(0.2);
    assert.ok(!g.engaged);
    Object.assign(g,{x:7.5,y:47.5});
    assert.ok(!clearLine(g,g.post));
    tick(35);
    assert.ok(distance(g,g.post)<0.01);
    assert.equal(nav[Math.floor(hero().x)+64*Math.floor(hero().y)],0);
  `);
});

test('only non-guard elites and bosses drop gear, while every elite still drops a med kit',()=>{
  game(`
    start(4);
    const guard=run.enemies.find(e=>e.guard);
    guard.hp=0;dropsAndKills();
    assert.equal(run.kills,1);
    assert.equal(run.scrap,15);
    assert.deepEqual(run.drops.filter(d=>d.type!=='locker').map(d=>d.type),['kit']);
    const wave=spawn(guard.id,center,true);
    wave.hp=0;dropsAndKills();
    assert.equal(run.drops.filter(d=>d.type==='gear').length,1);
    spawn(maps[4].boss,center,false,true).hp=0;dropsAndKills();
    assert.equal(run.drops.filter(d=>d.type==='gear').length,2);
    assert.equal(run.drops.filter(d=>d.type==='kit').length,3);
    run.hp-=20;collect();
    assert.equal(run.hp,run.max);
  `);
});

test('solo and multi-squad movement can reach gear on the final pickup tick',()=>{
  game(`
    let outcome;
    function showPickups(rescued,gear,result){ assert.deepEqual(gear,['bat']);finish(result); }
    finish=result=>{outcome=result};
    for(const multi of [false,true]) {
      if(multi) {
        profile.roster.moss=recruit('moss');
        profile.defensePlan[1].ids=['moss'];
      }
      start(0);
      run.bossPhase=true;
      run.lootUntil=run.t+1/60;
      const gear={x:hero().x+0.81,y:hero().y,type:'gear',key:'bat'};
      run.drops=[gear];
      assert.ok(!canCollect(controlled(),gear,0.8));
      keys.add('KeyD');
      stepGame(1/60);
      keys.clear();
      assert.ok(canCollect(controlled(),gear,0.8));
      assert.deepEqual(run.loot,['bat']);
      assert.equal(outcome,'win');
      outcome=null;
    }
  `);
});

test('a lethal hit on the last pickup tick takes priority over rescue and victory',()=>{
  game(`
    let outcome;
    finish=result=>{outcome=result};
    for(const multi of [false,true]) {
      if(multi) {
        profile.roster.moss=recruit('moss');
        profile.defensePlan[1].ids=['moss'];
      }
      start(0);
      run.bossPhase=true;
      run.lootUntil=run.t+1/60;
      Object.assign(hero(),{x:run.rescue.x,y:run.rescue.y});
      for(const g of run.groups ? liveUnits() : [run]){
        g.hp=1;
        const {x,y}=g.members[0];
        run.bullets.push({x,y,life:1,angle:0,source:'moth'});
      }
      stepGame(1/60);
      assert.equal(outcome,'defeat');
      assert.ok(!crew('lin') && !run.won);
      assert.equal(run.bullets.length,0);
      outcome=null;
    }
  `);
});

test('each timer spawns one final boss, gear requires pickup, and victory waits ten seconds',()=>{
  game(`
    for (const i of chapters) for(const minutes of timeLimits){
      profile.minutes=minutes;start(i);
      run.t=minutes*60-0.01;run.wave=minutes*6;waves();
      assert.ok(!run.bossPhase);
      run.t+=0.01;waves();waves();
      const bosses=run.enemies.filter(e=>e.boss);
      assert.equal(bosses.length,1);assert.equal(bosses[0].id,maps[i].boss);
      run.t+=130;waves();stepMission();assert.ok(!run.won);
      bosses[0].hp=0; dropsAndKills();dropsAndKills();
      const gear=run.drops.filter(d=>d.type==='gear');
      assert.equal(gear.length,1);
      assert.equal(run.loot.length,0);
      assert.ok(maps[i].loot.includes(gear[0].key));
      assert.equal(missionClock(),'00:10');
      Object.assign(hero(),{x:gear[0].x,y:gear[0].y});collect();collect();
      assert.deepEqual(run.loot,[gear[0].key]);
      run.t+=9.99;stepMission();waves();assert.ok(!run.won && !run.enemies.some(e=>e.boss));
      run.t+=0.01;stepMission();assert.ok(run.won);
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

test('Cinder Mill vents interrupt once per pulse and ignore elites',()=>{
  game(`
    start(7);
    run.enemies=[];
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
    run.t=60;stepMission();assert.ok(!run.won);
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
      run.t=run.limit; waves();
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
    assert.equal(run.loot.length,0);
    Object.assign(hero(),center); collect();
    assert.equal(run.loot.length,1);
    assert.equal(run.drops.filter(d=>d.type==='gear').length,0);
    assert.deepEqual(restoreProfile(clone(profile)).run.loot,run.loot);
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
