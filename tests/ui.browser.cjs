// Run with Playwright and Chromium available: node --test tests/ui.browser.cjs
// GAME_URL can point at a local preview. CHROME_PATH can select an installed browser.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const target = process.env.GAME_URL || pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
});
after(async () => {
  await browser?.close();
});
async function session(t) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  p.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await p.close();
    assert.deepEqual(errors, []);
  });
  p.setDefaultTimeout(5000);
  await p.goto(target);
  await p.waitForSelector('#logo',{timeout:12000});
  await p.evaluate(async () => {
    await document.fonts.ready;
    profile.settings.muted = true;
    profile.scrap = 300;
    for (const id in people) profile.roster[id] = recruit(id);
    profile.clears.fill(1);
    writeFormation(profile.defensePlan[0], ['joe', 'moss', 'brick', 'sana', 'lin'].map((id, i) => ({
      id,
      ...(i ? ringOffset(((i - 1) * Math.PI) / 2) : { x: 0, y: 0 }),
    })));
    ['joe','moss','sana','brick','lin'].forEach((id,i) => (crew(id).magic = ['barrier','frost','mend','rush','shockwave'][i]));
    profile.bag = Object.keys(items);
    save();
  });
  const click = async action => {
    // Deployment is a Depot action. Navigate there first on a fresh page.
    if (action==='play' || action.startsWith('mode:')) {
      await p.waitForSelector('[data-act="depot"],[data-act="play"]',{state:'attached'});
      if (await p.locator('.title-menu').count()) {
        await click('depot');
        if (action.startsWith('mode:')) await click('depot:maps');
      }
    }
    await p.locator('[data-act="'+action+'"]').first().click();
  };
  return { p, click };
}

test('main menu has seven ordered actions and a keyboard guide that clears every button',async t=>{
  const {p,click}=await session(t);
  assert.deepEqual((await p.locator('.title-menu button').allTextContents()).map(x=>x.toUpperCase()),
    ['CONTINUE','NEW GAME','NEW GAME (ALL UNLOCKED)','EXPORT SAVE','IMPORT SAVE','FIELD MANUAL','SETTINGS']);
  assert.equal(await p.locator('.releaseVersion').innerText(),'v0.0.1');
  const stamp=p.getByRole('img',{name:'DEMO',exact:true});
  await stamp.waitFor();
  assert.ok(await stamp.evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return pixels.some((value,i)=>i%4===0 && value>200) &&
      getComputedStyle(c).pointerEvents==='none' && new DOMMatrix(getComputedStyle(c).transform).b<0;
  }));
  const labels=await p.locator('.keyboardGuide text').allTextContents();
  for(const name of ['PAUSE','MOVE','MAGICS','RESOURCES','SWITCH SQUAD','ESC',...'1234WASDUIOJKL<>']) assert.ok(labels.includes(name),name);
  for(const [width,height] of [[320,568],[390,844],[412,740],[568,320],[768,1024],[820,900],[900,650],[1024,600],[1280,720],[1366,768],[1920,1080],[2560,1080]]){
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.title button,.githubLink,.keyboardGuide,#logo,.releaseVersion,#demoStamp')];
      const problems=[];
      const version=$('screen').querySelector('.releaseVersion').getBoundingClientRect();
      const logo=$('logo').getBoundingClientRect();
      const mark=$('demoStamp').getBoundingClientRect();
      if(mark.left<=logo.left || mark.left>=logo.right || mark.top<logo.top || mark.bottom>logo.bottom)
        problems.push('stamp positioning');
      if(Math.abs(version.left-logo.left)>1 || version.bottom>logo.top) problems.push('version alignment');
      for (const [i,a] of nodes.entries()){
        const r=a.getBoundingClientRect();
        if (r.left<0 || r.top<0 || r.bottom>innerHeight+1 || r.right>innerWidth+1 ||
            (a.tagName==='BUTTON' && a.scrollWidth>a.clientWidth+1)) problems.push([i,'overflow']);
        for(const b of nodes.slice(i+1)){
          if(a.id==='logo' && b.id==='demoStamp') continue;
          const q=b.getBoundingClientRect();
          if (r.left<q.right && r.right>q.left && r.top<q.bottom && r.bottom>q.top) problems.push([i,nodes.indexOf(b)]);
        }
      }
      return problems;
    });
    assert.deepEqual(issues,[],width+'x'+height+JSON.stringify(issues));
  }
  await click('guide');await p.keyboard.press('Escape');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(()=>[page,tab,profile.run]),['depot','squad',null]);
});

test('GitHub opens the project in a separate tab and leaves the game on the main menu',async t=>{
  const {p}=await session(t);
  const url='https://github.com/chickeyton/game-back2back';
  const link=p.getByRole('link',{name:'GitHub',exact:true});
  assert.equal(await link.getAttribute('href'),url);
  await p.context().route(url,route=>route.fulfill({status:200,body:'Repository'}));
  const [tab]=await Promise.all([p.waitForEvent('popup'),link.click()]);
  await tab.waitForURL(url);
  assert.ok(await tab.evaluate(()=>!window.opener));
  await tab.close();
  assert.ok(await p.evaluate(()=>page==='title' && !profile.run));
});

test('new campaigns, cancel, all unlocked, file export and replacement round-trip through Continue',async t=>{
  const {p,click}=await session(t);
  const inDepot=async()=>assert.deepEqual(await p.evaluate(()=>[page,tab,profile.run,valid(profile)]),['depot','squad',null,true]);
  await click('new:normal');await click('close');
  await click('depot');await inDepot();
  assert.equal(await p.evaluate(()=>profile.scrap),300);
  await click('depot:shop');await click('title');
  await click('new:unlocked');await click('begin:unlocked');await inDepot();
  assert.ok(await p.evaluate(()=>profile.allUnlocked && chapters.every(i=>mapOpen(i)) &&
    profile.clears.every(n=>!n) && profile.best.every(n=>!n) && profile.scrap===0 &&
    Object.keys(people).every(id=>crew(id)?.lv===10) && Object.keys(items).every(id=>profile.bag.includes(id)) &&
    profile.activeSquad===0 && occupiedSquads()===3 && team()[0].id==='joe'));
  const lineups=await p.evaluate(()=>profile.defensePlan.map(post=>post.ids));
  assert.deepEqual(lineups,[['joe','brick','sana','moss','lin'],['kit','slag','relay','tess'],['vale','flint','unit6','ash']]);
  assert.deepEqual(lineups.flat().sort(),await p.evaluate(()=>Object.keys(people).sort()));
  const gear=await p.evaluate(()=>Object.values(profile.roster).map(c=>c.gear));
  assert.ok(gear.every(loadout=>loadout.length===6 && loadout.every(Boolean)));
  await click('depot:maps');await click('map:8');await click('mode:survival');await click('map:7');
  await click('title');
  const [download]=await Promise.all([p.waitForEvent('download'),click('export')]);
  const file=await download.path();
  const data=JSON.parse(require('node:fs').readFileSync(file,'utf8'));
  assert.equal(data.run,null);
  assert.ok(data.allUnlocked);
  assert.deepEqual(data.defensePlan.map(post=>post.ids),lineups);
  await click('new:normal');await click('begin:normal');await inDepot();
  assert.ok(await p.evaluate(()=>!profile.allUnlocked && team()[0].id==='joe' && crew('joe').lv===1 &&
    profile.bag.length===0 && occupiedSquads()===1 && Object.keys(profile.roster).length===1 && !mapOpen(0) && profile.map===3));
  await click('title');
  const importFile=async input=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('import')]);
    await chooser.setFiles(input);await p.locator('dialog[open]').waitFor();
  };
  await importFile({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('not JSON')});
  assert.match(await p.locator('dialog h2').innerText(),/invalid save/i);await click('close');
  await importFile(file);await p.getByRole('button',{name:'Cancel'}).click();
  assert.equal(await p.evaluate(()=>profile.allUnlocked),false);
  await importFile(file);await click('confirmImport');
  await p.reload();await p.waitForSelector('#logo');await click('depot');await inDepot();
  assert.ok(await p.evaluate(()=>profile.allUnlocked && profile.mode==='survival' && profile.map===7 && crew('lin').lv===10));
  assert.deepEqual(await p.evaluate(()=>profile.defensePlan.map(post=>post.ids)),lineups);
  assert.deepEqual(await p.evaluate(()=>Object.values(profile.roster).map(c=>c.gear)),gear);
});

for(const exit of ['title','reload']) test('unfinished fight discarded on '+exit+' without losing Depot progress or control settings',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  const before=await p.evaluate(()=>[profile.supplies,profile.scrap,crew('joe').xp,profile.bag,profile.clears]);
  await click('play');
  await p.evaluate(()=>{
    stopFrames();
    run.t=19;run.scrap=310;run.kills=26;run.loot=['axe'];
    profile.supplies.ammo-=7;run.cargo.ammo.spent+=7;
    resupply(run);save();
  });
  await click('holdFire:ammo');await click('pause');
  await click('settings');
  assert.equal(await p.locator('dialog [data-act=export],dialog [data-act=import]').count(),0);
  await click('close');
  const stored=await p.evaluate(()=>new Promise(resolve=>{
    if(!db) return resolve(JSON.parse(localStorage.getItem(pendingSaveKey)??localStorage.getItem(saveKey)));
    const q=db.transaction('profile').objectStore('profile').get('current');
    q.onsuccess=()=>resolve(q.result);
  }));
  assert.equal(stored.run,null);assert.deepEqual(stored.supplies,before[0]);
  if(exit==='title') await click('title');else await p.reload();
  await p.waitForSelector('#logo');await click('depot');
  assert.deepEqual(await p.evaluate(()=>[page,tab,profile.run,profile.settings.holdFire.ammo]),['depot','squad',null,true]);
  assert.deepEqual(await p.evaluate(()=>[profile.supplies,profile.scrap,crew('joe').xp,profile.bag,profile.clears]),before);
  await click('play');
  assert.ok(await p.evaluate(()=>run.t<2 && !run.loot.length && !run.kills));
});

test('an older suspended import keeps the formation but discards the fight and rolls back ammo',async t=>{
  const {p,click}=await session(t);
  const old=await p.evaluate(()=>{
    const before=profile.supplies.ammo;
    profile.map=4;deploy();stopFrames();
    run.t=23;
    run.beacon.hp=9;
    run.kills=15;
    profile.supplies.ammo-=12;
    run.cargo.ammo.spent=12;
    const copy=clone(profile);
    delete copy.allUnlocked;
    pause();
    return {copy,before};
  });
  await click('title');
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('import')]);
  await chooser.setFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old.copy))});
  await click('confirmImport');
  await click('depot');
  assert.deepEqual(await p.evaluate(()=>[page,tab,profile.map,profile.supplies.ammo,profile.run,team().length]),['depot','squad',4,old.before,null,5]);
  await click('play');
  assert.ok(await p.evaluate(()=>run.beacon.hp===300 && run.t<2 && run.kills===0));
});

test('all unlocked starts on a fresh install and deploys three full rosters on every Story map',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{profile=newProfile();title()});
  await click('new:unlocked');
  assert.deepEqual(await p.evaluate(()=>[page,tab,selected,crew('joe').lv]),['depot','squad','joe',10]);
  await click('depot:maps');
  for(const i of [3,0,4,1,5,2,6,7,8]){
    await click('map:'+i);
    assert.match(await p.locator('.briefing').innerText(),/all maps unlocked/i);
    await click('play');
    await p.waitForFunction(()=>run.t>0 && page==='combat');
    assert.ok(await p.evaluate(()=>valid(profile) && run.active===0 && liveUnits().length===3 &&
      run.groups.every((g,i)=>g.members[0].id===['joe','kit','vale'][i] &&
        g.members.every(f=>crew(f.id).lv===10)) && supplyMembers(run).length===13));
    await click('pause');await click('title');await click('depot');await click('depot:maps');
  }
  assert.ok(await p.evaluate(()=>!profile.run && profile.allUnlocked && profile.clears.every(v=>v===0)));
});

test('all-unlocked squads stay editable across Continue and reset only with a new campaign',async t=>{
  const {p,click}=await session(t);
  await click('new:unlocked');await click('begin:unlocked');
  await click('squad:pick:2');await click('squad:disband:2');await click('squad:release:2');
  await click('title');await click('depot');
  assert.ok(await p.evaluate(()=>valid(profile) && occupiedSquads()===2 && squadOf('vale')===-1));
  await click('title');await click('new:unlocked');await click('begin:unlocked');
  await click('squad:pick:1');await click('depot:maps');await click('mode:survival');await click('play');
  await p.waitForFunction(()=>page==='combat' && run.t>0);
  assert.deepEqual(await p.evaluate(()=>[run.survival,hero().id,liveUnits().map(g=>g.members.length),valid(profile)]),
    [true,'kit',[5,4,4],true]);
});

test('fight outcome waits for OK, Enter or Space and settles rewards only once',async t=>{
  const {p,click}=await session(t);
  for (const [action,cause,expected] of [['Enter','win',/45-second drill/],['Space','defeat',/Joe took the final hit/],['OK','retreat',/Depot/]]) {
    await click('play');
    const settled=await p.evaluate(outcome=>{
      stopFrames();
      run.t=outcome==='win'?45:14;
      run.kills=6;run.scrap=18;run.lastHit='joe';run.cause='stray';
      finish(outcome);finish(outcome);
      return [profile.scrap,crew('joe').xp,profile.bag.length,profile.clears[3],run.t];
    },cause);
    assert.match(await p.locator('#outcomeReason').textContent(),expected);
    await p.keyboard.press('Escape');await p.keyboard.press('a');
    await p.keyboard.press('u');await p.keyboard.press('1');
    await p.mouse.click(6,6);
    await p.waitForTimeout(480);
    assert.ok(await p.evaluate(()=>page==='outcome' && !field.hidden && !profile.run && !document.querySelector('.debriefGrid')));
    if(action==='OK') await click('acknowledge');else await p.keyboard.press(action);
    await p.keyboard.press('Enter');
    assert.equal(await p.locator('.debriefGrid').count(),1);
    assert.deepEqual(await p.evaluate(()=>[profile.scrap,crew('joe').xp,profile.bag.length,profile.clears[3],run.t]),settled);
  }
});

test('a bus loss explains the failure and fits a short window with reduced motion',async t=>{
  const {p,click}=await session(t);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.setViewportSize({width:568,height:320});
  await p.evaluate(()=>{profile.map=7;deploy();stopFrames();run.beacon.hp=0;stepGame(1/60)});
  assert.match(await p.locator('#outcomeReason').textContent(),/repairs were complete/);
  assert.ok(await p.evaluate(()=>{
    const box=document.querySelector('.outcomeBand').getBoundingClientRect();
    return box.top>=0 && box.bottom<=innerHeight && !document.querySelector('.outcome').getAnimations({subtree:true}).length;
  }));
  await click('acknowledge');
  assert.equal(await p.evaluate(()=>page),'results');
});

test('a missing mission script is retried before deployment and failed downloads leave the save intact', async t => {
  const {p,click} = await session(t);
  await p.evaluate(() => {
    profile.map=2;

    profile.scrap=799;
    save();
  });
  let retry=false;
  await p.route('**/missions.js*',route => {
    const url = new URL(route.request().url());
    return retry && url.searchParams.has('retry') ? route.continue() : route.abort('failed');
  });
  await p.reload();
  await p.locator('#loading.failed').waitFor();
  assert.equal(await p.locator('[data-act="play"]').count(),0);
  retry=true;
  await p.getByRole('link',{name:'Reload game'}).click();
  await click('play');
  await p.waitForFunction(() => run.t>1);
  assert.ok(await p.evaluate(() => profile.map===2 && profile.scrap===799 && valid(profile)));
});

test('Start game runs on a fresh profile without Array.findLast and responds to movement', async t => {
  const {p,click} = await session(t);
  await p.evaluate(() => {
    profile = newProfile();
    title();
    delete Array.prototype.findLast;
  });
  await click('play');
  await p.keyboard.down('d');
  await p.waitForFunction(() => run.t > 1 && hero().x > 32 && run.wave > 0, null, {polling:50});
  await p.keyboard.up('d');
  assert.notEqual(await p.locator('#clock').innerText(),'00:00');
  assert.ok(await p.evaluate(() => valid(profile)));
});

test('Survey Tower at 10× starts and resumes with a full Alpha and two other squads', async t => {
  const {p,click} = await session(t);
  await p.evaluate(() => {
    const weapons = {sana:['mg','pistol'],relay:['sonic','sabre'],lin:['smg','pistol'],
      unit6:['flamer','pistol'],moss:['shield','hammer'],tess:['amr','bat'],vale:['shotgun','pistol']};
    for (const [id,gear] of Object.entries(weapons)) crew(id).gear.splice(0,2,...gear);
    profile.defensePlan=positions.map((post,i)=>({...post,ids:[Object.keys(weapons),['joe'],['kit','slag','ash']][i]}));
    profile.map=2;

    profile.density=10;
    profile.settings.muted=false;
    profile.settings.holdFire.cells=true;
  });
  await click('depot');
  await click('play');
  await p.waitForFunction(() => run.t>1 && run.enemies.length>0);
  await click('pause');
  const time = await p.evaluate(() => run.t);
  await click('title');
  await p.reload();
  await click('play');
  await p.waitForFunction(t => run.t > t + 1,time);
  assert.ok(await p.evaluate(() => hero().id==='sana' && activeUnit().members.length===7 && liveUnits().length===3 && valid(profile)));
});

test('a missed animation callback at deployment recovers and the fallback respects pause', async t => {
  const {p,click} = await session(t);
  await p.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.savedRequest = request;
    window.requestAnimationFrame = fn => fn.name === 'advance' ? request(() => {}) : request(fn);
  });
  await click('play');
  await p.waitForFunction(() => run.t>1,null,{polling:50});
  await click('pause');
  const time = await p.evaluate(() => run.t);
  await p.evaluate(() => new Promise(done=>setTimeout(done,120)));
  assert.equal(await p.evaluate(() => run.t),time);
  await p.evaluate(() => {window.requestAnimationFrame=window.savedRequest});
  await p.locator('#resumeRun').click();
  await p.waitForFunction(t => run.t>t+0.2,time);
  assert.ok(await p.evaluate(() => page==='combat' && valid(profile)));
});

test('a failed first draw retries once and offers recovery if drawing remains unavailable', async t => {
  const {p,click} = await session(t);
  await p.evaluate(() => {
    const draw = render;
    let attempts = 0;
    render = () => {
      if (!attempts++) throw Error('temporary display failure');
      draw();
    };
  });
  await click('play');
  await p.waitForFunction(() => run.t > 0.2);
  await click('pause');
  const before = await p.evaluate(() => {
    window.normalDraw = render;
    render = () => {throw Error('persistent display failure')};
    return [run.t,profile.supplies,run.seed];
  });
  await p.locator('#resumeRun').click();
  await p.getByRole('heading',{name:'Fight paused'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>[run.t,profile.supplies,run.seed]),before);
  await p.evaluate(()=>{render=window.normalDraw});
  await p.getByRole('button',{name:'Retry'}).click();
  await p.waitForFunction(t => run.t > t+0.2,before[0]);
});

test('Back to Back uses the new title and export name with an independent story save', async (t) => {
  const { p, click } = await session(t);
  assert.equal(await p.title(), 'Back to Back');
  assert.equal(await p.locator('#logo').getAttribute('aria-label'), 'Back to Back');
  assert.equal(await p.evaluate(() => saveKey), 'back-to-back-story-v1');
  await click('settings');
  assert.equal(await p.locator('dialog [data-act=export],dialog [data-act=import]').count(),0);
  await click('close');
  const [file] = await Promise.all([p.waitForEvent('download'), click('export')]);
  assert.match(file.suggestedFilename(), /^Back-to-Back-\d{4}-\d{2}-\d{2}\.json$/);
});

test('the magic menu stays accessible while the assigned spell stays hidden until level 10', async t => {
  const {p,click}=await session(t);
  await p.evaluate(()=>crew('lin').lv=9);
  await click('depot');
  for (const id of ['joe','moss','sana','lin']) {
    await click('select:'+id);
    assert.equal(await p.locator('.magicSlot span').innerText(),'');
    assert.equal(await p.locator('.magicSlot svg').count(),0);
    await click('magic');
    assert.equal(await p.locator('[data-act="spell:mend"]').count(),Number(id==='sana'));
    assert.equal(await p.locator('[data-act="spell:turret"]').count(),Number(id==='lin'));
    if(id==='lin') await click('spell:turret');
    else await click('close');
  }
  assert.equal(await p.locator('.magicSlot span').innerText(),'');
  assert.equal(await p.locator('.magicPreview').innerText(),'');
  await click('play');
  await p.keyboard.press('o');
  assert.ok(await p.evaluate(()=>!run.turrets.length && !activeMagic.length));
  await p.evaluate(()=>{stopFrames();crew('lin').xp=xpCost(9)*xpUnits-1;run.kills=5;finish('retreat')});
  await click('acknowledge');
  assert.match(await p.locator('.debriefRight').textContent(),/Lin ↑ Lv 10/i);
  await click('depot');
  await click('select:lin');
  assert.match(await p.locator('.magicSlot').innerText(),/sentry/i);
  assert.match(await p.locator('.magicPreview').innerText(),/sentry/i);
  await click('play');
  await p.keyboard.press('o');
  await p.waitForFunction(()=>run.turrets[0]?.hp>0);
});

test('leadership previews switch on promotion and match the deployed and resumed squad', async (t) => {
  const { p, click } = await session(t);
  await click('depot');
  const active = p.locator('.grid .leading');
  assert.match(await active.innerText(), /Coordinated Fire/);
  await click('select:brick');
  assert.match(await p.locator('.candidate').innerText(), /Defensive Formation/);
  assert.match(await active.innerText(), /Coordinated Fire/);
  await click('lead');
  assert.match(await active.innerText(), /Defensive Formation/);
  assert.equal(await p.evaluate(() => stats(crew('joe')).defense),18);
  await click('select:moss');
  await click('lead');
  assert.match(await active.innerText(), /Primal Strength/);
  assert.equal(await p.evaluate(() => stats(crew('joe')).defense),14);
  await click('select:relay');
  await click('toggle');
  assert.match(await p.locator('.candidate').innerText(), /Tactical Mobility/);
  await click('lead');
  assert.match(await active.innerText(), /Tactical Mobility/);
  assert.match(await p.locator('.grid').innerText(), /Turn speed 140°\/s/i);
  await click('play');
  await click('pause');
  assert.match(await p.locator('dialog[open] .leading').innerText(), /Tactical Mobility/);
  assert.equal(await p.evaluate(() => run.members.find(m => m.id === 'joe').attrs.defense),10);
  await click('title');
  await p.reload();
  await p.waitForSelector('#logo');
  await click('play');
  await click('pause');
  assert.match(await p.locator('dialog[open] .leading').innerText(), /Tactical Mobility/);
});

test('six followers deploy facing right, reload safely and split one kill exactly seven ways', async (t) => {
  const { p, click } = await session(t);
  await click('depot');
  for (const id of ['unit6', 'relay']) {
    await click('select:' + id);
    await click('toggle');
  }
  assert.equal(await p.evaluate(() => team().length), 7);
  assert.match(await p.locator('body').innerText(), /Turn speed 90°\/s/i);
  await click('play');
  await click('pause');
  assert.deepEqual(await p.evaluate(() => [run.heading, run.formationRotation, run.members.length, valid(profile)]), [0,0,7,true]);
  await click('title');
  await p.reload();
  await p.waitForSelector('#logo');
  await click('play');
  await p.evaluate(() => {
    run.kills = 1;
    finish('retire');
    // Let the queued debrief write commit before forcing a page reload.
    if (db) return new Promise((resolve, reject) => {
      const tx = db.transaction('profile', 'readonly');
      tx.objectStore('profile').get('current');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  });
  await p.reload();
  await p.waitForSelector('#logo');
  assert.deepEqual(await p.evaluate(() => team().map(m => crew(m.id).xp)), Array(7).fill(60));
});

test('Shockwave pushes ordinary enemies, respects cover and clears only enemy shots in range', async (t) => {
  const { p, click } = await session(t);
  await p.evaluate(()=>crew('lin').lv=10);
  await click('play');
  const result = await p.evaluate(() => {
    stopFrames();
    walls.fill(0);
    Object.assign(hero(), {x:32.5, y:32.5});
    run.enemies = [];
    const target = (x, y, extra = {}) => Object.assign(spawn('stray', {x, y}), {state:'walk', hp:1}, extra);
    const targets = [
      target(38.5,32.5), target(30.5,32.5), target(38.51,32.5), target(32.5,28.5),
      target(32.5,31.5), target(33,33,{elite:true}), target(33,32,{boss:true}), target(31,32,{state:'spawn'}),
    ];
    walls[29*64+32] = 1;
    run.bullets = [
      {x:33, y:33, angle:0, life:1, source:'quill'},
      {x:38.5, y:32.5, angle:0, life:1, source:'conductor'},
      {x:38.51, y:32.5, angle:0, life:1, source:'quill'},
    ];
    const friendly = {owner:'joe', key:'rifle', rounds:[{x:33,y:33,a:0,struck:[]}]};
    run.salvos = [friendly];
    const index = activeMagic.findIndex(s => s.key === 'shockwave');
    castMagic(index);
    castMagic(index);
    return {
      stunned: targets.map(e=>e.stunnedUntil===run.t+3), positions: targets.map(e => [e.x,e.y]), hp: targets.map(e => e.hp),
      shots: run.bullets.map(b => b.x), friendly:run.salvos[0] === friendly,
      record: run.magicRecord, kills: run.kills,
      remaining: magicRemaining('shockwave'), label: document.querySelector('#cast-shockwave b').textContent,
    };
  });
  const [right, left, outside, hidden, pinned, elite, boss, spawning] = result.positions;
  assert.deepEqual([right,left,outside,hidden], [[41.5,32.5],[27.5,32.5],[38.51,32.5],[32.5,28.5]]);
  assert.deepEqual(result.stunned,[true,true,false,false,true,false,false,false]);
  assert.ok(pinned[1] > 30 && pinned[1] < 31.5);
  assert.deepEqual([elite,boss,spawning], [[33,33],[33,32],[31,32]]);
  assert.ok(result.hp.every(hp => hp === 1));
  assert.deepEqual(result.record, {damage:0,kills:0});
  assert.equal(result.kills, 0);
  assert.deepEqual(result.shots, [38.51]);
  assert.equal(result.friendly, true);
  assert.ok(Math.abs(result.remaining - 15) < 1e-8);
  assert.equal(result.label, 'Active 3s');
});

test('Shockwave stuns once and leaves late enemies and shots alone after a reload', async (t) => {
  const { p, click } = await session(t);
  await p.evaluate(()=>crew('lin').lv=10);
  await click('play');
  const result = await p.evaluate(() => {
    walls.fill(0);
    run.enemies = [];
    run.wave = 1;
    Object.assign(hero(), { x:32, y:32 });
    for (const f of run.members) f.timers = [10,10];
    const enemy = spawn('ox', {x:34,y:32});
    Object.assign(enemy, {state:'wind', timer:0.1, hp:1});
    const advance = frames => {
      for (let i=0; i<frames; i++) stepGame(1/60);
      updateMagicHUD();
    };
    const status = () => document.querySelector('#cast-shockwave b').textContent;
    castMagic(activeMagic.findIndex(s => s.key === 'shockwave'));
    const positions = [enemy.x];
    advance(59);
    positions.push(enemy.x);
    run.bullets=[{x:30,y:36,angle:0,life:2,source:'quill'}];
    advance(1);
    const kept=run.bullets.length;
    run.bullets=[];
    positions.push(enemy.x);
    advance(30);
    profile = restoreProfile(clone(profile));
    run = profile.run;
    const restored = run.enemies[0];
    const mid = status(), stunned=restored.stunnedUntil>run.t && restored.state==='rest';
    hero().x = 38;
    advance(29);
    positions.push(restored.x);
    advance(1);
    positions.push(restored.x);
    const late = spawn('ox', {x:41,y:32});
    Object.assign(late, {state:'rest', timer:10, hp:1});
    advance(60);
    const end = status();
    advance(60);
    positions.push(restored.x,late.x);
    return {kept,stunned,lateStun:!!late.stunnedUntil,positions,mid,end,hp:[restored.hp,late.hp],until:run.shockwaveUntil};
  });
  assert.deepEqual(result, {
    kept:1,stunned:true,lateStun:false,positions:[37,37,37,37,37,37,41], mid:'Active 2s', end:'12s', hp:[1,1], until:0,
  });
});

test('locked duplicates do not shorten cooldown and saving preserves the timer', async t => {
  const {p,click}=await session(t);
  await p.evaluate(()=>team().forEach((m,i)=>Object.assign(crew(m.id),{lv:i<2?10:9,magic:'shockwave'})));
  await click('play');
  assert.deepEqual(await p.evaluate(()=>{
    castMagic(0);
    const t=magicRemaining('shockwave');
    run.t+=3;
    return [activeMagic[0].count,t,restoreProfile(clone(profile)).run.magicReady.shockwave-run.t];
  }),[2,7.5,4.5]);
});

test('bullet aim has no visible warning, while bullets and other attacks stay visible', async (t) => {
  const { p, click } = await session(t);
  await click('play');
  const differences = await p.evaluate(() => {
    stopFrames();
    run.enemies = [];
    const e = spawn('quill', { x: 38, y: 32 });
    e.aim = Math.PI;
    function frame(state) {
      e.state = state;
      render();
      return ctx.canvas.toDataURL();
    }
    const changes = (state) => frame('rest') !== frame(state);
    const visible = { quill: changes('aim') };
    e.x = 56;
    visible.offscreen = changes('aim');
    e.x = 38;
    e.elite = true;
    visible.elite = changes('aim');
    Object.assign(e, { id: 'conductor', elite: false, boss: true });
    warnCharge(e, hero());
    visible.boss = changes('aim');
    visible.charge = changes('wind');
    Object.assign(e, { circles: [center], lines: [0], origin: center });
    visible.cast = changes('cast');
    const before = frame('rest');
    run.bullets.push({ x: 36, y: 32, angle: Math.PI, life: 3, source: 'quill' });
    visible.bullet = before !== frame('rest');
    return visible;
  });
  assert.deepEqual(differences, {
    quill: false, offscreen: false, elite: false, boss: false, charge: true, cast: true, bullet: true,
  });
});

for (const weapon of ['flamer','molotov']) test('Bravo sees all fuel before and after explicitly equipping '+weapon, async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{
    profile.defensePlan=positions.map((pos,i)=>({...pos,ids:[['joe','tess','kit'][i]]}));
    profile.activeSquad=1;
    crew('tess').gear.splice(0,2,'shotgun','pistol');
    crew('vale').gear[0]='molotov';
    profile.bag=['flamer'];
    profile.supplies.fuel=369;
    selected='vale';
    save();
  });
  await click('depot');
  await click('depot:shop');
  const loadout=()=>p.evaluate(()=>[profile.defensePlan,profile.bag,profile.roster,profile.activeSquad]);
  const before=await loadout();
  await click('supply:fuel');
  const card=p.locator('.supplyPack').filter({has:p.locator('[data-act="supply:fuel"]')});
  assert.match(await card.innerText(),/469[\s\S]*Bravo has no matching weapon/i);
  await click('supplyGear:fuel');
  const panel=p.locator('dialog');
  assert.match(await panel.innerText(),/Vale · Reserve/i);
  assert.match(await panel.innerText(),/Flamethrower/i);
  await click('close');
  assert.deepEqual(await loadout(),before);
  await click('play');
  await click('pause');
  assert.match(await panel.innerText(),/Fuel\s+0\s+0\s+469/i);
  assert.equal(await p.evaluate(()=>profile.supplies.fuel),469);
  await click('retire');await click('acknowledge');
  await click('depot');
  await click('depot:shop');
  await click('supplyGear:fuel');
  await click(weapon==='flamer'?'equip:0':'swap:vale:0');
  assert.match(await card.innerText(),/Bravo uses this supply/i);
  await click('play');
  const result=await p.evaluate(()=>{
    stopFrames();
    walls.fill(0);
    run.enemies=[];
    const f=hero();
    const e=Object.assign(spawn('ox',point(f,run.heading,2)),{state:'walk',hp:1000,max:1000});
    withUnit(activeUnit(),()=>{
      volley(f,1);
      for(let i=0;i<90;i++) advanceShots(1/60);
    });
    render();
    return [f.id,crew(f.id).gear[0],profile.supplies.fuel,run.cargo.fuel.spent,e.hp<1000,
      document.querySelector('#supplyHUD [data-type=fuel] b').innerText];
  });
  assert.deepEqual(result,['tess',weapon,weapon==='flamer'?468:459,weapon==='flamer'?1:10,true,weapon==='flamer'?'468':'459']);
});

test('resource switches and 1 2 3 4 persist between fights and work in Defense',async t=>{
  const {p,click}=await session(t);
  const pressed=k=>p.locator('[data-type="'+k+'"].fireToggle').getAttribute('aria-pressed');
  await click('play');
  for(const [k,key] of [['ammo','1'],['explosives','2'],['fuel','3'],['cells','4']]){
    assert.equal(await pressed(k),'false');
    assert.equal(await p.locator('[data-type="'+k+'"] kbd').innerText(),key.toUpperCase());
    await p.keyboard.down(key);
    await p.keyboard.down(key);
    await p.keyboard.up(key);
    assert.equal(await pressed(k),'true');
  }
  await click('holdFire:ammo');
  assert.equal(await pressed('ammo'),'false');
  await click('pause');
  await p.keyboard.press('2');
  assert.equal(await pressed('explosives'),'true');
  await click('retire');await click('acknowledge');
  await p.reload();
  await p.waitForSelector('#logo');
  await click('play');
  assert.equal(await pressed('ammo'),'false');
  for(const k of ['explosives','fuel','cells']) assert.equal(await pressed(k),'true');
  await click('pause');
  await click('retire');await click('acknowledge');
  await click('depot');
  await click('depot:maps');await click('map:4');await click('play');
  assert.equal(await pressed('fuel'),'true');
  await p.keyboard.press('3');
  assert.equal(await pressed('fuel'),'false');

  await click('holdFire:cells');
  assert.equal(await pressed('cells'),'false');
  assert.equal(await pressed('explosives'),'true');
});

test('a pistol-only squad sees all balances and the shop offers the new rifle lineup',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{
    writeFormation(profile.defensePlan[0],[{id:'lin',x:0,y:0}]);
    selected='lin';
  });
  await click('depot');
  assert.match(await p.locator('.loadPreview').innerText(),/No supplies required/i);
  await click('depot:shop');
  const row=id=>p.locator('.item').filter({has:p.locator('[data-act="buy:'+id+'"]')});
  assert.match(await row('pistol').innerText(),/No supply cost/i);
  assert.match(await row('rifle').innerText(),/Hunting rifle/i);
  assert.match(await row('assault').innerText(),/Assault rifle[\s\S]*3-round burst/i);
  assert.equal(await row('machine').count(),0);
  assert.equal(await row('burstShotgun').count(),0);
  const card=row('assault');
  assert.match(await card.innerText(),/2 ammo \/ burst/i);
  assert.equal(await card.locator('details small').isVisible(),false);
  await card.locator('summary').click();
  assert.match(await card.locator('details small').innerText(),/11 DMG/i);
  await click('play');
  assert.equal(await p.locator('#supplyHUD [data-type]').count(),4);
  assert.equal(await p.locator('#supplyHUD [data-type=ammo] b').innerText(),'150');
  assert.deepEqual(await p.evaluate(()=>[profile.supplies.ammo,run.cargo.ammo.spent]),[150,0]);
});

test('purchased and scavenged supplies persist through retirement without any resale action',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  await click('depot:shop');
  const ammo=p.locator('[data-act="supply:ammo"]');
  assert.equal(await ammo.innerText(),'+100 · 11 SC');
  await click('supply:ammo');
  assert.equal(await ammo.innerText(),'+100 · 12 SC');
  assert.equal(await p.locator('.supplyShop [data-act^="sell:"]').count(),0);
  await click('play');
  const snapshot=await p.evaluate(()=>{
    stopFrames();
    run.t=29.99;
    run.wave=99;
    run.enemies=[];
    stepGame(1/60);
    const box=run.drops.find(d=>d.type==='resupply');
    const a=run.cargo.ammo;
    profile.supplies.ammo=0;
    Object.assign(hero(),{x:box.x,y:box.y});
    stepGame(1/60);
    render();
    return [a.found,document.querySelector('#supplyHUD [data-type=ammo] b').textContent,profile.scrap];
  });
  assert.deepEqual(snapshot,[100,'100',289]);
  await click('pause');
  await click('retire');await click('acknowledge');
  await p.reload();
  await p.waitForSelector('#logo');
  assert.deepEqual(await p.evaluate(()=>[profile.supplies.ammo,valid(profile)]),[100,true]);
  await click('depot');
  await click('depot:shop');
  assert.equal(await ammo.innerText(),'+100 · 11 SC');
  assert.ok(await p.evaluate(()=>profile.bag.every(k=>!Object.hasOwn(resources,k))));
});

test('training pays only scrap and a boss win stores exactly one equipment drop', async (t) => {
  const { p, click } = await session(t);
  await click('play');
  const outcome = await p.evaluate(() => {
    const before = profile.bag.length;
    Object.assign(hero(), run.drops.find((d) => d.type === 'locker'));
    collect();
    run.t = 45;
    stepGame(1 / 60);
    acknowledgeOutcome();
    const training = [page, profile.scrap, profile.bag.length - before];
    selectMap(0);
    deploy();
    spawn('conductor', center, false, true).hp = 0;
    stepGame(1 / 60);
    acknowledgeOutcome();
    return [training, page, profile.scrap, profile.bag.length - before, maps[0].loot.includes(profile.bag.at(-1))];
  });
  assert.deepEqual(outcome, [['results', 355, 0], 'results', 405, 1, true]);
});

test('pause, settings, close and Escape return to the correct screen', async (t) => {
  const { p, click } = await session(t);
  await click('play');
  await p.keyboard.press('Escape');
  await click('settings');
  await click('close');
  assert.equal(await p.locator('#resumeRun').isVisible(), true);
  await click('close');
  assert.equal(await p.evaluate(() => page === 'combat' && !modal.open), true);
  await click('pause');
  await click('settings');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#resumeRun').isVisible(), true);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => page === 'combat' && !modal.open), true);
});

test('story map selection shows all nine chapters, objectives and a stable preview', async t=>{
  const {p,click}=await session(t);

  await click('depot');
  await click('depot:maps');
  assert.equal(await p.locator('[data-act^="map:"]').count(),9);
  assert.equal(await p.locator('#missionGoal,.mapTabs').count(),0);
  const images=new Set();
  for(const index of [3,0,4,1,5,2,6,7,8]){
    await click('map:'+index);
    assert.ok(await p.evaluate(()=>document.querySelector('.briefing').textContent.includes(maps[profile.map].objective)));
    images.add(await p.locator('#layout').evaluate(c=>c.toDataURL()));
  }
  assert.equal(images.size,9);
  await click('play');
  await p.waitForFunction(()=>run.t>0.2);
  assert.ok(await p.evaluate(()=>profile.map===8 && run.targets.length===1 && valid(profile)));
});
test('a sixth follower fits the tightest available gap and promotion keeps the positions', async (t) => {
  const { p, click } = await session(t);
  await p.evaluate(() => {
    const squad=team();
    squad.push({id:'unit6', ...ringOffset(0)});
    squad.slice(1).forEach((f,i) => Object.assign(f,ringOffset(i*TAU/5)));
    writeFormation(selectedPost(),squad);
  });
  await click('depot');
  await click('select:relay');
  await click('toggle');
  const before = await p.evaluate(() => team().map(({x,y}) => [x,y]));
  assert.equal(before.length,7);
  await click('lead');
  assert.deepEqual(await p.evaluate(() => team().map(({x,y}) => [x,y])), before);
  assert.equal(await p.evaluate(() => team()[0].id), 'relay');
  assert.ok(await p.evaluate(() => team().slice(1).every(f =>
    team().slice(1).every(g => f.id === g.id || Math.abs(deltaAngle(bearing(f)-bearing(g))) >= Math.PI/5-1e-9)
  )));
});

test('dragging around the scaled formation ring persists after reload', async (t) => {
  const { p, click } = await session(t);
  await click('depot');
  const fixed = await p.evaluate(() => team().slice(2));
  for (const [width, height, angle, expected] of [
    [1366, 768, 0.65, 0.65],
    [1366, 768, 1.5, Math.PI/2 - Math.PI/5],
    [900, 700, 1.95, Math.PI/2 + Math.PI/5],
    [390, 844, 2.38, 2.38],
  ]) {
    await p.setViewportSize({ width, height });
    await click('select:moss');
    const ring = p.locator('#formation');
    await ring.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const r = await ring.boundingBox(),
      scale = Math.min(r.width / 520, r.height / 450) * 121;
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    const start = await p.evaluate(() => Math.atan2(team()[1].y, team()[1].x));
    await p.mouse.move(x + Math.cos(start) * scale, y + Math.sin(start) * scale);
    await p.mouse.down();
    await p.mouse.move(x + Math.cos(angle) * scale, y + Math.sin(angle) * scale, { steps: 8 });
    await p.mouse.up();
    assert.ok(await p.evaluate((a) => Math.abs(Math.atan2(team()[1].y, team()[1].x) - a) < 0.02, expected));
    assert.deepEqual(await p.evaluate(() => team().slice(2)), fixed);
  }
  await p.reload();
  await p.waitForSelector('#logo');
  assert.ok(await p.evaluate(() => Math.abs(Math.atan2(team()[1].y, team()[1].x) - 2.38) < 0.02));
});

test('gear and combat UI fit narrow, desktop and ultrawide viewports', async (t) => {
  const { p, click } = await session(t);
  const sizes = [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [900, 650],
    [1024, 600],
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [2560, 1080],
  ];
  await click('depot');
  await click('gear:0');
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    assert.equal(
      await p.evaluate(() => modal.scrollWidth <= modal.clientWidth + 1),
      true,
      'gear at ' + width
    );
  }
  await click('close');
  await p.evaluate(() => {
    writeFormation(selectedPost(),[...team(), { id: 'unit6', ...ringOffset(Math.PI / 4) }, { id: 'relay', ...ringOffset(-Math.PI / 4) }]);
    selectMap(2);
    profile.settings.hud = 1.4;
    deploy();
    stopFrames();
    run.buffs = [3, 3, 2, 3, 3, 2];
    run.rescueState = 'signal';
    run.kills = 1245;
    spawn('surveyor', point(hero(), 0, 10), false, true);
    say('Breach detected • The Surveyor', 5);
    fx.push({ type: 'combo', pair: 'Brick + Moss', life: 1 });
    render();
  });
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    const issues = await p.evaluate(() => {
      const hp = document.querySelector('#hpbox').getBoundingClientRect();
      const field = document.querySelector('.fieldUI').getBoundingClientRect();
      const rail = document.querySelector('#hpbox .health').getBoundingClientRect();
      if (document.querySelector('.memberDef,#defense') || Math.abs(hp.x+hp.width/2-innerWidth/2)>1 ||
          hp.bottom < field.bottom-field.height*0.06 || rail.width < field.width*0.15) return ['squad HP position'];
      const all = [...document.querySelectorAll('.hud,.combatTime,#magicBar,#combo')].filter((e) => e.clientHeight);
      const bad = [];
      for (const [i, a] of all.entries()) {
        const r = a.getBoundingClientRect();
        if (
          r.x < 0 ||
          r.y < 0 ||
          r.right > innerWidth + 1 ||
          r.bottom > innerHeight + 1 ||
          a.scrollWidth > a.clientWidth + 2
        )
          bad.push(a.id);
        for (const b of all.slice(0, i)) {
          const s = b.getBoundingClientRect();
          if (
            Math.min(r.right, s.right) > Math.max(r.left, s.left) + 1 &&
            Math.min(r.bottom, s.bottom) > Math.max(r.top, s.top) + 1
          )
            bad.push(a.id + ' and ' + b.id);
        }
      }
      return bad;
    });
    assert.deepEqual(issues, [], width + 'x' + height + ' HUD');
  }
});

test('fire animates and stays on its side of walls in a sortie and Defense', async t => {
  const {p}=await session(t);
  const results=await p.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=180;
    canvas.height=128;
    const g=canvas.getContext('2d');
    const result=[];
    for(const defense of [false,true]) {
      if(defense) {profile.map=4;deploy();stopFrames();walls[25*64+44]=1}
      else {
        run=createSquad(team());
        run.bullets=[];
        walls=new Uint8Array(4096);
        walls[25*64+44]=1;
      }
      // The hospital's east barricade starts at x=44. Aim into it from the west.
      const origin={x:42.5,y:25.5};
      const fire={key:'molotov',rounds:[origin],burnAge:0.2};
      for(const spray of [false,true]) {
        fx=[];
        const jet={key:'flamer',rounds:[{...origin,a:0}],remaining:items.flamer.range,sprayLeft:0.25};
        const frames=[];
        for(const time of [0.2,0.4]) {
          g.resetTransform();
          g.clearRect(0,0,180,128);
          g.translate(64-origin.x*16,64-origin.y*16);
          run.t=fire.burnAge=time;
          const salvos=[spray ? jet : fire];
          drawFireLayer(g,salvos);
          const visible=(x,w)=>g.getImageData(x,58,w,12).data.some(v=>v!==0);
          result.push(visible(74,12),!visible(89,32));
          frames.push(canvas.toDataURL());
          // Compare a flashing enemy over fire with the same sprite on an empty canvas.
          const enemy={...origin,x:origin.x+14/16,id:'ox',state:'walk',hp:180,max:180,flash:0.05};
          run.enemies=[enemy];
          drawEnemies(g,origin,0,origin.x*16,origin.y*16,()=>{});
          drawProjectiles(g,salvos);
          const overFire=g.getImageData(75,61,6,6).data;
          g.clearRect(origin.x*16-64,origin.y*16-64,180,128);
          drawEnemies(g,origin,0,origin.x*16,origin.y*16,()=>{});
          const plain=g.getImageData(75,61,6,6).data;
          result.push(plain[3]===255 && plain.every((v,i)=>overFire[i]===v));
        }
        result.push(frames[0]!==frames[1]);
      }
    }
    return result;
  });
  assert.deepEqual(results,Array(28).fill(true));
});

test('squad control changes immediately while the camera eases, follows movement and redirects mid-pan',async t=>{
  const {p}=await session(t);
  const checks=await p.evaluate(()=>{
    profile.map=4;profile.defensePlan[1].ids=['ash'];profile.defensePlan[2].ids=['kit'];
    deploy();stopFrames();
    const [a,b,c]=run.groups.map(g=>g.members[0]);
    Object.assign(a,{x:26,y:26});Object.assign(b,{x:38,y:38});Object.assign(c,{x:30,y:32});
    // Inspect the actual canvas transform used to paint the map.
    const draw=ctx.drawImage;
    let origin;
    ctx.drawImage=function(img,...args){
      if(img===backdrops[profile.map]){
        const m=this.getTransform();
        origin=[Math.abs(m.e),Math.abs(m.f)];
      }
      return draw.call(this,img,...args);
    };
    render();
    const start=origin;
    switchTeam(1);
    const first=[run.active,hero().id,$('team-1').getAttribute('aria-pressed'),origin];
    run.t+=0.16;render();
    const middle=origin;
    render();
    const held=origin;
    const hit=squadHits.find(h=>h.unit===2 && h.w===12);
    const box=field.getBoundingClientRect();
    clickTeam({clientX:box.left+(c.x*16-middle[0])*box.width/640,
      clientY:box.top+(c.y*16-middle[1])*box.height/360});
    const redirected=[run.active,origin,hit.x,hit.y];
    Object.assign(c,{x:31,y:34});
    run.t+=0.33;render();
    const finish=origin;
    c.x+=1;render();
    const tracking=origin;
    Object.assign(a,{x:6,y:58});
    switchTeam(0);
    const far=origin;
    run.t+=0.33;render();
    const edge=origin;
    profile.run=null;deploy();stopFrames();
    return {start,first,middle,held,redirected,finish,tracking,far,edge,fresh:origin};
  });
  assert.deepEqual(checks,{start:[96,236],first:[1,'ash','true',[96,236]],middle:[192,332],
    held:[192,332],redirected:[2,[192,332],288,180],finish:[176,364],tracking:[192,364],
    far:[192,364],edge:[0,664],fresh:[200,260]});
});

test('rapid switches and a mid-pan death keep control and camera in sync on every Story and Survival map',async t=>{
  const {p}=await session(t);
  const checks=await p.evaluate(()=>{
    profile.settings.shake=false;
    profile.defensePlan[1].ids=['ash','tess','relay'];
    profile.defensePlan[2].ids=['kit','unit6','vale','flint','slag'];
    const results=[];
    for(const mode of ['story','survival']) for(const i of chapters){
      profile.mode=mode;profile.map=i;profile.run=null;profile.density=10;
      deploy();stopFrames();run.seed=123;
      const view=cameraViews.get(run);
      const pos=()=>[view.x,view.y].join(',');
      const ok=()=>page==='combat' && view.x>=0 && view.x<=384 && view.y>=0 && view.y<=664 &&
        view.unit===run.active && $('team-'+run.active).getAttribute('aria-pressed')==='true';
      for(let n=0;n<12;n++){
        const before=pos(),unit=run.active;
        cycleTeam(n%4===0 ? -1 : 1);
        if(!ok() || unit===run.active || pos()!==before) throw Error('Jump on switch '+[mode,i,n]);
        for(let f=0;f<5;f++) stepGame(1/60);
        render();
      }
      const before=pos(),fallen=run.active;
      activeUnit().hp=0;
      stepGame(1/60);
      if(!ok() || run.active===fallen || pos()!==before || !$('team-'+fallen).disabled)
        throw Error('Failed handoff '+[mode,i]);
      switchTeam(fallen);
      for(let f=0;f<22;f++) {stepGame(1/60);render();}
      results.push(ok() && !view.pan && valid(profile) && run.active!==fallen &&
        view.x===clamp(hero().x*16-320,0,384) && view.y===clamp(hero().y*16-180,0,664));
    }
    return results;
  });
  assert.deepEqual(checks,Array(18).fill(true));
});

test('pausing and resuming during a pan preserves the current view and finishes at the new squad',async t=>{
  const {p}=await session(t);
  const result=await p.evaluate(()=>{
    profile.map=4;profile.defensePlan[1].ids=['kit'];
    deploy();stopFrames();switchTeam(1);
    for(let n=0;n<7;n++)stepGame(1/60);
    render();
    const view=cameraViews.get(run);
    const atPause=[run.t,view.x,view.y];
    pause();resume();stopFrames();
    const unchanged=atPause.join() === [run.t,view.x,view.y].join();
    const moving=!!view.pan;
    for(let n=0;n<18;n++)stepGame(1/60);
    render();
    return [moving,unchanged,!view.pan,run.active,view.x===hero().x*16-320,view.y===hero().y*16-180];
  });
  assert.deepEqual(result,[true,true,true,1,true,true]);
});

test('all survivor portraits are distinct and every survivor has walking frames',async t=>{
  const {p}=await session(t);
  const errors=await p.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=c.height=80;
    const g=c.getContext('2d');
    const seen=new Map([[c.toDataURL(),'blank']]),failures=[];
    const picture=(id,frame)=>{
      g.clearRect(0,0,80,80);Art.fit(g,id,40,40,72,false,frame);
      return c.toDataURL();
    };
    for(const id of ['repairKit','perk','resupply','locker',...Object.keys(people)]){
      const still=picture(id,0);
      if(seen.has(still)) failures.push(id+' matches '+seen.get(still));
      if(people[id] && still===picture(id,1)) failures.push(id+' has no walk animation');
      seen.set(still,id);
    }
    return failures;
  });
  assert.deepEqual(errors,[]);
});

test('Kit is an animated rail guard and repair drops retain a separate static sprite',async t=>{
  const {p}=await session(t);
  const result=await p.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=80;
    const g=canvas.getContext('2d');
    const picture=(id,frame)=>{
      g.clearRect(0,0,80,80);
      Art.fit(g,id,40,40,64,false,frame);
      return canvas.toDataURL();
    };
    const blank=canvas.toDataURL(), kit=picture('kit',0), item=picture('repairKit',0);
    profile.map=4;profile.defensePlan[1].ids=['kit'];
    deploy();stopFrames();
    run.drops=[{type:'kit',x:32,y:30}];
    const fit=Art.fit,draw=Art.draw;
    let survivor=false,pickup=false;
    Art.fit=(g,id,...args)=>{if(id==='repairKit')pickup=true;return fit(g,id,...args)};
    Art.draw=(g,id,...args)=>{if(id==='kit')survivor=true;return draw(g,id,...args)};
    render();
    return [people.kit.job,kit!==blank && kit!==item,kit!==picture('kit',1),
      item!==blank && item===picture('repairKit',1),survivor,pickup];
  });
  assert.deepEqual(result,['Rail guard',true,true,true,true,true]);
});

test('bus missions switch control by key, squad, floating label and HUD and redeploy the Depot selection after reload',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{
    profile.map=4;profile.defensePlan[1].ids=['ash'];profile.defensePlan[2].ids=['kit'];
    deploy();
  });
  await p.waitForFunction(()=>run.t>0);
  const active=()=>p.evaluate(()=>run.active);
  await p.keyboard.press('Shift+Period');
  assert.equal(await active(),1);
  await p.keyboard.press('Shift+Comma');
  assert.equal(await active(),0);
  await click('control:2');
  assert.equal(await active(),2);
  const pick=async (unit,kind)=>{
    const target=await p.evaluate(([i,kind])=>{
      const hit=squadHits.find(b=>b.unit===i && (b.w===25)===kind);
      const r=field.getBoundingClientRect();
      return [r.left+hit.x*r.width/640,r.top+hit.y*r.height/360];
    },[unit,kind]);
    await p.mouse.click(...target);
    assert.equal(await active(),unit);
  };
  await pick(0,false);
  await pick(1,true);
  await click('pause');
  await p.reload();
  await p.waitForSelector('#logo');
  await click('play');
  assert.equal(await active(),0);
  assert.ok(await p.evaluate(()=>valid(profile)&&profile.activeSquad===0));
  await p.evaluate(()=>run.beacon.hp=0);
  await p.getByRole('heading',{name:'Survivor Bus lost'}).waitFor();
  assert.ok(await p.evaluate(()=>!profile.run));
});

test('debrief credits final blows to each squad and combines used weapons',async t=>{
  const {p}=await session(t);
  const values=await p.evaluate(()=>{
    profile.map=5;
    profile.defensePlan=positions.map((post,i)=>({...post,ids:[['joe','sana'],['lin'],['kit']][i]}));
    for (const id of ['joe','sana','lin','kit']) crew(id).gear.splice(0,2,'rifle','pistol');
    deploy();stopFrames();
    const [a,b,c]=run.groups;
    for (const [group,n] of [[a,5],[b,3]]) {
      for(let i=0;i<n;i++) {
        const enemy=spawn('stray',{x:30,y:30});
        withUnit(group,()=>{
          hero().shots[0]++;
          dealDamage(enemy,100,hero().records[0]);
        });
      }
    }
    dropsAndKills();
    Object.assign(hero(),{x:7.5,y:37.5});
    render();
    if ($('kills').textContent!=='8') throw Error('offscreen kills missing');
    a.hp=0;switchTeam(1);render();
    if ($('kills').textContent!=='8') throw Error('lost kills after handoff');
    if(!valid(profile)) throw Error('invalid checkpoint');
    profile=restoreProfile(clone(profile));run=profile.run;
    finish('retreat');
    return ['joe','sana','lin','kit'].map(id=>crew(id).xp/xpUnits);
  });
  await p.keyboard.press('Space');
  assert.deepEqual(values,[2.5,2.5,3,0]);
  assert.equal(await p.locator('.xpRow').count(),3);
  assert.match(await p.locator('.xpRow').first().textContent(),/5 XP · 2.5 each/);
  assert.equal(await p.locator('.weaponReport tbody tr').count(),1);
  assert.equal(await p.locator('.weaponReport tbody td').nth(2).innerText(),'8');
  assert.equal(await p.locator('.fighterReport').count(),0);
});

test('shared squads support transfers, disbanding and reuse without a second map roster',async t=>{
  const {p,click}=await session(t);
  const before=await p.evaluate(()=>clone(profile.roster));
  await click('depot');
  assert.equal(await p.locator('.squadPick').count(),3);
  assert.doesNotMatch(await p.locator('.squadStrip').innerText(),/map squad/i);
  assert.equal(await p.locator('[data-act^="squad:disband"]').count(),0);
  await click('squad:pick:1');
  await click('squad:found:1:kit');
  await click('select:tess');
  await click('toggle');
  await click('lead');
  await click('select:lin');
  await click('toggle');
  await click('squad:transfer:1:lin');
  assert.deepEqual(await p.evaluate(()=>profile.defensePlan.map(p=>p.ids)),[
    ['joe','moss','brick','sana'],['tess','kit','lin'],[]
  ]);
  await click('squad:disband:1');
  await click('close');
  assert.equal(await p.evaluate(()=>team().length),3);
  await click('squad:disband:1');
  await click('squad:release:1');
  assert.ok(await p.evaluate(()=>valid(profile) && profile.activeSquad===0 && !squadPost(1).ids.length));
  await p.reload();
  await click('depot');
  const normalized = await p.evaluate(()=>clone(profile));
  assert.deepEqual(normalized.roster,before);
  assert.equal(normalized.squads,undefined);
  assert.deepEqual(normalized.defensePlan[0].ids,['joe','moss','brick','sana']);
  await click('squad:pick:1');
  await click('squad:found:1:lin');
  assert.deepEqual(await p.evaluate(()=>team().map(f=>f.id)),['lin']);
  await click('squad:pick:0');
  assert.deepEqual(await p.evaluate(()=>team().map(f=>f.id)),normalized.defensePlan[0].ids);
});

test('all three squads deploy on both bus and regular Story maps with the Depot selection in control',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  await click('squad:pick:2');
  await click('squad:found:2:kit');
  await click('squad:pick:1');
  await click('squad:found:1:tess');
  await click('select:ash');await click('toggle');await click('lead');
  await click('depot:maps');await click('map:4');await click('play');
  const rosters=await p.evaluate(()=>run.groups.map(g=>g.members.map(f=>f.id)));
  assert.deepEqual(rosters,[['joe','moss','brick','sana','lin'],['ash','tess'],['kit']]);
  await click('pause');await click('retire');await click('acknowledge');await click('depot:maps');
  await click('map:0');await click('play');
  await p.waitForFunction(()=>run.t>0.25);
  assert.deepEqual(await p.evaluate(()=>run.groups.map(g=>g.members.map(f=>f.id))),rosters);
  assert.ok(await p.evaluate(()=>run.active===1 && !run.beacon && !$('busStatus') && !run.survival));
  await p.keyboard.press('Shift+Period');
  assert.equal(await p.evaluate(()=>run.active),2);
  await click('control:0');
  assert.equal(await p.evaluate(()=>run.active),0);
  await click('pause');
  assert.match(await p.locator('body').innerText(),/follow you/i);
  assert.ok(await p.evaluate(()=>valid(profile)));
});

test('a stationary sentry survives pause and movement but is dropped on reload',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>Object.assign(crew('lin'),{lv:10,magic:'turret'}));
  await click('play');
  await click('cast:0');
  await p.keyboard.down('d');
  await p.waitForFunction(()=>run.turrets[0] && distance(hero(),run.turrets[0])>1);
  await p.keyboard.up('d');
  await p.keyboard.press('Escape');
  assert.ok(await p.evaluate(()=>run.turrets.length===1 && run.magicReady.turret>0));
  await p.reload();
  await click('play');
  assert.ok(await p.evaluate(()=>!run.turrets.length && !run.magicReady.turret));
});

test('named formations persist across story maps, suspension and Defense facing changes',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  await click('squad:pick:2');
  await click('squad:found:2:kit');
  await click('select:ash');
  await click('toggle');
  const ring=p.locator('#formation');
  await ring.scrollIntoViewIfNeeded();
  const box=await ring.boundingBox(), cx=box.x+box.width/2,cy=box.y+box.height/2;
  const radius=121*Math.min(box.width/520,box.height/450);
  await p.mouse.move(cx-radius,cy);
  await p.mouse.down();
  await p.mouse.move(cx,cy-radius);
  await p.mouse.up();
  const offset=await p.evaluate(()=>team()[1]);
  assert.ok(offset.y<-1.7);
  await click('depot:maps');await click('map:4');await click('play');
  assert.deepEqual(await p.evaluate(()=>run.groups.map(g=>g?.members.map(f=>f.id)??[])),
    [['joe','moss','brick','sana','lin'],[],['kit','ash']]);
  assert.equal(await p.evaluate(()=>run.active),2);

  assert.ok(await p.evaluate(()=>{
    const [leader,f]=activeUnit().members;
    return f.x<leader.x-1.7 && Math.abs(f.y-leader.y)<0.04;
  }));
  await click('pause');await click('retire');await click('acknowledge');await click('depot');
  await click('depot:maps');
  await click('map:0');
  await click('play');
  assert.deepEqual(await p.evaluate(()=>activeUnit().members.map(f=>f.id)),['kit','ash']);
  await p.keyboard.press('Escape');
  assert.ok(await p.evaluate(()=>profile.map===0&&valid(profile)&&activeUnit().members[1].offset.y<-1.7));
  await p.reload();
  await click('play');
  assert.ok(await p.evaluate(()=>profile.activeSquad===2 && run.active===2 && activeUnit().members[1].offset.y<-1.7 &&
    hero().id==='kit' && !run.groups[1] && liveUnits().length===2 && valid(profile)));
});

test('three squads finish every bus-free Story objective and report XP separately',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  await p.evaluate(()=>{
    profile.defensePlan=positions.map((pos,i)=>({...pos,ids:[['joe'],['lin'],['sana','kit']][i]}));
    profile.activeSquad=1;
    profile.density=1;
  });
  for(const i of [3,0,1,2,6,8]){
    await p.evaluate(i=>{
      profile.map=i; deploy();stopFrames();
      const map=maps[i];
      if(run.beacon || run.survival || liveUnits().length!==3 || run.active!==1) throw Error(map.name);
      stepGame(1/60);
      render();
      if(map.duration) run.t=map.duration;
      for(const goal of [...run.targets]){
        Object.assign(hero(),goal);
        stepGame(1/60);
        if(page!=='combat') break;
        if(!valid(profile)) throw Error('Invalid mission state in '+map.name);
        render();
      }
      if(map.task==='pumps') Object.assign(hero(),ferry);
      if(map.task==='boss'){
        const boss=run.enemies.find(e=>e.boss);
        withUnit(activeUnit(),()=>dealDamage(boss,boss.hp,hero().records[0]));
      }
      if(page==='combat') stepGame(1/60);
    },i);
    assert.ok(await p.evaluate(()=>page==='outcome' && !$('busStatus')));
    await click('acknowledge');
    assert.equal(await p.locator('.xpRow').count(),3);
    assert.ok(await p.evaluate(()=>profile.clears[profile.map]===2 && valid(profile)));
  }
});

test('the squad editor fades the field of view without drawing a center line',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  for(const active of [false,true]){
    const pixels=await p.evaluate(active=>{
      const c=document.createElement('canvas');
      c.width=160;c.height=120;
      const g=c.getContext('2d');
      drawSector(g,30,60,0,45,99,active);
      const alpha=(x,y=60)=>g.getImageData(x,y,1,1).data[3];
      return [alpha(65),alpha(95),alpha(124),alpha(130),alpha(95,63),alpha(95,20)];
    },active);
    const [near,mid,far,out,offAxis,side]=pixels;
    assert.ok(near>mid && mid>far && far<20 && out===0 && side===0);
    assert.ok(Math.abs(mid-offAxis)<=2);
  }
});

test('a fresh story advances through all nine missions without separate defense gates',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{profile=newProfile();profile.settings.muted=true;save();title()});
  for(const i of [3,0,4,1,5,2,6,7,8]){
    await click('play');
    await p.waitForFunction(()=>page==='combat' && run.t>0);
    assert.equal(await p.evaluate(()=>profile.map),i);
    await p.evaluate(()=>{
      stopFrames();
      const map=maps[profile.map];
      if(map.duration) run.t=map.duration;
      for(const goal of [...run.targets]){
        Object.assign(hero(),goal);
        stepGame(1/60);
      }
      if(map.task==='escort') {
        for(let tick=0;tick<300;tick++)stepGame(1/60);
        if (!run.escorting) throw Error('Ward did not open');
        Object.assign(hero(),center);
      }
      if(map.task==='pumps') Object.assign(hero(),ferry);
      if(map.task==='boss') run.enemies.find(e=>e.boss).hp=0;
      if(page==='combat') stepGame(1/60);
    });
    assert.ok(await p.evaluate(()=>page==='outcome' && $('outcomeReason').innerText.length>10 && !$('resumeRun')));
    await click('acknowledge');
    assert.ok(await p.evaluate(()=>page==='results' && valid(profile) && profile.clears[profile.map]===1));
    if (i!==8) await click('nextChapter');
  }
  assert.ok(await p.evaluate(()=>Object.keys(people).every(id=>crew(id))));
});

test('two unlocked mechanics keep four sentries and replace the oldest after pause',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{
    for(const id of ['lin','ash']) Object.assign(crew(id),{lv:10,magic:'turret'});
    writeFormation(profile.defensePlan[0],[{id:'lin',x:0,y:0},{id:'ash',...ringOffset(0)}]);
    profile.map=0;
    profile.supplies.ammo=0;
    profile.settings.holdFire.ammo=true;
  });
  await click('play');
  const name=p.locator('#cast-turret span');
  await p.waitForFunction(()=>document.querySelector('#cast-turret span')?.textContent==='Sentry 0/4');
  await click('cast:0');
  assert.equal(await name.innerText(),'Sentry 1/4');
  await p.evaluate(()=>{
    hero().x+=2;
    run.t=run.magicReady.turret;
    run.wave=10;
    run.queue=[];
    run.enemies=[];
    updateMagicHUD();
  });
  await p.keyboard.press('o');
  assert.equal(await name.innerText(),'Sentry 2/4');
  for (let n=3;n<=4;n++) {
    await p.evaluate(()=>{run.t=run.magicReady.turret;updateMagicHUD()});
    await p.keyboard.press('o');
    assert.equal(await name.innerText(),'Sentry '+n+'/4');
  }
  const saved=await p.evaluate(()=>run.turrets.map(t=>[t.id,t.x]));
  await p.keyboard.press('Escape');
  await p.locator('#resumeRun').click();
  assert.deepEqual(await p.evaluate(()=>run.turrets.map(t=>[t.id,t.x])),saved);
  await p.evaluate(()=>{
    hero().x-=3;
    run.t=run.magicReady.turret;
    updateMagicHUD();
  });
  await click('cast:0');
  const after=await p.evaluate(()=>run.turrets.map(t=>[t.id,t.x]));
  assert.equal(after.length,4);
  assert.deepEqual(after.slice(0,3),saved.slice(1));
  assert.ok(after.every(([id])=>id!==saved[0][0]));
  assert.equal(await name.innerText(),'Sentry 4/4');
  assert.ok(await p.evaluate(()=>valid(profile) && run.cargo.ammo.spent===0));
});

test('the new melee lineup equips from storage with race filters and renders in combat',async t=>{
  const {p,click}=await session(t);
  await click('depot');
  for(const [id,key] of [['joe','knife'],['lin','crowbar'],['sana','spear'],['brick','axe'],['moss','machete']]){
    await click('select:'+id);
    await click('gear:1');
    const index=await p.evaluate(key=>profile.bag.indexOf(key),key);
    const options=await p.locator('dialog').innerText();
    if(id==='joe') assert.doesNotMatch(options,/battle axe/i);
    assert.match(options,new RegExp(await p.evaluate(key=>items[key].name,key),'i'));
    await click('equip:'+index);
    assert.equal(await p.evaluate(id=>crew(id).gear[1],id),key);
  }
  await click('play');
  await p.evaluate(()=>{
    for (const f of run.members) {
      const e=spawn('ox',point(f,0,0.7));
      e.state='walk';
      f.timers[1]=0;
    }
  });
  await p.waitForFunction(()=>run.members.every(f=>f.shots[1]>0));
  assert.ok(await p.evaluate(()=>valid(profile)));
  await p.keyboard.press('Escape');
  await p.reload();
  await click('play');
  assert.ok(await p.evaluate(()=>crew('brick').gear[1]==='axe'&&crew('joe').gear[1]==='knife'));
});

test('a first clear offers an optional sidearm, then Lin stays in reserve until invited', async t => {
  const {p,click}=await session(t);
  await p.setViewportSize({width:1280,height:720});
  await p.evaluate(()=>{
    profile=newProfile();
    profile.settings.muted=true;
    deploy();stopFrames();run.t=45;run.kills=12;stepMission();finish('win');
  });
  await click('acknowledge');
  assert.deepEqual(await p.evaluate(()=>[crew('joe').gear[1],crew('joe').lv,profile.scrap]),[null,2,50]);
  for(const [width,height] of [[1280,720],[800,600],[390,844]]) {
    await p.setViewportSize({width,height});
    assert.ok(await p.evaluate(()=>{
      const footer=document.querySelector('.footer').getBoundingClientRect();
      const work=document.querySelector('.work');
      return work.scrollWidth<=work.clientWidth && [...document.querySelectorAll('#debriefChoice button')]
        .every(b=>b.getBoundingClientRect().bottom< footer.top);
    }));
  }
  await p.setViewportSize({width:1280,height:720});
  await click('takeSidearm:pistol');
  await p.evaluate(()=>acceptDebriefChoice('takeSidearm','bat'));
  assert.deepEqual(await p.evaluate(()=>[crew('joe').gear.slice(0,2),profile.scrap,profile.bag]),[['rifle','pistol'],10,[]]);
  await click('nextChapter');
  await click('play');
  await p.evaluate(()=>{
    stopFrames();Object.assign(hero(),run.targets[0]);stepMission();
    run.enemies.find(e=>e.boss).hp=0;dropsAndKills();finish('win');
  });
  assert.deepEqual(await p.evaluate(()=>[team().length,squadOf('lin')]),[1,-1]);
  await click('acknowledge');
  await click('inviteLin');
  await p.evaluate(()=>acceptDebriefChoice('inviteLin'));
  await click('nextChapter');
  await click('play');
  await p.waitForFunction(()=>run.t>0.15);
  assert.deepEqual(await p.evaluate(()=>[profile.map,controlled().members.map(f=>f.id),crew('joe').gear[1],valid(profile)]),[4,['joe','lin'],'pistol',true]);
  await p.reload();await p.waitForSelector('#logo');await click('play');
  await p.waitForFunction(()=>run.t>0.15);
  assert.deepEqual(await p.evaluate(()=>[controlled().members.map(m=>m.id),crew('joe').gear[1],valid(profile)]),[['joe','lin'],'pistol',true]);
});

test('debrief uses an owned sidearm without charging and leaves a filled slot alone', async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{
    profile=newProfile();profile.bag=['bat'];profile.settings.muted=true;
    deploy();stopFrames();run.lastHit='joe';run.cause='stray';finish('defeat');
  });
  await click('acknowledge');
  assert.equal(await p.locator('.bar h1').innerText().then(s=>s.toLowerCase()),'squad down');
  assert.equal(await p.locator('[data-act="takeSidearm:pistol"]').count(),0);
  await click('takeSidearm:bat');
  assert.deepEqual(await p.evaluate(()=>[profile.scrap,profile.bag,crew('joe').gear[1]]),[0,[],'bat']);
  await click('play');
  await p.evaluate(()=>{stopFrames();finish('win')});
  await click('acknowledge');
  assert.equal(await p.locator('[data-act^="takeSidearm:"]').count(),0);
});

test('story arrows use the direct leader bearing at camera limits and retarget after a collection', async t=>{
  const {p}=await session(t);
  const result=await p.evaluate(()=>{
    profile.map=1;deploy();stopFrames();
    const cases=[
      [{x:7,y:9},{x:57,y:20},0,0],
      [{x:57,y:58},{x:8,y:27},384,664],
      [{x:32,y:32},{x:32,y:56},192,332],
      [{x:9,y:30},{x:57,y:30},0,300],
      [{x:7.5,y:52.5},{x:7.5,y:32.5},0,660],
    ];
    const bearing=cases.every(([h,p,cx,cy])=>{
      const indicator=edgeIndicator(h,p,cx,cy);
      const onscreen={x:indicator.x/16,y:indicator.y/16};
      return indicator.a===angle(h,p) && Math.abs(angle(h,onscreen)-angle(h,p))<1e-8 &&
        indicator.x>=cx+22 && indicator.x<=cx+618 && indicator.y>=cy+59 && indicator.y<=cy+290;
    });
    const first=nextDestination();
    Object.assign(hero(),first);stepMission();
    const next=nextDestination();
    return {bearing,first:first.y,remaining:run.targets.length,changed:next!==first,
      visible:drawCombatFrame(),trail:typeof drawObjectiveTrail};
  });
  assert.deepEqual(result,{bearing:true,first:57.5,remaining:2,changed:true,visible:true,trail:'undefined'});
});

test('the hospital ward and shutter survive pause without duplicating the ambush',async t=>{
  const {p,click}=await session(t);
  const pauseWard=async()=>{
    await p.evaluate(()=>{pause();resume();stopFrames()});
  };
  await p.evaluate(()=>{
    profile.map=4;deploy();stopFrames();
    Object.assign(hero(),run.targets[0]);stepMission();stepMission(2);save();
  });
  await pauseWard();
  const held=await p.evaluate(()=>{
    stopFrames();
    const count=run.enemies.length;
    const locked=!clearLine(hero(),center);
    stepMission(1);
    const once=count===run.enemies.length;
    stepMission(2);
    save();
    return [locked,once,run.escorting,clearLine(hero(),center),nextDestination()===center,drawCombatFrame()];
  });
  assert.deepEqual(held,Array(6).fill(true));
  await pauseWard();
  assert.ok(await p.evaluate(()=>run.escorting && clearLine(hero(),center) && valid(profile)));
});

test('only bus objectives show the vehicle and its health stays visible when the squad leaves',async t=>{
  const {p}=await session(t);
  const states=await p.evaluate(()=>{
    const result=[];
    const paint=Art.bus;
    let calls=0;
    Art.bus=(...args)=>{calls++;return paint(...args)};
    for(const i of chapters) {
      profile.run=null;profile.map=i;deploy();stopFrames();calls=0;render();
      if (maps[i].defendBus) {
        const g=field.getContext('2d');
        const pixel=()=>Array.from(g.getImageData(512-Math.round(hero().x*16-320)+14,528-Math.round(hero().y*16-180)+2,1,1).data).slice(0,3).join(',');
        const full=pixel();
        run.beacon.hp=150;render();
        const half=pixel();
        Object.assign(hero(),run.targets[0] ?? {x:7.5,y:7.5});render();
        result.push(calls===3 && full==='120,255,225' && half==='84,45,65' && $('busStatus').textContent.includes('150/300'));
      } else result.push(!calls && !run.beacon && !$('busStatus'));
    }
    return result;
  });
  assert.deepEqual(states,Array(9).fill(true));
});

test('each new story district deploys, animates and redraws from an active save',async t=>{
  const {p}=await session(t);
  const checks=await p.evaluate(()=>{
    const result=[];
    for (const i of [3,0,1,5,2,6,7,8]) {
      profile.run=null;
      profile.map=i;
      deploy();stopFrames();
      for (let k=0;k<20;k++) stepGame(1/60);
      const zone=({0:{x:32,y:22.5},1:terrainFeatures[1].features[0],
        2:groundPads[0],3:sprintPads[0],5:terrainFeatures[5].features[0],6:channels[0],7:grates[0],8:bells[0]})[i];
      Object.assign(hero(),zone);
      stepDistrict();
      render();
      profile=restoreProfile(clone(profile));run=profile.run;
      render();
      result.push(run.district.index===i && run.t>0 && valid(profile));
    }
    return result;
  });
  assert.deepEqual(checks,Array(8).fill(true));
});

// Check loss handling with a lethal bus hit after restoring the checkpoint.
for (const level of [1,7]) for (const won of [false,true])
test('Cinder Mill after a squad switch and checkpoint · level '+level+' · '+(won?'repairs complete':'bus lost'),async t=>{
  const {p}=await session(t);
  const result=await p.evaluate(([lv,lethalHit])=>{
    for(const c of Object.values(profile.roster)) c.lv=lv;
    profile.map=7;
    profile.density=1;
    profile.defensePlan[1].ids=['kit','ash'];
    profile.defensePlan[2].ids=['vale','tess'];
    deploy();stopFrames();run.seed=273;
    let armored=false;
    for(let frame=0;frame<3600 && page==='combat';frame++){
      if(frame===720) switchTeam(1);
      if(frame===1500) {
        profile=restoreProfile(clone(profile));run=profile.run;
        if(run.active!==1 || !run.beacon.hp || !drawCombatFrame()) throw Error('Failed to resume repairs');
        switchTeam(2);
      }
      if(frame%120===0 && !valid(profile)) throw Error('Failed to save at '+run.t);
      if(frame===1800 && lethalHit) attackMember(run.beacon,run.beacon.hp,hero(),'blast');
      stepGame(1/60);
      if(run.enemies.some(e=>e.elite && e.raider)) armored=true;
    }
    return [page,run.t===60,run.beacon.hp>0,profile.clears[7],armored,valid(profile)];
  },[level,!won]);
  assert.deepEqual(result,['outcome',won,won,won?2:1,true,true]);
});

test('bus suspension and exhaust use combat time while wheels and health bar stay fixed',async t=>{
  const {p}=await session(t);
  const checks=await p.evaluate(()=>{
    profile.map=4;deploy();stopFrames();
    const g=field.getContext('2d');
    const pixels=(x,y,w,h)=>g.getImageData(x,y,w,h).data.join(',');
    function sample(time) {
      run.t=time;
      render();
      const y=512-Math.round(hero().y*16-180);
      const left=Math.round(hero().x*16-320);
      return {
        body:pixels(492-left,y-17,40,15),
        wheels:pixels(490-left,y+6,40,5),
        smoke:pixels(454-left,y-16,29,28),
        bar:pixels(487-left,y+13,50,7)
      };
    }
    const a=sample(0), b=sample(0.14), c=sample(0.14);
    return [a.body!==b.body,a.smoke!==b.smoke,a.wheels===b.wheels,a.bar===b.bar,
      JSON.stringify(b)===JSON.stringify(c)];
  });
  assert.deepEqual(checks,[true,true,true,true,true]);
});

test('resources sit at top left, timer and kills center, squad selector at bottom right',async t=>{
  const {p}=await session(t);
  await p.evaluate(()=>{
    profile.map=5;
    profile.defensePlan[1].ids=['ash'];
    profile.defensePlan[2].ids=['kit'];
    deploy();stopFrames();
    run.groups[2].kills=1234;
    render();
  });
  for (const [width,height] of [[1366,768],[960,540],[390,760],[1920,820]]) {
    await p.setViewportSize({width,height});
    const ok=await p.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const box=rect('.fieldUI'), supplies=rect('#supplyBox'),count=rect('#count'),dock=rect('#squadDock');
      const clock=rect('#clock'),pause=rect('[data-act="pause"]'),panel=rect('.combatTime');
      const row=[...document.querySelectorAll('.fireToggle')].map(b=>b.getBoundingClientRect());
      return row.length===4 && row.every(b=>Math.abs(b.top-row[0].top)<1) &&
        getComputedStyle(document.querySelector('.combatTime')).backgroundColor==='rgb(0, 0, 0)' &&
        Math.abs(panel.left+panel.width/2-innerWidth/2)<1 && pause.left>=clock.right &&
        [clock,pause,count].every(r=>r.left>=panel.left && r.right<=panel.right && r.top>=panel.top && r.bottom<=panel.bottom) &&
        count.top>=clock.bottom && Math.abs(count.left+count.width/2-clock.left-clock.width/2)<1 && $('kills').textContent==='1234' && dock.left>box.x+box.width*.6 &&
        dock.bottom>box.bottom-box.height*.08 && dock.left>=rect('#hpbox').right &&
        dock.right<=box.right && clock.left>=supplies.right && supplies.left<box.left+box.width*.05 &&
        Math.abs(panel.top-supplies.top)<1 && count.right<=box.right;
    });
    assert.ok(ok,width+'x'+height);
  }
});

test('Survival resumes with Bravo leading and banks squad XP and gear on defeat and retreat',async t=>{
  const {p,click}=await session(t);
  await click('mode:survival');
  await click('map:4');
  await click('depot:squad');
  await click('squad:pick:1');
  await click('squad:found:1:kit');
  await click('select:ash');
  await click('toggle');
  await click('depot:maps');
  await click('density:1');
  assert.match(await p.locator('.briefing').innerText(),/Bravo leads/i);
  assert.doesNotMatch(await p.locator('.mapBoard').innerText(),/bus|rescue|sana|uplink|chapter/i);
  const flush=()=>p.evaluate(()=>db && new Promise((resolve,reject)=>{
    const tx=db.transaction('profile');
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
    tx.objectStore('profile').get('current');
  }));
  const before=await p.evaluate(()=>profile.bag.length);
  await click('play');
  const reward=await p.evaluate(()=>{
    stopFrames();
    run.t=40;
    run.wave=4;
    run.enemies=[];run.queue=[];
    waves();
    const elite=run.enemies.find(e=>e.elite);
    withUnit(activeUnit(),()=>dealDamage(elite,elite.hp,hero().records[0]));
    dropsAndKills();
    pause();
    return run.loot[0];
  });
  await p.locator('#resumeRun').click();
  assert.deepEqual(await p.evaluate(()=>{
    stopFrames();
    return [activeUnit().members.map(m=>m.id),run.wave,run.loot,missionKills(),!!run.beacon,liveUnits().length,valid(profile)];
  }),[['kit','ash'],5,[reward],1,false,2,true]);
  assert.match(await p.locator('#objective').innerText(),/Survival · Wave 5/i);
  await p.evaluate(()=>{for(const g of liveUnits())g.hp=0;stepGame(1/60);finish('retreat')});
  await p.keyboard.press('Enter');
  assert.match(await p.locator('.debriefGrid').innerText(),/New best/i);
  assert.match(await p.locator('.xpRow').last().innerText(),/0.5 each/i);
  const results=()=>p.evaluate(()=>[profile.bag.length,profile.bag.at(-1),crew('kit').xp/xpUnits,
    crew('ash').xp/xpUnits,crew('joe').xp,profile.clears[4],profile.best[4],Math.floor(survivalRecord(4,1)),
    survivalRecord(4,5),!!profile.run,valid(profile)]);
  assert.deepEqual(await results(),[before+1,reward,.5,.5,0,1,0,40,0,false,true]);
  await click('play');
  await p.evaluate(()=>{
    stopFrames();
    const elite=spawn('ox',{x:10,y:10},true);
    withUnit(activeUnit(),()=>dealDamage(elite,elite.hp,hero().records[0]));
    dropsAndKills();
    pause();
  });
  await click('retire');await click('acknowledge');
  assert.equal(await p.evaluate(()=>page),'results');
  await flush();await p.reload();await p.waitForSelector('#logo');
  const after=await results();
  assert.deepEqual(after,[before+2,after[1],1,1,0,1,0,40,0,false,true]);
  await click('mode:story');
  assert.equal(await p.evaluate(()=>profile.map),3);
  await click('mode:survival');
  assert.equal(await p.evaluate(()=>profile.map),4);
  await click('mode:story');await click('map:4');await click('play');
  assert.ok(await p.evaluate(()=>run.beacon && run.groups[0] && run.groups[1] && !run.survival));
});

test('Survival bosses travel to all nine arenas and never become required objectives',async t=>{
  const {p}=await session(t);
  const check=await p.evaluate(()=>{
    profile.mode='survival';
    const results=[];
    for(const i of chapters) {
      profile.map=i;
      deploy();stopFrames();
      for(const wave of [10,20]) {
        run.t=(wave-1)*10;
        run.wave=wave-1;run.enemies=[];run.queue=[];
        waves();
        const boss=run.enemies.find(e=>e.boss);
        if(boss.id==='surveyor') cast(boss);
        else warnCharge(boss);
        const visible=drawCombatFrame();
        const stored=restoreProfile(JSON.parse(JSON.stringify(profile))).run;
        const title=document.querySelector('#boss').innerText;
        const fit=stored.enemies.find(e=>e.boss).max===boss.max && Number.isFinite(boss.max);
        run.t+=100;run.wave+=9;
        waves();
        const count=run.enemies.filter(e=>e.boss).length;
        boss.hp=0;
        dropsAndKills();stepMission();
        results.push([visible,fit,title.toLowerCase().includes(boss.id),count,!!run.won,
          run.targets.length,run.loot.length,valid(profile)]);
      }
      finish('retreat');
    }
    return results;
  });
  assert.equal(check.length,18);
  check.forEach((row,i)=>assert.deepEqual(row,[true,true,true,1,false,0,i%2+1,true]));
});

test('three Survival squads move, fight and switch across all nine arenas with valid checkpoints',async t=>{
  const {p}=await session(t);
  const results=await p.evaluate(()=>{
    const report=[];
    for(const arena of chapters){
      profile=newProfile();profile.mode='survival';profile.map=arena;profile.density=1;
      profile.settings.muted=true;profile.clears.fill(1);
      for(const id of Object.keys(people)) profile.roster[id]=recruit(id,10);
      profile.defensePlan=positions.map((post,i)=>({...post,ids:[['joe','moss','sana'],['lin','brick'],['kit','ash']][i]}));
      deploy();stopFrames();run.seed=200;
      if(run.groups.some(g=>g.members.some(f=>blocked(f.x,f.y)))) throw Error('Blocked deployment on '+arena);
      if(document.querySelector('#busStatus') || run.beacon) throw Error('Unexpected bus');
      for(let t=0;page==='combat' && t<60*125;t++) {
        if(t%120===0){
          keys.clear();
          keys.add(['KeyD','KeyS','KeyA','KeyW'][Math.floor(t/120)%4]);
        }
        if(t>0 && t%1200===0) cycleTeam(1);
        stepGame(1/60);
        if(page==='combat' && t%120===0){
          if(!valid(profile) || !drawCombatFrame()) throw Error('Invalid state on '+arena+' at '+run.t);
          if(activeUnit().hp<=0) throw Error('Dead squad retained control');
          if(t%600===0) restoreProfile(clone(profile));
        }
      }
      keys.clear();
      if(page==='combat')finish('retreat');
      report.push([run.t,run.wave,missionKills(),run.groups.map(g=>g.kills),valid(profile)]);
    }
    return report;
  });
  assert.equal(results.length,9);
  for (const [time,wave,kills,counts,valid] of results) {
    assert.ok(time>40 && wave>=5 && valid);
    assert.equal(kills,counts.reduce((a,b)=>a+b,0));
    assert.ok(kills>0);
  }
});

test('fixed spell rows, shared locks, hotkeys, and holds persist through a Survival handoff and pause',async t=>{
  const {p,click}=await session(t);
  await p.evaluate(()=>{
    profile.mode='survival';profile.map=3;
    const a=['joe','sana','kit','vale','lin','brick'];
    writeFormation(profile.defensePlan[0],a.map((id,i)=>({id,...(i?ringOffset((i-1)*TAU/5):{x:0,y:0})})));
    profile.defensePlan[1].ids=['ash','tess','flint'];
    profile.defensePlan[2].ids=['moss'];
    for(const id of Object.keys(people))profile.roster[id]=recruit(id,10);
    crew('moss').magic='rush';
    deploy();stopFrames();
    run.enemies=[];run.queue=[];run.wave=10;
    render();
  });
  const press=async k=>p.keyboard.press(k);
  assert.deepEqual(await p.locator('#magicBar kbd').allTextContents(),['U','I','O','J','K','L']);
  assert.equal(await p.locator('#cast-frost span').textContent(),'Frost');
  assert.equal(await p.locator('#cast-frost kbd').textContent(),'I');
  assert.deepEqual(await p.locator('#magicBar button').evaluateAll(buttons=>buttons.map(b=>b.id)),
    ['cast-rush','cast-frost','cast-turret','cast-mend','cast-barrier','cast-shockwave']);
  for (const [width,height] of [[320,568],[390,844],[568,320],[768,1024],[960,540],[1366,768],[1920,1080]]) {
    await p.setViewportSize({width,height});
    const ok=await p.evaluate(()=>{
      const [u,i,o,j,k,l]=[...document.querySelectorAll('#magicBar button')].map(b=>b.getBoundingClientRect());
      const pause=document.querySelector('[data-act="pause"]').getBoundingClientRect();
      return u.top===i.top && i.top===o.top && u.bottom<=j.top && u.left===j.left && i.left===k.left &&
        o.left===l.left && u.right<=i.left && i.right<=o.left && o.right<=innerWidth &&
        pause.right<=u.left && document.querySelector('#supplyBox').getBoundingClientRect().right<=$('clock').getBoundingClientRect().left;
    });
    assert.ok(ok,width+'x'+height);
  }
  await press('j');await press('i');
  assert.ok(await p.evaluate(()=>!activeUnit().magicReady.mend && !activeUnit().magicReady.frost &&
    $('cast-mend').disabled && $('cast-frost').disabled));
  await p.evaluate(()=>{
    run.groups[2].hp-=20;
    Object.assign(spawn('ox',{x:53,y:52},true),{state:'walk'});
    Object.assign(spawn('surveyor',{x:56,y:52},false,true),{state:'walk'});
    render();
  });
  await press('i');
  assert.ok(await p.evaluate(()=>$('cast-frost').disabled && !activeUnit().magicReady.frost &&
    run.enemies.every(e=>!e.frozenUntil)));
  await p.evaluate(()=>{spawn('stray',{x:53,y:55});render()});
  for(const k of ['1','2','3','4','j','i','o','k','l','u'])await press(k);
  assert.ok(await p.evaluate(()=>{
    render();
    return run.groups[2].hp===run.groups[2].max && !run.enemies[0].frozenUntil && !run.enemies[1].frozenUntil && run.enemies[2].frozenUntil>run.t &&
      activeUnit().turrets.length===1 && liveUnits().every(g=>g.rushUntil-g.t===10 && g.barrierUntil-g.t===15 && g.shockwaveUntil) &&
      Object.keys(activeUnit().magicReady).length===6 && resourceKeys.every(k=>profile.settings.holdFire[k]) &&
      $('supplyHUD').classList.contains('freeFire');
  }));
  await press('Shift+Period');await press('k');
  assert.ok(await p.evaluate(()=>run.active===1 && !activeUnit().magicReady.barrier && $('cast-barrier').disabled));
  await click('control:2');await press('u');
  assert.ok(await p.evaluate(()=>run.active===2 && !activeUnit().magicReady.rush && $('cast-rush').disabled));
  await click('pause');
  await p.locator('#resumeRun').click();
  assert.ok(await p.evaluate(()=>{
    stopFrames();
    const ok=run.active===2 && liveUnits().every(g=>rushActive(g)) && valid(profile);
    for(let n=0;n<600 && run.t<9.9;n++)stepGame(1/60);
    if (!liveUnits().every(g=>rushActive(g))) return false;
    for(let n=0;n<15 && run.t<10.1;n++)stepGame(1/60);
    render();
    return ok && !$('supplyHUD').classList.contains('freeFire') && !$('cast-rush').disabled &&
      resourceKeys.every(k=>profile.settings.holdFire[k]) &&
      [...document.querySelectorAll('.fireState')].every(x=>getComputedStyle(x).display!=='none');
  }));
});

test('only the controlled squad has a movement arrow and bright labels in Story and Survival',async t=>{
  const {p}=await session(t);
  const readings=await p.evaluate(()=>{
    const out=[];
    profile.defensePlan[1].ids=['ash'];
    profile.defensePlan[2].ids=['kit'];
    const arrow=drawHeading, drawLabel=label;
    let arrows=[],names={};
    drawHeading=(g,x,y,a,...args)=>{arrows.push([x,y,a]);arrow(g,x,y,a,...args)};
    label=(g,text,...args)=>{names[text]=g.globalAlpha;drawLabel(g,text,...args)};
    try {
      for(const mode of ['story','survival']) {
        profile.mode=mode;profile.map=4;
        deploy();stopFrames();
        for (const unit of [0,2,1]) {
          switchTeam(unit);
          arrows=[];names={};
          render();
          const h=hero();
          out.push({unit,arrows:arrows.slice(),expected:[[Math.round(h.x*16),Math.round(h.y*16),activeUnit().heading]],
            labels:callSigns.map(n=>names[n.toUpperCase()]),
            dock:callSigns.map((_,i)=>Number(getComputedStyle($('team-'+i)).opacity)),
            hitCount:squadHits.filter(b=>b.w===25).length});
        }
        finish('retreat');
      }
    } finally {drawHeading=arrow;label=drawLabel}
    return out;
  });
  for (const {unit,arrows,expected,labels,dock,hitCount} of readings) {
    assert.deepEqual(arrows,expected);
    assert.equal(hitCount,3);
    for (const opacity of [labels,dock]) {
      assert.equal(opacity[unit],1);
      assert.ok(opacity.every((a,i)=>i===unit || (a>0 && a<1)));
    }
  }
});
