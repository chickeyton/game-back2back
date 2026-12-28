const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function arena(source) {
  const context = vm.createContext({assert});
  for(const name of ['data','missions','combat','depot','defense','autopilot','command'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8'),context,{filename:name+'.js'});
  vm.runInContext(`
    let page='combat', modal={open:false}, selected='joe';
    save=()=>{};
    resume=()=>{};
    const defenseMagic=i=>castMagic(i);
    profile.settings.muted=true;
    enlist(Object.keys(people));
    profile.defensePlan=positions.map((pos,i)=>({...pos,ids:[['joe','lin','sana'][i]]}));
    function start(stage=0) {
      profile.run=null;
      profile.map=stage ? 5 : 4;
      deploy();
      run.enemies=[];
      run.raid=100;
      run.wave=100;
      run.seed=987;
      fx=[];
    }
    function tick(n) {
      let result;
      for(let i=0;i<n&&!result;i++) {
        run.t+=1/60;
        stepTeams(1/60);
        result=run.beacon?.hp===0?'breach':!liveUnits().length?'wipe':undefined;
      }
      return result;
    }
    start();
    ${source}
  `,context);
}
test('Defense keeps small enemy HP fixed and caps excess HP without healing wounded enemies',()=>{
  arena(`
    for (const stage of [0,1]) {
      start(stage);
      const stray=spawn('stray',center), skitter=spawn('skitter',center);
      assert.deepEqual([stray.max,skitter.max],[11,9]);
      stray.hp=stray.max=97;
      skitter.max=62;
      skitter.hp=4;
      const saved=restoreProfile(clone(profile)).run.enemies;
      assert.deepEqual(saved.map(e=>[e.hp,e.max]),[[11,11],[4,9]]);
    }
  `);
});

test('A shared field crate uses the combined rate of living squads',()=>{
  arena(`
    profile.defensePlan=positions.map((p,i)=>({...p,ids:[['joe','sana','lin'][i]]}));
    for (const id of ['joe','sana','lin']) crew(id).gear.splice(0,2,'rifle',null);
    start();
    run.groups[2].hp=0;
    const a=run.cargo.ammo;
    supplyStock(run).ammo=18;
    // Each rifle on its own has over 15 seconds of ammo, but together they have under 15.
    run.t=29.99;
    run.density=1;
    dropSupplies();
    Object.assign(hero(),run.drops.find(d=>d.type==='resupply'&&!d.pharmacy));
    collect();collect();
    assert.equal(a.found,60);
    assert.equal(supplyStock(run).ammo,78);
    assert.equal(profile.supplies.ammo,78);
    assert.equal(run.cargo.fuel.found,0);
    assert.match(run.hint,/60 Ammo/);
    assert.ok(valid(profile));
  `);
});
test('an autopilot flamethrower catches a late target without charging twice in Defense',()=>{
  arena(`
    const squad=run.groups[1], shooter=squad.members[0];
    crew(shooter.id).gear.splice(0,2,'flamer',null);
    const spawnAhead=d=>Object.assign(spawn('ox',point(shooter,squad.heading,d)),{state:'walk'});
    const initial=spawnAhead(5.8);
    withUnit(squad,()=>{volley(shooter,0);advanceShots(0.25)});
    const late=spawnAhead(5.5);
    withUnit(squad,()=>advanceShots(0.15));
    assert.equal(initial.max-initial.hp,9);
    assert.equal(late.max-late.hp,3);
    assert.equal(run.cargo.fuel.spent,1);
    assert.ok(valid(profile));
    profile=restoreProfile(clone(profile));
    run=profile.run;
    withUnit(run.groups[1],()=>advanceShots(0.05));
    assert.equal(run.groups[1].salvos.length,0);
    assert.equal(run.groups[1].members[0].records[0].damage,12);
  `);
});
test('an autopilot Molotov keeps burning in Defense across a save and credits the correct squad',()=>{
  arena(`
    const squad=run.groups[1], shooter=squad.members[0];
    crew(shooter.id).gear[0]='molotov';
    crew(shooter.id).gear[1]=null;
    const e=spawn('ox',point(shooter,squad.heading,4));
    e.state='walk';
    withUnit(squad,()=>{volley(shooter,0);advanceShots(0.6)});
    assert.equal(e.max-e.hp,16);
    assert.ok(valid(profile));
    profile=restoreProfile(clone(profile));
    run=profile.run;
    withUnit(run.groups[1],()=>advanceShots(0.5));
    assert.equal(run.groups[1].members[0].records[0].damage,32);
    assert.equal(run.groups[0].members[0].records[0].damage,0);
    assert.equal(run.beacon.hp,300);
  `);
});
test('a bolt uses the struck survivor’s defense, only that squad loses HP, and a shield can cover the Survivor Bus',()=>{
  arena(`
    const a=run.groups[0], b=run.groups[1], f=b.members[0];
    for (const c of Object.values(profile.roster)) c.magic=null;
    run.bullets.push({x:f.x-0.5,y:f.y,angle:0,life:1,source:'quill'});
    tick(1);
    assert.equal(b.hp,b.max-Math.ceil(360/(20+f.attrs.defense)));
    assert.equal(a.hp,a.max);
    assert.equal(run.beacon.hp,300);
    a.hp=0;
    tick(1);
    assert.equal(run.active,1);
    assert.ok(valid(profile));
    for (const s of run.groups) s.hp=0;
    assert.equal(tick(1),'wipe');
    start();
    run.beacon.hp=10;
    Object.assign(spawn('stray',{x:32.1,y:32}),{state:'walk'});
    assert.equal(tick(1),'breach');
    assert.ok(liveUnits().length);
    start();
    run.t=59.99;
    assert.equal(tick(1),undefined); // Survival alone never clears a rescue.
    profile.defensePlan[0].ids=['brick'];
    crew('brick').gear[0]='shield';
    start();
    const guard=activeUnit().members[0];
    Object.assign(guard,{x:34,y:32});
    const ox=Object.assign(spawn('ox',{x:guard.x+2,y:guard.y}),{
      aim:Math.PI,length:14,duration:1.4,state:'dash',timer:1.4});
    tick(85);
    assert.ok(guard.taken>0);
    assert.equal(run.beacon.hp,300);
    assert.ok(ox.x>guard.x);
  `);
});
test('autopilots cast when threatened, never consume player magic, and retain their own cooldowns',()=>{
  arena(`
    for(const c of Object.values(profile.roster)) c.magic=null;
    profile.defensePlan=emptyPlan();
    profile.defensePlan[0].ids=['joe','sana'];
    profile.defensePlan[1].ids=['tess'];
    crew('sana').magic='mend';
    for (const id of ['sana','tess','joe']) crew(id).lv=10;
    start();
    const b=run.groups[1], a=activeUnit();
    const healer=b.members.find(f=>people[f.id].race==='Human');
    crew(healer.id).magic='mend';
    a.hp=1;
    b.hp=20;
    tick(1);
    assert.ok(a.hp>1);
    assert.ok(b.hp>20);
    assert.equal(a.magicReady.mend,undefined);
    assert.ok(b.magicReady.mend>59);
    run.active=1;
    tick(1);
    assert.ok(a.hp>1);
    assert.ok(valid(restoreProfile(clone(profile))));
    start();
    crew('sana').magic=null;
    crew('joe').magic='shockwave';
    run.active=1;
    run.bullets.push({x:34,y:27.5,angle:Math.PI,life:2,source:'quill'});
    tick(1);
    assert.equal(run.bullets.length,0);
    assert.ok(run.groups[0].shockwaveUntil>0);
  `);
});
test('switching squads returns the previous squad to its post and skips fallen squads',()=>{
  arena(`
    for (const stage of [0,1]) {
      start(stage);
      const starts=run.groups.map(g=>({...g.members[0]}));
      keys.add('KeyD'); tick(15);keys.clear();
      assert.ok(hero().x>starts[0].x);
      const first=hero().x;
      cycleTeam(1);keys.add('KeyD');tick(20);keys.clear();
      assert.ok(run.groups[0].members[0].x<first);
      assert.ok(distance(run.groups[0].members[0],starts[0])<0.2);
      assert.ok(hero().x>starts[1].x);
      assert.equal(run.groups[2].members[0].x,starts[2].x);
      run.groups[2].hp=0;cycleTeam(1);
      assert.equal(run.active,0);cycleTeam(-1);assert.equal(run.active,1);
      assert.ok(valid(restoreProfile(clone(profile))));
    }
  `);
});

test('a bus raider moves toward the bus while another squad is far away',()=>{
  arena(`
    for(const stage of [0,1]){
      start(stage);
      run.groups[1].hp=run.groups[2].hp=0;
      Object.assign(hero(),run.targets[0]);
      run.t=10;run.raid=0;
      tick(730);
      assert.ok(run.beacon.hp<300);
    }
  `);
});

test('a mutant autopilot cannot cast a stale Mend but can receive healing from a human',()=>{
  arena(`
    crew('sana').lv=10;
    profile.defensePlan[0].ids=['sana'];
    profile.defensePlan[1].ids=['moss'];
    profile.defensePlan[2].ids=[];
    start();
    crew('moss').magic='mend';
    const [a,b]=run.groups;
    b.hp=5;
    tick(1);
    assert.equal(b.hp,5);
    assert.equal(b.magicReady.mend,undefined);
    Object.assign(b.members[0],point(a.members[0],0,3));
    activeMagic=squadMagic(a.members);
    function updateMagicHUD() {}
    defenseMagic(0);
    assert.ok(b.hp>5);
  `);
});

test('Mend gives all living formations the same amount with no revivals',()=>{
  arena(`
    function updateMagicHUD() {}
    crew('sana').lv=10;
    writeFormation(profile.defensePlan[0],[{id:'sana',x:0,y:0},{id:'joe',...ringOffset(0)}]);
    profile.defensePlan[1].ids=['brick','ash','lin'];
    profile.defensePlan[2].ids=['relay','unit6'];
    delete profile.defensePlan[1].angles;
    delete profile.defensePlan[2].angles;
    crew('joe').magic=null;
    start();
    const [a,b,c]=run.groups;
    const h=a.members[0];
    Object.assign(b.members[0],point(h,0,4.2));
    Object.assign(c.members[0],point(h,0,23));
    activeMagic=squadMagic(a.members);
    a.hp=b.hp=c.hp=10;
    const amount=Math.ceil(a.max*0.3*1.25);
    defenseMagic(0);
    assert.deepEqual([a.hp,b.hp,c.hp],[10+amount,10+amount,10+amount]);
    assert.equal(fx.filter(v=>v.type==='magic').length,0);
    assert.equal(fx.filter(v=>v.type==='number').length,3);
    assert.ok(a.mendLabelUntil>0 && b.mendLabelUntil>0 && c.mendLabelUntil>0);
    assert.equal(a.magicReady.mend,60);
    assert.equal(b.magicReady.mend,undefined);
    a.magicReady.mend=0;
    a.hp=a.max;
    b.hp=b.max-3;
    c.hp=0;
    Object.assign(c.members[0],point(h,0,1));
    defenseMagic(0);
    assert.equal(b.hp,b.max);
    assert.equal(c.hp,0);
    assert.equal(a.magicReady.mend,60);
    a.magicReady.mend=0;
    defenseMagic(0);
    assert.equal(a.magicReady.mend,0);
    b.hp=10;
    run.active=1;
    tick(1);
    assert.equal(b.hp,10+amount);
    assert.ok(a.magicReady.mend>0);
    assert.ok(valid(profile));
  `);
});

test('the bus is part of story progression without any separate gate',()=>{
  arena(`
    assert.ok(!mapOpen(1));
    profile.clears[4]=1;
    assert.ok(mapOpen(1)&&!mapOpen(8));
    profile.clears[5]=1;
    assert.ok(mapOpen(2));
  `);
});

test('human medics and mechanics unlock their own spell and duplicate bonus at level ten',()=>{
  arena(`
    for(const id in people) {
      assert.equal(canEquipSpell(id,'mend'),['sana','tess'].includes(id),id);
      assert.equal(canEquipSpell(id,'turret'),['lin','ash'].includes(id),id);
    }
    const party=['lin','sana','ash','tess'].map(id=>({id}));
    for (const {id} of party) crew(id).lv=9;
    assert.deepEqual(squadMagic(party),[]);
    crew('lin').lv=crew('sana').lv=10;
    assert.deepEqual(squadMagic(party).map(s=>[s.key,s.cooldown]),[['mend',60],['turret',10]]);
    crew('ash').lv=crew('tess').lv=10;
    assert.deepEqual(squadMagic(party).map(s=>[s.key,s.cooldown]),[['mend',30],['turret',5]]);
    crew('joe').magic='turret';
    assert.equal(valid(profile),false);
  `);
});

test('a turret can shoot behind the squad in five-shot bursts without spending supplies',()=>{
  arena(`
    profile.defensePlan=emptyPlan();
    profile.defensePlan[0].ids=['lin'];
    crew('lin').lv=10;
    start();
    walls.fill(0);
    const a=activeUnit(), original=clone(profile.supplies);
    withUnit(a,()=>{
      const list=squadMagic(run.members);
      castMagic(0,list);
      const t=run.turrets[0];
      const foe=Object.assign(spawn('ox',point(t,Math.PI,5)),{state:'walk'});
      const hp=foe.hp;
      for(let n=0;n<36;n++) {run.t=n/60;stepTurrets(1/60)}
      assert.equal(t.left,0);
      assert.ok(t.next>0.8);
      assert.ok(foe.hp<hp && run.magicRecord.damage>0);
      assert.equal(hero().shots[0],0);
      hero().y+=2;
      castMagic(0,list);
      assert.equal(t,run.turrets[0]);
      run.t=45;
      castMagic(0,list);
      assert.equal(t,run.turrets[0]);
      assert.equal(run.turrets[1].y,hero().y);
    });
    assert.deepEqual(profile.supplies,original);
  `);
});

test('autopilot deploys only unlocked turrets and respects the same cooldown after a switch',()=>{
  arena(`
    profile.defensePlan=emptyPlan();
    profile.defensePlan[0].ids=['joe'];
    profile.defensePlan[1].ids=['ash'];
    crew('ash').lv=9;
    start();
    const b=run.groups[1],h=b.members[0];
    const enemy=Object.assign(spawn('ox',point(h,0,4)),{state:'rest',timer:5});
    tick(1);
    assert.equal(b.turrets[0],undefined);
    crew('ash').lv=10;
    tick(32);
    assert.equal(b.turrets.length,1);
    assert.ok(b.magicReady.turret>b.t);
    const serial=b.turretSerial;
    switchTeam(1);
    function updateMagicHUD(){}
    castMagic(0);
    switchTeam(0);
    tick(2);
    assert.equal(b.turretSerial,serial);
    assert.ok(b.turrets[0] && b.turretRounds.length>0);
    assert.deepEqual(restoreProfile(clone(profile)).run.groups[1].turrets[0],b.turrets[0]);
    const t=b.turrets[0], hp=b.hp;
    h.y+=3;
    run.bullets.push({x:t.x-0.69,y:t.y,angle:0,life:1,source:'quill'});
    tick(2);
    assert.equal(t.hp,102);
    assert.equal(b.hp,hp);
    assert.equal(b.members.length,1);
    t.hitUntil=0;
    attackMember(t,120,enemy,'ox');
    assert.equal(t.hp,0);
    tick(65);
    assert.equal(b.turrets[0],undefined);
    assert.equal(b.hp,hp);
  `);
});

test('Sana stays with her escort on a control switch and another team can pick her up after a loss',()=>{
  arena(`
    const [a,b,c]=run.groups;
    Object.assign(a.members[0],run.targets[0]);
    stepMission();
    switchTeam(1);
    stepMission(wardDuration);
    assert.equal(run.escortUnit,0);
    Object.assign(b.members[0],center);
    stepMission();
    assert.ok(!run.won);
    a.hp=0;
    stepMission();
    assert.ok(run.stranded && !run.won);
    profile=restoreProfile(clone(profile));run=profile.run;
    assert.deepEqual(storyGoals(),[run.stranded]);
    Object.assign(hero(),run.stranded);
    stepMission();
    assert.equal(run.escortUnit,1);
    assert.equal(run.stranded,undefined);
    Object.assign(hero(),center);stepMission();
    assert.ok(run.won);
    run.beacon.hp=0;stepMission();
    assert.equal(run.won,false);
  `);
});

test('a turret and delayed fire keep their owner’s kills through changes of control',()=>{
  arena(`
    profile.defensePlan[1].ids=['lin'];
    crew('lin').lv=10;
    crew('lin').gear[0]='molotov';
    start();
    const [a,b]=run.groups, h=b.members[0];
    const p=point(h,0,3);
    const e=Object.assign(spawn('ox',p),{state:'rest'});
    withUnit(b,()=>{volley(h,0); advanceShots(0.5)});
    assert.ok(e.hp>0 && e.hp<e.max);
    e.hp=1; // isolate the final tick of the existing fire
    switchTeam(2);
    withUnit(b,()=>advanceShots(.5));
    dropsAndKills();
    assert.equal(b.kills,1);
    assert.equal(a.kills,0);
    switchTeam(1);
    function updateMagicHUD(){}
    castMagic(0);
    switchTeam(0);
    const target=Object.assign(spawn('stray',p),{state:'walk',hp:1});
    withUnit(b,()=>{for(let i=0;i<30;i++){run.t+=1/60;stepTurrets(1/60)}});
    dropsAndKills();
    assert.ok(target.hp<=0);
    assert.equal(b.magicRecord.kills,1);
    assert.equal(b.kills,2);
    assert.equal(missionKills(),2);
    assert.equal(a.kills,0);
    assert.ok(valid(restoreProfile(clone(profile))));
  `);
});

test('legacy post-chapter defense checkpoints preserve cleared chapters and squad loadouts',()=>{
  arena(`
    const old=newProfile();
    old.defenses=[0,0];old.clears[4]=1;
    old.defenseBattle={stage:0};
    const next=restoreProfile(clone(old));
    assert.equal(next.defenseBattle,undefined);
    assert.equal(next.map,4);
    assert.ok(mapOpen(1,next));
    assert.ok(next.roster.flint && next.roster.kit);
    assert.deepEqual(next.defensePlan,old.defensePlan);
    assert.deepEqual(next.roster.joe.gear,old.roster.joe.gear);
  `);
});

test('guards find their way home from the far side of both story mazes',()=>{
  arena(`
    for(const stage of [0,1]) {
      start(stage);
      const g=run.groups[0], h=g.members[0], home=busPost(0);
      Object.assign(h,run.targets[0]);
      switchTeam(1);
      assert.ok(distance(h,home)>15);
      let previous={...h};
      for(let frame=0;frame<2400 && distance(h,home)>0.2;frame++){
        tick(1);
        assert.ok(distance(previous,h)<0.17 && !blocked(h.x,h.y,0.29));
        previous={...h};
      }
      assert.ok(distance(h,home)<0.21,JSON.stringify([stage,h.x,h.y]));
      tick(12); // Allow the current movement decision to settle.
      const pos={...h};
      tick(30);
      assert.equal(distance(h,pos),0);
      assert.ok(valid(profile));
    }
  `);
});

test('guards intercept within a limited zone, dodge danger and relinquish steering on selection',()=>{
  arena(`
    const g=run.groups[1], h=g.members[0], home=busPost(1);
    crew('lin').gear.splice(0,2,null,'bat');
    const target=Object.assign(spawn('ox',point(h,0,7)),{state:'rest',timer:8,raider:true});
    tick(45);
    assert.ok(h.x>home.x+1.5);
    const autoX=h.x;
    switchTeam(1);
    tick(12);
    assert.equal(h.x,autoX);
    keys.add('KeyA');tick(12);keys.clear();
    assert.ok(h.x<autoX);
    switchTeam(2);
    for(let i=0;i<150;i++) {
      tick(1);
      assert.ok(distance(home,h)<=guardRadius+0.1);
    }
    run.enemies=[];
    tick(110);
    assert.ok(distance(home,h)<0.21);
    const charger=Object.assign(spawn('ox',point(h,0,3)),{state:'wind',aim:Math.PI,length:9,timer:1.1});
    const lane=h.y;
    tick(30);
    assert.ok(Math.abs(h.y-lane)>0.9);
    tick(80);
    assert.equal(h.taken,0);
    assert.ok(valid(profile));
  `);
});

for(const mode of ['story','survival']) test(mode+' squads regroup in every bus-free maze after switching control and take over on defeat',()=>{
  arena(`
    profile.mode='${mode}';
    for(const i of chapters) {
      profile.map=i;
      if(defendsBus()) continue;
      profile.activeSquad=2;
      profile.run=null; deploy();navTarget=-1;flow();
      run.enemies=[];run.wave=500;
      assert.equal(run.active,2);
      assert.ok(!run.beacon);
      const far=storyPoints(i,'X')[0] ?? {x:7.5,y:7.5};
      Object.assign(run.groups[1].members[0],far);
      switchTeam(1);
      const lead=hero();
      assert.ok(!blocked(far.x,far.y));
      for(let n=0;n<2400;n++) {
        tick(1);
        if(liveUnits().every(g=>distance(g.members[0],lead)<6 && clearLine(lead,g.members[0])))break;
      }
      for (const g of liveUnits()) {
        const h=g.members[0];
        assert.ok(distance(h,lead)<6 && !blocked(h.x,h.y),JSON.stringify([i,g.unit,h.x,h.y,lead.x,lead.y]));
      }
      activeUnit().hp=0;
      tick(1);
      assert.equal(run.active,2);
      const restored=restoreProfile(clone(profile)).run;
      assert.equal(restored.active,2);
      assert.equal(restored.groups[1].hp,0);
      assert.equal(restored.beacon,undefined);
      assert.ok(valid(profile));
    }
  `);
});

for(const mode of ['story','survival']) test('all thirteen survivors fit every '+mode+' start with any squad leading',()=>{
  arena(`
    const ids=Object.keys(people);
    profile.mode='${mode}';
    for (const i of chapters) for (const active of [0,1,2]) {
      profile.defensePlan=positions.map((p,j)=>({...p,ids:[ids.slice(0,7),ids.slice(7,10),ids.slice(10)][j]}));
      profile.map=i;profile.activeSquad=active;
      profile.run=null;deploy();
      assert.equal(run.active,active);
      const survivors=liveUnits().flatMap(g=>g.members);
      assert.equal(survivors.length,13);
      for (const f of survivors) {
        assert.ok(!blocked(f.x,f.y,0.3),i+' '+f.id);
        assert.ok(survivors.every(o=>o===f || distance(f,o)>0.6));
      }
      assert.ok(valid(profile));
    }
  `);
});

test('all unlocked issues complete legal loadouts, keeps spare stock and preserves player edits',()=>{
  arena(`
    const normal=newProfile();
    assert.deepEqual(normal.roster.joe.gear,['rifle',null,null,null,null,null]);
    assert.equal(normal.bag.length,0);
    profile=newProfile(true);
    profile.settings.muted=true;
    assert.ok(valid(profile));
    assert.deepEqual(profile.bag,Object.keys(items));
    for(const c of Object.values(profile.roster)){
      assert.ok(c.gear.every((key,i)=>key && canEquip(c,key) && items[key].slot===i),c.id);
      assert.ok(c.gear.slice(0,2).some(k=>c.skills[items[k].family]?.rank>0),c.id);
      assert.ok(stats(c).armor>=11 && stats(c).speed>people[c.id].speed);
    }
    const loadouts=Object.values(profile.roster).map(c=>c.gear);
    const guns=loadouts.map(gear=>gear[0]).filter(k=>!items[k].shield);
    assert.equal(new Set(guns).size,9);
    const equipped=new Set(loadouts.flat());
    for(const w of Object.values(items)) if(w.slot===1) assert.ok(equipped.has(w.id),w.id);
    for(const key of resourceKeys) assert.ok([...equipped].some(k=>items[k].resource===key),key);
    const original=clone(profile.roster);
    equip(crew('joe'),profile.bag.indexOf('amr'));
    assert.equal(restoreProfile(clone(profile)).roster.joe.gear[0],'amr');
    profile=newProfile(true);
    assert.deepEqual(profile.roster,original);
    profile.settings.muted=true;
    deploy();walls.fill(0);
    for(const g of liveUnits()) withUnit(g,()=>{
      for(const f of g.members){
        run.enemies.length=0;
        Object.assign(spawn('ox',point(f,aimDirection(f),1)),{state:'walk'});
        volley(f,0);
        const shield=people[f.id].race==='Mutant';
        assert.deepEqual(f.shots,shield ? [0,1] : [1,1],f.id);
        if(shield)assert.equal(crew(f.id).gear[0],'shield');
      }
    });
  `);
});

test('support squads can collect cases, drain locks and silence bells on Story maps',()=>{
  arena(`
    for(const i of [1,6,8]){
      profile.map=i;
      profile.run=null;
      deploy();
      const g=run.groups[1];
      const goal=i===8 ? bells[0] : run.targets[0];
      const before=run.targets.length;
      g.hp-=20;
      Object.assign(g.members[0],goal);
      withUnit(g,()=>terrainRate(hero(),1,0,true));
      stepDistrict();stepMission();
      if(i===8) assert.equal(run.district.bells[0],false);
      else assert.equal(run.targets.length,before-1);
      if(i===1) assert.equal(g.hp,g.max-5);
      assert.equal(run.active,0);
      assert.ok(valid(profile));
    }
  `);
});

test('Survival honors shared ammo holds, auto turrets, manual control and last-squad defeat',()=>{
  arena(`
    profile.mode='survival';
    profile.map=3;
    crew('lin').lv=10;
    crew('lin').gear.splice(0,2,'rifle',null);
    profile.settings.holdFire.ammo=true;
    profile.run=null;deploy();run.wave=100;
    const b=run.groups[1],h=b.members[0],ammo=profile.supplies.ammo;
    Object.assign(spawn('ox',point(h,0,4)),{state:'rest',timer:5});
    tick(12);
    assert.equal(profile.supplies.ammo,ammo);
    assert.equal(h.shots[0],0);
    assert.equal(b.turrets.length,1);
    assert.ok(b.turretRounds.length);
    assert.ok(valid(restoreProfile(clone(profile))));
    switchTeam(1);
    const before={...h};
    tick(5);
    assert.equal(distance(h,before),0);
    profile.settings.holdFire.ammo=false;
    tick(10);
    assert.ok(h.shots[0]>0);
    assert.ok(profile.supplies.ammo<ammo);
    b.hp=0;tick(1);
    assert.equal(run.active,2);
    run.groups[2].hp=0;tick(1);
    assert.equal(run.active,0);
    run.groups[0].hp=0;
    assert.equal(tick(1),'wipe');
  `);
});

test('shared effects cover distant squads, ignore casualties and block recasts across switches and saves',()=>{
  for(const key of ['barrier','rush','shockwave']) for(const mode of ['story','survival']){
    arena(`
      function updateMagicHUD(){}
      for(const c of Object.values(profile.roster)) {c.lv=10; c.magic='${key}'}
      for(const c of Object.values(profile.roster)) if(people[c.id].race==='Robot') c.magic=null;
      profile.mode='${mode}';
      start();
      walls.fill(0);
      const key='${key}', until=key+'Until', duration=spells[key].duration;
      activeMagic=squadMagic(activeUnit().members);
      run.groups[2].hp=0;
      Object.assign(run.groups[1].members[0],{x:8,y:8});
      Object.assign(run.groups[2].members[0],{x:53,y:53});
      const bolt=g=>({...point(g.members[0],0,1),angle:0,life:2,source:'quill'});
      run.bullets=run.groups.map(bolt);
      castMagic(0);
      assert.deepEqual(run.groups.map(g=>g[until]),[duration,duration,0]);
      if(key==='shockwave') assert.deepEqual(run.bullets,[bolt(run.groups[2])]);
      if(key==='barrier') {
        assert.equal(duration,15);
        assert.equal(activeUnit().magicReady.barrier,60);
        for(const g of liveUnits()) {
          attackMember(g.members[0],30,center,'ox');
          assert.ok(!g.members[0].pending);
        }
      }
      switchTeam(1);
      profile=restoreProfile(clone(profile));run=profile.run;
      castMagic(0);
      assert.equal(activeUnit().magicReady[key],undefined);
      assert.equal(activeUnit()[until],duration);
      run.groups[0].hp=0;
      for(const g of liveUnits())g.t=duration-0.01;
      castMagic(0);
      assert.equal(activeUnit().magicReady[key],undefined);
      if(key==='barrier') {
        run.t=duration-0.01;
        attackMember(hero(),30,center,'ox');
        assert.ok(!hero().pending);
        run.t=duration;
        attackMember(hero(),30,center,'ox');
        assert.ok(hero().pending);
      }
      for(const g of liveUnits())g.t=duration;
      castMagic(0);
      assert.equal(activeUnit().magicReady[key],duration+spells[key].cd);
      assert.equal(activeUnit()[until],2*duration);
      assert.equal(run.groups[0][until],duration);
    `);
  }
});

test('Shockwave and Frost leave all elite variants and bosses active even where squad pulses overlap',()=>{
  arena(`
    function updateMagicHUD(){}
    profile.mode='survival';
    crew('joe').lv=crew('lin').lv=10;
    crew('joe').magic='shockwave';crew('lin').magic='frost';
    start();walls.fill(0);
    const living=liveUnits();
    for (const g of living) Object.assign(g.members[0],{x:31,y:32});
    const immune=[...Object.keys(enemyTypes).map(id=>spawn(id,{x:33,y:32},true)),
      ...[...bossMaps.keys()].map(id=>spawn(id,{x:33,y:32},false,true))];
    for(const e of immune)Object.assign(e,{state:'wind',timer:1});
    const before=clone(immune);
    withUnit(run.groups[1],()=>autoCast(living,{}));
    assert.equal(run.groups[1].magicReady.frost,undefined);
    const stray=Object.assign(spawn('stray',{x:34,y:32}),{state:'walk'});
    activeMagic=squadMagic(activeUnit().members);
    castMagic(0);
    assert.equal(stray.stunnedUntil,3);
    switchTeam(1);castMagic(0);
    assert.equal(stray.frozenUntil,9);
    assert.deepEqual(immune,before);
  `);
});

test('one Shockwave hits each target once even where living squads overlap',()=>{
  arena(`
    function updateMagicHUD(){}
    crew('joe').lv=10;
    start();walls.fill(0);
    activeMagic=squadMagic(activeUnit().members);
    for(const [i,g] of run.groups.entries()) Object.assign(g.members[0],{x:20+i*2,y:25});
    const ox=Object.assign(spawn('ox',{x:23.5,y:25}),{state:'dash',timer:1});
    const hp=ox.hp;
    castMagic(0);
    assert.deepEqual([ox.x,ox.hp,ox.state,ox.stunnedUntil],[20.5,hp,'rest',3]);
    const after=Object.assign(spawn('stray',{x:26,y:25}),{state:'rest',timer:8});
    tick(70);
    assert.equal(ox.x,20.5);
    assert.equal(after.stunnedUntil,undefined);
    assert.equal(after.x,26);
    assert.equal(restoreProfile(clone(profile)).run.enemies.find(e=>e.uid===ox.uid).stunnedUntil,3);
  `);
});

test('Frost freezes remote ordinary enemies for nine seconds and skips elites, bosses, shots and later spawns',()=>{
  arena(`
    function updateMagicHUD(){}
    profile.mode='survival';
    crew('joe').lv=crew('lin').lv=10;
    crew('joe').magic=crew('lin').magic='frost';
    start();
    walls.fill(0);
    activeMagic=squadMagic(activeUnit().members);
    castMagic(0);
    assert.equal(activeUnit().magicReady.frost,undefined);
    const boss=Object.assign(spawn('surveyor',{x:55,y:55},false,true),{state:'rest',timer:2});
    const elite=spawn('quill',{x:6,y:6},true);
    castMagic(0);
    assert.equal(activeUnit().magicReady.frost,undefined);
    const other=spawn('stray',{x:19,y:20});
    run.bullets.push({x:10,y:10,angle:0,life:2,source:'quill'});
    castMagic(0);
    switchTeam(1);
    castMagic(0);
    assert.equal(activeUnit().magicReady.frost,undefined);
    const fresh=spawn('stray',{x:25,y:21});
    tick(12);
    assert.ok(run.bullets[0].x>10);
    assert.ok(boss.timer<2 && !boss.frozenUntil);
    assert.ok(elite.timer<1 && !elite.frozenUntil);
    assert.equal(other.timer,1);
    assert.ok(fresh.timer<1 && !fresh.frozenUntil);
    castMagic(0);
    assert.equal(fresh.frozenUntil,run.t+9);
    profile=restoreProfile(clone(profile));run=profile.run;
    const restored=run.enemies.find(e=>e.uid===other.uid);
    tick(539);
    assert.equal(restored.timer,1);
    tick(2);
    assert.ok(restored.timer<1);
    assert.ok(valid(profile));
  `);
});

test('offscreen followers claim pickups for their own squad once, respecting walls and fallen squads',()=>{
  arena(`
    profile.defensePlan[1].ids=['kit','ash'];
    start();walls.fill(0);
    const [a,b,c]=run.groups;
    const f=b.members[1];
    Object.assign(f,{x:10.5,y:10.5});
    a.hp-=25; b.hp-=20;c.hp=0;
    const drop=type=>({type,x:f.x,y:f.y});
    run.drops=[drop('kit'),drop('locker'),{...drop('perk'),index:1},drop('resupply'),
      {...drop('locker'),x:c.members[0].x,y:c.members[0].y}];
    const previousAmmo=profile.supplies.ammo;
    collect();collect();
    assert.equal(a.hp,a.max-25);
    assert.equal(b.hp,b.max-5);
    assert.equal(b.buffs[1],1);
    assert.equal(a.buffs[1],0);
    assert.equal(run.scrap,lockerScrap);
    assert.ok(profile.supplies.ammo>previousAmmo);
    assert.equal(run.drops.length,1);
    b.buffs[5]=2;
    walls[10*64+11]=1;
    run.drops=[{x:12.5,y:10.5,type:'kit'}];
    collect();
    assert.equal(run.drops.length,1);
    walls[10*64+11]=0;
    collect();
    assert.equal(b.hp,b.max);
    assert.equal(run.drops.length,0);
  `);
});

test('an autopilot Rush covers every shooter in the same tick without spending any resources',()=>{
  arena(`
    for (const mode of ['story','survival']) {
      profile.mode=mode;
      for (const id of ['joe','lin','sana']) {
        crew(id).gear.splice(0,2,'rifle',null);
        crew(id).lv=10;
        crew(id).magic='rush';
      }
      profile.supplies=resourceMap(()=>0);
      profile.settings.holdFire=resourceMap(()=>true);
      start();walls.fill(0);
      const [a,b,c]=run.groups;
      Object.assign(b.members[0],{x:11,y:11});
      Object.assign(c.members[0],{x:52,y:52});
      Object.assign(spawn('ox',point(hero(),a.heading,3)),{state:'rest',timer:4});
      tick(1);
      assert.equal(a.members[0].shots[0],1);
      assert.ok(b.magicReady.rush>0 && !a.magicReady.rush && !c.magicReady.rush);
      assert.ok(liveUnits().every(g=>rushActive(g)));
      assert.equal(run.cargo.ammo.spent,0);
      const bad=clone(profile);
      bad.run.groups[0].rushUntil+=10;
      assert.ok(!valid(bad));
      assert.ok(valid(restoreProfile(clone(profile))));
    }
  `);
});
