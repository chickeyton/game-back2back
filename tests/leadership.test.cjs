const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function check(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js', 'depot.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {filename:name});
  }
  vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    for (const id in people) profile.roster[id] = recruit(id);
    function start(...ids) {
      profile.run = null;
      writeFormation(profile.defensePlan[0],ids.map((id,i) => ({id, ...(i ? ringOffset(i) : {x:0,y:0})})));
      deploy();
      walls.fill(0);
      run.wave = 5;
    }
    const member = id => run.members.find(m => m.id === id);
    const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' differs from '+b);
    function reload() {
      profile = restoreProfile(clone(profile));
      run = profile.run;
    }
    ${source}
  `, context);
}

test('Coordinated Fire boosts a pair of followers only while Joe leads', () => {
  check(`
    for (const joeLeads of [true,false]) {
      if (joeLeads) start('joe','sana','lin');
      else start('sana','joe','lin');
      const target = spawn('ox',point(hero(),0,3));
      const w = {...items.pistol,damage:10};
      resolveHits(member('lin'),[{e:target,w}]);
      resolveHits(member('sana'),[{e:target,w}]);
      assert.equal(target.max-target.hp, joeLeads ? 24 : 22);
      assert.equal(member('lin').assists.sana,1);
      resolveHits(member('lin'),[{e:target,w}]);
      assert.equal(target.max-target.hp, joeLeads ? 34 : 32);
    }
  `);
});

test('Aim speeds all personal ranged weapons and stacks with Targeting System without changing melee or damage',()=>{
  check(`
    start('unit6','joe');
    for(const w of Object.values(items)){
      if(!(w.slot<2) || w.shield) continue;
      const c=crew('joe');
      const solo=weaponStats(c,w.id,run.buffs,[]);
      const led=weaponStats(c,w.id,run.buffs,run.members);
      near(led.damage,solo.damage);
      if(w.burstSize) {
        near(led.burstGap,solo.burstGap);
        near(led.burstCooldown,solo.burstCooldown*1.15/1.20);
        near(led.interval*w.burstSize,led.burstGap*(w.burstSize-1)+led.burstCooldown);
      } else near(led.interval,solo.interval*(w.melee ? 1 : 1.15/1.20));
    }
    crew('unit6').lv=10;
    assert.equal(stats(crew('unit6')).aim,60);
    near(weaponStats(crew('unit6'),'sonic').interval,items.sonic.cd/1.3);
  `);
});

test('Rapid Reload scales firearm cadence, including bursts and Tinkerer, without altering other weapons', () => {
  check(`
    start('lin','joe','unit6');
    for (const key of ['rifle','pistol','smg','assault','mg','shotgun','autoShotgun','rpg','grenade','launcher','bat','laser']) {
      const c = crew(key === 'laser' ? 'unit6' : 'joe');
      const base = weaponStats(c,key,run.buffs,[]);
      const boosted = weaponStats(c,key);
      const rate = ['rifle','pistol','smg','assault','mg','shotgun','autoShotgun'].includes(key) ? 1.15 : 1;
      near(boosted.interval, base.interval / rate);
      near(boosted.burstGap, base.burstGap / rate);
      near(boosted.burstCooldown, base.burstCooldown / rate);
      near(boosted.damage,base.damage);
    }
    near(weaponStats(crew('lin'),'pistol').interval,0.6 / (1.1*1.25*1.15*1.1625));
    near(weaponStats(crew('sana'),'shotgun').interval,1.45 / (1.1*1.135));
    start('joe','lin');
    near(weaponStats(crew('lin'),'pistol').interval,0.6 / (1.1*1.25*1.1625));
  `);
});

test('Field Medicine heals once per ten seconds of fight time, with no extra heal on reload', () => {
  check(`
    start('sana','joe','unit6');
    run.hp = 60;
    run.t = 9.98;
    reload();
    stepGame(1/60);
    assert.equal(run.hp,60);
    stepGame(1/60);
    assert.equal(run.hp,62);
    reload();
    stepGame(1/60);
    assert.equal(run.hp,62);
    run.t = 19.99;
    run.hp = run.max-1;
    stepGame(1/60);
    assert.equal(run.hp,run.max);
    start('joe','sana');
    run.hp = 60;
    run.t = 9.99;
    stepGame(1/60);
    assert.equal(run.hp,60);
  `);
});

test('Primal Strength and Defensive Formation replace each other and exclude reserves', () => {
  check(`
    crew('brick').lv = 10;
    start('moss','joe','brick');
    assert.equal(stats(crew('lin')).strength,45);
    assert.equal(member('brick').attrs.strength,176);
    assert.equal(member('moss').attrs.strength,130);
    assert.equal(member('joe').attrs.defense,14);
    near(weaponStats(crew('joe'),'bat').damage,26*1.7);
    near(weaponStats(crew('joe'),'bat').interval,1.5/1.7);
    const saved = clone(profile);
    start('brick','joe','moss');
    assert.equal(member('joe').attrs.defense,18);
    assert.equal(member('joe').attrs.strength,50);
    assert.equal(stats(crew('lin')).defense,9);
    run.buffs[4] = 1;
    assert.equal(memberDefense(member('joe')),22);
    const restored = restoreProfile(saved);
    assert.equal(restored.run.members[1].attrs.defense,14);
    assert.equal(restored.run.members[2].attrs.strength,176);
  `);
});

test('Targeting System widens real firing sectors past base caps and preserves zero mutant Aim', () => {
  check(`
    crew('unit6').lv=10;
    crew('sana').gear.splice(0,2,'shield','bat');
    start('unit6','joe','moss','lin','sana');
    reload();
    assert.equal(member('unit6').attrs.aim,60);
    assert.equal(member('joe').attrs.aim,40);
    assert.equal(member('lin').attrs.aim,42.5);
    assert.equal(member('moss').attrs.aim,0);
    assert.equal(member('sana').attrs.aim,27);
    const f = member('joe'), w = weaponStats(crew('joe'),'rifle');
    near(w.deviation,3);
    const target = spawn('ox',point(f,aimDirection(f)+19*Math.PI/180,4));
    trace(f,w,0,[target]);
    assert.equal(f.shots[0],1);
  `);
});

test('Tactical Mobility increases the turn limit and remains valid during a fast saved turn', () => {
  check(`
    start('relay','joe');
    run.heading = Math.PI;
    for(let i=0;i<16;i++) turnFormation(1/60);
    near(run.formationSpeed,Math.PI*1.3);
    assert.ok(valid(profile));
    reload();
    near(run.formationSpeed,Math.PI*1.3);
    start('relay','joe','lin','moss','sana','unit6','brick');
    near(formationRate(run.members)*180/Math.PI,117);
    start('joe','relay');
    near(formationRate(run.members)*180/Math.PI,180);
  `);
});
