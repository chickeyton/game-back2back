const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function check(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js', 'depot.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    profile.map = 0;
    for (const id of Object.keys(people)) profile.roster[id] = recruit(id);
    ${source}
  `, context);
}

test('the Sonic emitter is a robot-only main weapon and accepts only useful techniques', () => {
  check(`
    assert.equal(items.sonic.slot,0);
    assert.equal(stock().includes('sonic'),false);
    profile.clears[1]=1;
    assert.ok(stock().includes('sonic'));
    for (const c of Object.values(profile.roster))
      assert.equal(canEquip(c,'sonic'),people[c.id].race==='Robot');
    const c=crew('unit6');
    for (const skill of c.skills) skill.rank=2;
    assert.deepEqual(families.map((_,i)=>canUse(c,i,'sonic')), [true,true,false,false,false,false,false,false]);
    assert.match(itemDescription('sonic',c),/No damage/);
    const icon=()=>'';
    assert.ok(costLabel(items.sonic).includes('6 cells / shot'));
  `);
});

test('the wave passes through multiple foes, cancels attacks and remembers the firing point across saves', () => {
  check(`
    writeFormation(profile.defensePlan[0],[{id:'relay',x:0,y:0}]);
    crew('relay').gear[0]='sonic';
    profile.supplies.cells=5;
    random=()=>0.5;
    deploy();
    Object.assign(hero(),center);
    walls.fill(0);
    run.buffs[1]=3;
    const a=spawn('ox',{x:34,y:32}), b=spawn('quill',{x:37,y:32},true);
    const c=spawn('conductor',{x:40,y:32},false,true);
    setState(a,'dash',0.5);
    setState(b,'aim',0.1);
    setState(c,'wind',0.5);
    volley(hero(),0);
    assert.equal(hero().shots[0],0);
    assert.equal(profile.supplies.cells,5);
    profile.supplies.cells++;
    volley(hero(),0);
    assert.equal(hero().shots[0],1);
    assert.equal(profile.supplies.cells,0);
    assert.equal(run.cargo.cells.spent,6);
    advanceShots(0.2);
    assert.equal(a.state,'walk');
    assert.equal(b.state,'aim');
    assert.equal(run.salvos[0].rounds[0].struck.length,1);
    assert.ok(valid(profile));
    profile=restoreProfile(clone(profile));
    run=profile.run;
    hero().x=43;
    run.t=0.2;
    advanceShots(0.6);
    assert.equal(run.salvos.length,0);
    assert.equal(run.enemies[0].panic.until,1.4);
    const initial=run.enemies.map(e=>e.x);
    enemiesStep(0.1);
    for (const [i,e] of run.enemies.entries()) {
      assert.ok(e.x>initial[i]);
      assert.equal(e.panic.x,32);
      assert.equal(e.hp,e.max);
      assert.equal(e.lastAttacker,undefined);
    }
    assert.equal(run.bullets.length,0);
    assert.equal(hero().records[0].damage,0);
    assert.equal(hero().training[4].pts,320);
    assert.ok(valid(profile));
    run.t=2;
    enemiesStep(1/60);
    assert.ok(run.enemies.every(e=>!e.panic));
    assert.equal(run.enemies[1].state,'aim');
  `);
});

test('only enemies crossed by the wave in clear sight panic, and they cannot flee through a wall', () => {
  check(`
    writeFormation(profile.defensePlan[0],[{id:'unit6',x:0,y:0}]);
    crew('unit6').gear[0]='sonic';
    random=()=>0.5;
    deploy();
    walls.fill(0);
    Object.assign(hero(),{x:32.5,y:32.5});
    walls[32*64+36]=1;
    const add=(x,y)=>Object.assign(spawn('stray',{x,y}),{state:'walk'});
    const near=add(35.5,32.5), hidden=add(39,32.5), outside=add(35,36), behind=add(31,32.5);
    const side=add(38,34.5), distant=add(44,36);
    volley(hero(),0);
    advanceShots(1);
    assert.ok(near.panic && side.panic);
    assert.ok(!hidden.panic && !outside.panic && !behind.panic && !distant.panic);
    for(let i=0;i<30;i++) enemiesStep(1/60);
    assert.ok(near.x>35.5 && near.x<36);
    assert.ok(!blocked(near.x,near.y));
  `);
});

test('only robots can equip and fire both laser weapons', () => {
  check(`
    for (const c of Object.values(profile.roster)) {
      const robot = c.id === 'relay' || c.id === 'unit6';
      profile.run = null;
      writeFormation(profile.defensePlan[0],[{id: c.id, x: 0, y: 0}]);
      profile.bag = ['laser', 'sabre'];
      for (const key of ['laser', 'sabre']) {
        equip(c, profile.bag.indexOf(key));
        assert.equal(c.gear.includes(key), robot);
        assert.equal(profile.bag.includes(key), !robot);
      }
      assert.ok(valid(profile));
      deploy();
      walls.fill(0);
      const f = hero();
      // Bypass the equipment UI to check the independent combat guard.
      c.gear[0] = 'laser';
      c.gear[1] = 'sabre';
      assert.equal(valid(profile), robot);
      const enemy = Object.assign(spawn('stray', point(f, run.heading, 1)), {hp: 500, state: 'walk'});
      volley(f, 1 / 60);
      assert.equal(f.shots.join(','), robot ? '1,1' : '0,0');
      assert.equal(enemy.hp < 500, robot);
      c.gear = recruit(c.id).gear;
    }
  `);
});

test('a trade cannot send either laser weapon to a non-robot in either direction', () => {
  check(`
    let selected;
    crew('relay').gear.splice(0, 2, 'laser', 'sabre');
    crew('joe').gear[1] = 'bat';
    const before = JSON.stringify(profile);
    for (const id of ['joe', 'moss']) {
      for (const slot of ['0', '1']) {
        selected = id;
        depotAction('swap', ['relay', slot]);
        selected = 'relay';
        depotAction('swap', [id, slot]);
      }
    }
    assert.equal(JSON.stringify(profile), before);
  `);
});
