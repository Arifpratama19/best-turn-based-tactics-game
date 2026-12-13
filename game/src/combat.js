// combat.js — explained damage preview + attack resolution.

import { classOf, attackRange, isAlive } from './units.js';
import { manhattan } from './pathfinding.js';
import { terrainAt, addLog } from './state.js';
import { sfx } from './audio.js';

// Build the damage preview shown before the player commits to an attack.
// Every modifier is listed as a human-readable factor line.
export function previewAttack(state, attacker, defender, opts = {}) {
  const ac = classOf(attacker);
  const dc = classOf(defender);
  const defTerrain = terrainAt(state, defender.x, defender.y);
  const atkTerrain = terrainAt(state, attacker.x, attacker.y);
  const factors = [];
  let hit = ac.hit;
  let dmgBonus = 0;

  if (opts.ability === 'pierce') { dmgBonus += 4; factors.push('Piercing Arrow +4 dmg, ignores cover'); }
  if (opts.ability === 'tempest') { dmgBonus += 5; factors.push('Tempest +5 dmg, stuns'); }
  if (attacker.hexed > 0) { hit -= 20; dmgBonus -= 2; factors.push('Hexed −20% hit, −2 dmg'); }
  if (atkTerrain && atkTerrain.highGround && ac.maxRange >= 3) {
    hit += 10; factors.push('High ground +10% hit');
  }
  let cover = 0;
  if (opts.ability !== 'pierce' && defTerrain && defTerrain.cover > 0) {
    cover = defTerrain.cover;
    hit -= cover;
    factors.push(`${defTerrain.name} cover −${cover}%`);
  }
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (dist === 1 && ac.minRange >= 2) { hit -= 25; factors.push('Too close for a bow −25%'); }

  const defReduction = (opts.ability === 'pierce' ? 0 : dc.def) +
    (defTerrain ? defTerrain.def : 0);
  if (defReduction > 0) factors.push(`Armour + terrain −${defReduction} dmg`);

  const dmgMin = Math.max(1, ac.dmg[0] + dmgBonus - defReduction);
  const dmgMax = Math.max(1, ac.dmg[1] + dmgBonus - defReduction);
  hit = Math.max(5, Math.min(100, hit));

  // Can the defender strike back?
  const range = attackRange(defender, (x, y) => terrainAt(state, x, y));
  const canCounter = isAlive(defender) && dist >= range.min && dist <= range.max &&
    defender.classId !== 'mender';

  return {
    hit, dmgMin, dmgMax, crit: ac.crit, factors, cover,
    defTerrainName: defTerrain ? defTerrain.name : '',
    canCounter,
    counterText: canCounter
      ? `⚠ ${defender.name} will counterattack!`
      : 'No counterattack',
  };
}

function floatText(state, x, y, text, color, big = false) {
  state.effects.push({ kind: 'text', x, y, text, color, t: 0, dur: 1.25, big });
}

export function burst(state, x, y, color, n = 14, speed = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    state.effects.push({
      kind: 'particle', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
      color, t: 0, dur: 0.55 + Math.random() * 0.4, size: 2 + Math.random() * 3,
    });
  }
}

// Apply damage (shield absorbs first). Returns true if the unit died.
export function applyDamage(state, unit, amount, sourceName) {
  let remaining = amount;
  if (unit.shield > 0) {
    const absorbed = Math.min(unit.shield, remaining);
    unit.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) floatText(state, unit.x, unit.y - 0.35, `🛡 −${absorbed}`, '#9fd8ff');
  }
  unit.hp -= remaining;
  unit.flash = 1;
  if (unit.hp <= 0 && !unit.dead) {
    unit.hp = 0;
    unit.dead = true;
    unit.deathT = 0;
    burst(state, unit.x, unit.y, classOf(unit).color, 22, 3);
    floatText(state, unit.x, unit.y, 'KO!', '#ffd24a', true);
    addLog(state, `☠ ${unit.name} is down${sourceName ? ` (by ${sourceName})` : ''}!`);
    sfx.death();
    return true;
  }
  return false;
}

// Resolve one attack. `opts.ability` may be 'sweep' | 'pierce' | 'tempest'.
// Returns a Promise that resolves when the animation has played out.
export function resolveAttack(state, attacker, defender, opts = {}) {
  return new Promise(resolve => {
    const preview = previewAttack(state, attacker, defender, opts);
    const ac = classOf(attacker);
    const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
    attacker.facing = defender.x >= attacker.x ? 1 : -1;

    const strike = () => {
      const roll = Math.random() * 100;
      if (roll > preview.hit) {
        // Miss — and the game explains WHY, per the design brief.
        const reason = preview.cover > 0 && roll <= preview.hit + preview.cover
          ? `Missed — ${preview.defTerrainName.toLowerCase()} cover`
          : 'Missed!';
        floatText(state, defender.x, defender.y, reason, '#cfd8dc', true);
        addLog(state, `${attacker.name} attacks ${defender.name}: ${reason} (${preview.hit}% hit)`);
        sfx.miss();
        return false;
      }
      const isCrit = Math.random() * 100 < preview.crit;
      let dmg = preview.dmgMin + Math.floor(Math.random() * (preview.dmgMax - preview.dmgMin + 1));
      if (isCrit) {
        dmg = Math.round(dmg * 1.6);
        state.shake = Math.max(state.shake, 0.35);
        floatText(state, defender.x, defender.y - 0.55, 'CRITICAL!', '#ffd24a', true);
        sfx.crit();
      }
      floatText(state, defender.x, defender.y, `−${dmg}`, isCrit ? '#ffd24a' : '#ff6b5e', true);
      burst(state, defender.x, defender.y, isCrit ? '#ffd24a' : '#ff8a70', isCrit ? 20 : 12);
      addLog(state, `${attacker.name} hits ${defender.name} for ${dmg}${isCrit ? ' (CRIT!)' : ''}`);
      sfx.hurt();
      applyDamage(state, defender, dmg, attacker.name);
      if (opts.ability === 'tempest' && isAlive(defender)) {
        defender.stunned = Math.max(defender.stunned, 1);
        floatText(state, defender.x, defender.y + 0.4, 'STUNNED', '#c9b8ff');
      }
      return true;
    };

    const finish = () => {
      // Counterattack if the defender survived and is in range.
      if (!opts.noCounter && preview.canCounter && isAlive(defender) && isAlive(attacker)) {
        setTimeout(() => {
          addLog(state, `${defender.name} counterattacks!`);
          resolveAttack(state, defender, attacker, { noCounter: true }).then(resolve);
        }, 260);
      } else {
        setTimeout(resolve, 240);
      }
    };

    if (dist <= 1) {
      // Melee lunge.
      attacker.lunge = 1;
      attacker.lungeDx = Math.sign(defender.x - attacker.x) * 0.45;
      attacker.lungeDy = Math.sign(defender.y - attacker.y) * 0.45;
      sfx.sword();
      setTimeout(() => { strike(); finish(); }, 190);
    } else {
      // Ranged: projectile flies, then impact.
      const kind = attacker.classId === 'stormcaller' ? 'bolt'
        : attacker.classId === 'musketeer' || attacker.classId === 'captain' ? 'shot'
        : attacker.classId === 'hexer' ? 'hexbolt' : 'arrow';
      if (kind === 'bolt') sfx.lightning();
      else if (kind === 'shot') sfx.musket();
      else if (kind === 'hexbolt') sfx.hex();
      else sfx.bow();
      state.effects.push({
        kind: 'projectile', proj: kind,
        x0: attacker.x, y0: attacker.y - 0.25, x1: defender.x, y1: defender.y - 0.25,
        t: 0, dur: 0.34,
        onArrive: () => { strike(); finish(); },
      });
    }
  });
}

// Stormcaller area blast: primary target plus everyone within radius 1.
export async function resolveAreaBlast(state, attacker, tx, ty, opts = {}) {
  const targets = state.units.filter(u =>
    isAlive(u) && u.side !== attacker.side &&
    Math.max(Math.abs(u.x - tx), Math.abs(u.y - ty)) <= 1);
  state.effects.push({ kind: 'blast', x: tx, y: ty, t: 0, dur: 0.55 });
  burst(state, tx, ty, '#c9b8ff', 26, 3.4);
  state.shake = Math.max(state.shake, 0.25);
  sfx.lightning();
  addLog(state, `${attacker.name} calls lightning on (${tx + 1},${ty + 1}) — ${targets.length} caught in the blast!`);
  await new Promise(r => setTimeout(r, 300));
  for (const t of targets) {
    await resolveAttack(state, attacker, t, { ...opts, noCounter: true });
  }
  if (targets.length === 0) floatText(state, tx, ty, 'No one caught!', '#cfd8dc');
}

// Mender ability: heal + shield an ally.
export function resolveMend(state, mender, ally) {
  const healed = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += healed;
  ally.shield = Math.max(ally.shield, 6);
  floatText(state, ally.x, ally.y, `+${healed} HP`, '#7dff9a', true);
  floatText(state, ally.x, ally.y + 0.42, '🛡 shield 6', '#9fd8ff');
  burst(state, ally.x, ally.y, '#7dff9a', 16, 1.8);
  addLog(state, `${mender.name} mends ${ally.name} (+${healed} HP, shield 6)`);
  sfx.heal();
  return new Promise(r => setTimeout(r, 450));
}

// Hexer curse: weaken the target for two rounds.
export function resolveHex(state, hexer, target) {
  target.hexed = 2;
  floatText(state, target.x, target.y, 'HEXED −20% hit', '#b5e48c', true);
  burst(state, target.x, target.y, '#5e8c4a', 14, 1.8);
  addLog(state, `${hexer.name} hexes ${target.name} (−20% hit, −2 dmg)`);
  sfx.hex();
  return new Promise(r => setTimeout(r, 450));
}
