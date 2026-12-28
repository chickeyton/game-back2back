const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function range(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js', 'depot.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    crew('joe').gear.splice(0, 2, 'smg', 'pistol');
    deploy();
    walls.fill(0);
    const target = spawn('ox', point(hero(), run.heading, 2));
    target.state = 'walk';
    const fire = dt => volley(hero(), dt);
    const ticks = n => { for(let i = 0; i < n; i++) fire(1/60); };
    ${source}
  `, context);
}

test('SMG deals seven damage per round and 35 for one ammo when all five hit', () => {
  range(`
    random=()=>0.5;
    Object.assign(target,point(hero(),run.heading,6));
    fire(0);
    advanceShots(1);
    assert.equal(hero().records[0].damage,7);
    ticks(18);
    advanceShots(1);
    assert.equal(hero().records[0].damage,35);
    assert.equal(run.cargo.ammo.spent,1);
  `);
});

test('SMG fires five separate rounds, cools down and leaves the sidearm running', () => {
  range(`
    fire(0);
    assert.equal(hero().shots[0], 1);
    ticks(17);
    assert.equal(hero().shots[0], 4);
    ticks(1);
    assert.equal(hero().shots[0], 5);
    assert.equal(run.salvos.filter(s => s.key === 'smg').length, 5);
    assert.equal(hero().training[2].pts, 5 * 32);
    ticks(26);
    assert.deepEqual(hero().shots, [5,2]);
    ticks(1);
    assert.deepEqual(hero().shots, [6,2]);
  `);
});

test('one unmodified assault rifle bullet kills a fresh Stray or Skitter on every map', () => {
  for (const id of ['stray','skitter']) range(`
    random=()=>0.5;
    crew('joe').gear.splice(0,2,'assault',null);
    for (let map=0;map<maps.length;map++) {
      profile.map=map;
      run.enemies.length=0;
      const e=spawn('${id}',point(hero(),run.heading,5));
      e.state='walk';
      const before=hero().shots[0];
      fire(hero().timers[0]);
      advanceShots(1);
      assert.equal(hero().shots[0],before+1);
      assert.ok(e.hp<=0,'map '+map);
    }
  `);
});

test('assault rifle fires a three-round burst at 10 tiles for two ammo, including across reload', () => {
  range(`
    random=()=>0.5;
    assert.equal(items.rifle.name,'Hunting rifle');
    assert.equal(stock().includes('assault'),false);
    profile.clears[0]=1;
    assert.ok(stock().includes('assault'));
    assert.ok(canEquip(recruit('unit6'),'assault'));
    assert.ok(!canEquip(recruit('moss'),'assault'));
    assert.equal(items.assault.family,items.smg.family);
    assert.equal(items.assault.spread,5);
    crew('joe').gear[0]='assault';
    Object.assign(target,point(hero(),run.heading,10.1));
    fire(0);
    assert.equal(hero().shots[0],0);
    Object.assign(target,point(hero(),run.heading,10));
    fire(0);
    assert.equal(profile.supplies.ammo,148);
    profile=restoreProfile(clone(profile));
    run=profile.run;
    ticks(2);
    assert.equal(hero().shots[0],1);
    ticks(1);
    assert.equal(hero().shots[0],2);
    ticks(2);
    assert.equal(hero().shots[0],2);
    ticks(1);
    assert.equal(hero().shots[0],3);
    assert.ok(Math.abs(hero().timers[0]-0.56/1.15)<1e-9);
    advanceShots(1);
    assert.equal(hero().records[0].damage,33);
    assert.equal(profile.supplies.ammo,148);
    ticks(29);
    assert.equal(hero().shots[0],3);
    ticks(1);
    assert.equal(hero().shots[0],4);
    assert.equal(profile.supplies.ammo,146);
  `);
});

test('assault rifle groups all three rounds within its reduced spread at ten tiles', () => {
  range(`
    crew('joe').gear[0]='assault';
    Object.assign(target,point(hero(),run.heading,10));
    const limit = 5 * (1 - hero().attrs.aim/100) * Math.PI/180;
    for (const side of [-1,0,1]) {
      random=()=>(side+1)/2;
      fire(hero().timers[0]);
      assert.ok(Math.abs(deltaAngle(hero().aim-run.heading)-side*limit)<1e-9);
    }
    assert.equal(hero().shots[0],3);
  `);
});

test('machine gun reaches 12 tiles, deals 55 per full burst and shows Joe’s Aim-adjusted recovery', () => {
  range(`
    random=()=>0.5;
    Object.assign(target,point(hero(),run.heading,12));
    fire(0);
    assert.equal(hero().shots[0],0);
    crew('joe').gear[0]='mg';
    assert.equal(canEquip(recruit('unit6'),'mg'),true);
    assert.equal(canEquip(recruit('moss'),'mg'),false);
    assert.equal(stock().includes('mg'),false);
    profile.clears[1]=1;
    assert.ok(stock().includes('mg'));
    assert.match(itemDescription('mg',crew('joe')), /11 DMG.*12 tiles.*5-round burst.*0[.]57s/);
    fire(0);
    ticks(9);
    assert.equal(hero().shots[0],3);
    profile=restoreProfile(clone(profile));
    run=profile.run;
    assert.ok(valid(profile));
    ticks(9);
    assert.equal(hero().shots[0],5);
    advanceShots(1);
    assert.equal(hero().records[0].damage,55);
    assert.equal(hero().training[2].pts,190);
    assert.ok(Math.abs(hero().timers[0]-0.65/1.15)<1e-9);
    ticks(33);
    assert.equal(hero().shots[0],5);
    ticks(1);
    assert.equal(hero().shots[0],6);
  `);
});

test('auto shotgun fires steadily, pushes Strays and earns practice once per shell', () => {
  range(`
    random=()=>0.5;
    crew('joe').gear.splice(0,2,'autoShotgun',null);
    Object.assign(target,point(hero(),0,5.1));
    fire(0);
    assert.equal(hero().shots[0],0);
    Object.assign(target,point(hero(),0,1),{id:'stray',radius:0.41});
    fire(0);
    assert.equal(run.salvos[0].rounds.length,5);
    advanceShots(0.1);
    assert.equal(target.max-target.hp,40);
    assert.ok(target.x>hero().x+1);
    ticks(28);
    assert.equal(hero().shots[0],1);
    ticks(1);
    assert.equal(hero().shots[0],2);
    assert.equal(hero().training[3].pts,220);
    assert.equal(hero().training[2].pts,0);
  `);
});

test('the auto shotgun unlocks in Glass Gardens and uses Shotguns mastery', () => {
  range(`
    const key='autoShotgun';
    assert.ok(!stock().includes(key));
    profile.clears[0]=1;
    assert.ok(stock().includes(key) && maps[1].loot.includes(key));
    assert.equal(items[key].slot,0);
    assert.ok(canEquip(recruit('relay'),key) && !canEquip(recruit('moss'),key));
    assert.equal(weaponStats(recruit('sana'),key).interval,items[key].cd/(1.1*1.135));
    assert.equal(items.burstShotgun,undefined);
    assert.ok(!maps.some(m=>m?.loot.includes('burstShotgun')));
  `);
});

test('retired shotgun converts once in storage, gear and suspended loot, leaving other guns alone',()=>{
  range(`
    const retired='burstShotgun';
    const before=profile.scrap;
    profile.bag=[retired,'shotgun'];
    run.loot=[retired];
    crew('joe').gear[0]=retired;
    crew('joe').tech={key:retired,index:0};
    hero().activeWeapon=retired;
    hero().burstLeft=[2,0];
    run.salvos=[{key:retired}];
    const converted=restoreProfile(clone(profile));
    assert.equal(converted.scrap,before+345);
    assert.deepEqual(converted.bag,['autoShotgun','shotgun']);
    assert.deepEqual(converted.run.loot,['autoShotgun']);
    assert.deepEqual(converted.roster.joe.gear.slice(0,2),['autoShotgun','pistol']);
    assert.equal(converted.roster.joe.tech.key,'autoShotgun');
    assert.equal(converted.run.members[0].burstLeft[0],0);
    assert.equal(converted.run.salvos.length,0);
    assert.deepEqual(restoreProfile(clone(converted)),converted);
  `);
});

test('losing the attack sector ends a burst without firing or banking the remaining shots', () => {
  range(`
    fire(0);
    run.heading += Math.PI;
    ticks(6);
    run.heading -= Math.PI;
    ticks(20);
    assert.equal(hero().shots[0], 1);
    ticks(1);
    assert.equal(hero().shots[0], 2);
    ticks(18);
    assert.equal(hero().shots[0], 6);
  `);
});

test('a saved burst resumes at the same round, then keeps its cooldown across reload', () => {
  range(`
    function reload() {
      profile = restoreProfile(clone(profile));
      run = profile.run;
    }
    fire(0);
    ticks(9);
    assert.equal(hero().shots[0], 3);
    reload();
    ticks(9);
    assert.equal(hero().shots[0], 5);
    reload();
    ticks(26);
    assert.equal(hero().shots[0], 5);
    ticks(1);
    assert.equal(hero().shots[0], 6);
  `);
});

test('mastery and Oil shorten both parts of the burst cycle', () => {
  range(`
    crew('joe').skills[2].rank = 2;
    run.buffs[0] = 2;
    const rate = 1.1 * 1.3;
    fire(0);
    assert.ok(Math.abs(hero().timers[0] - 0.075 / rate) < 1e-8);
    for(let i=0;i<4;i++) fire(0.075 / rate);
    assert.equal(hero().shots[0], 5);
    assert.ok(Math.abs(hero().timers[0] - 0.5 / (rate*1.15)) < 1e-8);
    assert.match(itemDescription('smg', crew('joe')), /5.round burst.*0[.]40s/);
  `);
});
