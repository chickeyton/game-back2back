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
    random = () => 0.5;
    profile.settings.muted = true;
    deploy();
    walls.fill(0);
    Object.assign(hero(), {x:32.5, y:32.5});
    const enemy = (d,y=0) => Object.assign(spawn('ox',{x:32.5+d,y:32.5+y}), {state:'walk'});
    function fire(key) {
      crew('joe').gear[0]=key;
      volley(hero(),0);
    }
    ${source}
  `, context);
}

test('a hand grenade crosses enemies and a wall, lands, resumes its fuse, then bursts once', () => {
  arena(`
    walls[32*64+34]=1;
    const front=enemy(1), back=enemy(3.5), group=enemy(4);
    fire('grenade');
    assert.equal(run.salvos[0].remaining,4);
    advanceShots(0.3);
    assert.equal(run.salvos[0].rounds[0].x,34.6);
    advanceShots(0.3);
    assert.equal(run.salvos[0].remaining,0);
    assert.equal(group.hp,180);
    assert.equal(front.hp,180);
    profile=restoreProfile(clone(profile));
    run=profile.run;
    advanceShots(0.3);
    assert.equal(run.enemies[2].hp,180);
    advanceShots(0.1);
    advanceShots(1);
    assert.equal(run.salvos.length,0);
    assert.equal(run.enemies[0].hp,180);
    assert.equal(run.enemies[2].hp,106);
    assert.equal(run.enemies[2].x,38);
    assert.ok(run.enemies[1].x<36 && run.enemies[1].x>35);
    assert.ok(run.enemies[1].hp<180);
    assert.equal(hero().shots[0],1);
    assert.equal(hero().training[7].pts,250);
    assert.equal(fx.filter(f=>f.type==='explosion').length,1);
  `);
});

test('hand grenades target through solid cover and still respect Aim and range', () => {
  arena(`
    walls[32*64+34]=1;
    enemy(4);
    fire('launcher');
    fire('rpg');
    assert.equal(run.salvos.length,0);
    run.heading=Math.PI;
    fire('grenade');
    assert.equal(run.salvos.length,0);
    run.heading=0;
    run.enemies[0].x=38;
    fire('grenade');
    assert.equal(run.salvos.length,0);
    run.enemies[0].x=36.5;
    fire('grenade');
    assert.equal(run.salvos.length,1);
  `);
});

test('Molotov flies over a wall and a guard, then burns only enemies currently in the patch across a reload', () => {
  arena(`
    walls[32*64+34]=1;
    const guard=enemy(1), target=enemy(3), passer=enemy(7);
    fire('molotov');
    advanceShots(0.3);
    assert.equal(guard.hp,180);
    assert.equal(target.hp,180);
    advanceShots(0.2);
    assert.equal(guard.hp,180);
    assert.equal(target.hp,164);
    assert.equal(target.x,35.5);
    assert.ok(valid(profile));
    profile=restoreProfile(clone(profile));
    run=profile.run;
    run.enemies[2].x=37;
    advanceShots(0.2);
    assert.equal(run.enemies[2].hp,180);
    advanceShots(0.3);
    assert.equal(run.enemies[2].hp,164);
    run.enemies[2].x=39;
    advanceShots(2.5);
    assert.deepEqual(run.enemies.map(e=>e.hp),[180,84,164]);
    assert.equal(run.salvos.length,0);
    assert.equal(hero().training[7].pts,300);
    assert.equal(hero().records[0].damage,112);
    assert.equal(run.hp,run.max);
  `);
});

test('Aim shortens the delay between flamethrower sprays without changing an active jet',()=>{
  for(const lv of [1,10]) arena(`
    crew('joe').lv=${lv};
    hero().attrs=stats(crew('joe'));
    const e=enemy(3);
    fire('flamer');
    const cooldown=0.135/(1+hero().attrs.aim/200);
    assert.ok(Math.abs(hero().timers[0]-cooldown)<1e-9);
    assert.equal(run.salvos[0].sprayLeft,0.45);
    for(const [dt,damage] of [[0.149,3],[0.001,7],[0.149,7],[0.001,11],[0.15,11]]){
      advanceShots(dt);
      assert.equal(e.max-e.hp,damage);
    }
    assert.equal(run.salvos.length,0);
    assert.equal(run.cargo.fuel.spent,1);
    volley(hero(),cooldown-0.001);
    assert.equal(hero().shots[0],1);
    volley(hero(),0.001);
    assert.equal(hero().shots[0],2);
    assert.equal(run.cargo.fuel.spent,2);
  `);
});

test('a six-tile jet pulses on every exposed enemy for 0.45s and resumes between ticks', () => {
  arena(`
    const mainTarget=enemy(2), side=enemy(3,-1.5), wide=enemy(2,-1.5), edge=enemy(6), far=enemy(6.1);
    walls[33*64+35]=1;
    const hidden=enemy(3.5,1.5);
    fire('flamer');
    assert.deepEqual(run.enemies.map(e=>e.hp),[177,177,180,177,180,180]);
    assert.equal(run.salvos[0].sprayLeft,0.45);
    assert.equal(run.salvos[0].burnAge,undefined);
    advanceShots(0.20);
    assert.deepEqual(run.enemies.map(e=>e.hp),[173,173,180,173,180,180]);
    profile=restoreProfile(clone(profile));
    run=profile.run;
    run.enemies[4].x=hero().x+5.9;
    advanceShots(0.24);
    assert.deepEqual(run.enemies.map(e=>e.hp),[169,169,180,169,177,180]);
    assert.equal(profile.supplies.fuel,149);
    const late=enemy(5);
    advanceShots(0.01);
    assert.equal(late.hp,180);
    assert.equal(run.salvos.length,0);
    volley(hero(),0.15);
    assert.equal(run.enemies[0].hp,166);
    assert.equal(hero().training[2].pts,56);
    advanceShots(3);
    assert.equal(run.enemies[0].hp,158);
    assert.equal(run.salvos.length,0);
  `);
});

test('a moving flamethrower reaches six tiles and leaves no fire at its old position',()=>{
  arena(`
    const edge=enemy(6);
    fire('flamer');
    assert.equal(edge.hp,177);
    hero().y-=2;
    const oldPath=enemy(1), newPath=enemy(5,-2);
    advanceShots(0.25);
    assert.equal(oldPath.hp,180);
    assert.equal(newPath.hp,177);
    assert.equal(edge.hp,177);
    assert.equal(run.cargo.fuel.spent,1);
  `);
});

test('leaving a jet or stepping behind cover stops damage without banking missed ticks',()=>{
  arena(`
    const staying=enemy(2), dodging=enemy(3), blockedTarget=enemy(5);
    fire('flamer');
    dodging.y+=4;
    walls[32*64+36]=1;
    advanceShots(0.15);
    assert.deepEqual(run.enemies.map(e=>e.hp),[173,177,177]);
    dodging.y-=4;
    advanceShots(0.01);
    assert.deepEqual(run.enemies.map(e=>e.hp),[173,174,177]);
    advanceShots(0.14);
    assert.deepEqual(run.enemies.map(e=>e.hp),[169,174,177]);
    advanceShots(0.01);
    assert.deepEqual(run.enemies.map(e=>e.hp),[169,170,177]);
    advanceShots(0.15);
    assert.equal(run.salvos.length,0);
    assert.equal(hero().training[2].pts,28);
    assert.equal(run.cargo.fuel.spent,1);
  `);
});

test('new main weapons appear in district shops and loot with the right skills and restrictions', () => {
  arena(`
    const joe=crew('joe');
    joe.skills[4].rank=2;
    for(const [key,chapter,family] of [['molotov',0,7],['sniper',1,0],['flamer',1,2],['amr',2,0]]) {
      profile.clears[0]=Number(chapter>=1);
      profile.clears[1]=Number(chapter>=2);
      assert.ok(stock().includes(key) && maps[chapter].loot.includes(key));
      assert.ok(canEquip(joe,key) && canEquip(recruit('unit6'),key) && !canEquip(recruit('brick'),key));
      assert.equal(items[key].slot,0);
      assert.equal(items[key].family,family);
      assert.equal(canUse(joe,4,key),family===0);
      if(chapter) {
        profile.clears[chapter-1]=0;
        assert.ok(!stock().includes(key));
      }
    }
  `);
});

test('launcher arcs over the front enemy and deals splash damage on landing with no friendly fire', () => {
  arena(`
    const front=enemy(1), back=enemy(5), nearby=enemy(5,1);
    fire('launcher');
    advanceShots(0.2);
    assert.equal(front.hp,180);
    advanceShots(0.3);
    // The farther of the two equally grouped targets is the landing point.
    assert.equal(back.hp,108);
    assert.equal(nearby.hp,90);
    assert.equal(front.hp,180);
    assert.equal(run.hp,run.max);
    assert.equal(hero().records[0].damage,162);
  `);
});

test('RPG explodes on first contact, blocks splash through walls and never double hits', () => {
  arena(`
    const back=enemy(3), first=enemy(2), hidden=enemy(1,2);
    walls[33*64+33]=1;
    fire('rpg');
    advanceShots(0.5);
    assert.equal(run.salvos.length,0);
    assert.equal(first.hp,35);
    assert.equal(first.x,37);
    assert.ok(back.hp<180 && back.hp>35);
    assert.equal(hidden.hp,180);
    assert.deepEqual([hidden.x,hidden.y],[33.5,34.5]);
    assert.equal(run.hp,run.max);
  `);
});

test('all explosives push outward with linear falloff and use the incoming heading at dead center', () => {
  arena(`
    for (const [key, push] of [['grenade',1.5],['launcher',2],['rpg',2.5]]) {
      run.enemies = [];
      fx = [];
      const w = weaponStats(crew('joe'), key);
      const b = {x:34.5, y:32.5, a:Math.PI/2};
      const center = enemy(2), near = enemy(2-w.blast/2), far = enemy(2+w.blast/2);
      const edge = enemy(2,-w.blast), outside = enemy(2,w.blast+0.01);
      explodeShot(hero(), {traveled:2}, w, b);
      assert.equal(center.y, b.y + push);
      assert.equal(center.x, b.x);
      assert.ok(Math.abs(near.x - (b.x - w.blast/2 - push*0.75)) < 1e-8);
      assert.ok(Math.abs(far.x - (b.x + w.blast/2 + push*0.75)) < 1e-8);
      assert.ok(Math.abs(edge.y - (b.y - w.blast - push/2)) < 1e-8);
      assert.equal(edge.max - edge.hp, Math.round(w.damage/2));
      assert.equal(outside.hp, outside.max);
      assert.equal(outside.y, b.y+w.blast+0.01);
      assert.equal(fx.filter(v => v.type === 'shove').length, 4);
      assert.deepEqual([hero().x,hero().y,run.hp], [32.5,32.5,run.max]);
    }
  `);
});

test('blast shoves stop before walls, spare allies and leave elites and bosses rooted', () => {
  arena(`
    profile.map=0; // Use the Conductor's district for boss HP.
    walls[32*64+36]=1;
    const pinned=enemy(3), covered=enemy(4.8);
    const elite=spawn('ox',{x:34.5,y:31.5},true);
    const boss=spawn('conductor',{x:34.5,y:33.5},false,true);
    elite.state=boss.state='walk';
    explodeShot(hero(), {traveled:2}, weaponStats(crew('joe'),'rpg'), {x:34.5,y:32.5,a:0});
    assert.ok(pinned.x>35.5 && pinned.x<36 && !blocked(pinned.x,pinned.y));
    assert.equal(covered.hp,covered.max);
    assert.equal(covered.x,37.3);
    assert.ok(elite.hp<elite.max && boss.hp<boss.max);
    assert.deepEqual([elite.x,elite.y,boss.x,boss.y],[34.5,31.5,34.5,33.5]);
    const trails=fx.filter(v=>v.type==='shove');
    assert.equal(trails.length,1);
    assert.equal(trails[0].x+trails[0].dx,pinned.x);
    assert.equal(run.hp,run.max);
  `);
});

test('explosives are main weapons for humans and robots and unlock with the three districts', () => {
  arena(`
    for(const [i,key] of ['grenade','launcher','rpg'].entries()) {
      assert.equal(items[key].slot,0);
      assert.equal(canEquip(crew('joe'),key),true);
      assert.equal(canEquip(recruit('unit6'),key),true);
      assert.equal(canEquip(recruit('brick'),key),false);
      assert.ok(maps[i].loot.includes(key));
      assert.ok(stock().includes(key));
      profile.clears[i]++;
    }
  `);
});
