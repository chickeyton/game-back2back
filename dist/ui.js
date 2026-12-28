'use strict';
let page = 'loading',
  selected = 'joe',
  tab = 'squad',
  noticeTimer;
const screenEl = $('screen'),
  modal = $('modal'),
  field = $('field');
const iconPaths = {
  newGame: 'M6 1h4v5h5v4h-5v5H6v-5H1V6h5z',
  unlock: 'M5 7V4h1V2h2V1h5v1h2v4h-2V4h-1V3H9v1H8v3h4v8H1V7zm1 3v3h2v-3z',
  export: 'M7 1h2v1h1v1h1v1h1v1h1v2h-3V6H9v5H7V6H6v1H3V5h1V4h1V3h1V2h1zM1 10h2v3h10v-3h2v5H1z',
  import: 'M7 1h2v5h1V5h3v2h-1v1h-1v1h-1v1H9v1H7v-1H6V9H5V8H4V7H3V5h3v1h1zM1 10h2v3h10v-3h2v5H1z',
  heart: 'M2 2h4v1h1v1h2V3h1V2h4v2h2v5h-2v2h-2v2h-2v2H6v-2H4v-2H2V9H0V4h2z',
  ammo: 'M2 1h2v2h1v9H1V3h1zm5 0h2v2h1v9H6V3h1zm5 0h2v2h1v9h-4V3h1zM1 13h4v2H1zm5 0h4v2H6zm5 0h4v2h-4z',
  fuel: 'M2 1h7v3h2v1h3v10H1V5h1zm2 2v2h3V3zm3 4v1H6v2H5v2h1v1h3v-1h1v-2H9V8H8V7zm5-6h3v3h-3z',
  explosives: 'M7 4h4v2h2v2h1v5h-2v2H4v-1H2v-2H1V8h2V6h3V5h1zM4 8h2v2H4zm6-7h2v3h-2zm3 2h3v2h-3z',
  cells: 'M5 0h6v2h2v13H3V2h2zm3 3L5 9h3l-1 4 5-7H9l1-3z',
  frost: 'M7 0h2v5l4-4 2 2-4 4h5v2h-5l4 4-2 2-4-4v5H7v-5l-4 4-2-2 4-4H0V7h5L1 3l2-2 4 4z',
  rush: 'M0 2h4l5 6-5 6H0l5-6zM7 2h4l5 6-5 6H7l5-6z',
  barrier: 'M7 0h2v1h3v1h3v7h-1v2h-2v2h-2v2H6v-2H4v-2H2V9H1V2h3V1h3zM7 3H5v1H3v4h1v2h2v2h2V3z',
  mend: 'M5 1h6v4h4v6h-4v4H5v-4H1V5h4z',
  turret: 'M1 13h14v2H1zM4 11V6l2-2h4l2 2h4v2h-4v3zM7 2h2v3H7z',
  shockwave: 'M8 0h5l-3 6h5L4 16l2-7H1z',
  play: 'M3 1h2v1h2v2h2v1h2v2h2v2h-2v2H9v1H7v2H5v1H3z',
  depot: 'M1 5h3V3h3V1h2v2h3v2h3v10h-4V8H5v7H1zM6 9h4v2H6zM6 12h4v3H6z',
  book: 'M0 2h6v1h4V2h6v11h-6v1H6v-1H0zm2 2v7h4v1h1V5H6V4zm12 0h-4v1H9v7h1v-1h4z',
  gear: 'M6 0h4v2h2V1h2v2h1v2h-1v1h2v4h-2v1h1v2h-1v2h-2v-1h-2v2H6v-2H4v1H2v-2H1v-2h1v-1H0V6h2V5H1V3h1V1h2v1h2zm0 5v1H5v4h1v1h4v-1h1V6h-1V5z',
  volume:
    'M0 6h3V5h1V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H3v-1H0zM10 5h1v1h1v4h-1v1h-1zm2-3h1v1h1v1h1v2h1v4h-1v2h-1v1h-1v1h-1v-2h1v-2h1V6h-1V4h-1z',
  mute: 'M0 6h3V5h1V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H3v-1H0zM10 5h2v2h2V5h2v2h-2v2h2v2h-2V9h-2v2h-2V9h2V7h-2z',
  full: 'M0 0h6v2H2v4H0zm10 0h6v6h-2V2h-4zM0 10h2v4h4v2H0zm14 0h2v6h-6v-2h4z',
  close: 'M2 0 8 6 14 0 16 2 10 8 16 14 14 16 8 10 2 16 0 14 6 8 0 2z',
  pause: 'M3 1h4v14H3zm6 0h4v14H9z',
  skull: 'M3 1h10v2h2v8h-3v4H4v-4H1V3h2zm0 4v4h4V5zm6 0v4h4V5zM6 12v3h1v-3zm3 0v3h1v-3z',
};
const icon = (id) =>
  `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" fill-rule="evenodd" shape-rendering="crispEdges"><path d="${iconPaths[id]}"/></svg>`;
const btn = (act, label, cls = '', disabled = false) =>
  `<button class="${cls}" data-act="${act}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const square = (act, label, id) =>
  `<button class="square" aria-label="${label}" title="${label}" data-act="${act}">${icon(id)}</button>`;
const portrait = (id) => `<canvas width="64" height="64" class="portrait" data-art="${id}"></canvas>`;
function paintIcons() {
  document
    .querySelectorAll('[data-art]')
    .forEach((c) => Art.fit(c.getContext('2d'), c.dataset.art, 32, 32, 56));
}
function notify(msg) {
  clearTimeout(noticeTimer);
  $('notice').textContent = msg;
  noticeTimer = setTimeout(() => ($('notice').textContent = ''), 2800);
}
function panel(title, body) {
  modal.innerHTML = `<header><h2>${title}</h2>${square('close', 'Close', 'close')}</header><div class="content">${body}</div>`;
  paintIcons();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function drawDemoStamp() {
  const canvas=$('demoStamp'), g=canvas.getContext('2d');
  g.save();
  g.scale(2,2);
  // A worn rubber stamp. Keep the impression fixed when the menu reopens.
  g.fillStyle='#180d1be6';
  g.beginPath();
  g.roundRect(3,3,210,72,6);
  g.fill();
  const ink=g.createLinearGradient(0,0,216,68);
  ink.addColorStop(0,'#ff473d');
  ink.addColorStop(0.65,'#ff6050');
  ink.addColorStop(1,'#ee3634');
  g.fillStyle=g.strokeStyle=ink;
  for(const [inset,weight] of [[6,5],[12,1.5]]){
    g.beginPath();
    g.roundRect(inset,inset,216-2*inset,78-2*inset,3);
    g.lineWidth=weight;
    g.stroke();
  }
  // Condensed block letters with clipped corners, independent of font loading.
  const letters=new Path2D(
    'M20 18H50L59 27V51L50 60H20Z M33 28V50H42L46 46V32L42 28Z '+
    'M66 18H101V28H79V34H98V43H79V50H101V60H66Z '+
    'M108 60V18H123L131 36L139 18H154V60H142V37L134 53H128L120 37V60Z '+
    'M161 26L169 18H189L197 26V52L189 60H169L161 52Z M174 30V48L176 50H182L184 48V30L182 28H176Z');
  g.fill(letters,'evenodd');
  let seed=528;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  g.globalCompositeOperation='destination-out';
  for(let i=0;i<1050;i++){
    const x=rand()*216, y=rand()*78;
    g.globalAlpha=0.35+rand()*0.65;
    g.fillRect(x,y,0.4+rand()**4*3.4,0.4+rand()**3*1.6);
  }
  g.restore();
}
function drawLogo() {
  const canvas = $('logo'),
    g = canvas.getContext('2d');
  const glyphs = {
    B: ['1111110', '1100011', '1100011', '1111110', '1100011', '1100011', '1111110'],
    A: ['0111110', '1100011', '1100011', '1111111', '1100011', '1100011', '1100011'],
    C: ['0111110', '1100011', '1100000', '1100000', '1100000', '1100011', '0111110'],
    K: ['1100011', '1100110', '1101100', '1111000', '1101100', '1100110', '1100011'],
    T: ['111111', '111111', '001100', '001100', '001100', '001100', '001100'],
    O: ['011110', '110011', '110011', '110011', '110011', '110011', '011110'],
  };
  function word(str, y, width, h, light, dark, shadow, depth = 4) {
    const units = [...str].reduce((n, k) => n + glyphs[k][0].length + 1, 0) - 1;
    const left = Math.floor((canvas.width - width) / 2);
    let col = 0;
    for (const k of str) {
      const rows = glyphs[k];
      for (let j = 0; j < 7; j++)
        for (let i = 0; i < rows[j].length; i++) {
          if (rows[j][i] !== '1') continue;
          const x = left + Math.round(((col + i) * width) / units),
            w = left + Math.round(((col + i + 1) * width) / units) - x;
          const top = y + j * h;
          g.fillStyle = shadow;
          g.fillRect(x, top + depth, w, h);
          g.fillStyle = j < 4 ? light : dark;
          g.fillRect(x, top, w, h);
          if (!j || rows[j - 1][i] === '0') {
            g.fillStyle = '#fff6bf88';
            g.fillRect(x, top, w, 1);
          }
        }
      col += rows[0].length + 1;
    }
  }
  word('BACK', 0, 202, 6, '#fff5dd', '#f8e5c3', '#986056');
  word('TO', 50, 39, 3, '#ffcf61', '#ffb636', '#963f24', 2);
  word('BACK', 77, 202, 6, '#ffb636', '#ff8629', '#a93825');
  // Mirrored chevrons point out from the center of the formation.
  for (const side of [-1, 1]) {
    g.save();
    g.translate(canvas.width / 2, 60);
    g.scale(side, 1);
    for (const [offset, color] of [[2, '#983f25'], [0, '#ffae32']]) {
      g.fillStyle = color;
      g.fillRect(26, offset - 2, 41, 5);
      for (const base of [68, 79, 90]) {
        for (let j = -3; j <= 3; j++)
          g.fillRect(base + 6 - 2 * Math.abs(j), offset + j * 3 - 1, 5, 3);
      }
    }
    g.restore();
  }
  let seed = 373;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 560; i++) {
    g.fillStyle = rand() > 0.7 ? '#35193295' : '#67292c3b';
    g.fillRect(Math.floor(rand() * 201), Math.floor(rand() * 118), rand() > 0.95 ? 3 : 1, 1);
  }
}
let pendingReport=null;

// All pickups from one simulation tick share a pause. A rescue is shown
// first, then each gear drop, then any outcome that was already decided.
let pendingPickups=null;
function showPickups(rescued,gear,outcome) {
  stopFrames();
  keys.clear();
  page='pickup';
  pendingPickups={rescued,gear,outcome};
  if (rescued) sound('success');
  drawPickup();
}
function drawPickup() {
  const {rescued,gear}=pendingPickups;
  const key=rescued || gear[0];
  const item=items[key];
  const detail=rescued ? 'Available in the Depot reserve' :
    [slots[item.slot],weaponRestriction(item),'Equip at the Depot after the fight'].filter(Boolean).join(' · ');
  modal.innerHTML=`<div class="content pickupDialog ${rescued?'':'gearPickup'}">
    <canvas id="pickupSprite" width="64" height="64" aria-hidden="true"></canvas>
    <h2 id="pickupTitle">${rescued?'Survivor rescued':'Gear collected'}</h2>
    <p>${rescued?'“'+rescuePosts[key][3]+'”':item.name}</p>
    <small>${detail}</small>
    ${btn('pickupOK','OK','primary')}
  </div>`;
  modal.setAttribute('aria-labelledby','pickupTitle');
  const context=$('pickupSprite').getContext('2d');
  if (rescued) Art.draw(context,key,32,32,52);
  else Art.fit(context,key,32,32,56);
  if (!modal.open) modal.showModal();
  modal.querySelector('button').focus();
}
function acknowledgePickup() {
  if (page!=='pickup') return;
  const {rescued,gear,outcome}=pendingPickups;
  if (rescued) {
    pendingPickups.rescued=null;
    if (!outcome) {
      nextRescue();
      say(run.rescue ? 'Another survivor is waiting in this district' : 'All survivors in this district are safe',3);
    }
  } else gear.shift();
  if (gear.length) return drawPickup();
  pendingPickups=null;
  modal.removeAttribute('aria-labelledby');
  modal.close();
  if (outcome) finish(outcome);
  else resume();
}
function showOutcome({outcome,win,map,source,report}) {
  const lost=outcome==='defeat';
  const status=win ? 'Mission completed' : lost ? 'Mission failed' : 'Squad withdrawn';
  let reason;
  if (win) {
    reason=bossMaps.get(map.boss).title+' was defeated. Your squads made it out.';
  } else if (!lost) {
    reason='You called the squads back to the Depot with their loot.';
  } else if (run.groups) {
    reason='Your last squad fell in wave '+Math.max(1,run.wave)+'.';
  } else {
    const victim=people[run.lastHit]?.name;
    reason=victim ? victim+' took the final hit from '+source+'.' : 'Your squad ran out of HP.';
  }
  pendingReport=report;
  field.hidden=false;
  screenEl.innerHTML=`<section class="outcome ${win?'victory':lost?'defeat':'withdrawal'}" role="dialog"
    aria-modal="true" aria-labelledby="outcomeTitle" aria-describedby="outcomeReason">
    <div class="outcomeBand"><div class="outcomeContent">
      <div class="outcomeLocation">${map.name} · ${timeText(run.t)}</div>
      <h1 id="outcomeTitle">${status}</h1>
      <p id="outcomeReason">${reason}</p>
      ${btn('acknowledge','OK','primary')}
      <div class="outcomeKeys"><kbd>Enter</kbd> or <kbd>Space</kbd></div>
    </div></div>
  </section>`;
  screenEl.querySelector('[data-act="acknowledge"]').focus({preventScroll:true});
}

function acknowledgeOutcome() {
  if (page!=='outcome' || !pendingReport) return;
  page='results';
  field.hidden=true;
  screenEl.innerHTML=pendingReport;
  pendingReport=null;
  paintIcons();
}

function keyboardGuide() {
  // Key positions match a compact keyboard. Only live bindings have legends.
  const colors = ['#ffeace','#ffc05e','#75ebc6','#c6a7ff','#90cdff'];
  const key = (x,y,w=30,legend='',group=0) => {
    const c=legend ? colors[group] : '#514c60';
    return `<g transform="translate(${x} ${y})">
      <rect width="${w}" height="27" rx="3" stroke="${c}" stroke-width="${legend?1.8:1}" fill="${legend?c+'24':'#151626'}"/>
      ${legend?`<path d="M2 25h${w-4}" stroke="${c}" opacity=".55"/><text x="${w/2}" y="20" fill="${c}" font-size="${legend==='ESC'?17:21}">${legend}</text>`:''}
    </g>`;
  };
  const row=(x,y,n,start,labels,group)=>Array.from({length:n},(_,i)=>key(x+34*i,y,30,labels[i-start],group)).join('');
  const label=(i,x,y,name,path)=>`<path d="${path}" stroke="${colors[i]}" fill="none" stroke-width="1.5"/><text x="${x}" y="${y}" font-size="20" fill="${colors[i]}">${name}</text>`;
  const spells=Object.values(spellKeys);
  return `<svg class="keyboardGuide" role="img" aria-label="Pause with Escape. Move with WASD or the arrow keys. Magics U I O, J K L. Resources 1 2 3 4. Switch squad with less than or greater than." viewBox="0 0 562 200" text-anchor="middle">
    <path d="M9 30H553V34H557V166H553V170H9V166H5V34H9Z" fill="#0b0d1bf5" stroke="#80798a" stroke-width="2"/>
    ${key(15,39,40,'ESC')}${row(59,39,11,0,resourceKeys.map(k=>resources[k].hotkey),1)}${key(433,39,114)}
    ${key(15,71,48)}${row(67,71,10,1,['W'],2)}${key(407,71,49)}
    ${key(15,103,56)}${row(75,103,10,0,['A','S','D'],2)}${key(415,103,37)}
    ${key(15,135,72)}${row(91,135,10,7,['&lt;','&gt;'],4)}${key(431,135,21)}
    ${key(490,103,30,'↑',2)}${row(456,135,3,0,['←','↓','→'],2)}
    ${label(0,36,19,'PAUSE','M35 23V37')}
    ${label(1,125,19,'RESOURCES','M125 23V32M60 37V32H190V37')}
    ${label(3,326,19,'MAGICS','M326 23V68')}
    ${label(2,124,192,'MOVE','M124 176V134M75 132H173')}
    ${label(4,360,192,'SWITCH SQUAD','M360 176V167M329 164V167H391V164')}
    ${[...spells].map((letter,i)=>key((i<3?67:75)+(6+i%3)*34,i<3?71:103,30,letter,3)).join('')}
  </svg>`;
}
function startCampaign(unlocked) {
  const settings=profile.settings;
  profile=newProfile(unlocked);
  profile.settings=settings;
  selected='joe';
  run=null;
  modal.close();
  save();
  depot('squad');
}
function title() {
  page = 'title';
  field.hidden = true;
  screenEl.innerHTML = `<section class="title">
 <div class="embers">${Array.from({ length: 38 }, () => `<i style="left:${Math.random() * 100}%;top:${55 + Math.random() * 55}%;width:3px;height:3px;animation-delay:-${Math.random() * 10}s;animation-duration:${6 + Math.random() * 7}s"></i>`).join('')}</div>
 <nav><h1 style="width:100%"><span class="releaseVersion">v${document.querySelector('meta[name="application-version"]').content}</span><span class="titleMark"><canvas id="logo" class="logo" width="202" height="123" aria-label="Back to Back">Back to Back</canvas><canvas id="demoStamp" width="432" height="156" role="img" aria-label="DEMO">DEMO</canvas></span></h1>
 <div class="title-menu">
 ${btn('depot',icon('play')+'Continue','primary')}
 ${btn('new:normal',icon('newGame')+'New game')}
 ${btn('new:unlocked',icon('unlock')+'New game (all unlocked)')}
 ${btn('export',icon('export')+'Export save')}
 ${btn('import',icon('import')+'Import save','',readOnly)}
 ${btn('guide',icon('book')+'Field manual')}
 ${btn('settings',icon('gear')+'Settings')}
 </div></nav>
 <div class="tools">
 <a class="githubLink" href="https://github.com/chickeyton/game-back2back" target="_blank" rel="noopener noreferrer" title="View the source code on GitHub (opens in a new tab)">GitHub<svg aria-hidden="true" viewBox="0 0 12 12" fill="currentColor"><path d="M4 1h7v7H9V4H8v1H7v1H6v1H5v1H4v1H3v1H1V8h1V7h1V6h1V5h1V4h1V3H4z"/></svg></a>
 ${square('mute', profile.settings.muted ? 'Unmute' : 'Mute', profile.settings.muted ? 'mute' : 'volume')}${square('fullscreen', 'Fullscreen', 'full')}</div>
 ${keyboardGuide()}
 </section>`;
  drawLogo();
  drawDemoStamp();
  if (readOnly)
    panel(
      'Game already open',
      '<p>Another tab is using this save. Close that tab, then reload here to play.</p>' +
        btn('reload', 'Reload')
    );
}
function guide() {
  panel(
    'Field manual',
    `<h3>The city has merged with another world.</h3>
 <p>CIVIC tried to align two universes. The army fell. Joe has a rifle, a depot and a radio picking up voices across the breach.</p>
 <p><strong>Move</strong> with WASD or the arrow keys. Both weapons attack automatically. Weave around the marked attacks. Press Esc to pause.</p>
 <p><strong>Saving.</strong> A rescue is permanent on contact. Victory, defeat and Return with loot also keep your XP, scrap and collected gear. Reloading or abandoning a fight discards its other rewards and restores starting supplies.</p>
 <p><strong>Manage squads.</strong> Choose Alpha, Bravo or Charlie in Depot → Squad. Every squad deploys with its own leader and formation. You start in control of the squad selected in the Depot. Create a squad by picking a reserve survivor to lead it. Each survivor can belong to one squad. Disbanding a squad returns its members to reserve with their gear and XP.</p>
 <p><strong>Survival.</strong> Choose a map and survive for ${timeLimits.join(' or ')} minutes. Waves arrive every 10 seconds, with a mini-boss every fifth wave. At zero, the final boss arrives. Kill it and stay alive through the 10-second pickup window to complete the mission. If every squad falls, you fail.</p>
 <p><strong>Rescue.</strong> The first survivor is alone across the northern tracks at Last Stop. Later guards pursue nearby squads and return when you withdraw. Defeat all the survivor’s guards, then touch the survivor with any member of your controlled squad. Acknowledge with OK, Enter or Space. Each rescue reveals the next survivor. Find everyone on a map or beat its boss and survive to open the next map.</p>
 <p><strong>Terrain.</strong> Clear the rails when signals flash. Flooded beds slow the horde. Factory belts reverse after an amber warning. At Survey Tower, a charged blue plate absorbs a beam strike.</p>
 <p><strong>Switch squads.</strong> Press &lt; or &gt; or click a squad or its label. Other squads follow you, fight and cast spells. Each squad has its own HP. All squads share supplies.</p>
 <p><strong>Loot.</strong> Wave mini-bosses and final bosses always drop gear. Rescue guards drop med kits only. Move any squad member over a gold gear marker to collect it. Press OK, Enter or Space to continue. Gold lockers give ${lockerScrap} scrap, diamonds grant temporary boosts and med kits restore 15 HP.</p>
 <p><strong>Supplies.</strong> Pistols, physical melee weapons, shields and sentries are free. Other weapons pay once per shot, burst or swing. Click a resource or press 1 (ammo), 2 (explosives), 3 (fuel) or 4 (cells) to hold fire for all squads. A red slash means blocked. A red number means at least one weapon is short on supplies.</p>
 <p><strong>Resupply.</strong> Look for teal crates every 30 seconds. Low supplies get a larger refill.</p>
 <p><strong>Shop.</strong> Your squads share the Depot’s supplies. You keep what you pick up and spend what you fire, even on defeat. Stockpiling raises the pack price. Ammo stretches your scrap furthest. More powerful weapons burn through supplies faster. Catch several enemies with one attack to make each shot count.</p>
 <p><strong>Enemy density.</strong> Choose 1×, 2× or 5× beside Deploy. Larger waves add ordinary enemies. The boss schedule stays the same.</p>
 <p><strong>Coast road.</strong> Cross channels at low tide. Steam vents stun ordinary enemies. At Briar Abbey, silence the bells to stop reinforcements and expose the Saint after each volley.</p>
 <p><strong>Formation.</strong> Deploy one leader and up to six followers. The gold arrow points forward. Drag followers around the ring to set their positions relative to it. Followers stay at least 36° apart. Dragging into occupied space selects the nearest open angle. The ring turns only while the leader moves. Stop mid-turn to hold the current positions and firing angles. Followers fire outward and the leader fires forward. At 30° Aim, Joe’s rifle covers 15° on each side. Higher Aim tightens spread and shortens ranged cooldowns, including handgun cooldowns. It leaves the timing of rounds within a burst and damage ticks within a flame spray unchanged. Side weapons cover 360°.</p>
 <p><strong>Squad HP.</strong> Each hit costs the squad HP after the struck survivor’s defense reduces the damage. A bolt stops at the first survivor it hits. A blast can hurt several members, each using their own defense. The slowest member sets the pace.</p>
 <p><strong>Defense.</strong> Each survivor has armor plus 1 defense per ${strengthPerDefense} Strength. Each Ward adds 4 to everyone.</p>
 <p><strong>Riot shield.</strong> Equip it in the main slot for +${items.shield.armor} Armor. The bearer takes the impact and stops the charge if their Strength matches or exceeds the enemy’s. Skitters have ${chargeStrength.skitter} Strength, Bell oxen ${chargeStrength.ox} and the Conductor ${chargeStrength.conductor}. Elites gain ${eliteChargeBonus}. The shield guards in every direction and never attacks. Equip a side weapon to fight back.</p>
 <p><strong>Strength.</strong> Each point adds 1% to melee damage and attack speed. At 50 Strength, a bat’s base cooldown drops from 1.5 seconds to 1 second. At 100 Strength, all melee cooldowns are halved. Weapon mastery and Oil can shorten them further.</p>
 <p><strong>Energy weapons.</strong> Only robots can equip the laser carbine and laser sabre. Unit 6 and Relay can use both at once. Anyone can collect them for storage.</p>
 <p><strong>Sonic emitter.</strong> A robot can send a sound wave through a crowd. Every enemy it hits stops attacking and flees from the firing point for 1.4 seconds. Walls block the wave. It deals no damage, so pair it with a side weapon or a teammate covering the escape route.</p>
 <p><strong>Mutants.</strong> Moss and Brick have ${mutantArmor} innate Armor and deal ${mutantMeleeBonus}% extra melee damage after Strength bonuses. They start at ${people.moss.strength} and ${people.brick.strength} Strength respectively and gain 4 per level. Both have zero Aim and can use shields, physical melee weapons and magic. Place them between charging enemies and your shooters.</p>
 <p><strong>Passives.</strong> Each survivor brings a permanent ability shown in the depot. It works as leader or follower.</p>
 <p><strong>Leadership.</strong> Only the leader grants a squad bonus. Select a survivor in the depot to preview their ability, then choose Make leader to activate it. Check the current bonus on pause. Strength and Aim bonuses apply after leveling. Mutants always have zero Aim.</p>
 <p><strong>Turn speed.</strong> One follower turns at up to 180°/s. Each extra follower reduces that by 18°/s. With six followers the ring turns at 90°/s. Relay adds 30% to these speeds when leading. The leader still faces the new direction immediately.</p>
 <p><strong>Teamwork.</strong> When two survivors hit the same enemy within 1.5 seconds, the second hit deals 20% extra damage, or 40% when Joe leads. The first attacker earns an assist. Each enemy can trigger this once every 1.5 seconds. Overlap firing lanes or pair a ranged weapon with a close defender.</p>
 <p><strong>Magic.</strong> Choose one spell or none for each survivor. Each survivor starts casting at level ${magicUnlockLevel}. Click a spell or use U for Rush, I for Frost, O for Sentry, J for Mend, K for Barrier and L for Shockwave. Three unlocked casters in one squad recharge a shared spell in one third of the time.</p>
 <p><strong>Specialists.</strong> Mend heals every living squad and requires an injured squad. Only robots can deploy a stationary Sentry at their squad’s position. It recharges in ${spells.turret.cd} seconds, has its own HP and fires in any direction without spending ammo. Each squad member with Sentry equipped and unlocked adds two deployment slots. At the limit, a new cast replaces the oldest active sentry.</p>
 <p><strong>Team spells.</strong> Rush, Barrier and Shockwave affect all living squads. Wait for each effect to end before casting it again. Rush doubles movement and attack speed for ${spells.rush.duration} seconds. Weapons fire freely during Rush, even when blocked or out of supplies. Frost freezes ordinary enemies across the map for ${spells.frost.duration} seconds. Mini-bosses, bosses, bullets and new arrivals keep moving.</p>
 <p><strong>Shockwave.</strong> Each living squad sends out one pulse. It clears nearby enemy bullets, including boss shots, and knocks back and stuns ordinary enemies for ${spells.shockwave.duration} seconds. Mini-bosses and bosses resist both the push and stun. Overlapping pulses hit once. New bullets and enemies are unaffected.</p>
 <p><strong>Shots take time.</strong> Rifle bullets travel faster than handgun rounds. Each bullet or pellet loses half its remaining damage after passing through an enemy. Laser beams stop at the first enemy they hit.</p>
 <p><strong>Rifles.</strong> Before bonuses, a hunting rifle round hits up to two enemies, a sniper round hits three and an anti-materiel round hits four. The sniper reaches 18 tiles. Each pass halves the remaining damage.</p>
 <p><strong>Fire weapons.</strong> Molotov cocktails fly over walls and enemies. They ignite the ground for 3 seconds, hurting enemies in the flames every half second. Each flamethrower spray reaches 6 tiles in a 60° cone for 0.45 seconds. Enemies take damage on contact and every 0.15 seconds while inside. The jet leaves no ground fire. Walls block both kinds of fire. Allies are safe.</p>
 <p><strong>Shotguns.</strong> The pump hits hardest per shell. The auto shotgun fires every 0.55 seconds while a target stays in range. Both push Strays and Skitters back and deal 50% extra damage to them.</p>
 <p><strong>Automatics.</strong> The SMG fires five rounds for 7 damage each at up to 8 tiles. The assault rifle fires three rounds 0.05 seconds apart for 11 damage each at up to 10 tiles with 5° base spread, then recovers for 0.56 seconds. The machine gun fires five rounds for 11 damage each at up to 12 tiles, then recovers for 0.65 seconds. Mastery and Oil speed up firing and recovery. Losing all valid targets ends the burst early.</p>
 <p><strong>Explosives.</strong> Hand grenades fly over walls and enemies, then explode 0.4 seconds after landing. Launched grenades clear enemies and burst on landing. Rockets burst on first contact or at maximum range. Blasts push ordinary enemies away from the center. Damage and push fall to half at the edge. Walls block both. Elites and bosses resist the push. Your squad is safe inside the blast radius.</p>
 <p><strong>Melee.</strong> Survivors swing toward the nearest visible enemy in any direction and hit every visible enemy within the arc and reach of the weapon. Bats and hammers sweep 120°, sabres sweep 180°. A swing earns practice once, even against a crowd.</p>
 <p><strong>Blades.</strong> Use the combat knife for rapid strikes, the machete for a broad sweep or the spear to reach a line of enemies up to 2.45 tiles away. Mutants can swing the battle axe through 165° for heavy damage. These blades train the same skill as the laser sabre and cost no resources.</p>
 <p><strong>Blunt weapons.</strong> Anyone can swing a bat or crowbar. The crowbar trades some reach and sweep for a stronger 1.4-tile push. Only mutants can wield heavy melee weapons like the sledgehammer. A bat reaches ${items.bat.range} tiles and pushes enemies ${items.bat.knockback} tile. A sledgehammer reaches ${items.hammer.range} tiles and pushes them ${items.hammer.knockback} tiles. Brick adds another 0.5 tiles to either push. Each surviving hammer target has a ${Math.round(items.hammer.stunChance * 100)}% chance to be stunned for ${items.hammer.stunSeconds} seconds. Gold stars mark stunned enemies. Elites and bosses resist both effects.</p>
 <p><strong>Enemy health.</strong> Strays start with ${enemyTypes.stray[0]} HP and Skitters with ${enemyTypes.skitter[0]} HP. Each wave brings tougher enemies. For larger enemies, each follower adds ${enemyHpPerFollower * 100}% of solo enemy HP, up to ${Math.round(enemyHpPerFollower * maxFollowers * 100)}% for a full squad. Enemy density changes the number of enemies in each wave.</p>
 <p><strong>Training.</strong> Each kill earns one XP for the squad that landed the final hit. That squad splits its XP evenly. Each attack trains its own weapon family. At rank 2 carry a technique over to a different weapon family.</p>
 <h3>Threats</h3>
 <p><strong>Charge lanes.</strong> The red rails show the full path past the target. A charge can hit everyone in line once. Move sideways or put a strong shield bearer in front. The Conductor travels up to ${chargeMoves.conductor.length} tiles. Dodge the entire charge or stop it with a shield to break its guard. Turn and fire during the opening.</p>
 <p><strong>Survey Tower.</strong> A ring marks each survivor in a beam. Move the whole squad clear of the last cross to expose the Surveyor’s core. The second cross is diagonal, so step horizontally or vertically.</p>
 ${[
   ['stray', 'Stray', 'Use blades on packs and shotguns on small targets.'],
   [
     'skitter',
     'Skitter',
     `Flanks before leaping ${chargeMoves.skitter.length} tiles. Pistols prioritize, interrupt and deal 50% extra damage during a windup or leap.`,
   ],
   ['quill', 'Quill', 'Sidesteps after a volley. Rifles can interrupt its aim.'],
   ['ox', 'Bell ox', `Charges ${chargeMoves.ox.length} tiles. Strike with a blunt weapon during its warning to crack the shell.`],
   ['scribe', 'Scribe', 'A laser beam interrupts spellcasting.'],
   ['ironback', 'Ironback', 'The blue arc blocks 60% of bullet damage. Flank it, or crack the plate for 3 seconds with blunt weapons or explosives.'],
   ['blister', 'Blister', 'The shrinking ring counts down to a blast. Kill it before it bursts or use a shotgun to push it away.'],
   ['stitcher', 'Stitcher', 'Heals a wounded monster along a green thread. Rifle and laser hits break the link.'],
   ['brood', 'Brood carrier', 'Releases two Strays when killed. Finish it with a flamethrower or Molotov fire to destroy the eggs.'],
   ['moth', 'Dart moth', 'Fires three pink bolts, then flies sideways. Automatic weapons deal 50% more damage to it.'],
 ]
   .map(
     ([id, name, info]) => `<div class="group">${portrait(id)}<p><strong>${name}</strong> · ${info}</p></div>`
   )
   .join('')}
 ${btn('close', 'Got it', 'primary')}`
  );
}
function settings() {
  const s = profile.settings;
  panel(
    'Settings',
    `<label class="row">Sound effects<input id="volume" type="range" min="0" max="1" step=".05" value="${s.volume}"></label>
 ${[
   ['muted', 'Mute all sounds'],
   ['shake', 'Camera shake'],
   ['flash', 'Hit flashes'],
 ]
   .map(
     ([k, n]) => `<label class="row">${n}<input id="${k}" type="checkbox" ${s[k] ? 'checked' : ''}></label>`
   )
   .join('')}
 <label class="row">HUD size<input id="hud" type="range" min=".8" max="1.4" step=".1" value="${s.hud}"></label>
 ${btn('close', 'Done', 'primary')}`
  );
  modal.querySelectorAll('input').forEach(
    (el) =>
      (el.oninput = () => {
        s[el.id] = el.type === 'checkbox' ? el.checked : Number(el.value);
        save();
      })
  );
}
function exportSave() {
  const a = document.createElement('a');
  a.download = 'Back-to-Back-' + new Date().toISOString().slice(0, 10) + '.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify(depotSave(profile))], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
let incoming;
$('importer').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  try {
    const p = JSON.parse(await file.text());
    incoming = depotSave(restoreProfile(p));
    panel(
      'Import save?',
      `<p>Current roster · ${Object.keys(profile.roster).length} survivors</p>
  <p>Imported roster · ${Object.keys(p.roster).length} survivors · ${p.scrap} scrap</p>
  <p>This replaces your local save. Unfinished fights are discarded.</p>
  <div class="actions">${btn('confirmImport', 'Replace save', 'primary')}${btn('close', 'Cancel')}</div>`
    );
  } catch {
    panel('Invalid save', '<p>Choose a valid Back to Back save export.</p>' + btn('close', 'Back'));
  }
};
function closeModal() {
  if (page === 'paused' && $('resumeRun')) return resume();
  modal.close();
  if (page === 'paused') pausePanel();
  else if (page === 'title') title();
}
modal.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (page!=='pickup') closeModal();
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b && page==='combat' && !modal.open && run.groups && !readOnly) return clickTeam(e);
  if (!b || b.disabled) return;
  if (page==='pickup') {
    if (b.dataset.act==='pickupOK') acknowledgePickup();
    return;
  }
  const [action, ...args] = b.dataset.act.split(':');
  if (!readOnly && action === 'squad') return squadAction(...args);
  if (!readOnly && page==='combat' && !modal.open && run.groups) {
    if (action==='control') return switchTeam(Number(args[0]));
    if (action==='cycle') return cycleTeam(Number(args[0]));
  }
  if (action === 'cast') return castMagic(Number(args[0]));
  sound('click');
  if (action==='acknowledge') return acknowledgeOutcome();
  if (action === 'reload') return location.reload();
  if (action === 'guide') return guide();
  if (action === 'close') return closeModal();
  if (action === 'settings') return settings();
  if (action === 'export') return exportSave();
  if (action === 'import' && !readOnly) return $('importer').click();
  if (action === 'confirmImport' && !readOnly && incoming) {
    try {
      localStorage.setItem(saveKey + '-backup', JSON.stringify(depotSave(profile)));
    } catch {}
    profile = incoming;
    incoming = null;
    run = null;
    selected = team()[0].id;
    save();
    modal.close();
    title();
    return;
  }
  if (action === 'fullscreen') {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => notify('Fullscreen unavailable'));
    return;
  }
  if (action === 'mute') {
    profile.settings.muted = !profile.settings.muted;
    save();
    title();
    return;
  }
  if (readOnly) return;
  if (action === 'holdFire' && resourceKeys.includes(args[0])) {
    const k = args[0];
    profile.settings.holdFire[k] = !profile.settings.holdFire[k];
    updateSupplyMeter(run, b.parentElement.id);
    save();
    return;
  }
  if (action==='new' && page==='title') {
    const unlocked=args[0]==='unlocked';
    if (profile.started || profile.allUnlocked || profile.scrap || profile.bag.length || Object.keys(profile.roster).length>1) {
      panel(unlocked?'New game (all unlocked)':'New game',
        '<p>This replaces your current save. Export your save first if you want to keep it.</p>'+
        '<div class="actions">'+btn('close','Cancel')+btn('begin:'+args[0],'Start new game','primary')+'</div>');
      return;
    }
    return startCampaign(unlocked);
  }
  if (action==='begin' && page==='title') return startCampaign(args[0]==='unlocked');
  if (action==='play') {
    if (page==='paused') return resume();
    if (page==='depot' || page==='results') return deploy();
    return;
  }
  if (action==='title') {
    modal.close();
    if (profile.run) {
      profile=depotSave(profile);
      run=null;
      keys.clear();
      save();
    }
    title();
    return;
  }
  if (action === 'pause') return pause();
  if (action === 'retire') {
    modal.close();
    finish('retreat');
    return;
  }
  if (action === 'depot') {
    modal.close();
    depot(args[0] || 'squad');
    return;
  }
  depotAction(action, args);
});
document.addEventListener('keydown', (e) => {
  if (page==='outcome' || page==='pickup') {
    if ((e.key==='Enter' || e.code==='Space' || e.key===' ') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) page==='pickup' ? acknowledgePickup() : acknowledgeOutcome();
    }
    return;
  }
  if (!readOnly && !modal.open && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey &&
      page === 'combat') {
    const spell=Object.keys(spellKeys).find(key=>e.code==='Key'+spellKeys[key]);
    if (spell) {
      e.preventDefault();
      if (!e.repeat) castMagic(activeMagic.findIndex(s=>s.key===spell));
      return;
    }
    const k = resourceKeys.find(k => ['Digit','Numpad'].some(prefix=>e.code===prefix+resources[k].hotkey));
    if (k) {
      e.preventDefault();
      if (!e.repeat) document.querySelector('[data-act="holdFire:' + k + '"]')?.click();
      return;
    }
  }
  if (page==='combat' && run.groups && !modal.open && !readOnly && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const key=e.key;
    const dir=key==='<' || key===',' ? -1 : key==='>' || key==='.' ? 1 : 0;
    if (dir) {
      e.preventDefault();
      if (!e.repeat) cycleTeam(dir);
      return;
    }
  }
  if (e.repeat && e.key === 'Escape') return;
  if (e.key === 'Escape' && !modal.open) {
    if (page === 'combat') {
      e.preventDefault();
      pause();
    } else if (page === 'depot') title();
  }
  if (
    page === 'title' &&
    !modal.open &&
    e.key === 'Enter' &&
    !readOnly &&
    document.activeElement === document.body
  )
    document.querySelector('.title-menu [data-act="depot"]')?.click();
  if (
    page === 'combat' &&
    ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(e.code)
  ) {
    e.preventDefault();
    keys.add(e.code);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  if (page === 'combat') pause();
});
window.addEventListener('pagehide', () => {
  // Leave the previous campaign intact if the user reloads during startup.
  if (page==='loading') return;
  if (page==='combat') pause();
  else save();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && page === 'combat') pause();
});
loadGame().then(() => {
  selected = team()[0].id;
  title();
});
