// maps.js — terrain rules and the four campaign missions.
// Board is always 12 x 9. Each mission map is 9 strings of 12 characters.

export const BOARD_W = 12;
export const BOARD_H = 9;

// Terrain table. `cost` = movement points to enter (Infinity = impassable).
// `cover` = hit-chance penalty for anyone shooting INTO this tile.
// `def`   = flat damage reduction for a defender standing here.
export const TERRAIN = {
  '.': { id: 'sand',   name: 'Sand',       cost: 1, cover: 0,  def: 0 },
  'g': { id: 'grass',  name: 'Grass',      cost: 1, cover: 0,  def: 0 },
  'f': { id: 'forest', name: 'Forest',     cost: 2, cover: 25, def: 1,
         note: 'Forest cover −25% to be hit · move cost 2' },
  'r': { id: 'rock',   name: 'Reef Rock',  cost: 2, cover: 35, def: 2,
         note: 'Rock cover −35% to be hit · +2 defence' },
  '~': { id: 'water',  name: 'Sea',        cost: Infinity, cover: 0, def: 0,
         note: 'Sea — impassable except by bridge' },
  '=': { id: 'bridge', name: 'Bridge',     cost: 1, cover: 0,  def: 0,
         note: 'Wooden bridge over the sea' },
  'h': { id: 'hill',   name: 'Watch Hill', cost: 2, cover: 10, def: 1,
         highGround: true,
         note: 'High ground: +1 range & +10% accuracy for shooters' },
  'F': { id: 'fort',   name: 'Fort',       cost: 1, cover: 30, def: 2,
         heal: 4, note: 'Fort: −30% to be hit, +2 defence, heals 4/turn' },
  'd': { id: 'dock',   name: 'Dock',       cost: 1, cover: 10, def: 1,
         heal: 3, note: 'Dock: heals 3/turn · capture point' },
};

export function terrainOf(ch) { return TERRAIN[ch] || TERRAIN['.']; }

// ---------------------------------------------------------------- missions
// objective types: 'rout' (defeat all), 'survive' (hold N rounds),
// 'capture' (stand on the dock tile at end of a round), 'boss'.
export const MISSIONS = [
  {
    id: 1, name: 'Mission 1 — Raiders at Dawn',
    subtitle: 'Pirates land on Gullspit Beach. Drive them back into the sea.',
    objective: { type: 'rout', text: 'Defeat all pirates' },
    parRounds: 5,
    map: [
      '~~~..ggff...',
      '~~..gggff.r.',
      '~..gg..gg...',
      '..g..ff..r..',
      '.gg..ff...dd',
      '..g...gg..dd',
      '.gg.r..g....',
      '..gg..ff.g..',
      '~~~..ggff...',
    ],
    players: [
      ['bladewarden', 1, 4, 'Sera'],
      ['archer', 1, 2, 'Lio'],
      ['stormcaller', 1, 6, 'Nia'],
      ['mender', 0, 4, 'Pip'],
    ],
    enemies: [
      ['cutthroat', 9, 3], ['cutthroat', 9, 5],
      ['musketeer', 10, 4], ['cutthroat', 8, 4],
    ],
  },
  {
    id: 2, name: 'Mission 2 — The Broken Bridge',
    subtitle: 'Hold the bridge while the village evacuates. Survive 5 rounds.',
    objective: { type: 'survive', rounds: 5, text: 'Survive 5 rounds' },
    parRounds: 5,
    map: [
      'ggg~~.ff..gg',
      'gg.~~.ff.r.g',
      'g..~~..g...g',
      '.f.======.f.',
      '.f.==hh==.f.',
      'g..~~..g...g',
      'gg.~~.ff.r.g',
      'ggg~~.ff..gg',
      '.gg~~..g..g.',
    ],
    players: [
      ['bladewarden', 3, 4, 'Sera'],
      ['archer', 2, 3, 'Lio'],
      ['stormcaller', 2, 5, 'Nia'],
      ['mender', 1, 4, 'Pip'],
    ],
    enemies: [
      ['cutthroat', 9, 3], ['cutthroat', 9, 5], ['musketeer', 10, 4],
      ['hexer', 11, 4], ['cutthroat', 10, 2], ['musketeer', 10, 6],
    ],
  },
  {
    id: 3, name: 'Mission 3 — Retake the Dock',
    subtitle: 'Seize the dock and hold it. A Brute guards the crates.',
    objective: { type: 'capture', text: 'End a round standing on the dock ★' },
    parRounds: 7,
    map: [
      'gg..ff~~.rr.',
      'g...ff~~.r..',
      '..g..g~~..dd',
      '.ff...==.ddd',
      '.ff.h.==.Fdd',
      '..g...~~..dd',
      'g..r..~~.r..',
      'gg....~~.rr.',
      '.gg.ff~~....',
    ],
    players: [
      ['bladewarden', 1, 4, 'Sera'],
      ['archer', 0, 2, 'Lio'],
      ['stormcaller', 0, 6, 'Nia'],
      ['mender', 1, 5, 'Pip'],
    ],
    enemies: [
      ['brute', 9, 4], ['cutthroat', 8, 3], ['cutthroat', 8, 5],
      ['musketeer', 10, 2], ['musketeer', 10, 6], ['hexer', 11, 4],
    ],
  },
  {
    id: 4, name: 'Mission 4 — Captain Redmane',
    subtitle: 'The pirate captain makes his last stand at the old fort.',
    objective: { type: 'boss', text: 'Defeat Captain Redmane ♛' },
    parRounds: 8,
    map: [
      'gg.ff..rr.FF',
      'g..ff..r..FF',
      '..g...hh..F.',
      '.ff..g....r.',
      '.ff.h...g...',
      '..g....ff.r.',
      'g..r..ff....',
      'gg....g..dd.',
      '.gg.ff...dd.',
    ],
    players: [
      ['bladewarden', 1, 4, 'Sera'],
      ['archer', 0, 2, 'Lio'],
      ['stormcaller', 0, 6, 'Nia'],
      ['mender', 1, 5, 'Pip'],
    ],
    enemies: [
      ['captain', 10, 2], ['brute', 8, 4], ['cutthroat', 8, 2],
      ['cutthroat', 8, 6], ['musketeer', 10, 5], ['hexer', 11, 4],
      ['musketeer', 9, 7],
    ],
  },
];
