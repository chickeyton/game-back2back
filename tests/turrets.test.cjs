const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function game(source) {
  const context = vm.createContext({assert});
  for (const name of ['data','missions','combat']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8'),context,{filename:name+'.js'});
  }
  vm.runInContext(`
    let page='combat', modal={open:false};
    save=resume=()=>{};
    function updateMagicHUD() {}
    profile.settings.muted=true;
    profile.map=0;
    for (const id of ['unit6','relay']) profile.roster[id]=recruit(id,10);
    writeFormation(profile.defensePlan[0],[{id:'unit6',x:0,y:0},{id:'relay',...ringOffset(0)}]);
    deploy();
    walls.fill(0);
    activeMagic=squadMagic(run.members);
    function castAt(x) {
      hero().x=x;
      run.t=run.magicReady.turret || 0;
      castMagic(0);
    }
    ${source}
  `,context);
}

test('only unlocked and equipped robots provide slots and cooldown reduction',()=>{
  game(`
    crew('relay').lv=9;
    castAt(28);
    assert.equal(run.magicReady.turret,10);
    const old=clone(profile);
    old.run.magicReady.turret=old.run.t+44;
    assert.equal(restoreProfile(old).run.magicReady.turret,old.run.t+10);
    castAt(29);
    assert.deepEqual(run.turrets.map(t=>t.x),[28,29]);
    crew('relay').lv=10;
    crew('relay').magic='frost';
    castAt(30);
    assert.deepEqual(run.turrets.map(t=>t.x),[29,30]);
    crew('relay').magic='turret';
    castAt(31);
    assert.equal(magicRemaining('turret'),5);
    assert.deepEqual(run.turrets.map(t=>t.x),[29,30,31]);
    castMagic(0);
    assert.deepEqual(run.turrets.map(t=>t.x),[29,30,31]);
    const bad=clone(profile);
    bad.roster.unit6.lv=9;
    assert.ok(!valid(bad));
  `);
});

test('two turrets fire independently with empty or blocked ammo and keep flying rounds on replacement',()=>{
  game(`
    castAt(28);
    castAt(36);
    profile.supplies.ammo=0;
    profile.settings.holdFire.ammo=true;
    crew('relay').lv=9;
    const enemies=[25,39].map(x=>Object.assign(spawn('ox',{x,y:32}),{state:'walk'}));
    stepTurrets(1/60);
    assert.equal(run.turretRounds.length,2);
    assert.ok(run.turrets.every(t=>t.left===4));
    assert.deepEqual(restoreProfile(clone(profile)).run.turretRounds,run.turretRounds);
    castAt(33);
    assert.deepEqual(run.turrets.map(t=>t.x),[36,33]);
    assert.equal(run.turretRounds.length,2);
    for(let n=0;n<20;n++) {run.t+=1/60;stepTurrets(1/60)}
    assert.ok(enemies.every(e=>e.hp<e.max));
    assert.equal(run.cargo.ammo.spent,0);
    assert.equal(profile.supplies.ammo,0);
    profile.settings.holdFire.ammo=false;
    profile.supplies.ammo=100;
    for(let n=0;n<70;n++) {run.t+=1/60;stepTurrets(1/60)}
    assert.equal(profile.supplies.ammo,100);
  `);
});

test('one charge hits both guns independently and destroying the newer gun frees its slot',()=>{
  game(`
    castAt(27);
    castAt(30);
    hero().x=39;
    const ox=Object.assign(spawn('ox',{x:25,y:32}),{state:'dash',aim:0,timer:1,duration:1,length:8});
    enemiesStep(0.9);
    assert.deepEqual(run.turrets.map(t=>t.hp),[96,96]);
    assert.deepEqual(ox.dashHits,run.turrets.map(t=>t.id));
    assert.ok(valid(profile));
    run.t+=1;
    attackMember(run.turrets[1],120,ox,'ox');
    enemiesStep(1/60);
    assert.equal(run.turrets.length,1);
    castAt(35);
    assert.deepEqual(run.turrets.map(t=>t.x),[27,35]);
    assert.ok(valid(profile));
  `);
});

test('an existing single-gun story checkpoint retains its turret, rounds and cast order',()=>{
  game(`
    castAt(28);
    const old=clone(profile), g=old.run;
    g.turret={...g.turrets[0],id:'turret-0',hp:70,rounds:[{x:29,y:32,a:0,range:11}]};
    delete g.turrets;
    delete g.turretRounds;
    delete g.turretSerial;
    profile=restoreProfile(old);
    run=profile.run;
    assert.equal(run.turrets[0].hp,70);
    assert.equal(run.turretRounds[0].range,11);
    castAt(35);
    castAt(29);
    assert.deepEqual(run.turrets.map(t=>t.x),[28,35,29]);
    assert.ok(valid(profile));
  `);
});
