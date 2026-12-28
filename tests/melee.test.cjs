const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function arena(source) {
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
    for (const id in people) profile.roster[id] = recruit(id);
    function start(ids = ['joe']) {
      profile.run = null;
      writeFormation(profile.defensePlan[0],ids.map((id, i) => ({id, ...(i ? ringOffset(i) : {x:0, y:0})})));
      deploy();
      walls.fill(0);
    }
    function ox(a = 0) {
      return Object.assign(spawn('ox', point(hero(), a, 1)), {state: 'walk', timer: 0});
    }
    function strike(e, key) {
      resolveHits(hero(), [{e, w: weaponStats(crew(hero().id),key)}]);
    }
    start();
    ${source}
  `, context);
}

test('categories set slots and eligibility independently from skill families', () => {
  arena(`
    for (const w of Object.values(items).filter(item => item.slot < 2)) {
      const category = weaponCategories[w.category];
      assert.ok(category, w.id);
      assert.equal(w.slot, category.slot);
      if (!w.shield) assert.ok(families[w.family]);
      if (!w.shield && !w.melee && !w.beam) assert.ok(w.projectileSpeed > 0 || w.cone > 0);
    }
    assert.equal(items.pistol.category, 'handgun');
    assert.equal(items.assault.family, items.smg.family);
    assert.notEqual(items.bat.category, items.hammer.category);
    assert.equal(items.bat.family, items.hammer.family);
    assert.equal(items.axe.slot, 1);
    assert.equal(items.axe.melee, true);
    assert.equal(canEquip(crew('joe'), 'axe'), false);
    assert.equal(canEquip(crew('relay'), 'axe'), false);
    assert.equal(canEquip(crew('moss'), 'axe'), true);
    assert.equal(families[items.axe.family], 'Blades');
  `);
});

test('only mutants can equip and attack with a heavy melee weapon, while bats stay universal', () => {
  arena(`
    for (const c of Object.values(profile.roster)) {
      const mutant = people[c.id].race === 'Mutant';
      assert.equal(canEquip(c, 'bat'), true);
      assert.equal(canEquip(c, 'hammer'), mutant);
      assert.equal(canEquip(c, 'sabre'), people[c.id].race === 'Robot');
      c.gear.splice(0, 2, 'shield', 'bat');
      profile.bag = ['hammer'];
      equip(c, 0);
      assert.equal(c.gear[1], mutant ? 'hammer' : 'bat');
      assert.equal(profile.bag[0], mutant ? 'bat' : 'hammer');
      if (!mutant) assert.equal(itemDescription('hammer', c), 'Mutants only');
      start([c.id]);
      c.gear[1] = 'hammer';
      assert.equal(valid(profile), mutant);
      const target = ox();
      volley(hero(), 1 / 60);
      assert.equal(target.hp < target.max, mutant);
      assert.equal(hero().shots[1], Number(mutant));
      c.gear[1] = 'bat';
    }
  `);
});

test('a trade cannot put a mutant hammer on a human or robot in either direction', () => {
  arena(`
    let selected;
    crew('brick').gear[0] = 'shield';
    for (const id of ['joe', 'relay']) {
      crew(id).gear[1] = 'bat';
      const before = JSON.stringify(profile);
      selected = id;
      depotAction('swap', ['brick', '1']);
      selected = 'brick';
      depotAction('swap', [id, '1']);
      assert.equal(JSON.stringify(profile), before);
    }
  `);
});


test('mutants keep their Strength advantage through level 10, including after a reload', () => {
  arena(`
    for (let lv = 1; lv <= 10; lv++) {
      const growth = lv - 1;
      const strongestHuman = Math.max(...['joe','lin','sana'].map(id => stats(recruit(id, lv)).strength));
      assert.equal(strongestHuman, 58 + 3 * growth);
      for (const [id, startStrength] of [['moss', 110], ['brick', 120]]) {
        const c = recruit(id, lv);
        const s = stats(c);
        assert.equal(s.strength, startStrength + 4 * growth);
        assert.ok(s.strength >= strongestHuman + 50);
        assert.equal(s.aim, 0);
        assert.equal(s.defense, s.armor + Math.floor(s.strength / 5));
        assert.equal(canEquip(c, 'rifle'), false);
        const bat = weaponStats(c,'bat');
        assert.ok(bat.damage > weaponStats(recruit('sana', lv),'bat').damage);
        assert.ok(bat.interval < weaponStats(recruit('sana', lv),'bat').interval);
      }
    }
    start(['moss','brick']);
    hero().attrs.strength = 85;
    run.members[1].attrs.strength = 90;
    const restored = restoreProfile(clone(profile));
    assert.deepEqual(restored.run.members.map(m => m.attrs.strength), [130, 140]);
  `);
});

test('mutants gain innate armor and 20% more melee damage without a second speed bonus', () => {
  arena(`
    for (const [id, key, defense, damage] of [['moss','bat',34,72], ['brick','hammer',46,143]]) {
      start([id]);
      const c = crew(id), w = weaponStats(c, key);
      assert.equal(people[id].armor, 8);
      assert.equal(memberDefense(hero()), defense);
      assert.equal(Math.round(w.damage), damage);
      const expected = items[key].cd / (1 + c.skills[w.family].rank * 0.05) / (1 + stats(c).strength / 100);
      assert.ok(Math.abs(w.interval - expected) < 1e-9);
      assert.ok(itemDescription(key, c).includes(damage + ' DMG'));
      const target = ox();
      volley(hero(), 1 / 60);
      assert.equal(target.max - target.hp, damage);
      assert.equal(restoreProfile(clone(profile)).run.members[0].attrs.defense, defense);
    }
  `);
});

test('Strength shortens melee cooldowns alongside mastery and Oil without changing ranged timing', () => {
  arena(`
    const c = crew('unit6');
    const oil = [2,0,0,0,0,0];
    const rifle = weaponStats(c, 'rifle', oil).interval;
    for (const strength of [0, 50, 100]) {
      people.unit6.strength = strength;
      assert.equal(weaponStats(c, 'rifle', oil).interval, rifle);
      for (const key of ['bat', 'sabre']) {
        const w = items[key];
        c.skills[w.family].rank = 2;
        const expected = w.cd / (1.1 * 1.3 * (1 + strength / 100));
        assert.ok(Math.abs(weaponStats(c, key, oil).interval - expected) < 1e-9);
      }
    }
  `);
});

test('the depot and automatic attacks use the same one-second cooldown for Joe’s bat', () => {
  arena(`
    crew('joe').gear = [null, 'bat'];
    assert.match(itemDescription('bat', crew('joe')), /1[.]00s/);
    const target = ox();
    target.elite = true;
    volley(hero(), 0);
    assert.equal(hero().timers[1], 1);
    for (let i = 0; i < 59; i++) volley(hero(), 1/60);
    assert.equal(hero().shots[1], 1);
    volley(hero(), 1/60);
    assert.equal(hero().shots[1], 2);
  `);
});

test('a single bat swing pushes every target in the arc away from its wielder', () => {
  arena(`
    const front = ox(), side = ox(Math.PI / 4), rear = ox(Math.PI);
    crew('joe').gear = [null, 'bat'];
    volley(hero(), 1/60);
    for(const e of [front, side]) {
      assert.ok(Math.abs(distance(hero(), e) - 2) < 1e-8);
      assert.equal(e.hp, 141);
      assert.equal(e.state, 'walk');
    }
    assert.equal(rear.hp, 180);
    assert.equal(distance(hero(), rear), 1);
    assert.equal(hero().shots[1], 1);
  `);
});

test('hammer rolls per target, cancels a charge on stun and preserves shell cracks', () => {
  arena(`
    start(['moss']);
    crew('moss').gear[1] = 'hammer';
    const a = ox(), b = ox(Math.PI / 4);
    for(const e of [a,b]) warnCharge(e, hero());
    const rolls = [0.3499, 0.35];
    random = () => rolls.shift();
    const w = weaponStats(crew('moss'),'hammer');
    resolveHits(hero(), [a,b].map(e=>({e,w})));
    assert.equal(rolls.length, 0);
    assert.equal(a.stunnedUntil, 1.5);
    assert.equal(a.state, 'rest');
    assert.equal(b.state, 'wind');
    for(const e of [a,b]) {
      assert.equal(e.cracked, 3);
      assert.ok(Math.abs(distance(hero(),e)-3)<1e-8);
    }
    run.enemies = [a];
    const saved = restoreProfile(clone(profile));
    assert.ok(valid(saved));
    assert.equal(saved.run.enemies[0].stunnedUntil, 1.5);
    run.t = 1.49;
    enemiesStep(1.49);
    assert.equal(a.state, 'rest');
    run.t = 1.51;
    enemiesStep(0.02);
    assert.equal(a.state, 'wind');
  `);
});

test('a heavy blunt swing reaches 2.2 tiles, pushes 2 and respects the flash preference', () => {
  arena(`
    for (const flash of [true, false]) {
      start(['moss']);
      crew('moss').gear[1] = 'hammer';
      profile.settings.flash = flash;
      fx = [];
      const edge = Object.assign(ox(), point(hero(), 0, 2.2));
      const outside = Object.assign(ox(), point(hero(), 0.2, 2.21));
      volley(hero(), 1 / 60);
      assert.equal(edge.max - edge.hp, 149);
      assert.equal(outside.hp, outside.max);
      assert.ok(Math.abs(distance(hero(), edge) - 4.2) < 1e-8);
      assert.equal(fx.some(v => v.type === 'hammerImpact'), flash);
      const trail = fx.find(v => v.type === 'shove');
      assert.ok(trail.heavy && trail.life === 0.3);
      assert.equal(trail.dx, 2);
      assert.equal(fx.find(v => v.type === 'swing').length, 2.2);
    }
  `);
});

test('Brick adds half a tile, walls stop shoves and elite and boss targets resist both effects', () => {
  arena(`
    start(['brick']);
    Object.assign(hero(),center);
    random = () => 0;
    const a = ox();
    strike(a,'hammer');
    assert.equal(a.x, 35.5);
    assert.equal(a.stunnedUntil, 1.5);
    walls[32*64+34] = 1;
    const b = ox();
    strike(b,'hammer');
    assert.ok(b.x > 33 && b.x < 34 && !blocked(b.x,b.y));
    const clipped = fx.filter(v => v.type === 'shove').at(-1);
    assert.equal(clipped.x + clipped.dx, b.x);
    for(const e of [spawn('ox',{x:33,y:32},true), spawn('conductor',{x:33,y:32},false,true)]) {
      e.state = 'walk';
      strike(e,'hammer');
      assert.equal(e.x, 33);
      assert.equal(e.state, 'walk');
      assert.equal(e.stunnedUntil, undefined);
    }
  `);
});

test('laser sabre outdamages physical melee without innate knockback or stun', () => {
  arena(`
    start(['unit6']);
    const e = Object.assign(ox(),{hp:500,max:500});
    const startX=e.x;
    strike(e,'sabre');
    assert.equal(e.max - e.hp, 182);
    assert.ok(e.max - e.hp > weaponStats(crew('slag'),'hammer').damage);
    assert.ok(e.max - e.hp > weaponStats(crew('unit6'),'bat').damage);
    assert.equal(e.x, startX);
    assert.equal(e.state, 'walk');
    crew('unit6').tech = {key:'sabre',index:5};
    strike(e,'sabre');
    assert.equal(e.x, startX+0.5);
  `);
});

test('small enemies stay fragile while larger enemies scale with squad size independently of density', () => {
  arena(`
    for (const density of [1,5,10]) {
      profile.density = density;
      for(let n=1;n<=7;n++) {
        start(['joe','lin','brick','moss','unit6','sana','relay'].slice(0,n));
        for (const id of ['stray','skitter']) {
          const e = spawn(id,{x:33,y:32});
          assert.equal(e.max, id==='stray' ? 11 : 9);
          strike(e,'assault');
          assert.ok(e.hp<=0);
        }
        assert.equal(spawn('ox',center).max,180+36*(n-1));
        assert.equal(spawn('ox',center,true).max, 3 * spawn('ox',center).max);
        assert.equal(spawn('conductor',center,false,true).max, 420 + 84*(n-1));
      }
    }
  `);
});

test('new side weapons work without supplies and hit every enemy inside their own arc once',()=>{
  arena(`
    profile.clears.fill(1);
    profile.supplies=resourceMap(()=>0);
    for(const key of ['knife','crowbar','machete','spear','axe']) {
      const id=key==='axe'?'moss':'joe', w=items[key];
      assert.ok(stock().includes(key) && maps.some(m=>m.loot.includes(key)));
      assert.equal(w.family,key==='crowbar'?5:6);
      assert.ok(!w.resource && w.slot===1);
      crew(id).gear.splice(0,2,null,key);
      start([id]);
      const a=w.sweep*Math.PI/360;
      const enemy=(angle,range)=>Object.assign(ox(),point(hero(),Math.PI+angle,range),{hp:1000,max:1000});
      const main=enemy(0,0.6), edge=enemy(a,w.range), outside=enemy(a+0.01,w.range), far=enemy(0,w.range+0.01);
      volley(hero(),1/60);
      assert.ok(main.hp<1000 && main.hp===edge.hp,key);
      assert.equal(outside.hp,1000,key);
      assert.equal(far.hp,1000,key);
      assert.equal(hero().shots[1],1);
      assert.ok(hero().training[w.family].pts>0);
      assert.ok(Math.abs(distance(hero(),main)-(key==='crowbar'?2:0.6))<1e-8,key);
      assert.ok(valid(profile),key);
    }
  `);
});
