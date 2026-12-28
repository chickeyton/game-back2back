'use strict';
const ctx = $('field').getContext('2d');
const backdrops = [];
function backdrop(index, openArena = false, battle) {
  const legacy = !openArena && originalWard(index,battle);
  const prior = !openArena && previousDistrict(index,battle);
  const district = !openArena && !prior && index !== 4;
  const key = openArena ? 'arena' + index : legacy ? 'oldWard' : prior ? 'old'+index : index;
  if (backdrops[key]) return backdrops[key];
  const image = document.createElement('canvas');
  image.width = image.height = 1024;
  const g = image.getContext('2d'),
    grid = openArena ? [] : terrain(index,battle);
  const hospital = !openArena && index === 4 && !legacy;
  if (hospital) setShutter(grid,true);
  let seed = 3829 + index;
  const rand = (n) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor((n * seed) / 2147483647);
  };
  const rect = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.floor(x), Math.floor(y), w, h);
  };
  const palettes = [
    ['#504758', '#5a5061', '#423d50', '#897075', '#b58655', '#d6a65f', '#352f44'],
    ['#284544', '#304d49', '#203741', '#496259', '#659473', '#8ec36a', '#192c39'],
    ['#373551', '#424060', '#2c2b49', '#57557a', '#7765ac', '#bc90ef', '#23203e'],
    ['#44434a', '#504d50', '#36333e', '#948171', '#d39351', '#ffca73', '#262734'],
    ['#344858', '#405360', '#293545', '#759ca4', '#69a4aa', '#c1f6ec', '#19293c'],
    ['#493844', '#564451', '#352632', '#95686b', '#d8794b', '#ffbc52', '#261f33'],
    ['#385160', '#476677', '#2a4051', '#849ea6', '#ee9c56', '#ffe593', '#102e41'],
    ['#4b3744', '#5d4250', '#322938', '#b37a68', '#e57c42', '#ffd58a', '#271926'],
    ['#4c435d', '#5e5274', '#3a344d', '#977494', '#bd8d5b', '#fdd897', '#241f36'],
  ];
  const [base, bright, dark, edge, rust, gold, shadow] = palettes[index];
  rect(0, 0, 1024, 1024, dark);
  for (let y = 0; y < 1024; y += 32)
    for (let x = 0; x < 1024; x += 32) {
      rect(x, y, 31, 31, rand(7) ? base : bright);
      rect(x, y, 31, 1, bright);
      rect(x, y, 1, 31, bright);
      if (rand(4) === 0) {
        let cx = x + rand(22),
          cy = y;
        for (let j = 0; j < 6; j++) {
          rect(cx, cy, 3, 1, dark);
          cx += rand(5) - 2;
          cy += 1;
        }
      }
      for (let i = 0; i < 9; i++) rect(x + rand(30), y + rand(30), rand(4) + 1, 1, rand(2) ? dark : bright);
    }
  for (let j = 0; j < 300; j++) {
    let x = rand(1024),
      y = rand(1024);
    for (let i = 0; i < 24; i++) {
      rect(x, y, 4 + rand(14), 2 + rand(6), rand(3) ? '#171c3029' : '#ae86931c');
      x += rand(13) - 6;
      y += rand(9) - 4;
    }
  }
  function rails(y) {
    rect(0, y - 6, 1024, 46, shadow);
    for (let x = 0; x < 1024; x += 10) {
      rect(x, y, 5, 34, '#211e31');
      rect(x, y, 4, 32, '#58424c');
      rect(x, y, 1, 32, '#725359');
    }
    for (const dy of [6, 25]) {
      rect(0, y + dy, 1024, 5, '#19192b');
      rect(0, y + dy, 1024, 3, '#726171');
      rect(0, y + dy, 1024, 1, '#ad8d81');
    }
    for (const dy of [-12, 43]) {
      rect(0, y + dy, 1024, 2, rust);
      for (let x = 0; x < 1024; x += 12) rect(x, y + dy, 7, 2, gold);
    }
  }
  if (district) districtFloor(g,index,rect,rand);
  else if (index === 0) {
    for (let y of [6, 18, 26, 36, 45, 57]) rails(y * 16);
    for (let x of [312, 699]) {
      rect(x, 0, 3, 1024, rust);
      for (let y = 0; y < 1024; y += 20) rect(x + 8, y, 2, 10, rust);
    }
    for (let x of [100, 372, 642, 905]) {
      for (let y of [252, 500, 772]) {
        g.font = 'bold 21px monospace';
        g.fillStyle = '#c7a78377';
        g.fillText('0' + (1 + Math.floor(y / 240)), x, y);
        for (let k = 0; k < 5; k++) rect(x + k * 5, y + 6, 3, 4, rust);
      }
    }
  } else if (index === 2 || index === 1 || index === 7 || index === 8) {
    g.strokeStyle = rust;
    g.lineWidth = 2;
    for (let r = 115; r < 600; r += 136) {
      g.beginPath();
      g.arc(512, 512, r, 0, TAU);
      g.stroke();
    }
    if (index === 1 || index === 7)
      for (let i = 0; i < 3500; i++) {
        const x = rand(1024),
          y = rand(1024);
        rect(x, y, 3, 3, rand(2) ? '#3a6651' : '#1a3336');
        rect(x + 2, y - 2, 2, 3, '#508052');
      }
  } else {
    for (let i = 0; i < 1024; i += 32) {
      for (const j of [24, 1000]) {
        rect(i, j, 14, 3, rust);
        rect(j, i, 3, 14, rust);
      }
      if (index === 6 || index === 3) {
        rect(i, 511, 16, 2, gold);
        rect(511, i, 2, 16, gold);
      }
    }
    if (index === 4 && !hospital)
      for (const x of [120, 368, 636, 884]) {
        rect(x, 499, 10, 26, '#e07876');
        rect(x - 8, 507, 26, 10, '#e07876');
      }
    if (index === 5 || index === 9 || index === 10)
      for (let x = 72; x < 1024; x += 144)
        for (let y = 0; y < 1024; y += 12) {
          rect(x, y, 6, 5, rust);
          rect(x + 5, y + 4, 6, 5, gold);
        }
  }
  for (let i = 0; i < grid.length; i++) {
    const type = grid[i];
    if (!type) continue;
    const x = (i % 64) * 16,
      y = Math.floor(i / 64) * 16;
    rect(x + 5, y + 7, 16, 16, '#120f26aa');
  }
  for (let i = 0; i < grid.length; i++) {
    const type = grid[i];
    if (!type) continue;
    const x = (i % 64) * 16,
      y = Math.floor(i / 64) * 16;
    rect(x, y, 16, 16, '#1e1d31');
    if (!openArena) {
      // Solid masses with lit edges keep the maze readable behind a crowd.
      const top = !grid[i-64], foot = !grid[i+64];
      const ink = [null,'#704844','#514a55','#295445','#404464'][type];
      rect(x,y,16,16,ink);
      rect(x+1,y+1,14,14,'#0e102458');
      if (top) rect(x,y,16,2,type===3?'#83c282':rust);
      if (!grid[i-1]) rect(x,y,2,16,edge);
      if (!grid[i+1]) rect(x+14,y,2,16,shadow);
      if (foot) {
        rect(x,y+7,16,9,shadow);
        rect(x,y+6,16,2,type===3?'#6daa74':edge);
        rect(x+3,y+9,10,4,ink);
      }
      if (type===3 && rand(3)===0) rect(x+4,y+4,6,4,'#518869');
      continue;
    }
    if (type === 1) {
      const first = grid[i - 64] !== 1;
      if (first) {
        rect(x, y + 1, 16, 15, '#9c6050');
        rect(x, y + 3, 16, 12, '#c48662');
        rect(x, y + 5, 16, 2, '#e6ad75');
        rect(x, y + 13, 16, 2, '#683c43');
        if (rand(4) === 0) for (let j = 0; j < 4; j++) rect(x + 2, y + 4 + j * 2, 10, 1, '#68444a');
      } else {
        rect(x, y, 16, 12, '#87464a');
        rect(x + 1, y + 1, 13, 7, '#151d33');
        rect(x + 2, y + 2, 10, 2, '#45536b');
        rect(x, y + 9, 16, 2, '#e19d52');
        rect(x + 3, y + 13, 10, 3, '#10101e');
      }
    } else {
      rect(x + 1, y, 14, 13, type === 3 ? '#467860' : index === 2 ? '#585880' : '#73616a');
      rect(x + 1, y, 14, 2, type === 3 ? '#91bd72' : edge);
      rect(x + 3, y + 3, 10, 8, dark);
      rect(x + 4, y + 4, 8, 6, bright);
      if (type === 2 || type === 4) rect(x + 3, y + 7, 10, 2, gold);
    }
    if (rand(3) === 1)
      for (let n = 0; n < 9; n++) {
        const gx = x + rand(27) - 6,
          gy = y + rand(20);
        rect(gx, gy, 6, 4, '#212337');
        rect(gx, gy - 2, 4, 3, index === 2 ? '#805493' : '#536447');
        rect(gx + 1, gy - 3, 2, 2, index === 2 ? '#d98dec' : '#a3a35a');
      }
  }
  for (let i = 0; i < 1350; i++) {
    const x = rand(1024),
      y = rand(1024);
    if (grid[Math.floor(x / 16) + 64 * Math.floor(y / 16)]) continue;
    rect(x, y, 3, 2, shadow);
    rect(x, y - 1, 2, 1, edge);
  }
  if (district) districtWalls(index,grid,rect,rand);
  if (hospital) hospitalArt(g,rect);
  backdrops[key] = image;
  return image;
}
function magicBar() {
  return Object.entries(spellKeys).map(([key,letter],slot)=>{
    const i=activeMagic.findIndex(s=>s.key===key);
    if (i<0) return '';
    const s=activeMagic[i];
    return `<button id="cast-${key}" data-act="cast:${i}" aria-keyshortcuts="${letter}" aria-label="${s.name} (${letter})"
      style="--tint:${s.color};grid-area:${1+Math.floor(slot/3)}/${1+slot%3}"
      title="${s.description} Cooldown ${s.cooldown}s">
      <kbd>${letter}</kbd>${icon(key)}<span class="${s.count>1 ? 'stacked' : ''}">${s.name}${s.count>1 ? ' ×'+s.count : ''}</span><b></b>
    </button>`;
  }).join('');
}
function updateMagicHUD(squads=[run]) {
  for (const s of activeMagic) {
    const button = $('cast-' + s.key);
    if (s.key === 'turret') {
      const name = button.querySelector('span');
      const usage = s.name + ' ' + run.turrets.length + '/' + turretCapacity(s.count);
      if (name.textContent !== usage) name.textContent = usage;
    }
    const remaining = magicRemaining(s.key);
    const until = run[s.key + 'Until'] ?? 0;
    const blocked=spellBlock(s.key,squads);
    const status =
      until > run.t
        ? 'Active ' + Math.max(1, Math.ceil(until - run.t - 1e-9)) + 's'
        : remaining
          ? Math.ceil(remaining - 1e-9) + 's'
          : blocked || 'Ready';
    const label = button.lastElementChild;
    if (label.textContent !== status) label.textContent = status;
    const disabled=remaining>0 || !!blocked;
    if (button.disabled!==disabled) button.disabled=disabled;
  }
}
function supplyMeter(g,id) {
  const weapons = supplyWeapons(supplyMembers(g));
  const parts = resourceKeys.map(k => {
    const costs = weapons.filter(({w}) => w.resource === k).map(({w}) => w.cost);
    const r = resources[k];
    return `<button type="button" class="fireToggle" data-act="holdFire:${k}" data-type="${k}"
      style="--ink:${r.color}" data-cost="${Math.max(0,...costs)}" aria-keyshortcuts="${r.hotkey}"
      aria-label="Block weapons using ${r.name.toLowerCase()}">
      <kbd>${r.hotkey}</kbd><span class="resourceIcon">${icon(k)}<svg class="fireState" viewBox="0 0 20 20"
        aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5">
        <circle cx="10" cy="10" r="8.5"/><path d="M4 4l12 12"/>
      </svg></span><b></b></button>`;
  }).join('');
  return parts ? `<span class="cargoMeter" id="${id}">${parts}</span>` : '';
}
function updateSupplyMeter(g,id) {
  const meter = $(id);
  if (!meter) return;
  const free=rushActive(g.groups ? g.groups[g.active] : g);
  meter.classList.toggle('freeFire',free);
  for (const entry of meter.children) {
    const k = entry.dataset.type;
    const held = profile.settings.holdFire[k];
    if (entry.getAttribute('aria-pressed') !== String(held)) {
      entry.setAttribute('aria-pressed', String(held));
      entry.title = resources[k].name + ' [' + resources[k].hotkey + '] · ' +
        (held ? 'Allow fire for all squads' : 'Block fire for all squads');
    }
    const amount = supplyStock(g)[k];
    const value = entry.querySelector('b');
    if (value.textContent === String(amount)) continue;
    value.textContent = amount;
    entry.classList.toggle('dry', amount < Number(entry.dataset.cost));
  }
}
function squadHealthBar(label) {
  return `<div class="hud" id="hpbox">${icon('heart')}<span>${label} HP</span>
    <div class="health"><i id="life"></i></div><span id="health"></span></div>`;
}
function updateSquadHealth(squad) {
  $('health').textContent = squad.hp + '/' + squad.max;
  $('life').style.width = (100 * Math.max(0, squad.hp)) / squad.max + '%';

}
function setupHUD() {
  screenEl.innerHTML = `<div class="fieldUI"><div class="hudTop">
 <div class="hud" id="supplyBox">${supplyMeter(run,'supplyHUD')}</div>
 <div class="combatTime"><div id="clock"></div>${square('pause','Pause','pause')}
 <div id="count" title="Total kills by all deployed squads">${icon('skull')}<span id="kills"></span></div></div>
 <div id="magicBar">${magicBar()}</div><div id="combo"></div>
 </div>
 <div class="hudBottom"><div class="hud" id="hint"></div>
 <div class="hud${run.beacon?' busGoals':''}" id="objective">${run.beacon?'<span id="busStatus"></span><span id="primaryGoal"></span>':''}</div><div class="hud" id="buffs"></div>
 <div class="hud" id="boss"></div>
 ${run.groups?squadDock():''}${squadHealthBar(run.groups?callSigns[run.active]:'Squad')}</div></div>`;
  paintIcons();
  document.querySelector('.fieldUI').style.setProperty('--hud-scale', profile.settings.hud);
}
function updateHUD() {
  if (run.groups) {
    const squads=liveUnits();
    withUnit(activeUnit(),()=>updateMagicHUD(squads));
    updateSquadDock();
  } else updateMagicHUD();
  updateSupplyMeter(run,'supplyHUD');
  updateSquadHealth(controlled());
  $('clock').textContent = timeText(run.t);
  let combo;
  for (let i = fx.length - 1; i >= 0; i--) {
    if (fx[i].type === 'combo') {
      combo = fx[i];
      break;
    }
  }
  const pair = combo ? combo.pair + '  ·  +' + teamHitBonus(controlled().members) + '%' : '';
  if ($('combo').textContent !== pair) $('combo').textContent = pair;
  $('kills').textContent = missionKills();
  const boss = run.enemies.find((e) => e.boss);
  $('boss').innerHTML = boss
    ? `${bossMaps.get(boss.id).title}<div class="health"><i style="width:${(100 * boss.hp) / boss.max}%"></i></div>`
    : '';
  if (run.beacon) $('primaryGoal').textContent=missionProgress();
  else $('objective').textContent=missionProgress();
  $('buffs').textContent = controlled().buffs
    .map((v, i) => (v ? perks[i][0].replaceAll(' ', '\u00a0') + '\u00a0×' + v : ''))
    .filter(Boolean)
    .join('  ');
  $('hint').textContent = run.t < run.hintUntil ? run.hint : '';
}
function arc(g, x, y, r, color, width = 1, a = 0, b = TAU, fill = null) {
  g.beginPath();
  g.arc(x, y, r, a, b);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}
function line(g, x, y, a, d, color, width = 1) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}
function label(g, text, x, y, color = '#fff1cf', size = 12) {
  g.font = size + 'px Jersey';
  g.textAlign = 'center';
  g.lineWidth = 3;
  g.strokeStyle = '#100f21';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}
function shadowAt(g, x, y, r) {
  g.fillStyle = '#12102499';
  g.beginPath();
  g.ellipse(x, y, r, r * 0.43, 0, 0, TAU);
  g.fill();
}
function showsAttackWarning(e) {
  return e.state === 'wind' || e.state === 'cast' || e.state === 'fuse';
}
function danger(g, e) {
  const x = e.x * 16,
    y = e.y * 16;
  const tint = '#ff725a';
  if (e.state === 'spawn') {
    arc(g, x, y, 4 + e.timer * 8, tint, 1);
    return;
  }
  if (e.state === 'fuse') {
    const r = blastRadius * 16;
    arc(g, x, y, r, '#ff744c', 1.5, 0, TAU, '#ef482733');
    arc(g, x, y, r * Math.max(0, e.timer / fuseTime), '#ffe291', 2);
  }
  if (e.state === 'stitch') {
    const patient = stitchTarget(e);
    if (patient) {
      const a = angle(e,patient), len = distance(e,patient)*16;
      line(g,x,y,a,len,'#163a2b',3);
      line(g,x,y,a,len,'#94ec84',1.5);
      const d = len * (1 - e.timer / 1.2);
      arc(g,x+Math.cos(a)*d,y+Math.sin(a)*d,2,'#cbff99',1,0,TAU,'#f3ffda');
    }
  }
  if (e.state === 'wind') {
    const len = e.length * 16;
    line(g, x, y, e.aim, len, '#fc524444', 19);
    for (const off of [-10, 10]) {
      line(g, x + Math.sin(e.aim) * off, y - Math.cos(e.aim) * off, e.aim, len, tint, 1.6);
    }
  }
  if (e.state === 'cast') {
    for (const p of e.circles) {
      arc(g, p.x * 16, p.y * 16, 24, tint, 2, 0, TAU, '#e3346644');
      arc(g, p.x * 16, p.y * 16, 16 * e.timer, '#fff2c3');
    }
    for (const a of e.lines) {
      const p = point(e.origin, a, -70);
      line(g, p.x * 16, p.y * 16, a, 2240, '#ff527a66', 17);
      line(g, p.x * 16, p.y * 16, a, 2240, tint, 2);
    }
  }
}
function drawHeading(g, x, y, heading, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.rotate(heading);
  g.beginPath();
  g.moveTo(21, 0);
  g.lineTo(12, -5);
  g.lineTo(14, 0);
  g.lineTo(12, 5);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 2;
  g.strokeStyle = '#171222';
  g.stroke();
  g.fillStyle = '#ffda54';
  g.fill();
  g.restore();
}
// Medical signage and equipment are baked into the floor plan. Only the
// moving shutter and the ward's rescue timer need to be painted each frame.
function hospitalArt(g,rect) {
  const ink='#101728', steel='#587283', pale='#afcbd1', mint='#65ebc1', coral='#ff796e';
  function cross(x,y,color) {
    rect(x-2,y-6,4,12,color);
    rect(x-6,y-2,12,4,color);
  }
  function sign(x,y,w,text,color) {
    rect(x-w/2-2,y-11,w+4,26,'#0b1325');
    rect(x-w/2,y-9,w,20,'#263446');
    rect(x-w/2,y+10,w,2,color);
    cross(x-w/2+10,y+1,color);
    label(g,text,x+8,y+5,color,14);
  }
  function cabinet(x,y) {
    rect(x,y,27,30,ink);
    rect(x+2,y+1,23,25,steel);
    for (let i=0;i<3;i++) {
      rect(x+3,y+3+i*7,21,6,'#192b3b');
      for (let j=0;j<4;j++) rect(x+5+j*5,y+5+i*7,3,4,[pale,mint,'#ebaa75'][i]);
    }
  }
  // Two diagnostic consoles on the island provide hard cover in the ER.
  for (const x of [328,364]) {
    rect(x,252,29,27,ink);
    rect(x+2,254,25,18,steel);
    rect(x+4,256,21,13,'#102c37');
    for (const [dx,dy,w,h] of [[5,7,6,1],[10,3,1,5],[11,3,1,8],[12,10,1,1],[13,6,1,5],[14,6,9,1]])
      rect(x+dx,256+dy,w,h,mint);
    rect(x+3,274,16,2,pale);
    rect(x+23,274,3,2,coral);
  }
  // Recessed shelves in the pharmacy walls leave the passage clear.
  for (const x of [266,300,337,372]) cabinet(x,590);
  for (const y of [663,702,741]) cabinet(406,y);
  sign(430,442,54,'ER',coral);
  sign(424,602,99,'PHARMACY',mint);
  sign(360,300,59,'ER',coral);
  sign(200,388,76,'WARD',pale);
  for (const bed of wardBeds) {
    const x=bed.x*16,y=bed.y*16-4;
    rect(x,y,48,22,ink);
    rect(x+2,y+1,44,18,steel);
    rect(x+3,y+2,40,14,'#627b90');
    rect(x+6,y+3,10,12,pale);
    rect(x+20,y+4,22,10,'#365669');
    rect(x+5,y+19,5,4,ink);
    rect(x+37,y+19,5,4,ink);
  }
  for (const y of [487,549]) for(let x=243;x<316;x+=8) {
    rect(x,y,7,4,ink);
    rect(x,y,3,4,'#d5a45d');
  }
}
function drawShutter(g,open) {
  const x=shutter.x*16, y=shutter.y*16, h=shutter.height*16;
  const r=(dx,dy,w,height,color)=>{g.fillStyle=color;g.fillRect(x+dx,y+dy,w,height)};
  g.save();
  if (!open) {
    r(-3,0,22,h,'#0e1727');
    for (let i=2;i<h-2;i+=6) {
      r(-1,i,18,5,'#627689');
      r(0,i,16,1,'#afbdbe');
      r(6,i,4,5,'#485265');
    }
    r(1,h/2-7,14,14,'#18172a');
    r(4,h/2-1,8,6,'#ffa27e');
    r(5,h/2-5,6,5,'#ffa27e');
    r(6,h/2-4,4,3,'#18172a');
  }
  for (const cap of [-4,h-5]) {
    r(-6,cap,28,10,'#121b2d');
    r(-3,cap+2,22,5,open?'#65ffbf':'#ff635c');
  }
  label(g,open?'OPEN':'LOCKED',x+8,y-10,open?'#7effc5':'#ffa995',11);
  g.restore();
}
function drawWard(g) {
  drawShutter(g,run.escorting);
  if (!run.ward.remaining) return;
  const inside = inWard(hero());
  g.save();
  g.fillStyle=inside?'#6affa412':'#ff805013';
  g.fillRect(80,400,160,240);
  g.strokeStyle=inside?'#79ffcb':'#ff9c75';
  g.lineWidth=1.5;
  g.strokeRect(81,401,158,238);
  const x=run.targets[0].x*16, y=run.targets[0].y*16;
  arc(g,x,y,22,g.strokeStyle,3,-Math.PI/2,TAU*(1-run.ward.remaining/wardDuration)-Math.PI/2);
  g.restore();
}
// Intersect the leader-to-target ray with the HUD bounds. At the edge of a
// map the camera stops scrolling, so its center can be far from the leader.
function edgeIndicator(h,p,cx,cy) {
  const dx=(p.x-h.x)*16, dy=(p.y-h.y)*16;
  // During a long pan the new leader can still be outside the viewport.
  // Project its bearing from inside the frame until it comes into view.
  const x=clamp(h.x*16,cx+24,cx+616), y=clamp(h.y*16,cy+24,cy+336);
  if (!dx && !dy) return {x,y,a:0};
  const tx=dx ? (cx+(dx>0 ? 617 : 23)-x)/dx : Infinity;
  // The top corners contain the supply and pause panels. When the camera is
  // clamped, keep the marker ahead of the leader even at the bottom edge.
  const top = Math.min(cy+60,y-1), bottom = Math.max(cy+289,y+1);
  const ty=dy ? ((dy>0 ? bottom : top)-y)/dy : Infinity;
  const scale=Math.min(tx,ty);
  return {x:x+dx*scale, y:y+dy*scale, a:angle(h,p)};
}
// Camera state belongs to the current view, never to a save or to a squad.
// Combat time keeps the pan still while paused. A second switch starts from
// the last drawn position, even if the first move has not finished.
const cameraViews = new WeakMap();
const switchPanSeconds = 0.32;
function cameraPosition(battle,leader) {
  const x=clamp(leader.x*16-320,0,384), y=clamp(leader.y*16-180,0,664);
  if (!battle.groups) return {x,y};
  let view=cameraViews.get(battle);
  if (!view) {
    view={unit:battle.active,x,y};
    cameraViews.set(battle,view);
  }
  if (view.unit!==battle.active) {
    view.unit=battle.active;
    view.pan={x:view.x,y:view.y,start:battle.t};
  }
  const pan=view.pan;
  if (pan && battle.t-pan.start<switchPanSeconds) {
    const t=clamp((battle.t-pan.start)/switchPanSeconds,0,1);
    const blend=t*t*(3-2*t);
    view.x=pan.x+(x-pan.x)*blend;
    view.y=pan.y+(y-pan.y)*blend;
  } else {
    view.pan=null;
    view.x=x;
    view.y=y;
  }
  return view;
}
function render() {
  const g = ctx,
    h = hero(),
    frame = Math.floor(run.t * 8) % 4;
  const shake = profile.settings.shake && controlled().iframes > 0.34 ? Math.sin(run.t * 120) * 2 : 0;
  const view = cameraPosition(run,h);
  const cx = Math.round(clamp(view.x + shake, 0, 384)),
    cy = Math.round(clamp(view.y + shake, 0, 664));
  g.imageSmoothingEnabled = false;
  g.save();
  g.translate(-cx, -cy);
  g.drawImage(backdrop(profile.map,false,run), 0, 0);
  if (run.ward) drawWard(g);
  if (run.district) drawDistrict(g,profile.map,run,cx,cy);
  const pulse = Math.sin(run.t * 4);
  if (run.escorting) arc(g,512,512,30+pulse,'#74ffe0bb',2);
  if (run.beacon) Art.bus(g,512,509,54,run.t,run.beacon.hitUntil>run.t);
  function marker(p, color, txt) {
    const x = p.x * 16,
      y = p.y * 16;
    if (x < cx + 17 || x > cx + 623 || y < cy + 23 || y > cy + 337) {
      const {x:mx,y:my,a} = edgeIndicator(h,p,cx,cy);
      g.save();
      g.translate(mx, my);
      g.rotate(a);
      g.fillStyle = color;
      g.strokeStyle = '#141220';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(8, 0);
      g.lineTo(-4, -6);
      g.lineTo(-2, 0);
      g.lineTo(-4, 6);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
      label(g, txt, mx, my + (my-cy>280 ? -12 : 17), color, 11);
    }
  }
  const map = maps[profile.map];
  const goals = run.bossPhase ? [] : storyGoals();
  const next = nextDestination(goals,h);
  const boarding=map.task==='pumps' && !run.targets.length;
  const text = boarding ? 'FERRY' : run.stranded ? 'SANA' : run.escorting ? 'HOME' : run.ward?.remaining ? 'SANA' : storyMarker[map.task];
  const color = map.task==='boss' ? '#ff9074' : '#ffd16e';
  for (const p of goals) {
    if (!run.escorting) arc(g,p.x*16,p.y*16,17+pulse*2,color,1.5,0,TAU,color+'22');
    if (!run.escorting || run.stranded) Art.fit(g,boarding?'ferry':storyArt(map),p.x*16,p.y*16,28,false,frame);
    if (!run.escorting || !run.beacon || run.stranded) label(g,text,p.x*16,p.y*16-23,color,13);
  }
  for (const d of run.drops) {
    const x = d.x * 16,
      y = d.y * 16,
      bob = Math.round(pulse * 1.5);
    const color = d.type === 'locker' ? '#ffca61' : d.type === 'perk' ? '#cc94ff' : '#75ffd8';
    shadowAt(g, x, y + 5, 9);
    Art.fit(g, d.type === 'kit' ? 'repairKit' : d.type, x, y + bob, 17, false, frame);
    if (d.type === 'resupply') {
      label(g, 'RESUPPLY', x, y - 13, '#78fce7', 12);
      if (!d.pharmacy) marker(d, '#78fce7', 'REFILL');
    } else if (d.type === 'locker') {
      label(g, '+' + lockerScrap + ' scrap', x, y - 13, color, 11);
    }
  }
  if (run.escorting && !run.stranded) {
    const escort=run.groups?.[run.escortUnit] ?? run;
    const p=escort.trail[8] || escort.trail.at(-1) || escort.members[0];
    Art.draw(g,'sana',p.x*16,p.y*16,13,escort.face,frame);
  }
  const teams=run.groups ? liveUnits() : [run];
  const salvos=run.groups ? teams.flatMap(s=>s.salvos) : run.salvos;
  drawFireLayer(g,salvos);
  drawEnemies(g,h,frame,cx,cy,marker);
  if (run.groups) {
    for (const squad of teams) withUnit(squad,()=>drawSquad(g,frame));
    if (run.beacon && (!run.escorting || run.stranded)) marker(run.beacon,'#77ffcb','BUS');
  } else drawSquad(g,frame);
  drawHeading(g, Math.round(h.x * 16), Math.round(h.y * 16), controlled().heading);
  drawProjectiles(g,salvos);
  if (run.groups) drawTeams(g,cx,cy,teams);
  drawHealingLabels(g,teams,cy);
  if (next) marker(next,color,text);
  g.restore();
  if (controlled().iframes > 0.3 && profile.settings.flash) {
    g.strokeStyle = '#ff513888';
    g.lineWidth = 9;
    g.strokeRect(0, 0, 640, 360);
  }
  updateHUD();
}
function drawEnemies(g, h, frame, cx, cy, marker, width = 640, height = 360) {
  for (const e of run.enemies) {
    danger(g, e);
    if (showsAttackWarning(e) && !e.boss && !e.elite) marker(e, '#ff7f5d', '!');
  }
  for (const e of run.enemies) {
    if (e.state === 'spawn') continue;
    const x = Math.round(e.x * 16),
      y = Math.round(e.y * 16);
    const size = e.boss
      ? 42
      : (e.elite ? 1.45 : 1) * enemyTypes[e.id][3];
    if (e.elite || e.boss) marker(e, '#ff9369', e.boss ? 'BOSS' : 'ELITE');
    if (e.quarry) label(g, 'HUNT', x, y - 24, '#ffbe5c');
    if (x < cx - 28 || x > cx + width + 28 || y < cy - 28 || y > cy + height + 28) continue;
    shadowAt(g, x, y + size * 0.4, size * 0.55);
    if (e.elite || e.cracked > run.t) arc(g, x, y, size * 0.61, '#ffac4c', 1.5);
    if (e.cracked > run.t) label(g, 'BREAK', x, y + size * 0.8, '#ffba54', 10);
    if (e.slow > run.t) label(g, 'SLOW', x, y + size * 0.8, '#91dfff', 10);
    const fleeing = e.panic?.until > run.t && !(e.frozenUntil > run.t || e.stunnedUntil > run.t);
    Art.draw(g, e.id, x, y, size, fleeing ? e.x < e.panic.x : e.x > h.x,
      (e.state === 'walk' || e.id === 'moth') && !(e.frozenUntil > run.t) ? frame : 0, e.flash > 0 && profile.settings.flash);
    if (e.id === 'ironback' && !(e.cracked > run.t)) {
      const a = e.facing ?? angle(e,h);
      arc(g, x, y, 15, '#1e2843', 4, a-Math.PI/2, a+Math.PI/2);
      arc(g, x, y, 15, '#a8e3ff', 2, a-Math.PI/2, a+Math.PI/2);
    }
    if (e.frozenUntil > run.t) {
      arc(g, x, y, size * 0.65, spells.frost.color, 1, 0, TAU, '#84edff44');
      for (let j = 0; j < 6; j++) line(g, x, y, (j * TAU) / 6, 5, '#e3ffff', 1.5);
    }
    if (e.hp < e.max && !e.boss) {
      g.fillStyle = '#301d2c';
      g.fillRect(x - 8, y - size * 0.62, 16, 2);
      g.fillStyle = '#ff7660';
      g.fillRect(x - 8, y - size * 0.62, (16 * e.hp) / e.max, 2);
    }
    if (fleeing) {
      const top = y - size * 0.65 - 4 + Math.sin(run.t * 14 + e.uid);
      for (const side of [-1, 1]) line(g, x + side * 3, top, -Math.PI / 2 + side * 0.55, 4, '#dfa0ff', 2);
      line(g, x, top - 1, -Math.PI / 2, 5, '#fff1ff', 2);
    }
    if (e.stunnedUntil > run.t) {
      const top = y - size * 0.65 - 5;
      for (let i = 0; i < 3; i++) {
        const a = run.t * 7 + (TAU * i) / 3;
        label(g, '✦', x + Math.cos(a) * 8, top + Math.sin(a) * 3, '#ffdc62', 10);
      }
    }
    if (showsAttackWarning(e)) label(g, '!', x, y - size * 0.6 - 3, '#ff8f69', 17);
  }
}
const heldWeaponSize = { rpg: 19, launcher: 13, rifle: 13, sniper: 18, amr: 19, mg: 18, flamer: 16, sonic: 15,
  assault: 16, autoShotgun: 14, knife: 9, crowbar: 12, machete: 12, spear: 17, axe: 16 };
function drawTurret(g,t) {
  if (!t.hp) return;
  const x=t.x*16, y=t.y*16;
  shadowAt(g,x,y+6,10);
  Art.draw(g,'turret',x,y,19,false,0,t.hitUntil>run.t);
  line(g,x,y-2,t.heading,14,'#101427',6);
  line(g,x,y-2,t.heading,13,'#8eabb8',3);
  line(g,x,y-2,t.heading,7,'#ffbf4b',4);
  g.fillStyle='#080e1d';
  g.fillRect(x-11,y-17,22,5);
  g.fillStyle='#ffc252';
  g.fillRect(x-10,y-16,20*t.hp/120,3);
}
function drawSquad(g, frame) {
  for (const b of run.turretRounds) {
    line(g,b.x*16,b.y*16,b.a+Math.PI,6,'#ffa934',2);
    line(g,b.x*16,b.y*16,b.a+Math.PI,3,'#fff2b3',1.5);
  }
  for (const t of run.turrets) drawTurret(g,t);
  const h = hero(), pulse = Math.sin(run.t * 4);
  const cross = (run.bossPhase || run.survival) && run.enemies.find(e => e.id === 'surveyor' && e.state === 'cast');
  for (const f of [...run.members].reverse()) {
    const x = Math.round(f.x * 16),
      y = Math.round(f.y * 16);
    const size = { Robot: 15, Mutant: 17, Human: 14 }[people[f.id].race];
    shadowAt(g, x, y + 6, 9);
    if (cross && cross.lines.some(a => inBeam(cross,f,a))) {
      arc(g,x,y,11,'#390d28',3);
      arc(g,x,y,11,chargedPad(f)>=0 ? '#61fff6' : '#ff5071',1.5);
      arc(g,x,y,11,'#ffefb7',1.5,-Math.PI/2,TAU*(1-cross.timer/crossWindup)-Math.PI/2);
    }
    if (f.hitUntil > run.t) arc(g, x, y, 10, '#ff755f', 1.5, 0, TAU, '#ff513836');
    if (run.barrierUntil > run.t && f !== h) arc(g, x, y, 10, '#87caff', 1, 0, TAU, '#87caff20');
    if (f === h) {
      g.save();
      g.translate(x, y + 6);
      g.scale(1, 0.47);
      arc(g, 0, 0, 9, '#fff9d9', 1.5);
      g.restore();
    }
    if (f !== h && distance(f, h) < 0.7) g.globalAlpha = 0.55;
    Art.draw(g, f.id, x, y, size, run.face, f.walk ? frame : 0);
    g.globalAlpha = 1;
    const main = items[crew(f.id).gear[0]];
    if (main?.shield) {
      const facing = aimDirection(f);
      Art.fit(g, main.id, x + Math.round(Math.cos(facing) * 8), y + Math.round(Math.sin(facing) * 8), 13);
      if (!f.firing || !f.activeWeapon) continue;
    }
    const key = f.firing && f.activeWeapon ? f.activeWeapon : crew(f.id).gear[0] || crew(f.id).gear[1];
    const a = f.firing ? f.aim : run.face ? Math.PI - 0.2 : 0.2;
    g.save();
    g.translate(x, y + 1);
    g.rotate(a);
    if (Math.cos(a) < 0) g.scale(1, -1);
    Art.fit(g, key, 6, 0, heldWeaponSize[key] ?? 10);
    g.restore();
  }
  if (run.barrierUntil > run.t) {
    const left = run.barrierUntil - run.t;
    arc(g, h.x * 16, h.y * 16, 14, '#87caff66', 1, 0, TAU, '#87caff20');
    arc(g, h.x * 16, h.y * 16, 14, spells.barrier.color, 2, -Math.PI / 2, (TAU * left) / spells.barrier.duration - Math.PI / 2);
  }
  if (run.rushUntil > run.t && h.walk) {
    for (const side of [-1, 1]) {
      const p = point(h, run.heading + (side * Math.PI) / 2, 0.45);
      line(g, p.x * 16, p.y * 16, run.heading + Math.PI, 12 + 4 * pulse, spells.rush.color, 1.5);
    }
  }
}
function drawHealingLabels(g, squads, top) {
  const placed = [];
  for (const squad of squads) {
    const left = squad.mendLabelUntil - run.t;
    if (!(left > 0)) continue;
    const x = squad.members[0].x * 16;
    const highest = Math.min(...squad.members.map(f => f.y)) * 16;
    const anchor = Math.max(top + 16, highest - 36 - (1.3 - left) * 6);
    const y = [0,-17,-34,17,34].map(offset => anchor + offset).find(candidate =>
      candidate >= top + 16 && !placed.some(p => Math.abs(x - p.x) < 36 && Math.abs(candidate - p.y) < 16)
    ) ?? anchor;
    placed.push({x,y});
    g.globalAlpha = Math.min(1,left * 4);
    const green = '#75ff99';
    label(g,'HP',x-6,y,green,17);
    // Keep the up arrow pixel-aligned even when the display font lacks the glyph.
    g.save();
    g.translate(Math.round(x)+10,Math.round(y));
    for (const outline of [1,0]) {
      g.fillStyle = outline ? '#100f21' : green;
      for (let row = 0; row < 5; row++) {
        const half = row + outline;
        g.fillRect(-half,row-11-outline,half*2+1,1+2*outline);
      }
      g.fillRect(-1-outline,-6-outline,3+2*outline,7+2*outline);
    }
    g.restore();
    g.globalAlpha = 1;
  }
}
// The two flame textures loop in world time. A shared cache keeps the cost
// independent of weapon count and leaves the simulation's random stream alone.
const fireFrames = new Map(), coverMasks = new WeakMap();
function fireFrame(spray, time) {
  const frame = Math.floor(time * 24) % 32, key = frame + (spray ? 32 : 0);
  if (fireFrames.has(key)) return fireFrames.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 80;
  const c = canvas.getContext('2d'), im = c.createImageData(80, 80);
  const t = frame * TAU / 32;
  const colors = [[209,42,12,65],[248,53,9,145],[255,81,10,214],[255,131,15,236],
    [255,177,24,248],[255,218,52,252],[255,244,133,255],[255,255,224,255]];
  for (let y = -40; y < 40; y++) for (let x = 0; x < 80; x++) {
    // Stretch the turbulent bands along the flow. The jet travels away
    // from the muzzle, while the pool flickers upward over a steady base.
    const u = spray ? x : -y, v = spray ? y : x - 40;
    const bend = v + 1.7 * Math.sin(u * 0.19 - 3 * t + v * 0.22) + Math.sin(u * 0.4 - 4 * t);
    const n = Math.sin(0.48 * bend + 0.09 * u - t) * 0.42 +
      Math.sin(0.27 * bend - 0.21 * u + 4 * t) * 0.32 +
      Math.sin(0.87 * bend + 0.32 * u - 5 * t) * 0.17 +
      Math.sin(1.4 * v - 0.45 * u + 6 * t) * 0.09;
    let heat;
    if (spray) {
      const width = 4 + x * 0.42;
      heat = 1.46 - Math.hypot(x, y) / 68 - Math.abs(bend) / width +
        n * (0.18 + 0.006 * x);
      if (x < 8) continue;
    } else {
      const r = Math.hypot(v, u);
      const bed = 0.44 + 0.12 * Math.sin(u * 0.42 - t * 3 + Math.sin(v * 0.23));
      heat = bed + 0.57 * n - Math.max(0, r - 25) * 0.046;
    }
    if (heat > 0) im.data.set(colors[Math.min(7, Math.floor(heat * 8))], ((y + 40) * 80 + x) * 4);
  }
  c.putImageData(im, 0, 0);
  fireFrames.set(key, canvas);
  return canvas;
}
function clipToCover(g, origin, reach, aim, half, steps) {
  const cached = coverMasks.get(origin);
  let path = cached?.path;
  if (!path || cached.x !== origin.x || cached.y !== origin.y) {
    path = new Path2D();
    path.moveTo(0, 0);
    for (let i = 0; i <= steps; i++) {
      const a = aim - half + 2 * half * i / steps;
      const r = 16 * unobstructed(origin, a, reach);
      path.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    path.closePath();
    coverMasks.set(origin, {path,x:origin.x,y:origin.y});
  }
  g.clip(path);
}
// Draw both kinds of fire before characters so crowds stay readable.
function drawFireLayer(g, salvos) {
  for (const s of salvos) {
    const w = items[s.key];
    if (!w.cone && !w.burnRadius) continue;
    const origin = s.rounds[0];
    if (w.cone) {
      const size = s.remaining * 16;
      g.save();
      g.globalAlpha = Math.min(1, s.sprayLeft / 0.12);
      g.translate(origin.x * 16,origin.y * 16);
      clipToCover(g,origin,s.remaining,origin.a,w.cone * Math.PI / 360,24);
      g.rotate(origin.a);
      g.drawImage(fireFrame(true,run.t),0,-size / 2,size,size);
      g.restore();
      continue;
    }
    if (s.burnAge === undefined) {
      const x = origin.x * 16, y = origin.y * 16;
      const t = s.traveled / (s.traveled + s.remaining || 1);
      shadowAt(g,x,y,5);
      Art.fit(g,'molotov',x,y - 4 * t * (1 - t) * 21,14);
      continue;
    }
    const radius = w.burnRadius * 16;
    g.save();
    g.translate(origin.x * 16, origin.y * 16);
    clipToCover(g, origin, w.burnRadius, 0, Math.PI, 60);
    g.globalAlpha = Math.min(1, (w.burnDuration - s.burnAge) * 4);
    g.fillStyle = '#dd320c55';
    g.fillRect(-radius, -radius, radius * 2, radius * 2);
    g.drawImage(fireFrame(false, s.burnAge), -radius, -radius, radius * 2, radius * 2);
    g.restore();
  }
}
function drawProjectiles(g, salvos) {
  for (const v of fx) {
    g.globalAlpha = Math.min(1, (v.life / v.max) * 1.6);
    const x = v.x * 16,
      y = v.y * 16;
    if (v.type === 'magic') {
      const reach = v.radius * (1 - (v.life / v.max) ** 3);
      arc(g, x, y, reach, v.color, 2);
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        line(g, x + Math.cos(a) * reach, y + Math.sin(a) * reach, a, 5, v.color, 2);
      }
    }
    if (v.type === 'beam') {
      line(g, x, y, v.aim, 16 * v.length, '#85fff5', 2);
      line(g, x, y, v.aim, Math.min(10, 16 * v.length), '#fff', 3);
    }
    if (v.type === 'hammerImpact') {
      const age = 1 - v.life / v.max;
      const radius = 3 + 10 * age;
      arc(g, x, y, radius, '#ffac43', 2, 0, TAU, age < 0.3 ? '#fff2accc' : null);
      for (let i = 0; i < 6; i++) {
        const a = v.aim + i * TAU / 6;
        line(g, x + Math.cos(a) * radius, y + Math.sin(a) * radius, a, (i % 2 ? 4 : 8) * (1 - age), '#fff4bf', 2);
      }
    }
    if (v.type === 'shove') {
      const t = 1 - (v.life / v.max) ** 2;
      const tx = x + v.dx * 16 * t, ty = y + v.dy * 16 * t;
      const traveled = Math.hypot(tx - x, ty - y);
      for (const off of [-4, 0, 4]) {
        const sx = tx - Math.sin(v.aim) * off, sy = ty + Math.cos(v.aim) * off;
        const length = v.heavy ? Math.min(traveled, off ? 14 : 23) : off ? 5 : 9;
        line(g, sx, sy, v.aim + Math.PI, length, off ? v.color || '#ffb05e' : v.color ? '#fff' : '#fff2bd', v.heavy ? 2 : 1.5);
      }
    }
    if (v.type === 'swing') {
      const radius = v.length * 16;
      const start = v.aim - v.halfSweep;
      const end = v.aim + v.halfSweep;
      const tip = end - (end - start) * (v.life / v.max) ** 2;
      const weapon = items[v.key];
      const heavy = weapon.category === 'heavyMelee';
      const tint = isHeavyBlunt(weapon) ? '#ffb646' : v.key === 'sabre' ? '#83fff6'
        : weapon.family === 6 ? '#c5e2ff' : '#fff1be';
      if (v.key === 'spear') {
        const extension = Math.sin(Math.PI * v.life / v.max);
        const length = radius * (0.45 + 0.55 * extension);
        line(g,x,y,v.aim,length,'#775141',3);
        line(g,x,y,v.aim,length,'#ffd689',1);
        const tipX=x+length*Math.cos(v.aim), tipY=y+length*Math.sin(v.aim);
        for (const side of [-1,1]) line(g,tipX,tipY,v.aim+Math.PI+side*0.34,7,tint,2);
      }
      arc(g, x, y, radius, tint + '99', 1, start, end);
      arc(g, x, y, radius, tint, heavy ? 3 : 2, Math.max(start, tip - 1.1), tip);
      arc(g, x, y, radius - 3, tint + '99', 1, Math.max(start, tip - 0.65), tip);
    }
    if (v.type === 'number') label(g, v.label, x, y - 10 - (v.max - v.life) * 23, v.color);
    if (v.type === 'burst')
      for (let i = 0; i < 6; i++) line(g, x, y, (i * TAU) / 6, 12 * (1 - v.life / v.max), v.color || '#ffac69', 1);
    if (v.type === 'explosion') {
      const t = 1 - v.life / v.max;
      const r = v.radius * 16 * (1 - (1 - t) ** 4);
      arc(g, x, y, r, '#ffae54', 2, 0, TAU, '#ff803324');
      for (let j = 0; j < 12; j++) {
        const a = j * TAU / 12 + x;
        const d = r * (j % 2 ? 0.8 : 0.55);
        const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d;
        arc(g, sx, sy, 2 + 6 * (1 - t), '#cc532b', 1, 0, TAU, t < 0.45 ? '#ffbe45' : '#855747');
        line(g, sx, sy, a, r * 0.24, '#ffeab0', 2);
      }
    }
    if (v.type === 'blast') arc(g, x, y, 24, '#ff936b', 3, 0, TAU, '#ff553899');
    if (v.type === 'line') for (const a of [v.aim, v.aim + Math.PI]) line(g, x, y, a, 1100, '#ff8758', 14);
  }
  g.globalAlpha = 1;
  for (const shot of salvos) {
    if (items[shot.key].cone || items[shot.key].burnRadius) continue;
    for (const b of shot.rounds) {
      const x = b.x * 16,
        y = b.y * 16;
      if (items[shot.key].wave) {
        const half = items[shot.key].wave * Math.PI / 360;
        g.save();
        g.translate(x, y);
        clipToCover(g, b, shot.traveled + shot.remaining, b.a, half, 36);
        for (let i = 0; i < 3; i++) {
          const r = shot.traveled * 16 - i * 8;
          if (r <= 0) break;
          g.globalAlpha = (1 - i * 0.32) * Math.min(1, shot.remaining * 1.5);
          arc(g, 0, 0, r, '#a646fc77', 6, b.a - half, b.a + half);
          arc(g, 0, 0, r, i ? '#cd93ff' : '#a8ffff', 1.5, b.a - half, b.a + half);
        }
        g.restore();
        continue;
      }
      if (items[shot.key].lob) {
        const t = shot.traveled / (shot.traveled + shot.remaining || 1);
        const lift = 4 * t * (1 - t) * 21;
        shadowAt(g, x, y, 5);
        if (shot.fuse && !shot.remaining)
          arc(g, x, y, 8, '#ffcb45', 2, -Math.PI / 2, TAU * shot.fuse / items[shot.key].fuse - Math.PI / 2);
        if (shot.key === 'grenade') Art.fit(g, 'grenade', x, y - lift, 10);
        else arc(g, x, y - lift, 3, '#472632', 1, 0, TAU, '#ffcc48');
        continue;
      }
      if (shot.key === 'rpg') {
        line(g, x, y, b.a + Math.PI, 17, '#ffa04399', 4);
        line(g, x, y, b.a + Math.PI, 12, '#fff2a5', 2);
        line(g, x, y, b.a + Math.PI, 7, '#314432', 5);
        line(g, x, y, b.a + Math.PI, 4, '#bada66', 3);
        continue;
      }
      const tail = Math.min(shot.traveled * 16, shot.key === 'amr' ? 13 : items[shot.key].category === 'rifle' ? 8 : 4);
      line(g, x, y, b.a + Math.PI, tail, '#fa9e35', 2);
      line(g, x, y, b.a + Math.PI, Math.min(3, tail), '#fff7bf', 2);
    }
  }
  for (const b of run.bullets) {
    arc(g, b.x * 16, b.y * 16, 3, '#611932', 1, 0, TAU, b.source === 'moth' ? '#f861ce' : '#ff595d');
    arc(g, b.x * 16, b.y * 16, 1, '#fff7a5', 1);
  }
}
