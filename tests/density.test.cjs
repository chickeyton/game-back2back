const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function game(source) {
  const context = vm.createContext({ assert });
  for (const name of ['data.js', 'missions.js', 'combat.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', name), 'utf8'), context, {
      filename: name,
    });
  }
  vm.runInContext(`
    save = resume = () => {};
    profile.settings.muted = true;
    profile.map = 0;
    ${source}
  `, context);
}

test('the old 5× schedule is the new baseline at all three densities',()=>{
  game(`
    assert.equal(profile.density,1);
    assert.deepEqual([...enemyLimits],[[1,180],[2,360],[5,900]]);
    for(const [density,cap] of enemyLimits) {
      profile.run=null;
      profile.density=density;
      deploy();
      for(let n=1;n<=30;n++) {
        run.t=(n-1)*10;
        waves();
        run.t+=7;waves();
        assert.equal(run.enemies.filter(e=>!e.elite).length,(n+1)*5*density);
        assert.equal(run.enemies.filter(e=>e.elite).length,Number(n%5===0));
        assert.ok(!run.enemies.some(e=>e.boss));
        run.enemies=[];
      }
      for(let i=0;i<cap;i++)spawn('stray',center);
      run.t=300;waves();waves();
      assert.equal(run.enemies.length,cap);
      assert.equal(run.enemies.filter(e=>e.boss).length,1);
      assert.ok(valid(profile));
    }
  `);
});

test('missing density cannot silently disable timed enemy waves after import',()=>{
  game(`
    const current=newProfile();
    delete current.density;
    assert.throws(()=>restoreProfile(current));
    const legacy=newProfile();
    delete legacy.minutes;
    delete legacy.density;
    profile=restoreProfile(legacy);
    assert.equal(profile.density,1);
    deploy();waves();
    assert.equal(run.enemies.length,1);
  `);
});

test('time and density persist, older settings migrate and bad options fail',()=>{
  game(`
    assert.deepEqual(timeLimits,[3,5]);
    const previous=newProfile(true);
    previous.minutes=10;
    const migrated=restoreProfile(clone(previous));
    assert.deepEqual(migrated,{...previous,minutes:5});
    profile.minutes=3; profile.density=2;
    deploy();waves();
    const saved=restoreProfile(clone(profile));
    assert.equal(saved.run.queue.length,19);
    assert.equal(saved.run.limit,180);
    saved.run.density=999;
    assert.throws(()=>restoreProfile(saved));
    for(const d of [1,5,10]){
      const old=newProfile(true);
      delete old.minutes;
      old.map=3; old.mode='story'; old.density=d;
      for(const id of ['lin','ash']) old.roster[id].magic='turret';
      for(const id of ['unit6','relay']) old.roster[id].magic=null;
      const p=restoreProfile(old);
      assert.equal(p.map,0);
      assert.equal(p.minutes,5);
      assert.equal(p.density,d===10?2:1);
      assert.equal(p.roster.lin.magic,null);
      assert.equal(p.roster.relay.magic,'turret');
      assert.equal(p.mode,'survival');
    }
    assert.throws(()=>restoreProfile({...newProfile(),minutes:6}));
    assert.throws(()=>restoreProfile({...newProfile(),density:10}));
  `);
});
