// units.js — class definitions for every combatant in Tidebound Tactics.
// Each class has a distinct silhouette (shape), colour, weapon and role so
// the board stays readable even in a small screenshot.

export const CLASSES = {
  // ---------------- Player: Guardians of the Strait ----------------
  bladewarden: {
    id: 'bladewarden', name: 'Bladewarden', side: 'player', icon: '⚔',
    role: 'Frontline melee — sweeping slash hits all adjacent foes',
    hp: 34, move: 4, minRange: 1, maxRange: 1, dmg: [8, 12], hit: 90,
    crit: 12, def: 3, color: '#e8b23a', dark: '#8a6414', shape: 'helm',
    ability: { id: 'sweep', name: 'Sweeping Slash', key: '1', cooldown: 2,
      desc: 'Hit every adjacent enemy at once.' },
  },
  archer: {
    id: 'archer', name: 'Tide Archer', side: 'player', icon: '➶',
    role: 'Longbow — range 2–4, fragile up close',
    hp: 22, move: 4, minRange: 2, maxRange: 4, dmg: [6, 10], hit: 85,
    crit: 15, def: 1, color: '#3ec6a7', dark: '#166b57', shape: 'hood',
    ability: { id: 'pierce', name: 'Piercing Arrow', key: '1', cooldown: 3,
      desc: 'Ignores cover and armour. +4 damage.' },
  },
  stormcaller: {
    id: 'stormcaller', name: 'Stormcaller', side: 'player', icon: 'ϟ',
    role: 'Lightning mage — area blast, radius 1',
    hp: 20, move: 3, minRange: 2, maxRange: 3, dmg: [5, 8], hit: 88,
    crit: 10, def: 0, color: '#9b7bff', dark: '#4c348f', shape: 'hat',
    ability: { id: 'tempest', name: 'Tempest', key: '1', cooldown: 3,
      desc: 'Bigger storm: radius 1, +5 damage, stuns survivors.' },
  },
  mender: {
    id: 'mender', name: 'Mender', side: 'player', icon: '✚',
    role: 'Healer — restores HP and grants a shield',
    hp: 24, move: 4, minRange: 1, maxRange: 2, dmg: [3, 5], hit: 85,
    crit: 5, def: 1, color: '#f2f0e4', dark: '#8f8a6d', shape: 'circlet',
    ability: { id: 'mend', name: 'Mend & Shield', key: '1', cooldown: 0,
      desc: 'Heal an ally 12 HP and give a 6 HP shield.' },
  },
  // ---------------- Enemy: the Reef Pirates ----------------
  cutthroat: {
    id: 'cutthroat', name: 'Cutthroat', side: 'enemy', icon: '☠',
    role: 'Pirate brawler',
    hp: 24, move: 4, minRange: 1, maxRange: 1, dmg: [6, 9], hit: 85,
    crit: 12, def: 1, color: '#c94f4f', dark: '#6e2222', shape: 'bandana',
  },
  musketeer: {
    id: 'musketeer', name: 'Musketeer', side: 'enemy', icon: '✸',
    role: 'Pirate sharpshooter, range 2–4',
    hp: 18, move: 3, minRange: 2, maxRange: 4, dmg: [5, 9], hit: 80,
    crit: 15, def: 0, color: '#d97b3f', dark: '#7a3f16', shape: 'tricorn',
  },
  brute: {
    id: 'brute', name: 'Brute', side: 'enemy', icon: '⚓',
    role: 'Huge HP, slow, hits like a falling mast',
    hp: 52, move: 3, minRange: 1, maxRange: 1, dmg: [9, 14], hit: 80,
    crit: 8, def: 3, color: '#7a4a2b', dark: '#3f2412', shape: 'bulk',
  },
  hexer: {
    id: 'hexer', name: 'Hexer', side: 'enemy', icon: '☾',
    role: 'Curses your strongest unit: −damage, −accuracy',
    hp: 19, move: 3, minRange: 2, maxRange: 3, dmg: [4, 7], hit: 85,
    crit: 8, def: 0, color: '#5e8c4a', dark: '#2c471f', shape: 'witchhat',
  },
  captain: {
    id: 'captain', name: 'Captain Redmane', side: 'enemy', icon: '♛',
    role: 'Boss — cannon blast, huge HP, rallies his crew',
    hp: 78, move: 3, minRange: 1, maxRange: 2, dmg: [10, 15], hit: 88,
    crit: 15, def: 4, color: '#a31f3d', dark: '#4d0d1d', shape: 'captainhat',
    boss: true,
  },
};

let nextUnitId = 1;

// Create a live unit instance from a class id at grid position (x, y).
export function makeUnit(classId, x, y, nameOverride) {
  const c = CLASSES[classId];
  return {
    uid: nextUnitId++,
    classId, name: nameOverride || c.name, side: c.side,
    x, y, px: x, py: y, // px/py = animated pixel-grid position
    hp: c.hp, maxHp: c.hp, shield: 0,
    ap: 2, moved: false, acted: false,
    cooldown: 0, hexed: 0, stunned: 0,
    facing: c.side === 'player' ? 1 : -1,
    lunge: 0, lungeDx: 0, lungeDy: 0, flash: 0, bobSeed: Math.random() * 6.28,
    dead: false, deathT: 0,
  };
}

export function classOf(unit) { return CLASSES[unit.classId]; }

// Effective attack range, including the high-ground bonus for shooters.
export function attackRange(unit, terrainAt) {
  const c = classOf(unit);
  let max = c.maxRange;
  const t = terrainAt(unit.x, unit.y);
  if (t && t.highGround && c.maxRange >= 3) max += 1;
  return { min: c.minRange, max };
}

export function isAlive(unit) { return unit && !unit.dead && unit.hp > 0; }
