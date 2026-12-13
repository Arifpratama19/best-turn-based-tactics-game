// state.js — central game state and mission lifecycle.
// Screens: 'title' (mission select) -> 'battle' -> 'victory' / 'defeat'.

import { MISSIONS, terrainOf } from './maps.js';
import { makeUnit, isAlive } from './units.js';

export const TILE = 64;
export const BOARD_X = 18;
export const BOARD_Y = 118;

export function tileToPx(x, y) {
  return { x: BOARD_X + x * TILE, y: BOARD_Y + y * TILE };
}
export function pxToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return { x, y };
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem('tidebound-progress');
    if (raw) return JSON.parse(raw);
  } catch (e) { /* private mode etc. — progress is optional */ }
  return { unlocked: 1, stars: {} };
}

export function saveProgress(p) {
  try { localStorage.setItem('tidebound-progress', JSON.stringify(p)); }
  catch (e) { /* ignore */ }
}

export function createState() {
  return {
    screen: 'title',
    progress: loadProgress(),
    mission: null,
    map: [],
    units: [],
    round: 1,
    phase: 'player', // 'player' | 'enemy' | 'anim'
    selected: null,  // selected player unit
    moveTiles: null, // Map from reachableTiles
    hover: null,     // {x,y} tile under mouse
    hoverUnit: null,
    abilityArmed: false,
    effects: [],     // floating text, particles, projectiles
    log: [],         // recent battle log lines
    banner: null,    // {text, sub, t} centre-screen phase banner
    shake: 0,
    time: 0,
    busy: false,     // an animation / enemy turn is running
    result: null,    // {stars, rounds, survivors}
    showHelp: false,
    muted: false,
  };
}

export function startMission(state, missionIndex) {
  const m = MISSIONS[missionIndex];
  state.mission = m;
  state.missionIndex = missionIndex;
  state.map = m.map.map(row => row.split(''));
  state.units = [];
  for (const [cls, x, y, name] of m.players) state.units.push(makeUnit(cls, x, y, name));
  for (const [cls, x, y] of m.enemies) state.units.push(makeUnit(cls, x, y));
  state.round = 1;
  state.phase = 'player';
  state.selected = null;
  state.moveTiles = null;
  state.abilityArmed = false;
  state.effects = [];
  state.log = [`⚑ ${m.name}`, `Objective: ${m.objective.text}`];
  state.result = null;
  state.busy = false;
  state.screen = 'battle';
  state.banner = { text: m.name, sub: m.objective.text, t: 0, dur: 2.2 };
  beginPlayerPhase(state, true);
}

export function terrainAt(state, x, y) {
  if (y < 0 || y >= state.map.length || x < 0 || x >= state.map[0].length) return null;
  return terrainOf(state.map[y][x]);
}

export function unitAt(state, x, y) {
  return state.units.find(u => isAlive(u) && u.x === x && u.y === y) || null;
}

export function aliveUnits(state, side) {
  return state.units.filter(u => isAlive(u) && (!side || u.side === side));
}

export function addLog(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

// Start-of-phase upkeep: AP refresh, cooldowns, terrain healing, hex/stun.
export function beginPlayerPhase(state, first = false) {
  state.phase = 'player';
  for (const u of aliveUnits(state, 'player')) {
    u.ap = u.stunned > 0 ? 1 : 2;
    if (u.stunned > 0) u.stunned--;
    u.moved = false; u.acted = false;
    if (u.cooldown > 0) u.cooldown--;
    if (u.hexed > 0) u.hexed--;
    const t = terrainAt(state, u.x, u.y);
    if (t && t.heal && u.hp < u.maxHp && !first) {
      const healed = Math.min(t.heal, u.maxHp - u.hp);
      u.hp += healed;
      state.effects.push({ kind: 'text', x: u.x, y: u.y, text: `+${healed}`,
        color: '#7dff9a', t: 0, dur: 1.1 });
      addLog(state, `${u.name} rests at the ${t.name.toLowerCase()} (+${healed} HP)`);
    }
  }
}

export function beginEnemyPhase(state) {
  state.phase = 'enemy';
  for (const u of aliveUnits(state, 'enemy')) {
    u.ap = u.stunned > 0 ? 0 : 2;
    if (u.stunned > 0) { u.stunned--; addLog(state, `${u.name} is stunned and loses its turn!`); }
    u.moved = false; u.acted = false;
    if (u.hexed > 0) u.hexed--;
  }
}

// Evaluate win/lose after any action. Returns 'victory' | 'defeat' | null.
export function checkEnd(state) {
  const players = aliveUnits(state, 'player');
  const enemies = aliveUnits(state, 'enemy');
  if (players.length === 0) return 'defeat';
  const obj = state.mission.objective;
  if (obj.type === 'rout' && enemies.length === 0) return 'victory';
  if (obj.type === 'boss' && !enemies.some(u => u.classId === 'captain')) return 'victory';
  if (obj.type === 'survive' && state.round > obj.rounds) return 'victory';
  if (obj.type === 'capture') {
    // checked at end of round in main.js via captureHeld()
    if (enemies.length === 0) return 'victory';
  }
  return null;
}

export function captureHeld(state) {
  return aliveUnits(state, 'player').some(u => state.map[u.y][u.x] === 'd');
}

// Star rating: 1 for winning, +1 for speed, +1 if everyone survives.
export function computeStars(state) {
  let stars = 1;
  if (state.round <= state.mission.parRounds) stars++;
  if (aliveUnits(state, 'player').length === state.mission.players.length) stars++;
  return stars;
}

export function objectiveProgress(state) {
  const obj = state.mission.objective;
  const enemies = aliveUnits(state, 'enemy');
  switch (obj.type) {
    case 'rout': return `${enemies.length} pirates remain`;
    case 'boss': {
      const boss = enemies.find(u => u.classId === 'captain');
      return boss ? `Captain Redmane: ${boss.hp}/${boss.maxHp} HP` : 'Captain defeated!';
    }
    case 'survive': return `Round ${Math.min(state.round, obj.rounds)} of ${obj.rounds} — hold the bridge!`;
    case 'capture': return captureHeld(state)
      ? 'Dock held! Survive the pirate turn…'
      : 'Move a guardian onto the ★ dock';
    default: return '';
  }
}
