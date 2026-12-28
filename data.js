'use strict';
const $ = (id) => document.getElementById(id);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const TAU = Math.PI * 2;
const deltaAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const sector = (a) => (Math.floor((a + Math.PI / 8) / (Math.PI / 4)) + 8) % 8;
const formationRadius = 1.75;
const ringOffset = (a) => ({ x: formationRadius * Math.cos(a), y: formationRadius * Math.sin(a) });
// 36° leaves 74.8 canvas pixels between the 72-pixel drag targets. With five
// existing followers the widest gap is at least 72°, so a sixth always fits.
const followerGap = Math.PI / 5;
const bearing = (p) => Math.atan2(p.y, p.x);
function openBearing(requested, others, previous = requested) {
  const occupied = others.map(bearing);
  const separation = (a, b) => Math.abs(deltaAngle(a - b));
  const fits = a => occupied.every(b => separation(a, b) >= followerGap - 1e-9);
  if (fits(requested)) return requested;
  // The nearest legal angle must be on the edge of an occupied arc.
  let best, closest = Infinity;
  for (const b of occupied) {
    for (const a of [b - followerGap, b + followerGap]) {
      if (!fits(a)) continue;
      const d = separation(a, requested);
      if (d < closest - 1e-9 ||
          (Math.abs(d - closest) < 1e-9 && separation(a, previous) < separation(best, previous))) {
        best = a;
        closest = d;
      }
    }
  }
  return best;
}
function separateFollowers(squad) {
  const placed = [], conflicts = [];
  for (const f of squad.slice(1)) {
    const requested = bearing(f);
    if (placed.some(p => Math.abs(deltaAngle(requested - bearing(p))) < followerGap - 1e-9))
      conflicts.push(f);
    else placed.push(f);
  }
  // Reserve all distinct positions before relocating stacked followers from old saves.
  for (const f of conflicts) {
    Object.assign(f, ringOffset(openBearing(bearing(f), placed)));
    placed.push(f);
  }
}
const enemyLimits = new Map([
  [1, 60],
  [5, 180],
  [10, 300],
]);
const defaultDensity = 5;
const timeText = (t) =>
  [Math.floor(t / 60), Math.floor(t % 60)].map((n) => String(n).padStart(2, '0')).join(':');
const slots = ['Main', 'Side', 'Head', 'Body', 'Legs', 'Feet'];
const maxFollowers = 6;
const maxSquad = maxFollowers + 1;
const xpUnits = 420; // One XP divides exactly among any squad of one through seven.
const families = ['Rifles', 'Handguns', 'Automatics', 'Shotguns', 'Energy', 'Blunt', 'Blades', 'Explosives'];
const magicUnlockLevel = 10;
// The HUD and keyboard use the same fixed two-row layout, even for a partial loadout.
const spellKeys = {rush:'U', frost:'I', turret:'O', mend:'J', barrier:'K', shockwave:'L'};
const turretCapacity = owners => owners * 2;
const teamEffects = ['rush','barrier','shockwave'];
const spells = {
  barrier: { name: 'Barrier', duration: 15, cd: 60, color: '#87caff', get description() { return `Protect every living squad from damage for ${this.duration} seconds.`; } },
  frost: {
    name: 'Frost', duration: 9,
    cd: 48,
    color: '#8eeaff',
    description: 'Freeze ordinary enemies across the map for 9 seconds. Mini-bosses, bosses, bullets and later arrivals are unaffected.',
  },
  mend: { name: 'Mend', role: 'Medic', cd: 60, color: '#79efbf', description: 'Human medics only. Heal every living squad by 30% of the casting squad’s max HP.' },
  turret: { name: 'Sentry', role: 'Mechanic', cd: 10, color: '#ffc966',
    description: 'Human mechanics only. Deploy a stationary 120 HP gun that fires five-round bursts in any direction for free. Each unlocked Sentry caster adds two slots. At capacity the oldest gun is replaced.' },
  rush: { name: 'Rush', duration: 10, factor: 2, cd: 40, color: '#ffd374', description: 'All squads move and attack twice as fast for 10 seconds. Weapons fire freely, even on hold or out of supplies.' },
  shockwave: {
    name: 'Shockwave',
    cd: 15,
    duration: 3,
    radius: 6,
    knockback: 3,
    color: '#deb0ff',
    description: 'One pulse per living squad clears enemy bullets within 6 tiles. It pushes visible ordinary enemies back 3 tiles and stuns them for 3 seconds. Mini-bosses and bosses are immune. Deals no damage.',
  },
};
const defaultMagic = { joe: 'shockwave', lin: 'turret', sana: 'mend', brick: 'barrier', tess: 'mend', vale: 'frost', flint: 'barrier', kit: 'rush', ash: 'turret' };
const passives = {
  joe: ['Quick draw', 'Turning 90° or more cuts both weapon timers by 0.3s. Once every 3s.'],
  lin: ['Tinkerer', 'Pistols fire 25% faster.'],
  unit6: ['Rail shot', 'Rifle rounds pierce one extra enemy.'],
  moss: ['Regrowth', 'Every third melee kill restores 2 squad HP.'],
  sana: ['First aid', 'Repair kits and Mend restore 25% more HP.'],
  relay: ['Long shot', 'Ranged hits beyond 6 tiles deal 20% more damage.'],
  brick: ['Heavy hands', 'Melee hits push ordinary enemies an extra 0.5 tiles.'],
};
// Exactly one leader supplies a bonus. Derive it from the lineup, never from saved stats.
const leadership = {
  joe:   { name: 'Coordinated Fire', effect: 'Team hits deal 40% extra damage.', combo: 40 },
  lin:   { name: 'Rapid Reload', effect: 'Conventional guns fire 15% faster.', firearmRate: 1.15 },
  sana:  { name: 'Field Medicine', effect: 'Recover 1% of max squad HP every 10s.', healEvery: 10, healFraction: 0.01 },
  moss:  { name: 'Primal Strength', effect: '+20 Strength for every squad member.', strength: 20 },
  brick: { name: 'Defensive Formation', effect: '+8 Defense for every squad member.', defense: 8 },
  unit6: { name: 'Targeting System', effect: '+10° Aim for ranged weapon users.', aim: 10 },
  relay: { name: 'Tactical Mobility', effect: 'The formation turns 30% faster.', turnRate: 1.3 },
};
const leaderAbility = squad => leadership[squad[0].id];
const teamHitBonus = squad => leaderAbility(squad).combo ?? 20;
const isFirearm = w => ['rifle', 'shotgun', 'automatic', 'handgun'].includes(w.category);
const isHandgun = (w) => w.category === 'handgun';
const isHeavyBlunt = (w) => w.category === 'heavyMelee' && w.family === 5;
const pierceCount = (c, w, tech) =>
  w.beam ? 1 : (w.pierce || 1) + Number(tech === 4) + Number(c.id === 'unit6' && w.family === 0);
// One follower turns at 180°/s. Each additional follower costs 18°/s.
const formationRate = squad =>
  Math.PI * (1 - 0.1 * Math.max(0, squad.length - 2)) * (leaderAbility(squad).turnRate ?? 1);
const lockerScrap = 5;
const enemyHpPerFollower = 0.2;
const chargeStrength = { skitter: 40, ox: 60, conductor: 120 };
const eliteChargeBonus = 30;
const emptyRecord = () => ({ damage: 0, kills: 0 });
function canEquipSpell(id, key) {
  const race = people[id]?.race;
  if (!race || race === 'Robot' || typeof key !== 'string' || !Object.hasOwn(spells, key)) return false;
  return !spells[key].role || (race === 'Human' && people[id].job === spells[key].role);
}
function unlockedSpell(c) {
  return c.lv >= magicUnlockLevel && canEquipSpell(c.id,c.magic) ? c.magic : null;
}
function squadMagic(squad = team(), roster = profile.roster) {
  const counts = new Map();
  for (const { id } of squad) {
    const key = unlockedSpell(roster[id]);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts, ([key, count]) => ({
    ...spells[key],
    key,
    count,
    cooldown: spells[key].cd / count,
  })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
const techniques = [
  ['Long sight', '+2 range', 'ranged'],
  ['Steady hands', '30% tighter aim', 'ranged'],
  ['Quick follow-up', 'Every fourth attack hits 40% harder', 'any'],
  ['Point blank', '+25% damage within 3 tiles', 'any'],
  ['Overpenetration', 'Pierce one more enemy', 'ranged'],
  ['Shove', 'Push targets back', 'melee'],
  ['Wide swing', '+0.2 melee reach', 'melee'],
  ['Siege', '+20% damage to elites and bosses', 'any'],
];
const perks = [
  ['Oil can', 3, '+15% attack speed'],
  ['Hot rounds', 3, '+20% ranged damage'],
  ['Long handle', 2, '+0.4 melee reach'],
  ['Tailwind', 3, '+10% team speed'],
  ['Ward', 3, '+4 defense per survivor'],
  ['Magnet', 2, '+1 pickup range'],
];
// Categories define equipment and attack rules. Skill families retain their saved indices.
const weaponCategories = {
  rifle:        { label: 'Rifle',         slot: 0, family: 0, projectileSpeed: 18 },
  shotgun:      { label: 'Shotgun',       slot: 0, family: 3, projectileSpeed: 12 },
  automatic:    { label: 'Automatic',     slot: 0, family: 2, projectileSpeed: 14 },
  explosive:    { label: 'Explosive',     slot: 0, family: 7, projectileSpeed: 12 },
  incendiary:   { label: 'Incendiary',    slot: 0, family: 7 },
  energyRanged: { label: 'Ranged energy', slot: 0, family: 4, beam: true, exclusive: 'Robot' },
  sonic:        { label: 'Sonic',         slot: 0, family: 4, projectileSpeed: 12, exclusive: 'Robot' },
  shield:       { label: 'Shield',        slot: 0, shield: true },
  handgun:      { label: 'Handgun',       slot: 1, family: 1, projectileSpeed: 10 },
  lightMelee:   { label: 'Light melee',   slot: 1, family: 5, melee: true },
  heavyMelee:   { label: 'Heavy melee',   slot: 1, family: 5, melee: true, exclusive: 'Mutant' },
  energyMelee:  { label: 'Energy melee',  slot: 1, family: 6, melee: true, exclusive: 'Robot' },
};
const items = {};
function weapon(id, name, category, price, stats) {
  const { label, family, projectileSpeed, ...rules } = weaponCategories[category];
  items[id] = { id, name, category, price, family, projectileSpeed, ...stats, ...rules };
}
weapon('rifle', 'Hunting rifle', 'rifle', 60, { dmg: 36, cd: 1.2, range: 12, spread: 5, pierce: 2 });
weapon('sniper', 'Sniper rifle', 'rifle', 135, { dmg: 80, cd: 1.7, range: 18, spread: 1, pierce: 3 });
weapon('amr', 'Anti-materiel rifle', 'rifle', 150, { dmg: 144, cd: 3, range: 15, spread: 2, pierce: 4 });
weapon('shotgun', 'Pump shotgun', 'shotgun', 55, { dmg: 7, cd: 1.45, range: 6, spread: 8, pellets: 6 });
weapon('autoShotgun', 'Auto shotgun', 'shotgun', 115, {
  dmg: 5, cd: 0.55, range: 5, spread: 10, pellets: 5,
});
weapon('smg', 'Submachine gun', 'automatic', 100, {
  dmg: 7, cd: 0.16, range: 8, spread: 18, burstSize: 5, burstGap: 0.075,
});
weapon('assault', 'Assault rifle', 'automatic', 165, {
  dmg: 11, cd: 0.22, range: 10, spread: 5, burstSize: 3, burstGap: 0.05,
});
weapon('mg', 'Machine gun', 'automatic', 210, {
  dmg: 11, cd: 0.19, range: 12, spread: 12, burstSize: 5, burstGap: 0.075,
});
weapon('grenade', 'Hand grenade', 'explosive', 230, {
  dmg: 74, cd: 1.25, range: 5, spread: 5, projectileSpeed: 7, blast: 2.2, knockback: 1.5, lob: true, overCover: true, fuse: 0.4,
});
weapon('launcher', 'Grenade launcher', 'explosive', 250, {
  dmg: 90, cd: 1.5, range: 9, spread: 4, blast: 2.5, knockback: 2, lob: true,
});
weapon('rpg', 'RPG', 'explosive', 275, {
  dmg: 145, cd: 2.35, range: 12, spread: 3, projectileSpeed: 15, blast: 2.9, knockback: 2.5,
});
weapon('molotov', 'Molotov cocktail', 'incendiary', 300, {
  dmg: 16, cd: 1.5, range: 5, spread: 5, projectileSpeed: 7, lob: true, overCover: true,
  burnRadius: 2.25, burnDuration: 3, burnInterval: 0.5,
});
weapon('flamer', 'Flamethrower', 'incendiary', 330, {
  family: 2, dmg: 9, cd: 0.135, range: 6, spread: 3, cone: 60, sprayDuration: 0.45, sprayTicks: 3,
});
weapon('laser', 'Laser carbine', 'energyRanged', 365, { dmg: 24, cd: 0.34, range: 11, spread: 2 });
weapon('sonic', 'Sonic emitter', 'sonic', 150, { dmg: 0, cd: 3.2, range: 9, spread: 3, wave: 48, panic: 1.4 });
weapon('shield', 'Riot shield', 'shield', 95, { armor: 30 });
weapon('pistol', 'Pistol', 'handgun', 40, { dmg: 9, cd: 0.6, range: 4, spread: 9 });
weapon('bat', 'Baseball bat', 'lightMelee', 30, { dmg: 26, cd: 1.5, range: 1.5, spread: 0, sweep: 120, knockback: 1 });
weapon('crowbar', 'Crowbar', 'lightMelee', 55, { dmg: 31, cd: 1.55, range: 1.35, spread: 0, sweep: 85, knockback: 1.4 });
weapon('knife', 'Combat knife', 'lightMelee', 45, { family: 6, dmg: 24, cd: 0.8, range: 1, spread: 0, sweep: 65 });
weapon('machete', 'Machete', 'lightMelee', 90, { family: 6, dmg: 42, cd: 1.7, range: 1.6, spread: 0, sweep: 140 });
weapon('spear', 'Spear', 'lightMelee', 105, { family: 6, dmg: 39, cd: 1.55, range: 2.45, spread: 0, sweep: 40 });
weapon('axe', 'Battle axe', 'heavyMelee', 145, { family: 6, dmg: 78, cd: 2.7, range: 2.15, spread: 0, sweep: 165 });
weapon('hammer', 'Sledgehammer', 'heavyMelee', 85, {
  dmg: 54, cd: 2.5, range: 2.2, spread: 0, sweep: 120, knockback: 2, stunChance: 0.35, stunSeconds: 1.5,
});
weapon('sabre', 'Laser sabre', 'energyMelee', 675, { dmg: 140, cd: 1.15, range: 2, spread: 0, sweep: 180 });
// Burst weapons pay once when the first round fires. Handguns are free.
const resources = {
  ammo: { name: 'Ammunition', hotkey: '1', short: 'Ammo', color: '#ffd374', pack: 100, price: 10, start: 150, drop: 20 },
  explosives: { name: 'Explosives', hotkey: '2', short: 'Expl.', color: '#ff90aa', pack: 100, price: 14, start: 100, drop: 40 },
  fuel: { name: 'Fuel', hotkey: '3', short: 'Fuel', color: '#ff9266', pack: 100, price: 18, start: 150, drop: 60 },
  cells: { name: 'Energy cells', hotkey: '4', short: 'Cells', color: '#83eaff', pack: 100, price: 22, start: 200, drop: 80 },
};
const resourceKeys = Object.keys(resources);
for (const [type, costs] of Object.entries({
  ammo: { rifle: 1, sniper: 4, amr: 8, shotgun: 1, autoShotgun: 1, smg: 1, assault: 2, mg: 4 },
  fuel: { molotov: 10, flamer: 1 },
  explosives: { grenade: 6, launcher: 8, rpg: 14 },
  cells: { laser: 3, sonic: 6, sabre: 24 },
})) {
  for (const [key, cost] of Object.entries(costs)) {
    const w = items[key];
    if (isHandgun(w) || w.shield || (w.melee && w.category !== 'energyMelee')) throw new Error('Handguns, physical melee and shields are free');
    Object.assign(w, { resource: type, cost, perBurst: !!w.burstSize });
  }
}
const resourceMap = fn => Object.fromEntries(resourceKeys.map(k => [k, fn(k, resources[k])]));
const starterStock = () => resourceMap((k, r) => r.start);
function packPrice(k, owned = profile.supplies[k]) {
  const r = resources[k];
  // Non-overlapping price bands preserve the economy even for a full ammo
  // reserve and an empty explosives reserve, or any other pair of stocks.
  return r.price + Math.min(3, Math.floor(owned / r.pack));
}
function buyPack(k) {
  if (!Object.hasOwn(resources,k) || profile.run) return false;
  const price = packPrice(k);
  if (profile.scrap < price) return false;
  profile.scrap -= price;
  profile.supplies[k] += resources[k].pack;
  return true;
}
function supplyWeapons(members, p = profile) {
  return members.flatMap(m => p.roster[m.id].gear.slice(0,2)
    .map(key => items[key]).filter(w => w?.resource).map(w => ({ id:m.id, w })));
}
function supplyNeeds(members, p = profile) {
  const needs = resourceMap(() => 0);
  for (const {w} of supplyWeapons(members,p)) needs[w.resource]++;
  return needs;
}
function supplyRates(members, buffs, rates = resourceMap(() => 0)) {
  for (const {id,w:weapon} of supplyWeapons(members)) {
    const w = weaponStats(crew(id),weapon.id,buffs,members);
    rates[w.resource] += 60 * w.cost / (w.interval * (w.perBurst ? w.burstSize : 1));
  }
  return rates;
}
// The depot and every deployed squad spend the same persistent balances.
const supplyMembers = battle => (battle.groups ?? [battle]).flatMap(g => g?.members ?? []);
const supplyStock = () => profile.supplies;
const supplyLog = () => resourceMap(() => ({found:0,spent:0}));

function supplyLevel(stock, rate) {
  const seconds = rate ? 60 * stock / rate : Infinity;
  if (seconds <= 5) return 'Critical';
  if (seconds <= 15) return 'Low';
  return 'Ready';
}
function resupply(battle, density = 1) {
  const groups = (battle.groups ?? [battle]).filter(g => g?.hp > 0);
  const needs = supplyNeeds(groups.flatMap(g => g.members));
  const rates = resourceMap(() => 0);
  for (const g of groups) supplyRates(g.members,g.buffs,rates);
  const scale = density === 10 ? 1.5 : density === 5 ? 1.25 : 1;
  const stock = supplyStock(battle), gains = [];
  for (const k of resourceKeys) {
    const r = resources[k];
    // Small mixed caches also reward scavenging with side weapons alone.
    const level = supplyLevel(stock[k], rates[k]);
    const bonus = level === 'Critical' ? 2 : level === 'Low' ? 1.5 : 1;
    const amount = Math.ceil(r.drop * scale * (needs[k] || (battle.groups ? 0 : 0.25)) * bonus);
    if (!amount) continue;
    stock[k] += amount;
    battle.cargo[k].found += amount;
    gains.push('+' + amount + ' ' + r.short + (bonus > 1 ? ' ×' + bonus : ''));
  }
  return gains.join(' · ');
}
for (const [id, name, slot, armor, speed, price] of [
  ['helmet', 'Steel helmet', 2, 2, 0, 35],
  ['vest', 'Flak vest', 3, 6, 0, 85],
  ['plate', 'Ceramic plate', 3, 10, -0.3, 135],
  ['pants', 'Reinforced pants', 4, 3, 0, 50],
  ['boots', 'Work boots', 5, 0, 0.5, 60],
  ['powered', 'Powered boots', 5, 0, 1, 130],
])
  items[id] = { id, name, slot, armor, speed, price };
const mutantArmor = 8;
const mutantMeleeBonus = 20;
const people = {};
for (const [id, name, race, job, health, aim, strength, speed, armor, gear, special, second] of [
  ['joe', 'Joe', 'Human', 'Courier', 50, 30, 50, 4.4, 0, ['rifle'], 0, 1],
  ['lin', 'Lin', 'Human', 'Mechanic', 48, 32.5, 45, 4.6, 0, ['pistol', 'boots'], 1, 2],
  ['unit6', 'Unit 6', 'Robot', 'Fare inspector', 58, 42, 30, 4.1, 4, ['rifle', 'helmet'], 2, 0],
  ['moss', 'Moss', 'Mutant', 'Gardener', 30, 0, 110, 3.4, mutantArmor, ['bat'], 5, 6],
  ['sana', 'Sana', 'Human', 'Medic', 44, 27, 58, 4.5, 0, ['shotgun'], 3, 1],
  ['relay', 'Relay', 'Robot', 'Surveyor', 62, 45, 25, 4, 6, ['rifle'], 4, 0],
  ['brick', 'Brick', 'Mutant', 'Demolition', 26, 0, 120, 3.2, mutantArmor, ['hammer', 'vest'], 6, 5],
  ['tess', 'Tess', 'Human', 'Medic', 47, 32, 52, 4.4, 0, ['pistol'], 1, 3],
  ['vale', 'Vale', 'Human', 'Lookout', 45, 38, 42, 4.6, 0, ['rifle'], 0, 1],
  ['flint', 'Flint', 'Mutant', 'Porter', 36, 0, 115, 3.5, mutantArmor, ['bat'], 5, 6],
  ['kit', 'Kit', 'Human', 'Rail guard', 52, 35, 56, 4.2, 0, ['shotgun'], 3, 0],
  ['ash', 'Ash', 'Human', 'Mechanic', 49, 33, 53, 4.3, 0, ['smg'], 2, 7],
  ['slag', 'Slag', 'Mutant', 'Foundry worker', 34, 0, 125, 3.2, mutantArmor, ['hammer'], 5, 6],
])
  people[id] = { id, name, race, job, health, aim, strength, speed, armor, gear, special, second };
const reinforcements = { tess: 'sana', vale: 'unit6', flint: 'brick', kit: 'lin', ash: 'relay', slag: 'moss' };
for (const [id, mentor] of Object.entries(reinforcements)) {
  leadership[id] = leadership[mentor];
  passives[id] = ['Specialist', families[people[id].special] + ' attacks deal 10% more damage.'];
}
function enlist(ids) {
  const level = Math.max(1, ...Object.values(profile.roster).map(c => c.lv - 2));
  const fresh = ids.filter(id => !crew(id));
  for (const id of fresh) profile.roster[id] = recruit(id, level);
  return fresh.map(id => people[id].name).join(' & ');
}
const maps = [
  {
    name: 'Last Stop', task: 'boss', objective: 'Defeat the Conductor',
    boss: 'conductor',
    title: 'The Conductor',
    hp: 420,
    rescue: ['lin'],
    loot: ['pistol', 'boots', 'shotgun', 'grenade', 'shield', 'molotov', 'knife', 'crowbar'],
    hint: 'Flashing tracks mean a tram is coming. Lure enemies onto the rails.',
    clear: 'The platform is clear. A distress call leads to Abandoned Hospital.',
  },
  {
    name: 'Glass Gardens', task: 'collect', objective: 'Collect three seed cases',
    rescue: ['moss', 'brick'],
    loot: ['hammer', 'pants', 'smg', 'assault', 'launcher', 'sniper', 'flamer', 'autoShotgun', 'machete', 'spear'],
    hint: 'Water slows both sides. Each seed case drains nearby beds and restores health.',
    clear: 'The mutant settlement is safe. Follow the power line to Robot Factory.',
  },
  {
    name: 'Survey Tower', task: 'boss', objective: 'Defeat the Surveyor',
    boss: 'surveyor',
    title: 'The Surveyor',
    hp: 1550,
    rescue: [],
    loot: ['laser', 'sabre', 'powered', 'rpg', 'amr', 'sonic', 'mg', 'axe'],
    hint: 'Dodge the beams or stand on a charged blue plate to absorb a strike.',
    clear: 'Alignment stopped. A ferry crew radios from Tideworks. The rising river has cut off the coast road.',
  },
  {
    name: 'Training Ground',
    task: 'training', objective: 'Survive for 45 seconds', duration: 45,
    rescue: [],
    loot: ['pistol', 'bat', 'helmet'],
    hint: 'Move with WASD or arrows. Cross a lightning pad to sprint.',
    clear: 'Your radio picks up Lin at Last Stop. The tram line is open.',
  },
  {
    name: 'Abandoned Hospital',
    task: 'escort', objective: 'Rescue Sana', defendBus: true,
    rescue: ['sana','tess','vale','flint','kit'],
    loot: ['boots', 'vest', 'shotgun', 'machete'],
    hint: 'Find Sana in the west ward. The ER is faster. The pharmacy has supplies.',
    clear: 'Sana is aboard and the bus is safe. Flint and Kit know a route to Glass Gardens.',
  },
  {
    name: 'Robot Factory',
    task: 'reach', objective: 'Reach the uplink', defendBus: true,
    rescue: ['unit6','relay','ash','slag'],
    loot: ['laser', 'sabre', 'plate', 'axe'],
    hint: 'Ride the moving belts to the uplink. Amber lights signal a reversal.',
    clear: 'The bus radio has transmitted the override key. Survey Tower is open.',
  },
  {
    name: 'Tideworks', task: 'pumps', objective: 'Drain both locks and reach the ferry',
    rescue: [], loot: ['sniper','launcher','spear','assault','powered','sonic'],
    radio: 'Lin · “The ferryman left the engine running. I can hear it from here. We just need the water low enough to drop the ramp.”',
    hint: 'High tide slows both sides. Shut down a pump on each bank, then board the north ferry.',
    clear: 'The ferry brings the bus across. The axle is cracked. Ash spots a working furnace upriver.',
  },
  {
    name: 'Cinder Mill', task: 'hold', objective: 'Hold for 60 seconds', duration: 60, defendBus: true,
    rescue: [], loot: ['hammer','plate','axe','mg','flamer','autoShotgun'],
    radio: 'Ash · “Give me one minute under the bus. If you hear a whistle, that’s the boilers. Keep the big ones off me.”',
    hint: 'Cover the bus while Ash repairs it. Steam grates stun regular enemies. Watch the other lanes.',
    clear: 'The wheels turn again. Beyond the mill, two bells call the horde to Briar Abbey.',
  },
  {
    name: 'Briar Abbey', task: 'boss', objective: 'Defeat the Thorn Saint',
    boss: 'saint', title: 'The Thorn Saint', hp: 1800,
    rescue: [], loot: ['amr','laser','sabre','rpg','powered','mg','axe','sonic'],
    radio: 'Sana · “I used to hear those bells from the ward. Every time they rang, something came down the hill.”',
    hint: 'Each golden bell calls reinforcements. Touch the bells to silence them or rush the Saint. Dodge the red circles.',
    clear: 'The thorns release the bell ropes. For the first time in years, the Survivor Bus takes the coast road with its windows open.',
  },
];
// Campaign order is independent of the palette index.
const chapters = [3, 0, 4, 1, 5, 2, 6, 7, 8];
// In Survival a boss can visit any district. Its stats and title follow its identity.
const bossMaps = new Map(maps.filter(map=>map.boss).map(map=>[map.boss,map]));
const newSeed = () => 1 + Math.floor(Math.random() * 999999999);
function mapOpen(i, p = profile) {
  if (!maps[i]) return false;
  const chapter = chapters.indexOf(i);
  const previous = chapters[chapter - 1];
  return p.allUnlocked===true || chapter === 0 ||
    p.clears[previous] > 0;
}
const occupiedSquads = () => profile.defensePlan.filter(p => p.ids.length).length;
const defendsBus = (p=profile) => p.mode!=='survival' && !!maps[p.map].defendBus;
function usesTeamDeployment() {
  return defendsBus() || occupiedSquads()>1;
}
function survivalRecord(index, density = profile.density) {
  return profile.survivalBest?.[density]?.[index] ?? 0;
}
function recruit(id, lv = 1, equipment = people[id].gear) {
  const p = people[id],
    gear = Array(6).fill(null);
  for (const key of equipment) gear[items[key].slot] = key;
  return {
    id,
    lv,
    xp: 0,
    gear,
    magic: defaultMagic[id] ?? null,
    tech: null,
    skills: families.map((_, i) => ({ rank: i === p.special ? 2 : i === p.second ? 1 : 0, pts: 0 })),
  };
}
const strengthPerDefense = 5;
function stats(c, squad = team(), preview = null) {
  const p = people[c.id],
    l = c.lv - 1,
    robot = p.race === 'Robot',
    mutant = p.race === 'Mutant';
  const gear = c.gear.filter(Boolean).map((k) => items[k]);
  const bonus = squad?.some(m => m.id === c.id) ? leaderAbility(squad) : {};
  const inc = { joe: 0.01, relay: 0.02, brick: 0.03 }[c.id] || 0;
  const rawSpeed = p.speed + l * ((robot ? 0.03 : mutant ? 0.05 : 0.04) + inc);
  const strengthGrowth = mutant ? 4 : robot ? 1 : c.id === 'sana' ? 3 : 2;
  const strength = Math.min(mutant ? 160 : 100, p.strength + l * strengthGrowth) + (bonus.strength ?? 0);
  const baseAim = Math.min(50, p.aim + l * (['lin', 'unit6'].includes(c.id) ? 1.5 : 1));
  const ranged = [...gear, preview].some(w => w && w.slot < 2 && !w.melee && !w.shield);
  const armor = gear.reduce((s, i) => s + (i.armor || 0), p.armor + (robot ? Math.floor(c.lv / 3) : 0));
  return {
    health: Math.min(100, p.health + l),
    aim: mutant ? 0 : baseAim + (ranged ? bonus.aim ?? 0 : 0),
    strength,
    speed: gear.reduce((s, i) => s + (i.speed || 0), rawSpeed),
    armor,
    defense: armor + Math.floor(strength / strengthPerDefense) + (bonus.defense ?? 0),
    firearmRate: bonus.firearmRate ?? 1,
  };
}
const xpCost = (lv) => 12 + (lv - 1) * 3;
function applyLevels(c) {
  while (c.lv < 10 && c.xp >= xpCost(c.lv) * xpUnits) {
    c.xp -= xpCost(c.lv) * xpUnits;
    c.lv++;
  }
  if (c.lv === 10) c.xp = 0;
}
const practiceCost = (rank) => 6000 * (rank + 1);
const clone = (obj) => JSON.parse(JSON.stringify(obj));
const positions = [
  { x: 40, y: 32, heading: 0 }, { x: 24, y: 32, heading: Math.PI }, { x: 32, y: 25, heading: -Math.PI / 2 },
];
const emptyPlan = () => positions.map(pos => ({ ...pos, ids: [] }));
const planSize = plan => plan.reduce((n, post) => n + post.ids.length, 0);
const defenseBounds = p => ({ x: clamp(p.x, 3.25, 60.75), y: clamp(p.y, 17.25, 46.75) });
// Fresh all-unlocked campaigns issue equipped copies separately from Depot stock.
const unlockedWeapons = {
  joe:   ['rifle',       'bat'],
  brick: ['shield',      'axe'],
  sana:  ['shotgun',     'spear'],
  moss:  ['shield',      'hammer'],
  lin:   ['flamer',      'pistol'],
  kit:   ['autoShotgun', 'machete'],
  slag:  ['shield',      'hammer'],
  relay: ['laser',       'pistol'],
  tess:  ['smg',         'pistol'],
  vale:  ['sniper',      'knife'],
  flint: ['shield',      'axe'],
  unit6: ['amr',         'sabre'],
  ash:   ['launcher',    'crowbar'],
};
function unlockedRecruit(id) {
  const [main,side]=unlockedWeapons[id];
  // Powered boots offset plate weight for the slower robots and close-range fighters.
  const heavy=people[id].race!=='Human' || main==='autoShotgun' || main==='flamer';
  return recruit(id,10,[main,side,'helmet',heavy ? 'plate' : 'vest','pants',heavy ? 'powered' : 'boots']);
}
function newProfile(allUnlocked=false) {
  const defensePlan = emptyPlan();
  if (allUnlocked) {
    // The first follower starts directly ahead of the leader.
    defensePlan[0].ids = ['joe','brick','sana','moss','lin'];
    defensePlan[1].ids = ['kit','slag','relay','tess'];
    defensePlan[2].ids = ['vale','flint','unit6','ash'];
  } else {
    defensePlan[0].ids = ['joe'];
  }
  return {
    version: 14,
    xpCurve: 2,
    supplies: starterStock(),
    density: defaultDensity,
    allUnlocked,
    roster: allUnlocked ? Object.fromEntries(Object.keys(people).map(id=>[id,unlockedRecruit(id)])) : { joe: recruit('joe') },
    bag: allUnlocked ? Object.keys(items) : [],
    scrap: 0,
    mode: 'story',
    map: 3,
    survivalBest: {},
    clears: maps.map(() => 0),
    best: maps.map(() => 0),
    defensePlan, activeSquad: 0,
    started: false,
    run: null,
    settings: { volume: 0.45, muted: false, shake: true, flash: true, hud: 1, holdFire: resourceMap(() => false) },
  };
}
let profile = newProfile();
// Every mode uses the same leader-first roster and relative formation.
// Defense adds a starting position and heading for each squad.
function postFormation(post) {
  const squad = post.ids.map((id, i) => ({
    id, ...(i ? ringOffset(post.angles?.[i-1] ?? TAU*(i-1)/(post.ids.length-1)) : { x: 0, y: 0 }),
  }));
  separateFollowers(squad);
  return squad;
}
function writeFormation(post, squad) {
  post.ids = squad.map(f => f.id);
  post.angles = squad.slice(1).map(bearing);
  post.vacant = !squad.length;
}
function addMember(squad, id) {
  if (!squad.length) return squad.push({id,x:0,y:0});
  const bearings = squad.slice(1).map(bearing).sort((a,b) => a-b);
  let angle = Math.PI, widest = 0;
  for (const [i,a] of bearings.entries()) {
    const gap = (bearings[i+1] ?? bearings[0]+TAU)-a;
    if (gap > widest) {
      widest = gap;
      angle = a+gap/2;
    }
  }
  squad.push({id,...ringOffset(angle)});
}
function team(p = profile) {
  return postFormation(p.defensePlan[p.activeSquad]);
}
const crew = (id) => profile.roster[id];
function summary(squad = team(), roster = profile.roster) {
  const list = squad.map((p) => stats(roster[p.id], squad));
  return {
    hp: list.reduce((total, member) => total + member.health, 0),
    speed: Math.min(...list.map((member) => member.speed)),
  };
}
function stock() {
  if (profile.allUnlocked) return Object.keys(items);
  const open = profile.clears[1] ? 2 : profile.clears[0] ? 1 : 0;
  return [
    'rifle',
    'bat',
    'helmet',
    'vest',
    ...maps.slice(0, open + 1).flatMap((m) => m.loot),
    ...(open > 1 ? ['plate'] : []),
  ];
}
function canUse(c, index, key) {
  const w = items[key];
  if (!w || w.family === undefined || !techniques[index] || (c.skills[index]?.rank ?? 0) < 2 || w.family === index) return false;
  if (w.wave) return index === 0 || index === 1;
  if (index === 4 && (!w.projectileSpeed || w.blast || w.burnRadius)) return false;
  const type = techniques[index][2];
  return type === 'any' || type === (w.melee ? 'melee' : 'ranged');
}
function canEquip(c, key) {
  const item = items[key];
  if (!item) return false;
  const race = people[c.id].race;
  if (item.exclusive) return race === item.exclusive;
  return item.slot > 1 || item.shield || item.melee || race !== 'Mutant';
}
function equip(c, idx) {
  if (!canEquip(c, profile.bag[idx])) return;
  const key = profile.bag[idx],
    slot = items[key].slot;
  const old = c.gear[slot];
  profile.bag.splice(idx, 1);
  if (old) profile.bag.push(old);
  c.gear[slot] = key;
  if (c.tech?.key === old) c.tech = null;
}
function weaponStats(c, key, buffs = [0, 0, 0, 0, 0, 0], squad = team()) {
  const w = items[key],
    s = stats(c, squad, w),
    meleeMultiplier = w.melee ? 1 + s.strength / 100 : 1,
    meleeDamage = meleeMultiplier * (people[c.id].race === 'Mutant' ? 1 + mutantMeleeBonus / 100 : 1),
    rate = (1 + c.skills[w.family].rank * 0.05) * (1 + 0.15 * buffs[0]) *
      (c.id === 'lin' && isHandgun(w) ? 1.25 : 1) * (isFirearm(w) ? s.firearmRate : 1),
    recoveryRate = rate * (w.melee ? meleeMultiplier : 1 + s.aim / 200),
    // Aim only shortens recovery. Average the whole cycle for supply estimates.
    burstGap = (w.burstGap ?? 0) / rate,
    burstCooldown = w.burstSize ? (w.burstSize * w.cd - (w.burstSize - 1) * w.burstGap) / recoveryRate : 0,
    tech = c.tech?.key === key ? c.tech.index : -1;
  return {
    ...w,
    tech,
    knockback: (w.knockback ?? (tech === 5 ? 0.5 : 0)) + (c.id === 'brick' && w.melee ? 0.5 : 0),
    damage: w.dmg * (reinforcements[c.id] && people[c.id].special === w.family ? 1.1 : 1) * (w.melee ? meleeDamage : 1 + 0.2 * buffs[1]),
    reach: w.range + (w.melee ? 0.4 * buffs[2] + (tech === 6 ? 0.2 : 0) : tech === 0 ? 2 : 0),
    interval: w.burstSize ? ((w.burstSize - 1) * burstGap + burstCooldown) / w.burstSize : w.cd / recoveryRate,
    burstGap,
    burstCooldown,
    deviation: w.spread * (1 - s.aim / 100) * (tech === 1 ? 0.7 : 1),
    pierce: pierceCount(c, w, tech),
  };
}
let audioLast = {},
  audioPool = {};
function sound(id) {
  const settings = profile.settings;
  if (
    settings.muted ||
    !settings.volume ||
    performance.now() - (audioLast[id] || -1000) < (id === 'rifle' ? 125 : 75)
  )
    return;
  audioLast[id] = performance.now();
  const pool = (audioPool[id] ??= []);
  let a = pool.find((a) => a.paused);
  if (!a && pool.length < 4) {
    a = new Audio('audio/' + id + '.wav');
    pool.push(a);
  }
  if (a) {
    a.volume = settings.volume * (id === 'rifle' ? 0.45 : 0.8);
    a.currentTime = 0;
    a.play().catch(() => {});
  }
}
const saveKey = 'back-to-back-story-v1';
let db,
  readOnly = false,
  saveFailed = false;
const countValue = (n) => Number.isSafeInteger(n) && n >= 0;
const checkTraining = (list) =>
  Array.isArray(list) &&
  (list.length === 7 || list.length === families.length) &&
  list.every((s) => countValue(s.rank) && s.rank <= 5 && countValue(s.pts) && s.pts < practiceCost(s.rank));
const pointValid = (p) =>
  Number.isFinite(p?.x) && Number.isFinite(p?.y) && Math.abs(p.x) <= 100 && Math.abs(p.y) <= 100;
const checkList = (v, n) =>
  Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x) && x >= 0);
// Keep the equipped slot, Shotguns training and total purchase value of retired guns.
function retireBurstShotguns(p, squads) {
  const retired = 'burstShotgun', replacement = 'autoShotgun';
  const convert = (list, i) => {
    list[i] = replacement;
    p.scrap += 230 - items[replacement].price;
  };
  for (const list of [p.bag, p.run?.loot]) {
    if (Array.isArray(list)) list.forEach((key,i) => { if (key === retired) convert(list,i); });
  }
  const owners = new Set();
  for (const c of Object.values(p.roster)) {
    if (c.gear[0] !== retired) continue;
    owners.add(c.id);
    convert(c.gear,0);
    if (c.tech?.key === retired) c.tech.key = replacement;
  }
  for (const g of squads ?? []) {
    if (!g) continue;
    for (const f of g.members) {
      if (f.activeWeapon === retired) f.activeWeapon = replacement;
      if (owners.has(f.id) && f.burstLeft) f.burstLeft[0] = 0;
    }
    // A retired six-pellet shell cannot be resumed as a five-pellet shell.
    if (g.salvos) g.salvos = g.salvos.filter(s => s.key !== retired);
  }
}
function restoreProfile(p) {
  // The first six arena indices are stable, including any active checkpoint.
  if (p?.version===14 && p.clears?.length===6 && p.best?.length===6) {
    for (const list of [p.clears,p.best,...Object.values(p.survivalBest ?? {})])
      if (Array.isArray(list) && list.length===6) while (list.length<maps.length) list.push(0);
  }
  // Existing story checkpoints stored at most one gun, with its rounds nested inside.
  // The old arena was a separate checkpoint after a story victory. Keep that
  // victory and the player's squads, and retire only the obsolete arena state.
  if (p?.version===14 && p.defenseBattle) {
    if (!p.run && [0,1].includes(p.defenseBattle.stage)) p.map=p.defenseBattle.stage ? 5 : 4;
    delete p.defenseBattle;
  }
  const squads = p?.run?.groups ?? (p?.run ? [p.run] : []);
  if (p?.version === 14) retireBurstShotguns(p,squads);
  if (Array.isArray(squads)) for (const g of squads) {
    // Retain the old spell key and bring suspended 45-second timers within the new limit.
    if (g?.magicReady && Number.isFinite(g.magicReady.turret) && Number.isFinite(g.t) &&
        g.magicReady.turret<=g.t+45 && Array.isArray(g.members)) {
      const owners=g.members.filter(m=>p.roster?.[m?.id] && unlockedSpell(p.roster[m.id])==='turret').length;
      if (owners) g.magicReady.turret=Math.min(g.magicReady.turret,g.t+spells.turret.cd/owners);
    }
    if (!g || g.turrets !== undefined) continue;
    const old = g.turret;
    g.turrets = old ? [old] : [];
    g.turretRounds = old?.rounds ?? [];
    g.turretSerial = 0;
    if (old) delete old.rounds;
    delete g.turret;
  }
  // Validate legacy balances against their original cap before spending banked XP.
  const legacyXP = p?.xpCurve === undefined;
  if (!valid(p,legacyXP)) throw new Error('Invalid story save');
  p.mode ??= 'story';
  p.survivalBest ??= {};
  if (legacyXP) {
    for (const c of Object.values(p.roster)) applyLevels(c);
    p.xpCurve = 2;
  }
  p.settings.holdFire ??= resourceMap(() => false);
  if (p.defenses && p.clears[4]) {
    const lv=Math.max(1,...Object.values(p.roster).map(c=>c.lv-2));
    for (const id of maps[4].rescue) p.roster[id] ??= recruit(id,lv);
  }
  delete p.defenses;
  for (const e of p.run?.enemies ?? []) {
    if (p.run.survival || e.elite || e.boss || !isSmallEnemy(e.id)) continue;
    e.max = enemyTypes[e.id][0];
    e.hp = Math.min(e.hp,e.max);
  }
  for (const g of squads) {
    if (!g) continue;
    const limit = formationRate(g.members);
    g.formationSpeed = clamp(g.formationSpeed ?? 0,-limit,limit);
    for (const f of g.members) f.attrs = stats(p.roster[f.id],g.members);
  }
  return p;
}
const validRecord = (r) => countValue(r?.kills) && Number.isFinite(r.damage) && r.damage >= 0;
const validPanic = e => e.panic == null || (pointValid(e.panic) && Number.isFinite(e.panic.until) &&
  Number.isFinite(e.panic.heading));
function validSalvo(s) {
  const w = items[s.key];
  if (!(w?.projectileSpeed || w?.cone) || !Number.isFinite(s.remaining) || s.remaining < 0 ||
      s.remaining > w.range + 2 || !Number.isFinite(s.damage) || !Number.isFinite(s.traveled) ||
      !Array.isArray(s.rounds) || !s.rounds.length || s.rounds.length > (w.pellets || 1) ||
      !s.rounds.every(b => pointValid(b) && Number.isFinite(b.a) && Array.isArray(b.struck))) return false;
  if (w.cone) return Number.isFinite(s.sprayLeft) && s.sprayLeft > 0 && s.sprayLeft <= w.sprayDuration &&
    s.remaining > 0 && s.burnAge === undefined && s.rounds[0].struck.every(countValue) &&
    (s.nextHeat === undefined || (s.nextHeat && typeof s.nextHeat === 'object' &&
      !Array.isArray(s.nextHeat) && Object.values(s.nextHeat).every(t =>
        Number.isFinite(t) && t >= 0 && t <= w.sprayDuration * (1 + 1/w.sprayTicks) + 1e-9)));
  if (s.burnAge !== undefined)
    return !!w.burnDuration && s.remaining === 0 && Number.isFinite(s.burnAge) &&
      s.burnAge >= 0 && s.burnAge < w.burnDuration;
  if (s.fuse !== undefined && !(Number.isFinite(s.fuse) && s.fuse >= 0 && s.fuse <= w.fuse)) return false;
  return s.remaining > 0 || !!(w.fuse && s.fuse > 0);
}
function validCargo(g) {
  return resourceKeys.every(k => countValue(g.cargo?.[k]?.found) && countValue(g.cargo[k].spent));
}
function turretIdValid(id, unit, serial) {
  const prefix = 'turret-' + unit;
  if (id === prefix) return true; // Original single-turret checkpoints.
  if (typeof id !== 'string' || !id.startsWith(prefix + '-')) return false;
  const n = Number(id.slice(prefix.length + 1));
  return Number.isSafeInteger(n) && n > 0 && n <= serial && id === prefix + '-' + n;
}
function validEffects(g) {
  return teamEffects.every(key=>{
    const until=g[key+'Until'] ?? 0;
    return Number.isFinite(until) && until>=0 && until<=g.t+spells[key].duration+1e-9;
  });
}
function validTurrets(g, members, roster, unit = 0) {
  if (!countValue(g.turretSerial) || !Array.isArray(g.turrets) || !Array.isArray(g.turretRounds)) return false;
  const limit = members.filter(m => roster[m.id] && unlockedSpell(roster[m.id]) === 'turret').length;
  return g.turrets.length <= turretCapacity(limit) && new Set(g.turrets.map(t => t?.id)).size === g.turrets.length &&
    g.turrets.every(t => turretIdValid(t?.id, unit, g.turretSerial) && t.turret === true && pointValid(t) &&
      countValue(t.hp) && t.hp <= 120 && countValue(t.left) && t.left < items.mg.burstSize &&
      [t.heading,t.next,t.hitUntil].every(Number.isFinite)) &&
    g.turretRounds.every(b => pointValid(b) && Number.isFinite(b.a) && b.range > 0 && b.range <= items.mg.range);
}
const validPost = q => pointValid(q) && Number.isFinite(q.heading) && distance(q, defenseBounds(q)) < 1e-6;
function validPlan(p) {
  const plan = p.defensePlan;
  return Array.isArray(plan) && plan.length === positions.length &&
    plan.every(q => validPost(q) && Array.isArray(q.ids) && q.ids.length <= maxSquad &&
      (q.angles === undefined || (Array.isArray(q.angles) && q.angles.length === Math.max(0,q.ids.length-1) &&
        q.angles.every(Number.isFinite))) && q.ids.every(id => Object.hasOwn(p.roster,id))) &&
    new Set(plan.flatMap(q => q.ids)).size === planSize(plan);
}
function valid(p,legacyXP = false) {
  const size = maps.length;
  if (
    (p?.allUnlocked!==undefined && typeof p.allUnlocked!=='boolean') ||
    p?.version !== 14 || (!legacyXP && p.xpCurve !== 2) || !resourceKeys.every(k => countValue(p.supplies?.[k])) ||
    (p.mode !== undefined && !['story','survival'].includes(p.mode)) ||
    (p.otherMap !== undefined && (!countValue(p.otherMap) || !maps[p.otherMap])) ||
    (p.survivalBest !== undefined && (!p.survivalBest || typeof p.survivalBest !== 'object' ||
      Array.isArray(p.survivalBest) || !Object.entries(p.survivalBest).every(([density,times]) =>
        enemyLimits.has(Number(density)) && checkList(times,size)))) ||
    (p.run && (!validCargo(p.run) || (p.run.survival ?? false) !== (p.mode === 'survival'))) ||
    (p.density !== undefined && !enemyLimits.has(p.density)) ||
    (p.defenses !== undefined && (!checkList(p.defenses, 2) || !p.defenses.every(countValue))) ||
    !p.roster?.joe ||
    (p.defensePlan != null && !validPlan(p)) ||
    p.defenseBattle != null ||
    ![0,1,2].includes(p.activeSquad) || !p.defensePlan?.[p.activeSquad]?.ids.length ||
    p.run?.drillStock != null ||
    !countValue(p.map) ||
    !maps[p.map] ||
    !p.settings ||
    (p.settings.holdFire !== undefined &&
      !resourceKeys.every(k => typeof p.settings.holdFire?.[k] === 'boolean')) ||
    !countValue(p.scrap) ||
    !Array.isArray(p.bag) ||
    !p.bag.every((k) => Object.hasOwn(items, k)) ||
    !checkList(p.best, size) ||
    !checkList(p.clears, size) ||
    !Number.isFinite(p.settings.volume) ||
    p.settings.volume < 0 ||
    p.settings.volume > 1 ||
    !Number.isFinite(p.settings.hud) ||
    p.settings.hud < 0.8 ||
    p.settings.hud > 1.4
  )
    return false;
  for (const [id, c] of Object.entries(p.roster)) {
    if (
      !Object.hasOwn(people, id) ||
      id !== c.id ||
      (c.magic != null && !canEquipSpell(id, c.magic)) ||
      c.lv < 1 ||
      c.lv > 10 ||
      !Number.isInteger(c.lv) ||
      c.gear.length !== 6 ||
      !c.gear.slice(0, 2).some(Boolean) ||
      !c.gear.every((k, i) => k === null || items[k]?.slot === i) ||
      c.gear.some((k) => k && !canEquip(c, k)) ||
      !checkTraining(c.skills) ||
      !countValue(c.xp) ||
      c.xp >= (legacyXP ? 100 + (c.lv - 1) * 25 : xpCost(c.lv)) * xpUnits ||
      (c.tech && (!c.gear.includes(c.tech.key) || !canUse(c, c.tech.index, c.tech.key)))
    )
      return false;
  }
  const r = p.run;
  if (r) {
    if (r.groups) return validTeamMission(p);
    if (r.beacon) return false;
    const deployedMembers = r.members;
    const deployed = team(p);
    if (!validTurrets(r,deployed,p.roster) || !validStory(r,p.map)) return false;
    if (
      !(r.max > 0) ||
      (r.density !== undefined && !enemyLimits.has(r.density)) ||
      !Number.isFinite(r.t) ||
      !Array.isArray(r.members) ||
      r.members.length !== deployed.length ||
      !r.members.every(
        (m, i) =>
          m.id === deployed[i].id &&
          pointValid(m) &&
          pointValid(m.offset) &&
          checkTraining(m.training) &&
          checkList(m.shots, 2) &&
          (m.burstLeft === undefined ||
            (checkList(m.burstLeft, 2) && m.burstLeft.every((n, slot) =>
              countValue(n) && n < (items[p.roster[m.id].gear[slot]]?.burstSize || 1)))) &&
          (m.records === undefined ||
            (Array.isArray(m.records) && m.records.length === 2 && m.records.every(validRecord))) &&
          (m.drawReady === undefined || Number.isFinite(m.drawReady)) &&
          (m.assists === undefined ||
            (m.assists &&
              typeof m.assists === 'object' &&
              !Array.isArray(m.assists) &&
              Object.entries(m.assists).every(
                ([id, n]) => id !== m.id && r.members.some((p) => p?.id === id) && countValue(n)
              ))) &&
          (m.drawHeading === undefined || Number.isFinite(m.drawHeading)) &&
          checkList(m.timers, 2) &&
          Number.isFinite(m.dealt) &&
          countValue(m.attrs.armor) &&
          Number.isFinite(m.hitUntil ?? 0) &&
          (m.hitUntil ?? 0) <= r.t + 0.45 &&
          countValue(m.taken ?? 0) &&
          countValue(m.prevented ?? 0)
      )
    )
      return false;
    if (
      ![r.kills, r.scrap, r.wave, r.ordinary].every(countValue) ||
      (r.magicRecord !== undefined && !validRecord(r.magicRecord)) ||
      !validEffects(r) ||
      (r.magicReady !== undefined &&
        (!r.magicReady ||
          typeof r.magicReady !== 'object' ||
          Array.isArray(r.magicReady) ||
          !Object.entries(r.magicReady).every(
            ([key, t]) =>
              Object.hasOwn(spells, key) && Number.isFinite(t) && t >= 0 &&
              t <= r.t + spells[key].cd
          ))) ||
      !checkList(r.buffs, 6) ||
      !checkList(r.hitSectors, 8) ||
      ![r.t, r.hp, r.max, r.speed, r.heading, r.formationRotation ?? 0, r.iframes, r.seed].every(
        Number.isFinite
      ) ||
      !Number.isFinite(r.formationSpeed ?? 0) ||
      Math.abs(r.formationSpeed ?? 0) > Math.max(Math.PI, formationRate(r.members)) ||
      !r.loot.every((k) => Object.hasOwn(items, k)) ||
      !r.enemies.every(
        (e) =>
          pointValid(e) && validPanic(e) &&
          (e.boss ? (r.survival ? bossMaps.has(e.id) : e.id === maps[p.map].boss) : Object.hasOwn(enemyTypes,e.id)) &&
          (e.flank == null || pointValid(e.flank)) &&
          (e.dashHits === undefined ||
            (Array.isArray(e.dashHits) && e.dashHits.every((id) => turretIdValid(id,0,r.turretSerial) || deployedMembers.some((m) => m.id === id)))) &&
          Number.isFinite(e.frozenUntil ?? 0) &&
          Number.isFinite(e.stunnedUntil ?? 0) &&
          Number.isFinite(e.followUpUntil ?? 0) &&
          Number.isFinite(e.comboReady ?? 0) &&
          (e.lastAttacker === undefined || deployedMembers.some((m) => m.id === e.lastAttacker))
      ) ||
      !r.queue.every((q) => Object.hasOwn(enemyTypes, q.id)) ||
      !r.drops.every((d) => pointValid(d) && ['locker', 'kit', 'perk', 'resupply'].includes(d.type)) ||
      !r.trail.every(pointValid) ||
      (r.salvos !== undefined &&
        (!Array.isArray(r.salvos) ||
          !r.salvos.every(s => r.members.some(m => m.id === s.owner) && validSalvo(s)))) ||
      !r.bullets.every((b) => pointValid(b) && ['quill', 'moth', 'conductor'].includes(b.source))
    )
      return false;
  }
  return true;
}
// Storage and exports always describe the Depot. Spent and found supplies
// belong to the current fight until finish() commits the outcome.
function depotSave(p) {
  if (!p.run) return p;
  const supplies=resourceMap(k=>Math.max(0,p.supplies[k]+p.run.cargo[k].spent-p.run.cargo[k].found));
  return {...p,supplies,run:null};
}
const pendingSaveKey=saveKey+'-pending';
let saveRevision=0;
function save() {
  if (readOnly) return;
  const snapshot=depotSave(profile);
  const revision=++saveRevision;
  // The browser may cancel a transaction on navigation. Journal the small
  // Depot-only copy synchronously until the latest IndexedDB write commits.
  let journal;
  try {
    journal=JSON.stringify(snapshot);
    localStorage.setItem(pendingSaveKey,journal);
  } catch { journal=null; }
  try {
    if (db) {
      const tx = db.transaction('profile', 'readwrite');
      const store = tx.objectStore('profile');
      const previous = store.get('current');
      previous.onsuccess = () => {
        if (previous.result) store.put(previous.result.run ? snapshot : previous.result, 'backup');
      };
      store.put(snapshot, 'current');
      tx.oncomplete=()=>{
        if (!journal || revision!==saveRevision) return;
        try {
          if (localStorage.getItem(pendingSaveKey)===journal) localStorage.removeItem(pendingSaveKey);
        } catch {}
      };
      tx.onabort = () => {
        db = null;
        save();
      };
    } else if (!journal) localStorage.setItem(saveKey, JSON.stringify(snapshot));
  } catch {
    saveFailed = true;
    $('notice').textContent = 'Storage unavailable • use Export save on the main menu';
  }
}
async function loadGame() {
  if (navigator.locks) {
    await new Promise((done) =>
      navigator.locks
        .request(saveKey, { ifAvailable: true }, (lock) => {
          readOnly = !lock;
          done();
          if (lock) return new Promise(() => {});
        })
        .catch(done)
    );
  }
  let pending=null;
  try {
    const stored=localStorage.getItem(pendingSaveKey);
    if (stored) pending=depotSave(restoreProfile(JSON.parse(stored)));
  } catch {}
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(saveKey, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('profile');
      req.onsuccess = () => resolve(req.result);
      req.onerror = reject;
    });
    if (pending) {
      profile=pending;
      save();
      return;
    }
    for (const record of ['current', 'backup']) {
      const stored = await new Promise((resolve, reject) => {
        const req = db.transaction('profile').objectStore('profile').get(record);
        req.onsuccess = () => resolve(req.result);
        req.onerror = reject;
      });
      try {
        if (stored) {
          profile = depotSave(restoreProfile(stored));
          if (stored.run || record==='backup') save();
          return;
        }
      } catch {}
    }
  } catch {
    db = null;
  }
  try {
    const p = pending ?? JSON.parse(localStorage.getItem(saveKey));
    if (p) profile = depotSave(restoreProfile(p));
  } catch {}
}
