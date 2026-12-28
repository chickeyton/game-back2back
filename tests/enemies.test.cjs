'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fight(source) {
  const ctx = vm.createContext({assert});
  for (const name of ['data','missions','combat','defense','autopilot'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8'),ctx,{filename:name+'.js'});
  vm.runInContext(`
    save=resume=()=>{};
    profile.settings.muted=true;
    profile.map=0;
    deploy();
    walls.fill(0);
    function add(id,x,y=32) {
      return Object.assign(spawn(id,{x,y}),{state:'walk'});
    }
    function hit(e,key,damage=10,impactAngle=0) {
      const prev=e.hp;
      resolveHits(hero(),[{e,w:{...items[key],damage},impactAngle}]);
      return prev-e.hp;
    }
    function reload() {
      assert.ok(valid(profile));
      profile=restoreProfile(clone(profile));
      run=profile.run;
    }
    ${source}
  `,ctx);
}

test('Ironback blocks frontal rounds, exposes its rear and loses the plate to blunt hits and blasts',()=>{
  fight(`
    const e=add('ironback',36);
    enemiesStep(1/60);
    assert.equal(hit(e,'rifle'),4);
    assert.equal(hit(e,'pistol',10,Math.PI),10);
    assert.equal(hit(e,'laser'),10);
    assert.equal(hit(e,'bat'),10);
    assert.equal(hit(e,'rifle'),13);
    run.t=3.1;
    assert.equal(hit(e,'rifle'),4);
    hit(e,'rpg');
    assert.ok(e.cracked>run.t);
  `);
});

test('Blister fuse persists, respects walls, and a shotgun can move the explosion out of range',()=>{
  fight(`
    add('blister',33.5);
    enemiesStep(1/60);
    assert.equal(run.enemies[0].state,'fuse');
    reload();
    hit(run.enemies[0],'shotgun');
    enemiesStep(fuseTime);
    assert.equal(run.enemies.length,0);
    assert.equal(hero().pending,undefined);
    const b=add('blister',33.4);
    enemiesStep(1/60);
    walls[32*64+33]=1;
    enemiesStep(fuseTime);
    assert.equal(hero().pending,undefined);
    walls.fill(0);
    add('blister',33.4);
    enemiesStep(1/60);
    enemiesStep(fuseTime);
    assert.equal(hero().pending.raw,16);
    dropsAndKills();
    assert.equal(run.kills,0);
  `);
});

test('Stitcher heals one wounded target after reload, and rifles interrupt the next link',()=>{
  fight(`
    const ox=add('ox',38);
    ox.hp=50;
    setState(ox,'rest',10);
    const medic=add('stitcher',41);
    enemiesStep(1/60);
    assert.equal(medic.patient,ox.uid);
    reload();
    enemiesStep(1.2);
    assert.equal(run.enemies[0].hp,95);
    run.t=4.3;
    enemiesStep(3);
    assert.equal(run.enemies[1].state,'stitch');
    hit(run.enemies[1],'rifle');
    enemiesStep(1.3);
    assert.equal(run.enemies[0].hp,95);
    assert.equal(run.enemies[1].state,'rest');
  `);
});

test('Brood young grant no extra rewards and a fire kill prevents hatching',()=>{
  fight(`
    hit(add('brood',35),'rifle',100);
    dropsAndKills();
    assert.equal(run.enemies.length,2);
    assert.ok(run.enemies.every(e=>e.id==='stray' && e.summon));
    reload();
    for (const e of run.enemies) hit(e,'shotgun',100);
    dropsAndKills();
    assert.deepEqual([run.kills,run.ordinary],[1,1]);
    for (const key of ['flamer','molotov']) {
      hit(add('brood',35),key,100);
      dropsAndKills();
      assert.equal(run.enemies.length,0);
    }
    assert.equal(run.kills,3);
  `);
});

test('Dart moth fires a three-bolt fan, sidesteps and takes extra automatic damage',()=>{
  fight(`
    const moth=add('moth',37);
    assert.equal(hit(moth,'assault'),15);
    enemiesStep(1/60);
    enemiesStep(0.55);
    assert.equal(run.bullets.length,3);
    assert.ok(run.bullets.every(b=>b.source==='moth'));
    reload();
    enemiesStep(0.1);
    assert.notEqual(run.enemies[0].y,32);
    enemiesStep(0.4);
    assert.equal(hero().pending.raw,9);
  `);
});

test('the five new threats rotate through story and defense waves, leaving training alone',()=>{
  fight(`
    for (const map of [0,1,2,3,4,5]) {
      profile.run=null;
      profile.map=map;
      profile.density=1;
      deploy();
      for (let i=0;i<9;i++) {run.t=i*10;waves();run.t+=7;waves()}
      const ids=new Set(run.enemies.map(e=>e.id));
      if(map===3) assert.deepEqual([...ids],['stray']);
      else assert.ok(specialists.every(id=>ids.has(id)),map);
    }
    // The last map above is a combined factory and bus mission.
    assert.ok(run.groups && run.beacon);
    reload();
    run.enemies=run.enemies.filter(e=>e.id==='brood').slice(0,1);
    run.enemies[0].hp=0;
    dropsAndKills();
    assert.equal(run.kills,1);
    assert.equal(run.enemies.length,2);
    for(const e of run.enemies) e.hp=0;
    dropsAndKills();
    assert.equal(run.kills,1);
  `);
});
