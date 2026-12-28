'use strict';
const stat = (name, value) => `<div class="stat"><small>${name}</small><b>${value}</b></div>`;
const signed = (n) => (n > 0 ? '+' + n : String(n));
function weaponRestriction(w) {
  return w.exclusive ? w.exclusive + 's only' : '';
}
function costLabel(w) {
  if (w.slot > 1) return '';
  if (!w.resource) return 'No supply cost';
  const unit = w.perBurst ? 'burst' : w.pellets ? 'shell' : w.melee ? 'swing' : w.cone ? 'spray' : 'shot';
  const r = resources[w.resource];
  return '<span style="color:' + r.color + '">' + icon(w.resource) + ' ' + w.cost + ' ' +
    (w.resource === 'cells' && w.cost === 1 ? 'cell' : r.short.toLowerCase()) + ' / ' + unit + '</span>';
}
function supplyPreview(members) {
  const rates = supplyRates(members), needs = supplyNeeds(members);
  const rows = resourceKeys.filter(k => needs[k]).map(k => {
    const r = resources[k];
    const level = supplyLevel(profile.supplies[k],rates[k]);
    return `<span style="color:${r.color}">${icon(k)}
      ${r.short} ${profile.supplies[k]} <small>${level}</small></span>`;
  });
  return `<div class="loadPreview"><small>${rows.length ? 'Shared supplies' : 'No supplies required'}</small>
    <div>${rows.join('')}</div></div>`;
}
function supplyReport(g) {
  const stock = supplyStock(g);
  const rows = resourceKeys.map(k => {
    const a = g.cargo[k], r = resources[k];
    return `<span style="color:${r.color}">${icon(k)} ${r.short}</span><span>${a.spent}</span><span>${a.found}</span>
      <strong>${stock[k]}</strong>`;
  });
  return `<div class="supplyReport"><small>Supply</small><small>Used</small><small>Found</small>
    <small>Owned</small>${rows.join('')}</div>`;
}
function itemDescription(k, c) {
  const w = items[k];
  if (w.wave && !canEquip(c, k)) return weaponRestriction(w) + ' · No damage · Sends enemies fleeing for ' + w.panic + 's';
  if (!canEquip(c, k)) return weaponRestriction(w) || 'Mutants cannot use ranged weapons';
  if (w.shield) return '+' + w.armor + ' Armor · Stops charges up to ' + stats(c).strength + ' Strength · No attack';
  if (w.slot > 1)
    return [w.armor ? '+' + w.armor + ' armor' : '', w.speed ? signed(w.speed) + ' speed' : '']
      .filter(Boolean)
      .join(' · ');
  const v = weaponStats(c, k);
  if (w.wave) return 'No damage · ' + v.reach + ' tiles · ' + v.interval.toFixed(2) + 's · ' +
    w.wave + '° wave · enemies flee for ' + w.panic + 's';
  const details = [Math.round(v.damage) + (w.pellets ? ' ×' + w.pellets : '') + ' DMG', v.reach + (v.reach === 1 ? ' tile' : ' tiles')];
  if (w.pellets) {
    details.push('1 shell every ' + v.interval.toFixed(2) + 's');
  } else details.push(w.burstSize ? w.burstSize + '-round burst · ' + v.burstCooldown.toFixed(2) + 's cooldown' : v.interval.toFixed(2) + 's');
  if (w.melee) details.push(w.sweep + '° sweep');
  if (w.category === 'rifle') details.push('Up to ' + v.pierce + ' targets · −50% per pass');
  if (w.burnRadius) details.push('Over cover · ' + w.burnRadius + '-tile fire radius · hits every ' +
    w.burnInterval + 's for ' + w.burnDuration + 's');
  if (w.cone) {
    details[0] = Number((v.damage / w.sprayTicks).toFixed(1)) + ' DMG per tick';
    details.push(w.cone + '° spray · hits every ' + (w.sprayDuration / w.sprayTicks).toFixed(2) +
      's for ' + w.sprayDuration + 's · no ground fire');
  }
  if (w.beam) details.push('Stops at first target');
  if (w.blast) {
    details.push(w.blast + '-tile blast');
    details.push(w.overCover ? 'Over cover · ' + w.fuse + 's fuse' : w.lob ? 'Lob · bursts on landing' : 'Rocket · bursts on contact');
  }
  if (v.knockback) details.push(w.blast ? 'Push up to ' + v.knockback + ' tiles' : v.knockback + '-tile push');
  if (w.stunChance) details.push(Math.round(w.stunChance * 100) + '% stun for ' + w.stunSeconds + 's');
  return details.join(' · ');
}
function rosterCard(c) {
  const i = team().findIndex((p) => p.id === c.id),
    p = people[c.id];
  const other = callSigns[squadOf(c.id)];
  return btn(
    'select:' + c.id,
    `${portrait(c.id)}<span class="flex">${p.name}<small>Lv ${c.lv} · ${p.race}</small></span><span class="chip">${i === 0 ? 'Leader' : i < 0 ? other || 'Reserve' : 'Follower'}</span>`,
    'listBtn ' + (c.id === selected ? 'selected' : '')
  );
}
function leadershipPanel(id, active) {
  const ability = leadership[id];
  const title = active ? people[id].name + ' leads' : 'If promoted';
  return `<div class="leadership ${active ? 'leading' : 'candidate'}">
    <div><b>${title}</b><strong>${ability.name}</strong></div>
    <span>${ability.effect}</span>
  </div>`;
}
function characterPanel(c) {
  const s = stats(c),
    p = people[c.id];
  const spell = spells[unlockedSpell(c)];
  const [trait, benefit] = passives[c.id];
  const magicLabel = spell ? icon(c.magic) + spell.name : p.race === 'Robot' ? 'Unavailable' : c.lv < magicUnlockLevel ? '' : 'None';
  const progress = c.lv === 10 ? 100 : (100 * c.xp) / (xpUnits * xpCost(c.lv));
  return `<div class="panel"><div class="group">${portrait(c.id)}<div class="flex"><h2>${p.name}</h2><small>${p.race} · ${p.job}</small></div><h3 class="gold">Lv ${c.lv}</h3></div>
 <div><small>${c.lv === 10 ? 'Max level' : Number((c.xp / xpUnits).toFixed(2)) + ' / ' + xpCost(c.lv) + ' XP'}</small><span class="progress"><i style="width:${progress}%"></i></span></div>
 <div class="stats attributes" title="Defense = armor + 1 per ${strengthPerDefense} Strength and any leadership bonus. ${s.strength} Strength gives +${s.strength}% melee damage and attack speed, shortening melee cooldowns. Higher Aim widens the main attack sector, tightens spread and shortens ranged cooldowns.">${stat('Health', s.health)}${stat('Defense', s.defense)}${stat('Speed', Number(s.speed.toFixed(2)))}${stat('Aim', s.aim + '°')}${stat('Strength', s.strength)}${stat('Armor', s.armor)}</div>
 <div class="trait">${p.race === 'Mutant' ? `<div class="green"><strong>Mutant</strong> +${p.armor} Armor · +${mutantMeleeBonus}% melee damage</div>` : ''}<strong>${trait}</strong> ${benefit}</div>
 ${team()[0].id === c.id ? '' : leadershipPanel(c.id, false)}
 <div class="equipment">${slots
   .map((label, i) => {
     const k = c.gear[i];
     return btn(
       'gear:' + i,
       `<small>${label}</small>${k ? portrait(k) : '<span class="portrait" style="font-size:2rem;color:#9394aa">+</span>'}<span>${k ? items[k].name : 'Empty'}</span>`
     );
   })
   .join('')}</div>
 <div class="abilityRow">${btn('magic', '<small>Magic</small><span style="color:' + (spell?.color || 'inherit') + '">' + magicLabel + '</span>', 'magicSlot', p.race === 'Robot')}
 ${btn('skills', 'Weapon skills')}</div>${c.tech ? `<small>${techniques[c.tech.index][0]} · ${items[c.tech.key].name}</small>` : ''}</div>`;
}
function squadUI() {
  const c = crew(selected),
    member = team().findIndex((p) => p.id === selected);
  const from = member < 0 && callSigns[squadOf(selected)];
  const roster = [...team().map(f => crew(f.id)), ...Object.values(profile.roster).filter(c => !team().some(f => f.id === c.id))];
  return `${squadStrip()}<section class="grid squadGrid">
 <div class="panel rosterPanel"><div class="row"><h2>${squadName()}</h2><span class="chip">${team().length} / ${maxSquad}</span></div>
 <div class="stack rosterList">${roster.map(rosterCard).join('')}</div>
 ${Object.keys(profile.roster).length === 1 ? '<p class="meta">Defeat the Conductor at Last Stop to recruit Lin, your first follower.</p>' : ''}
 <div class="stack">${member === 0 ? '' : (member < 0 ? '' : btn('lead', 'Make leader')) + btn('toggle', member < 0 ? from ? 'Move from ' + from : 'Add follower' : 'Send to reserve', '', member < 0 && team().length >= maxSquad)}</div></div>
 <div class="panel"><div class="row"><h2>Formation</h2><span class="chip" id="aimLabel"></span></div>
 ${leadershipPanel(team()[0].id, true)}
 <canvas id="formation" width="520" height="450" aria-label="Drag followers around the ring. Right is forward relative to the leader's movement."></canvas>
 <p class="meta">Right is forward. <span class="green">Mint numbers show defense.</span> ${team().length > 1 ? 'Drag followers at least 36° apart. Turn speed <strong>' + Math.round((formationRate(team()) * 180) / Math.PI) + '°/s</strong>.' : ''}</p>
 <div class="stats">${stat('Squad HP', summary().hp)}${stat('Members', team().length + ' / ' + maxSquad)}${stat('Speed', Number(summary().speed.toFixed(2)))}</div>
 ${supplyPreview(team())}
 <div class="magicPreview">${squadMagic()
   .map(
     (s, i) =>
       `<div style="color:${s.color}"><span><kbd>${spellKeys[s.key]}</kbd> ${s.name}</span><small>${s.count > 1 ? '×' + s.count + ' · ' : ''}${s.cooldown}s</small></div>`
   )
   .join('')}</div>
 </div>${characterPanel(c)}</section>`;
}
function drawSector(g, x, y, axis, degrees, radius, active) {
  const half = (degrees * Math.PI) / 360;
  const color = active ? '#ffb239' : '#75dfcd';
  g.save();
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, radius, axis - half, axis + half);
  g.closePath();
  // Fade from the portrait rim to an open, transparent far edge.
  const light = g.createRadialGradient(x, y, 30, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(0.46, color + '92');
  light.addColorStop(1, color + '00');
  g.fillStyle = light;
  g.globalAlpha = active ? 0.62 : 0.35;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = light;
  g.globalAlpha = active ? 1 : 0.7;
  g.stroke();
  g.restore();
}
function formation() {
  const canvas = $('formation'),
    g = canvas.getContext('2d');
  const radius = 121,
    scale = radius / formationRadius;
  const squad = team();
  let dragging, previous;
  function draw() {
    g.fillStyle = '#0d1120';
    g.fillRect(0, 0, 520, 450);
    g.save();
    g.translate(260, 225);
    arc(g, 0, 0, radius, '#62708d', 2);
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48;
      line(
        g,
        Math.cos(a) * (radius - 4),
        Math.sin(a) * (radius - 4),
        a,
        i % 6 ? 8 : 14,
        '#79869d',
        i % 6 ? 1 : 3
      );
    }
    $('aimLabel').textContent = '';
    for (const p of squad) {
      const c = crew(p.id),
        active = p.id === selected;
      const degrees = stats(c).aim, main = items[c.gear[0]];
      if (active) {
        const side = items[c.gear[1]];
        $('aimLabel').textContent = main?.shield
          ? (side ? 'Shield' : 'Guard only') + ' · ' + stats(c).strength + ' STR'
          : main
            ? 'Main attack · ' + degrees + '°'
            : side?.melee
              ? '360° aim · ' + side.sweep + '° swing'
              : 'Side only · 360°';
      }
      if (!main || main.shield) continue;
      const a = p === squad[0] ? 0 : Math.atan2(p.y, p.x);
      drawSector(g, p.x * scale, p.y * scale, a, degrees, p === squad[0] ? 90 : 99, active);
    }
    for (const p of squad) {
      const x = p.x * scale,
        y = p.y * scale;
      const active = p.id === selected;
      const close = squad.some(other => other !== p && distance(p, other) * scale < 92);
      arc(g, x, y, 31, active ? '#ffb239' : '#586681', active ? 3 : 2, 0, TAU, '#161b2c');
      Art.draw(g, p.id, x, y - (close ? 6 : 0), close ? 36 : 45);
      const badgeX = x + (close ? 20 : 25), badgeY = y - (close ? 15 : 19);
      arc(g, badgeX, badgeY, close ? 12 : 14, '#528f92', 1.5, 0, TAU, '#11272e');
      label(g, String(stats(crew(p.id)).defense), badgeX, badgeY + 5, '#91f7dd', close ? 18 : 21);
      label(g, people[p.id].name, x, y + (close ? 26 : 47), active ? '#ffbd51' : '#f2ecdb', close ? 18 : 21);
    }
    drawHeading(g, 0, 0, 0, 2.8);
    g.restore();
  }
  function pos(e) {
    const b = canvas.getBoundingClientRect(),
      k = Math.min(b.width / 520, b.height / 450);
    return { x: (e.clientX - b.left - b.width / 2) / k, y: (e.clientY - b.top - b.height / 2) / k };
  }
  function place(p) {
    if (Math.hypot(p.x, p.y) < 15) return;
    const others = squad.slice(1).filter(f => f !== dragging);
    Object.assign(dragging, ringOffset(openBearing(bearing(p), others, bearing(dragging))));
    draw();
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || dragging) return;
    const p = pos(e);
    const under = squad.find(f => Math.hypot(f.x * scale - p.x, f.y * scale - p.y) < 36);
    let f = under;
    if (f === squad[0]) {
      selected = f.id;
      depot('squad');
      return;
    }
    if (!f && Math.abs(Math.hypot(p.x, p.y) - radius) < 25) f = squad.slice(1).find((m) => m.id === selected);
    if (!f) return;
    dragging = f;
    previous = { ...dragging };
    selected = f.id;
    canvas.setPointerCapture(e.pointerId);
    if (!under) place(p);
    draw();
  };
  canvas.onpointermove = (e) => {
    if (dragging && canvas.hasPointerCapture(e.pointerId)) place(pos(e));
  };
  function end(e) {
    if (!dragging || !e.isPrimary) return;
    if (e.type !== 'pointerup') Object.assign(dragging, previous);
    dragging = null;
    writeFormation(selectedPost(),squad);
    save();
    depot('squad');
  }
  canvas.onpointerup = end;
  canvas.onpointercancel = end;
  canvas.onlostpointercapture = end;
  draw();
}
function mapsUI() {
  const survival = profile.mode === 'survival';
  const record = index => survivalRecord(index) ? 'Best · ' + timeText(survivalRecord(index)) : 'No time yet';
  const i = profile.map, map = maps[i], chapter = chapters.indexOf(i);
  const next = chapters[chapter + 1], recruits=map.rescue;
  const routes = chapters.map((key,k) => {
    const row = maps[key], open = mapOpen(key), previous = chapters[k - 1];
    const status = !open
      ? 'Clear ' + maps[previous].name
      : survival ? record(key)
      : profile.clears[key] ? 'Cleared · ' + timeText(profile.best[key]) : row.objective+(row.defendBus?' + defend bus':'');
    return `<button class="route ${key === i ? 'chosen' : ''}" data-act="map:${key}" ${open ? '' : 'disabled'}>
      <span class="routeNo">${!survival && profile.clears[key] ? '✓' : String(k + 1).padStart(2, '0')}</span>
      <span>${row.name}<small>${status}</small></span></button>`;
  }).join('');
  return `<section class="mapBoard">
    <div class="panel routes">
      <div class="gameModes" role="group" aria-label="Game mode">
        ${['story','survival'].map(mode => `<button data-act="mode:${mode}" aria-pressed="${(mode==='survival')===survival}"
          class="${(mode==='survival')===survival ? 'selected' : ''}">${mode==='story'?'Story':'Survival'}</button>`).join('')}
      </div>${routes}
    </div>
    <div class="panel survey">
      <div class="row"><h2>${map.name}</h2><small class="green">${survival ? 'SURVIVAL' : 'CHAPTER 0' + (chapter + 1)}</small></div>
      <div class="overview"><canvas width="512" height="512" id="layout" aria-label="Map preview with starting point"></canvas></div>
      <p>${survival ? 'Waves arrive every 10 seconds. Each brings more enemies with more health.' : map.hint}</p>
    </div>
    <div class="panel briefing">
      ${survival ? `
      <small>Endless waves</small>
      <div class="group">${portrait(team()[0].id)}<h2>Outlast the horde</h2></div>
      <p>${usesTeamDeployment() ? squadName()+' leads. Other squads follow and defend themselves. Switch with &lt; / &gt; or click a squad.' : squadName()+' deploys. Create more squads to bring them along.'}</p>
      <div class="trait"><h3 class="gold">${record(i)}</h3>${map.name} · ${profile.density}× enemies</div>
      <p>Watch for mini-bosses every 5 waves and bosses every 10. They drop permanent gear. Keep gear and XP even on defeat.</p>` : `
      <small>Mission briefing</small>
      <div class="group">${portrait(storyArt(map))}<h2>${map.objective}</h2></div>
      ${map.defendBus ? '<div class="group green">'+portrait('survivorBus')+'<h2>Defend the bus</h2></div><small>All squads deploy. Switch with &lt; / &gt; or click a squad. Guards intercept threats and return to their posts.</small>' : occupiedSquads()>1 ? '<small>'+squadName()+' leads. Other squads follow and fight. Switch with &lt; / &gt; or click a squad.</small>' : ''}
      ${map.radio ? '<p>'+map.radio+'</p>' : ''}
      ${recruits.length ? '<hr><small>Survivors on clear</small><div class="actions">' + recruits.map(id => `<span class="group ${crew(id) ? 'green' : ''}">${portrait(id)}${people[id].name}${crew(id) ? ' ✓' : ''}</span>`).join('') + '</div>' : ''}
      <div class="trait"><h3 class="gold">${profile.clears[i] ? 'Cleared' : 'First clear'}</h3>${profile.allUnlocked ? 'All maps unlocked. Earn 50 scrap per clear.' : next !== undefined ? 'Open ' + maps[next].name + '.' : 'Finish the campaign.'}</div>`}
      <div class="flex"></div>
      ${!survival && map.task === 'training' ? '<small>Gold lockers contain scrap.</small>' : `<div><small>Elite & boss drops</small><div class="dropList">${map.loot.map(k => `<span title="${items[k].name}" aria-label="${items[k].name}">${portrait(k)}</span>`).join('')}</div></div>`}
      ${btn('depot:squad', 'Edit formation', 'subtle')}
    </div></section>`;
}
function drawOverview() {
  const g = $('layout').getContext('2d'), i = profile.map;
  g.drawImage(backdrop(i), 0, 0, 512, 512);
  if (i!==4) {
    g.save();
    g.scale(0.5,0.5);
    drawDistrict(g,i,null);
    g.restore();
  }
  g.fillStyle = '#0a0e2140';
  g.fillRect(0, 0, 512, 512);
  if (profile.mode !== 'survival' && maps[i].task === 'escort') {
    g.save();
    g.scale(0.5,0.5);
    drawShutter(g,false);
    g.restore();
    label(g,'ER',145,100,'#ff998d',19);
    label(g,'PHARMACY',115,426,'#88ffdc',18);
  }
  for (const p of profile.mode === 'survival' ? [] : storyPoints(i,'X')) {
    arc(g,p.x*8,p.y*8,20,'#ffd16e',3,0,TAU,'#141d2dd9');
    Art.fit(g,storyArt(maps[i]),p.x*8,p.y*8,28);
  }
  if (i===6 && profile.mode!=='survival') {
    Art.fit(g,'ferry',ferry.x*8,ferry.y*8,26);
    label(g,'FERRY',ferry.x*8,ferry.y*8-18,'#85ffdf',15);
  }
  arc(g, 256, 256, 22, '#82ffcd', 2, 0, TAU, '#141d2dd9');
  if (profile.mode!=='survival' && maps[i].defendBus) Art.fit(g,'survivorBus',256,256,36);
  else drawHeading(g,256,256,0,2);
  label(g, 'START', 256, 296, '#82ffcd', 20);
}
function selectMap(index) {
  if (!mapOpen(index)) return;
  profile.map = index;
  selected = team()[0].id;
}
const weaponNotes = {
  rifle:'Piercing shots', sniper:'Long-range precision', amr:'Heavy piercing shots',
  shotgun:'Close-range knockback', autoShotgun:'Rapid knockback',
  grenade:'Lob over cover', launcher:'Explodes on landing', rpg:'Explodes on impact',
  molotov:'Lingering ground fire', flamer:'Continuous flame cone',
  laser:'Instant beam', sonic:'Panic without damage', shield:'Blocks charges',
  pistol:'All-direction backup', bat:'Wide push', crowbar:'Strong push',
  knife:'Quick strikes', machete:'Wide slash', spear:'Long, narrow thrust',
  hammer:'Knockback and stun', axe:'Heavy cleave', sabre:'Powerful energy sweep',
};
function itemRow(key, action, label, disabled = false) {
  const item = items[key];
  const restriction = weaponRestriction(item);
  const category = weaponCategories[item.category]?.label;
  const family = families[item.family];
  const info = [slots[item.slot], category];
  if (family && family !== category + 's') info.push(family + ' skill');
  const c = crew(selected), eligible = canEquip(c,key);
  const role = item.burstSize ? item.burstSize + '-round burst' : weaponNotes[key];
  const detail = itemDescription(key,c);
  const body = item.slot > 1 ? '<small>' + detail + '</small>' :
    `<small>${slots[item.slot]} · ${eligible ? role : detail}<br>${costLabel(item)}</small>
     ${eligible ? `<details class="weaponStats"><summary>Weapon stats</summary><small>${info.slice(1).join(' · ')}<br>${detail}</small></details>` : ''}`;
  return `<div class="item">${portrait(key)}<div class="flex"><h3>${item.name}${restriction && eligible ? ' · ' + restriction : ''}</h3>
 ${body}</div>
 ${action ? btn(action, label, '', disabled) : ''}</div>`;
}
function supplyGear(type, member) {
  const weapons = Object.values(items).filter(w => w.resource === type);
  const eligible = team().filter(m => weapons.some(w => canEquip(crew(m.id),w.id)));
  if (!eligible.length) {
    return panel(resources[type].name, '<p>No one in ' + squadName() + ' can use these weapons.</p>' +
      weapons.map(w => itemRow(w.id)).join('') + btn('depot:squad','View squad'));
  }
  selected = eligible.find(m => m.id === (member || selected))?.id ?? eligible[0].id;
  const c = crew(selected);
  const choices = eligible.map(m => btn('supplyGear:'+type+':'+m.id,people[m.id].name,m.id === selected ? 'selected' : '')).join('');
  const rows = weapons.filter(w => canEquip(c,w.id)).map(w => {
    const old = c.gear[w.slot], i = profile.bag.indexOf(w.id);
    const holders = Object.values(profile.roster).filter(o => o.gear[w.slot] === w.id);
    const lines = [];
    if (i >= 0) lines.push('<small>Storage</small>' + itemRow(w.id,'equip:'+i,'Equip'));
    for (const o of holders) {
      const where = team().some(m => m.id === o.id) ? squadName() : callSigns[squadOf(o.id)] || 'Reserve';
      const locked = (old && !canEquip(o,old)) || (!old && !o.gear[1-w.slot]);
      lines.push('<small>' + people[o.id].name + ' · ' + where + '</small>' +
        itemRow(w.id,'swap:'+o.id+':'+w.slot,old ? 'Exchange' : 'Transfer',locked));
    }
    return lines.join('');
  }).join('');
  const current = c.gear.slice(0,2).map((id,i) => slots[i] + ' · ' + (items[id]?.name || 'Empty'));
  panel(resources[type].name + ' weapons · ' + squadName(),
    `<div class="actions">${choices}</div><p>${current.join('<br>')}</p>
    ${rows || '<p>No compatible weapons owned. Check Equipment in the Shop.</p>' + weapons.filter(w => canEquip(c,w.id)).map(w => itemRow(w.id)).join('')}`);
}
function market() {
  const needs = supplyNeeds(team());
  return `<section class="panel"><div class="row"><h2>Supplies</h2><small>Prices rise with your stock of each resource. Supplies cannot be sold.</small></div>
 <div class="supplyShop">${resourceKeys.map(k => {
   const r = resources[k], price = packPrice(k), owned = profile.supplies[k];
   return `<div class="supplyPack" style="--ink:${r.color}">
     <h3>${icon(k)} ${r.name}</h3><div class="row"><span><b>${owned}</b> owned</span>
     ${btn('supply:'+k,'+'+r.pack+' · '+price+' SC','',profile.scrap < price)}</div>
     <small>${price === packPrice(k,owned+r.pack) ? 'At maximum price' : 'Next pack after purchase · ' + packPrice(k,owned+r.pack) + ' SC'}</small>
     <div class="supplyStatus">${needs[k]
       ? `<small class="green">${squadName()} uses this supply</small>`
       : `<small>${squadName()} has no matching weapon equipped</small>${btn('supplyGear:'+k,'View weapons','subtle')}`}</div></div>`;
 }).join('')}</div>
 <div class="row"><h2>Equipment</h2><small>Stats for ${people[selected].name}</small></div>
 <div class="shop">${stock()
   .map((k) => itemRow(k, 'buy:' + k, items[k].price + ' SC', profile.scrap < items[k].price))
   .join('')}</div>
 <hr><h2>Storage</h2>${profile.bag.length ? `<div class="shop">${profile.bag.map((k, i) => itemRow(k, 'sell:' + i, 'Sell ' + Math.floor(items[k].price / 2), k === 'rifle' && rifleCount() === 1)).join('')}</div>` : '<p>Defeat Elites and bosses to earn equipment. Stored items appear here.</p>'}</section>`;
}
function rifleCount() {
  return (
    profile.bag.filter((k) => k === 'rifle').length +
    Object.values(profile.roster).filter((c) => c.gear[0] === 'rifle').length
  );
}
function depot(next = 'squad') {
  if (!crew(selected)) selected = team()[0].id;
  const focus = page === 'depot' ? document.activeElement : null;
  const previousAction = focus?.dataset.act;
  const rosterScroll = document.querySelector('.rosterList')?.scrollTop ?? 0;
  const scroll = page === 'depot' && next === tab ? $('work')?.scrollTop || 0 : 0;
  page = 'depot';
  tab = next;
  field.hidden = true;
  screenEl.innerHTML = `<section class="depot">
 <div class="bar"><div class="group">${square('title', 'Main menu', 'depot')}<h1>Depot</h1></div>
 <nav>${[
   ['squad', 'Squad'],
   ['maps', 'Maps'],
   ['shop', 'Shop'],
 ]
   .map(([id, n]) => btn('depot:' + id, n, id === tab ? 'selected' : ''))
   .join('')}</nav>
 <div class="group">${portrait('scrap')}<span class="chip">${profile.scrap} SC</span>${square('settings', 'Settings', 'gear')}</div></div>
 <div class="work" id="work">${tab === 'squad' ? squadUI() : tab === 'maps' ? mapsUI() : market()}</div>
 <div class="bar footer deployment"><div class="group district">${btn('title', 'Main menu', 'subtle')}<div><small>${profile.mode==='survival' ? 'Survival' : 'Story map'}</small><h3>${maps[profile.map].name}</h3></div></div>
 <div class="group density" role="group" aria-label="Enemy density">
 <div><small>Enemies</small><h3>Up to ${enemyLimits.get(profile.density)}</h3></div>
 ${Array.from(enemyLimits, ([factor, cap]) => `<button class="${profile.density === factor ? 'selected' : ''}" data-act="density:${factor}" aria-pressed="${profile.density === factor}" title="${factor}× enemies per wave, up to ${cap} on the field">${factor}×</button>`).join('')}
 </div>
 <div class="group"><span class="meta">${usesTeamDeployment() ? planSize(profile.defensePlan) : team().length} deployed</span>${btn('play', icon('play') + (usesTeamDeployment()?'Deploy squads':'Deploy ' + squadName()), 'primary')}</div></div></section>`;
  paintIcons();
  if (tab === 'squad') {
    formation();
    document.querySelector('.rosterList').scrollTop = rosterScroll;
  }
  if (tab === 'maps') drawOverview();
  $('work').scrollTop = scroll;
  if (previousAction && !previousAction.startsWith('sell:')) {
    const button = Array.from(screenEl.querySelectorAll('button')).find(
      (b) => b.dataset.act === previousAction
    );
    button?.focus({ preventScroll: true });
  }
}
function showGear(slot) {
  const c = crew(selected),
    key = c.gear[slot];
  const list = profile.bag
    .map((k, i) => (items[k].slot === slot && canEquip(c, k) ? itemRow(k, 'equip:' + i, 'Equip') : ''))
    .join('');
  const donors = Object.values(profile.roster).filter(
    (o) => o.id !== c.id && canEquip(c, o.gear[slot]) && (!key || canEquip(o, key))
  );
  const rifleOwner = donors.find((o) => o.gear[0] === 'rifle' && (o.gear[1] || key));
  const storedRifle = profile.bag.indexOf('rifle');
  const restoreAction = storedRifle >= 0 ? 'equip:' + storedRifle : 'swap:' + rifleOwner?.id + ':0';
  const locked = slot < 2 && !c.gear[1 - slot];
  panel(
    people[c.id].name + ' • ' + slots[slot],
    `${key ? itemRow(key, 'remove:' + slot, 'Remove', locked) : '<p>Empty slot</p>'}
 ${key && locked ? '<small>Equip a replacement first. Every survivor keeps at least one weapon.</small>' : ''}
 ${slot === 0 && people[c.id].race === 'Mutant' ? '<small>Mutants can carry a shield here.</small>' : ''}
 ${slot === 1 && people[c.id].race !== 'Mutant' ? '<small>Only mutants can equip heavy melee weapons.</small>' : ''}
 ${slot < 2 && people[c.id].race !== 'Robot' ? '<small>Only robots can equip energy weapons.</small>' : ''}
 <h3>Storage</h3>${list || '<p>No matching gear in storage.</p>'}
 ${donors.length ? '<h3>Other survivors</h3>' : ''}
 ${donors.map((o) => `<div><small>${people[o.id].name}</small>${itemRow(o.gear[slot], 'swap:' + o.id + ':' + slot, key ? 'Exchange' : 'Transfer', slot < 2 && !o.gear[1 - slot] && !key)}</div>`).join('')}
 ${slot === 0 && canEquip(c, 'rifle') && selected === team()[0].id && key !== 'rifle' ? btn(restoreAction, 'Restore starter rifle', '', storedRifle < 0 && !rifleOwner) : ''}
 ${btn('shop', 'Visit shop')}`
  );
}
function showMagic(c) {
  if (people[c.id].race === 'Robot') return;
  const choices = Object.entries(spells).filter(([key]) => canEquipSpell(c.id, key)).map(([key, s]) => {
    const equipped = key === c.magic;
    return `<div class="item"><span style="color:${s.color};font-size:1.7rem">${icon(key)}</span>
      <div class="flex"><h3>${s.name} · ${s.cd}s</h3><small>${s.description}</small></div>
      ${btn('spell:' + key, equipped ? 'Equipped' : 'Equip', equipped ? 'selected' : '')}</div>`;
  });
  panel(
    people[c.id].name + ' • Magic',
    `<p>${c.lv < magicUnlockLevel ? 'You can choose now. ' + people[c.id].name + ' can cast at level ' + magicUnlockLevel + '. ' : ''}Matching spells share a key. Only survivors who can cast count toward the cooldown reduction.</p>
    ${choices.join('')}${btn('spell:none', 'No magic', c.magic ? '' : 'selected')}`
  );
}
function showSkills() {
  const c = crew(selected);
  panel(
    people[selected].name + ' • Skills',
    `<p>Attacks train each weapon family. At rank 2, assign one technique to a different family. The first two ranks train twice as fast.</p>
 ${c.skills
   .map((s, i) => {
     const trainable = Object.values(items).some((w) => w.family === i && canEquip(c, w.id));
     if (!trainable && s.rank < 2) return '';
     const cost = practiceCost(s.rank);
     const options = c.gear.filter((k) => canUse(c, i, k));
     const details = trainable
       ? `<div class="row"><h3>${families[i]}</h3><span class="gold">Rank ${s.rank} · +${s.rank * 5}% rate</span></div>
  <span class="progress"><i style="width:${s.rank === 5 ? 100 : (s.pts / cost) * 100}%"></i></span>
  <small>${s.rank === 5 ? 'MAX' : s.pts + ' / ' + cost} · ${techniques[i].join(' · ')}</small>`
       : `<h3>${techniques[i][0]}</h3><small>Learned technique · ${techniques[i][1]}</small>`;
     return `<div>${details}
  <div class="actions">${options.map((k) => btn('tech:' + i + ':' + k, items[k].name, c.tech?.key === k && c.tech.index === i ? 'selected' : '')).join('')}</div></div>`;
   })
   .join('')}${c.tech ? btn('untech', 'Clear technique') : ''}${btn('close', 'Done', 'primary')}`
  );
}
// Optional shortcuts on early debriefs. Always check the live inventory again on click.
function sidearmOffers() {
  if (profile.run || ![3,0].includes(profile.map) ||
      team().length !== 1 || team()[0].id !== 'joe' || crew('joe').gear[1]) return [];
  return ['bat','pistol'].map(key => ({
    key, price: profile.bag.includes(key) ? 0 : items[key].price,
  })).filter(o => o.price <= profile.scrap);
}
function canInviteLin() {
  return profile.map === 0 && !profile.run && crew('lin') &&
    squadOf('lin') < 0 && team().length < maxSquad;
}
function debriefChoice() {
  if (canInviteLin()) return `<div class="trait" id="debriefChoice"><h3>Fight back to back</h3>
    <p>Lin can cover your back. She adds health and shares your kill XP.</p>
    ${btn('inviteLin','Add Lin to ' + squadName())}</div>`;
  const offers = sidearmOffers();
  if (!offers.length) return '';
  return `<div class="trait" id="debriefChoice"><h3>Cover Joe’s back</h3>
   <p>Side weapons attack in any direction alongside the rifle. The bat sweeps a crowd. The pistol has more reach. Both use no ammo.</p>
   <div class="actions">${offers.map(({key,price}) => btn('takeSidearm:' + key,
     (price ? 'Buy & equip ' : 'Equip ') + items[key].name + (price ? ' · ' + price + ' scrap' : ''))).join('')}</div></div>`;
}
function acceptDebriefChoice(action, key) {
  if (page !== 'results') return;
  const box = $('debriefChoice');
  if (!box) return;
  if (action === 'inviteLin') {
    if (!canInviteLin()) return;
    assignMember('lin',profile.activeSquad);
    box.textContent = 'Lin joined ' + squadName() + '. Change her position in Refit squad.';
  } else {
    const offer = sidearmOffers().find(o => o.key === key);
    if (!offer) return;
    if (offer.price) {
      profile.scrap -= offer.price;
      profile.bag.push(key);
    }
    equip(crew('joe'),profile.bag.indexOf(key));
    box.textContent = items[key].name + ' equipped · ' + profile.scrap + ' scrap left';
  }
  save();
}
function depotAction(action, args) {
  const c = crew(selected),
    [key, extra] = args;
  const n = Number(key);
  switch (action) {
    case 'inviteLin':
    case 'takeSidearm':
      return acceptDebriefChoice(action,key);
    case 'mode':
      if (profile.run || !['story','survival'].includes(key)) return;
      if (key !== profile.mode) {
        const next = mapOpen(profile.otherMap) ? profile.otherMap : profile.map;
        profile.otherMap = profile.map;
        profile.mode = key;
        selectMap(next);
        save();
      }
      return depot('maps');
    case 'density':
      if (!enemyLimits.has(n) || profile.run) return;
      profile.density = n;
      break;
    case 'select':
      selected = key;
      break;
    case 'toggle':
    case 'lead':
      return editMembership(action);
    case 'map':
      selectMap(n);
      break;
    case 'nextChapter':
      if (page !== 'results' || profile.run) return;
      selectMap(chapters[chapters.indexOf(profile.map) + 1]);
      save();
      return depot('maps');
    case 'gear':
      return showGear(n);
    case 'skills':
      return showSkills();
    case 'magic':
      return showMagic(c);
    case 'spell':
      if (people[c.id].race === 'Robot' || (key !== 'none' && !canEquipSpell(c.id, key))) return;
      c.magic = key === 'none' ? null : key;
      modal.close();
      break;
    case 'tech':
      if (canUse(c, n, extra)) c.tech = { index: n, key: extra };
      modal.close();
      break;
    case 'untech':
      c.tech = null;
      modal.close();
      break;
    case 'shop':
      modal.close();
      depot('shop');
      return;
    case 'supplyGear':
      return supplyGear(key,extra);
    case 'supply':
      if (!buyPack(key)) return;
      notify('+' + resources[key].pack + ' ' + resources[key].name);
      break;
    case 'buy':
      if (profile.scrap < items[key].price) return;
      profile.scrap -= items[key].price;
      profile.bag.push(key);
      notify(items[key].name + ' stored');
      break;
    case 'sell': {
      const k = profile.bag[n];
      if (!Object.hasOwn(items,k) || (k === 'rifle' && rifleCount() === 1)) return;
      profile.scrap += Math.floor(items[k].price / 2);
      profile.bag.splice(n, 1);
      break;
    }
    case 'equip':
      equip(c, n);
      modal.close();
      break;
    case 'remove':
      if (n < 2 && !c.gear[1 - n]) return;
      if (c.tech?.key === c.gear[n]) c.tech = null;
      profile.bag.push(c.gear[n]);
      c.gear[n] = null;
      modal.close();
      break;
    case 'swap': {
      const other = crew(key),
        i = Number(extra);
      if (!canEquip(c, other.gear[i]) || (c.gear[i] && !canEquip(other, c.gear[i]))) return;
      if (i < 2 && !other.gear[1 - i] && !c.gear[i]) return;
      if (c.tech?.key === c.gear[i]) c.tech = null;
      if (other.tech?.key === other.gear[i]) other.tech = null;
      [c.gear[i], other.gear[i]] = [other.gear[i], c.gear[i]];
      modal.close();
      break;
    }
    default:
      return;
  }
  save();
  depot(tab);
}
