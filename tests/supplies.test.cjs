const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function scenario(code) {
  const ctx = vm.createContext({assert});
  for (const file of ['data','missions','combat','depot','defense','autopilot','command','squads'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file+'.js'),'utf8'),ctx,{filename:file+'.js'});
  vm.runInContext(`
    save=resume=()=>{};
    profile.settings.muted=true;
    random=()=>0.5;
    function start(main,side=null,id='joe') {
      profile.roster[id]=recruit(id);
      crew(id).gear.splice(0,2,main,side);
      writeFormation(profile.defensePlan[0],[{id,x:0,y:0}]);
      deploy();
      walls.fill(0);
    }
    const target=(d=1, a=0)=>Object.assign(spawn('ox',point(hero(),a,d)),{state:'walk',hp:1000,max:1000});
    const reload=()=>{profile=restoreProfile(clone(profile));run=profile.run};
    const fire=(dt=0)=>volley(hero(),dt);
    ${code}
  `,ctx);
}

test('pack price rises with personal stock of that type only and packs never become sellable items',()=>{
  scenario(`
    profile.supplies=resourceMap(()=>0);
    const cost=packPrice('ammo');
    assert.equal(cost,10);
    assert.equal(buyPack('ammo'),false);
    profile.scrap=100;
    assert.ok(buyPack('ammo'));
    assert.equal(profile.scrap,90);
    assert.equal(profile.supplies.ammo,100);
    assert.equal(packPrice('ammo'),11);
    assert.equal(packPrice('fuel'),18);
    assert.deepEqual(profile.bag,[]);
    assert.equal(buyPack('rifle'),false);
    reload();
    assert.deepEqual(profile.bag,[]);
    assert.equal(valid({...profile,bag:['ammo']}),false);
    start('rifle');
    assert.equal(buyPack('ammo'),false);
    assert.equal(profile.supplies.ammo,100);
    target();
    fire();
    assert.equal(profile.supplies.ammo,99);
    reload();
    assert.equal(profile.supplies.ammo,99);
    assert.equal(packPrice('ammo'),10);
  `);
});

test('holding fire blocks only weapons using that supply and survives reload',()=>{
  for(const [key,k] of [['rifle','ammo'],['rpg','explosives'],['flamer','fuel'],['laser','cells']]){
    scenario(`
      start('${key}','pistol','unit6');
      profile.settings.holdFire.${k}=true;
      target(2);
      fire();
      assert.deepEqual(hero().shots,[0,1]);
      assert.equal(run.cargo.${k}.spent,0);
      reload();
      fire(hero().timers[1]);
      assert.deepEqual(hero().shots,[0,2]);
      profile.settings.holdFire.${k}=false;
      fire();
      assert.deepEqual(hero().shots,[1,2]);
      assert.equal(run.cargo.${k}.spent,items.${key}.cost);
    `);
  }
  scenario(`
    start('rifle','sabre','unit6');
    profile.settings.holdFire.cells=true;
    target();
    fire();
    assert.deepEqual(hero().shots,[1,0]);
    assert.equal(run.cargo.cells.spent,0);
    profile.settings.holdFire.cells=false;
    fire();
    assert.deepEqual(hero().shots,[1,1]);
    assert.equal(run.cargo.cells.spent,24);
    delete profile.settings.holdFire;
    reload();
    assert.deepEqual(profile.settings.holdFire,resourceMap(()=>false));
  `);
});

test('blocking ammo interrupts the remaining burst and leaves existing rounds in flight',()=>{
  scenario(`
    start('mg');
    const e=target(4);
    fire();
    profile.settings.holdFire.ammo=true;
    fire(0.075);
    advanceShots(1);
    assert.equal(e.hp,989);
    assert.equal(hero().shots[0],1);
    assert.equal(hero().burstLeft[0],0);
    assert.equal(run.cargo.ammo.spent,4);
    profile.settings.holdFire.ammo=false;
    fire(1);
    assert.equal(run.cargo.ammo.spent,8);
  `);
});

test('a base pistol shot kills a Skitter and leaves a fresh Stray with two HP',()=>{
  for (const [id,hp] of [['skitter',0],['stray',2]]) scenario(`
    start(null,'pistol');
    profile.supplies.ammo=0;
    const e=Object.assign(spawn('${id}',point(hero(),0,3)),{state:'walk'});
    fire();
    advanceShots(0.5);
    assert.equal(e.hp,${hp});
    assert.equal(hero().records[1].damage,9);
    assert.equal(run.cargo.ammo.spent,0);
  `);
});

test('the pistol fires for free without contributing to ammo demand',()=>{
  scenario(`
    start(null,'pistol');
    assert.equal(profile.supplies.ammo,150);
    assert.equal(run.cargo.ammo.spent,0);
    assert.equal(supplyRates(run.members).ammo,0);
    target();
    fire();
    reload();
    fire(1);
    assert.deepEqual(hero().shots,[0,2]);
    assert.equal(run.cargo.ammo.spent,0);
    assert.equal(costLabel(items.pistol),'No supply cost');
  `);
});

test('a dry rifle waits while the pistol fires, then a pickup works immediately',()=>{
  scenario(`
    start('rifle','pistol');
    profile.supplies.ammo=0;
    fire();
    assert.equal(profile.supplies.ammo,0);
    target();
    fire();
    assert.deepEqual(hero().shots,[0,1]);
    assert.equal(profile.supplies.ammo,0);
    reload();
    fire(1);
    fire(1);
    assert.deepEqual(hero().shots,[0,3]);
    assert.equal(hero().training[0].pts,0);
    assert.equal(profile.supplies.ammo,0);
    dropSupplies();
    dropSupplies();
    assert.equal(run.drops.filter(d=>d.type==='resupply').length,1);
    reload();
    const box=run.drops.find(d=>d.type==='resupply');
    Object.assign(hero(),{x:box.x,y:box.y});
    target();
    collect();
    const total=profile.supplies.ammo;
    assert.equal(total,50);
    fire(1);
    assert.deepEqual(hero().shots,[1,4]);
    assert.equal(profile.supplies.ammo,total-1);
    assert.ok(!run.drops.some(d=>d.type==='resupply'));
    reload();
    assert.equal(profile.supplies.ammo,49);
  `);
});

test('prepaid machine gun and assault rifle bursts finish after reload at zero ammo',()=>{
  for (const [key,cost] of [['mg',4],['assault',2]]) scenario(`
    start('${key}');
    target();
    profile.supplies.ammo=${cost};
    fire();
    assert.equal(profile.supplies.ammo,0);
    reload();
    for(let i=0;i<140;i++)fire(1/60);
    assert.equal(hero().shots[0],items['${key}'].burstSize);
    assert.equal(profile.supplies.ammo,0);
  `);
});

test('a sabre pays once per sweep, even on a crowd, and competes with the carbine for cells',()=>{
  scenario(`
    start('laser','sabre','unit6');
    profile.supplies.cells=27;
    const group=[target(),target(1.1,1),target(1.2,-1)];
    fire();
    assert.deepEqual(group.map(e=>e.max-e.hp),[206,182,182]);
    assert.equal(profile.supplies.cells,0);
    fire(2);
    assert.deepEqual(hero().shots,[1,1]);
    assert.equal(hero().dealt,570);
  `);
});

test('every paid weapon draws only its own resource and physical melee plus shields work empty',()=>{
  for (const [key,type,cost] of [
    ['rifle','ammo',1],['sniper','ammo',4],['amr','ammo',8],['smg','ammo',1],['assault','ammo',2],['mg','ammo',4],
    ['shotgun','ammo',1],['autoShotgun','ammo',1],
    ['flamer','fuel',1],['molotov','fuel',10],
    ['grenade','explosives',6],['launcher','explosives',8],['rpg','explosives',14],
    ['laser','cells',3],['sonic','cells',6],['sabre','cells',24],
  ]) scenario(`
    const w=items['${key}'];
    start(w.slot===0?w.id:null,w.slot===1?w.id:null,'unit6');
    target();
    fire();
    for(const k of resourceKeys) assert.equal(run.cargo[k].spent,k==='${type}'?${cost}:0,w.name);
    assert.ok(valid(profile));
  `);
  for(const key of ['bat','hammer']) scenario(`
    start('shield','${key}','brick');
    profile.supplies=resourceMap(()=>0);
    const e=target();
    fire();
    assert.deepEqual(hero().shots,[0,1]);
    assert.ok(e.hp<e.max);
    for (const n of Object.values(profile.supplies)) assert.equal(n,0);
  `);
});

test('each low resource scales separately with fire time, density and the stock at collection',()=>{
  scenario(`
    start('flamer','pistol');
    const a=run.cargo.fuel;
    const setLeft=n=>profile.supplies.fuel=n;
    setLeft(128);
    resupply(run);
    assert.equal(a.found,75);
    setLeft(127);
    resupply(run);
    assert.equal(a.found,75+113);
    setLeft(42);
    resupply(run,2);
    assert.equal(a.found,75+113+180);
    assert.equal(run.cargo.ammo.found,7+7+8);
    assert.equal(run.cargo.cells.found,25+25+30);
    assert.equal(run.cargo.explosives.found,13+13+15);
    setLeft(150);
    dropSupplies();
    setLeft(0);
    Object.assign(hero(),run.drops.find(d=>d.type==='resupply'));
    collect();
    assert.equal(profile.supplies.fuel,150);
  `);
});

test('a single ammo switch holds fire across all Defense squads',()=>{
  scenario(`
    enlist(['lin','sana']);
    for (const id of ['joe','lin','sana']) crew(id).gear.splice(0,2,'rifle','pistol');
    profile.defensePlan=positions.map((p,i)=>({...p,ids:[['joe','lin','sana'][i]]}));
    profile.map=4;deploy();
    profile.settings.holdFire.ammo=true;
    for (const g of run.groups) withUnit(g,()=>{ target(1,run.heading); fire(); });
    assert.deepEqual(run.groups.map(g=>g.members[0].shots),[[0,1],[0,1],[0,1]]);
    assert.equal(run.cargo.ammo.spent,0);
    profile.settings.holdFire.ammo=false;
    for (const g of run.groups) withUnit(g,()=>fire());
    assert.equal(run.cargo.ammo.spent,3);
  `);
});

test('Defense shares one balance across shooters while every sidearm fires for free',()=>{
  scenario(`
    enlist(['lin','sana']);
    for (const id of ['joe','lin','sana']) crew(id).gear.splice(0,2,'rifle','pistol');
    profile.supplies.ammo=4;
    profile.clears[4]=1;
    profile.defensePlan=positions.map((p,i)=>({...p,ids:[['joe','lin','sana'][i]]}));
    profile.map=4;deploy();
    assert.equal(profile.supplies.ammo,4);
    const a=run.cargo.ammo;
    profile.supplies.ammo=1;
    for (const g of run.groups) withUnit(g,()=>{
      assert.equal(run.cargo.ammo,a);
      target(1,run.heading);
      fire();
    });
    assert.deepEqual(run.groups.map(g=>g.members[0].shots[0]),[1,0,0]);
    assert.deepEqual(run.groups.map(g=>g.members[0].shots[1]),[1,1,1]);
    assert.equal(profile.supplies.ammo,0);
    run.groups[2].hp=0;
    resupply(run);
    assert.equal(a.found,100);
    assert.equal(run.cargo.cells.found,0);
    assert.ok(run.groups.every(g=>!g.cargo));
    profile=restoreProfile(clone(profile));
    run=profile.run;
    assert.equal(profile.supplies.ammo,100);
    withUnit(run.groups[1],()=>fire());
    assert.equal(profile.supplies.ammo,99);
  `);
});

test('whole units preserve stock and pack sizes and reject fractional inventory',()=>{
  scenario(`
    assert.ok(Object.values(items).every(w=>!w.resource || Number.isInteger(w.cost)));
    for(const r of Object.values(resources)) assert.equal(r.pack,100);
    start('rifle','pistol');
    reload();
    run.cargo.ammo.spent+=0.25;
    assert.ok(!valid(profile));
    run.cargo.ammo.spent-=0.25;
    profile.supplies.ammo=0.25;
    assert.ok(!valid(profile));
  `);
});

test('suspended saves keep their stock, and invalid or overdrawn balances are rejected',()=>{
  scenario(`
    start('rifle');
    reload();
    const first=clone(profile);
    reload();
    assert.deepEqual(profile,first);
    assert.equal(profile.supplies.ammo,starterStock().ammo);
    profile.supplies.cells=0.25;
    assert.equal(valid(profile),false);
    profile.supplies.cells=0;
    profile.supplies.ammo=-1;
    assert.equal(valid(profile),false);
  `);
});

test('base damage per scrap is ordered even at opposite stock extremes, with increasing sustained damage across resource types',()=>{
  scenario(`
    let cheaper;
    for(const k of ['ammo','explosives','fuel','cells']) {
      const r=resources[k], min=packPrice(k,0), max=packPrice(k,100000);
      const paid=Object.values(items).filter(w=>w.resource===k && w.dmg>0);
      const damage=w=>w.dmg*(w.pellets||1)*(w.burnDuration?w.burnDuration/w.burnInterval:1);
      const efficiency=paid.map(w=>damage(w)*(w.perBurst?w.burstSize:1)/w.cost);
      const dps=paid.map(w=>damage(w)/w.cd);
      const current={min,max,low:Math.min(...efficiency)*r.pack/max,high:Math.max(...efficiency)*r.pack/min,
        slow:Math.min(...dps),fast:Math.max(...dps)};
      if(cheaper) {
        assert.ok(cheaper.max<current.min,k);
        assert.ok(cheaper.low>current.high,k);
        assert.ok(cheaper.fast<current.slow,k);
      }
      cheaper=current;
    }
  `);
});

test('higher tiers give less base damage per resource and less sustained DPS per purchase scrap',()=>{
  scenario(`
    for(const line of [['rifle','sniper','amr'],['shotgun','autoShotgun'],
        ['smg','assault','mg'],['grenade','launcher','rpg'],['molotov','flamer'],
        ['laser','sabre'],['bat','hammer','sabre']]) {
      let prev;
      for(const key of line) {
        const w=items[key];
        const damage=w.dmg*(w.pellets||1)*(w.burnDuration?w.burnDuration/w.burnInterval:1);
        const dps=damage/w.cd;
        const efficiency=w.cost ? damage*(w.perBurst?w.burstSize:1)/w.cost : Infinity;
        if(prev) {
          assert.ok(w.price>prev.price && dps>=prev.dps,key);
          assert.ok(dps/w.price<prev.dps/prev.price,key);
          if(w.cost) assert.ok(efficiency<prev.efficiency,key);
        }
        prev={price:w.price,dps,efficiency};
      }
    }
  `);
});

test('every burst costs the same on all three automatics, including after reload',()=>{
  for (const [key,cost] of [['smg',1],['assault',2],['mg',4]]) {
    scenario(`
      start('${key}');
      target();
      const size = items['${key}'].burstSize;
      profile.supplies.ammo=6*${cost};
      for (let i=0;i<6;i++) {
        if (i===3) reload();
        for (let n=0;n<size;n++) {
          fire(hero().timers[0]);
          assert.equal(profile.supplies.ammo,(5-i)*${cost});
          assert.equal(hero().shots[0],i*size+n+1);
        }
      }
      profile.supplies.ammo=${cost}-1;
      fire(hero().timers[0]);
      assert.equal(hero().shots[0],6*size);
      assert.equal(profile.supplies.ammo,${cost}-1);
    `);
  }
});

test('assault rifle sits between the SMG and machine gun for kill time and ammo use',()=>{
  scenario(`
    function measure(key) {
      profile=newProfile();
      profile.settings.muted=true;
      start(key);
      crew('joe').skills.forEach(s=>s.rank=0);
      const e=target(4);
      e.hp=e.max=180;
      let ticks=0;
      while(e.hp>0 && ticks<600) {
        fire(1/60);
        advanceShots(1/60);
        ticks++;
      }
      assert.ok(e.hp<=0);
      return {time:ticks/60,spent:run.cargo.ammo.spent,rate:supplyRates(run.members).ammo};
    }
    const rifle=measure('rifle'), smg=measure('smg'), ar=measure('assault'), mg=measure('mg');
    assert.ok(mg.time<ar.time && ar.time<smg.time && smg.time<rifle.time);
    assert.deepEqual([rifle.spent,smg.spent,ar.spent,mg.spent],[5,6,12,16]);
    assert.deepEqual([rifle.rate,Math.round(smg.rate),Math.round(ar.rate),Math.round(mg.rate)],[57.5,82,204,277]);
  `);
});

test('each step up in sustained single-target power costs more to buy and fire, even across families',()=>{
  scenario(`
    const ladder=Object.values(items).filter(w=>w.resource && w.dmg>0).map(w=>{
      const hits=(w.pellets || 1) * (w.burstSize || 1) * (w.burnDuration ? w.burnDuration/w.burnInterval : 1);
      const damage=w.dmg*hits, duration=w.cd*(w.burstSize||1);
      return {key:w.id, resource:w.resource, price:w.price, dps:damage/duration,
        rate:w.cost/duration, efficiency:damage/w.cost};
    }).sort((a,b)=>a.dps-b.dps);
    assert.equal(ladder.length,15);
    for (let i=1;i<ladder.length;i++) {
      const a=ladder[i-1], b=ladder[i], label=a.key+' -> '+b.key;
      assert.ok(a.dps<b.dps && a.price<b.price && a.rate<b.rate,label);
      assert.ok(a.efficiency>b.efficiency && a.dps/a.price>b.dps/b.price,label);
      const priceA=packPrice(a.resource,300)/resources[a.resource].pack;
      const priceB=packPrice(b.resource,a.resource===b.resource?300:0)/resources[b.resource].pack;
      assert.ok(a.efficiency/priceA>b.efficiency/priceB,label);
    }
    assert.equal(items.sonic.dmg,0);
    assert.equal(items.sonic.cost,6);
    assert.ok(Object.values(items).filter(w=>w.slot<2 && !w.resource)
      .every(w=>w.shield || w.slot===1 && w.id!=='sabre'));
  `);
});

test('live stock drain follows the catalog across all paid weapons, including overlapping flames',()=>{
  scenario(`
    for (const w of Object.values(items).filter(w=>w.resource)) {
      profile=newProfile();
      profile.settings.muted=true;
      const id=w.exclusive==='Robot'?'unit6':'joe';
      start(w.slot===0?w.id:null,w.slot===1?w.id:null,id);
      crew(id).skills.forEach(s=>s.rank=0);
      profile.supplies=resourceMap(()=>99999);
      const e=target(1);
      e.max=e.hp=1e9;
      e.elite=true;
      for(let frame=0;frame<3600;frame++) {
        run.t=frame/60;
        fire(1/60);
        advanceShots(1/60);
      }
      const estimate=supplyRates(run.members)[w.resource];
      assert.ok(Math.abs(estimate-run.cargo[w.resource].spent)<=w.cost+1e-8,w.id);
      assert.equal(profile.supplies[w.resource],99999-run.cargo[w.resource].spent);
    }
  `);
});

test('the shared supply preview shows simple status instead of calculation details',()=>{
  scenario(`
    start('rifle');
    function icon() {return ''}
    for(const [ammo,level] of [[0,'Critical'],[10,'Low'],[150,'Ready']]){
      profile.supplies.ammo=ammo;
      const html=supplyPreview(team());
      assert.ok(html.includes(level));
      assert.doesNotMatch(html,/\\/min|DPS|efficiency/);
    }
  `);
});

test('Rush doubles current movement and weapon clocks and lets every paid weapon fire with no supplies',()=>{
  scenario(`
    for(const w of Object.values(items).filter(w=>w.resource)) {
      profile=newProfile();
      profile.settings.muted=true;
      const id=w.exclusive==='Robot'?'unit6':'joe';
      start(w.slot===0?w.id:null,w.slot===1?w.id:null,id);
      const e=target(1);
      e.elite=true;
      profile.supplies=resourceMap(()=>0);
      profile.settings.holdFire=resourceMap(()=>true);
      const f=hero(),startX=f.x;
      fire();
      assert.equal(f.shots[w.slot],0);
      run.rushUntil=spells.rush.duration;
      moveSquad(0.1,{x:1,y:0});
      assert.ok(Math.abs(f.x-startX-run.speed*0.2)<1e-8);
      Object.assign(e,point(f,0,1));
      fire();
      assert.equal(f.shots[w.slot],1,w.name);
      assert.equal(profile.supplies[w.resource],0);
      assert.equal(run.cargo[w.resource].spent,0);
      f.timers[w.slot]=0.8;
      fire(0.25);
      assert.ok(Math.abs(f.timers[w.slot]-0.3)<1e-8);
      run.t=spells.rush.duration;
      fire(1);
      assert.equal(f.shots[w.slot],1);
      assert.equal(profile.settings.holdFire[w.resource],true);
    }
  `);
});

test('Rush doubles sustained attack rates for melee, handguns, automatic bursts and main weapons',()=>{
  scenario(`
    for(const key of ['bat','pistol','mg','rifle','flamer','sabre']) {
      function attacks(fast) {
        profile=newProfile();profile.settings.muted=true;
        const w=items[key];
        start(w.slot===0?key:null,w.slot===1?key:null,w.exclusive==='Robot'?'unit6':'joe');
        profile.supplies=resourceMap(()=>5000);
        const e=target(1);e.hp=e.max=1e9;e.elite=true;
        run.rushUntil=fast?spells.rush.duration:0;
        for(let n=0;n<300;n++){
          run.t=n/60;fire(1/60);
        }
        if(fast)assert.ok(resourceKeys.every(k=>profile.supplies[k]===5000));
        return hero().shots[w.slot];
      }
      const base=attacks(false), boosted=attacks(true);
      assert.ok(base>0 && Math.abs(boosted-base*2)<=(items[key].burstSize || 1),[key,base,boosted]);
    }
  `);
});
