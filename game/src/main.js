// main.js — entry point: canvas setup, input (mouse + keyboard), the
// player/enemy turn flow, ability targeting and the render loop.

import {
  createState, startMission, terrainAt, unitAt, aliveUnits, addLog,
  beginPlayerPhase, beginEnemyPhase, checkEnd, captureHeld, computeStars,
  saveProgress, pxToTile,
} from './state.js';
import { BOARD_W, BOARD_H } from './maps.js';
import { classOf, attackRange, isAlive } from './units.js';
import { reachableTiles, pathTo, manhattan, key } from './pathfinding.js';
import { resolveAttack, resolveAreaBlast, resolveMend, burst } from './combat.js';
import { runEnemyPhase, walkPath } from './enemy-ai.js';
import { drawBoard, updateEffects, attackableTiles } from './render.js';
import { drawTopBar, drawSidePanel, drawBanner, drawTitle, drawHelp, drawResult, buttons } from './hud.js';
import { sfx, setMuted, startMusic } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createState();
const mouse = { x: -99, y: -99 };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ------------------------------------------------------------- selection
function selectUnit(unit) {
  state.selected = unit;
  state.abilityArmed = false;
  refreshMoveTiles();
  if (unit) sfx.select();
}

function refreshMoveTiles() {
  const sel = state.selected;
  if (!sel || sel.ap <= 0) { state.moveTiles = null; return; }
  state.moveTiles = reachableTiles(state, sel, classOf(sel).move);
}

function selectNextUnit() {
  const ready = aliveUnits(state, 'player').filter(u => u.ap > 0);
  if (!ready.length) return;
  const idx = ready.indexOf(state.selected);
  selectUnit(ready[(idx + 1) % ready.length]);
}

// After a guardian spends AP, auto-advance to the next ready guardian.
function afterPlayerAction() {
  const sel = state.selected;
  if (sel && sel.ap <= 0) {
    const next = aliveUnits(state, 'player').find(u => u.ap > 0);
    if (next) { selectUnit(next); return; }
    state.selected = null; state.moveTiles = null;
  } else {
    refreshMoveTiles();
  }
}

// ------------------------------------------------------------ end checks
async function checkBattleEnd() {
  const end = checkEnd(state);
  if (!end) return false;
  await wait(650);
  if (end === 'victory') {
    const stars = computeStars(state);
    state.result = {
      stars, rounds: state.round,
      survivors: aliveUnits(state, 'player').length,
    };
    const id = state.mission.id;
    state.progress.stars[id] = Math.max(state.progress.stars[id] || 0, stars);
    state.progress.unlocked = Math.max(state.progress.unlocked,
      Math.min(4, state.missionIndex + 2));
    saveProgress(state.progress);
    state.screen = 'victory';
    sfx.victory();
    for (let i = 0; i < 5; i++) {
      burst(state, 2 + i * 2, 2 + (i % 3), ['#ffd24a', '#7dff9a', '#7ec8ff'][i % 3], 18, 3);
    }
  } else {
    state.screen = 'defeat';
    sfx.defeat();
  }
  state.busy = false;
  return true;
}

// --------------------------------------------------------------- actions
async function doMove(unit, node) {
  state.busy = true;
  const path = pathTo(node);
  for (let i = 1; i < path.length; i++) {
    sfx.step();
    await walkPath(state, unit, [path[i - 1], path[i]], 115);
  }
  unit.ap -= 1;
  unit.moved = true;
  const t = terrainAt(state, unit.x, unit.y);
  addLog(state, `${unit.name} moves to ${t.name.toLowerCase()}${t.cover ? ` (cover −${t.cover}%)` : ''}`);
  state.busy = false;
  afterPlayerAction();
}

async function doAttack(attacker, defender) {
  state.busy = true;
  state.abilityArmed = false;
  await resolveAttack(state, attacker, defender);
  attacker.ap -= 1;
  attacker.acted = true;
  state.busy = false;
  if (await checkBattleEnd()) return;
  afterPlayerAction();
}

async function doAbilityOn(target) {
  const sel = state.selected;
  const ab = classOf(sel).ability;
  state.busy = true;
  state.abilityArmed = false;
  if (ab.id === 'sweep') {
    const foes = aliveUnits(state, 'enemy')
      .filter(u => manhattan(sel.x, sel.y, u.x, u.y) === 1);
    addLog(state, `${sel.name} unleashes Sweeping Slash on ${foes.length} pirates!`);
    for (const foe of foes) await resolveAttack(state, sel, foe, { noCounter: true });
  } else if (ab.id === 'pierce') {
    await resolveAttack(state, sel, target, { ability: 'pierce' });
  } else if (ab.id === 'tempest') {
    await resolveAreaBlast(state, sel, target.x, target.y, { ability: 'tempest' });
  } else if (ab.id === 'mend') {
    await resolveMend(state, sel, target);
  }
  sel.ap -= 1;
  sel.acted = true;
  sel.cooldown = ab.cooldown;
  state.busy = false;
  if (await checkBattleEnd()) return;
  afterPlayerAction();
}

// Stormcaller's normal attack is already an area blast.
async function doStormBlast(attacker, target) {
  state.busy = true;
  await resolveAreaBlast(state, attacker, target.x, target.y, {});
  attacker.ap -= 1;
  attacker.acted = true;
  state.busy = false;
  if (await checkBattleEnd()) return;
  afterPlayerAction();
}

async function endPlayerTurn() {
  if (state.phase !== 'player' || state.busy || state.screen !== 'battle') return;
  state.busy = true;
  state.selected = null;
  state.moveTiles = null;
  state.abilityArmed = false;
  sfx.endTurn();
  state.banner = { text: '☠ Pirate Turn', sub: 'The Reef Pirates make their move…', t: 0, dur: 1.5 };
  beginEnemyPhase(state);
  await wait(700);
  sfx.enemyTurn();
  await runEnemyPhase(state, async () => { await checkBattleEnd(); });
  if (state.screen !== 'battle') { state.busy = false; return; }

  // capture objective is judged at the end of the full round
  if (state.mission.objective.type === 'capture' && captureHeld(state)) {
    addLog(state, '★ The dock is held! Mission complete!');
    state.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; u.dead = true; });
    if (await checkBattleEnd()) return;
  }
  state.round += 1;
  if (await checkBattleEnd()) return; // survive objective
  beginPlayerPhase(state);
  state.busy = false;
  state.banner = { text: `Round ${state.round}`, sub: 'Your move, Guardian.', t: 0, dur: 1.4 };
  const first = aliveUnits(state, 'player').find(u => u.ap > 0);
  if (first) selectUnit(first);
}

// ----------------------------------------------------------------- input
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (canvas.width / rect.width),
    y: (evt.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener('mousemove', evt => {
  const p = canvasPos(evt);
  mouse.x = p.x; mouse.y = p.y;
  const t = pxToTile(p.x, p.y);
  if (t.x >= 0 && t.y >= 0 && t.x < BOARD_W && t.y < BOARD_H && state.screen === 'battle') {
    state.hover = t;
    state.hoverUnit = unitAt(state, t.x, t.y);
  } else {
    state.hover = null;
    state.hoverUnit = null;
  }
});

canvas.addEventListener('click', async evt => {
  startMusic();
  const p = canvasPos(evt);
  // buttons first (rebuilt each frame by hud.js)
  for (const b of buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  if (state.screen !== 'battle' || state.showHelp) return;
  if (state.phase !== 'player' || state.busy) return;
  const t = pxToTile(p.x, p.y);
  if (t.x < 0 || t.y < 0 || t.x >= BOARD_W || t.y >= BOARD_H) return;
  const clicked = unitAt(state, t.x, t.y);
  const sel = state.selected;

  // ability targeting
  if (sel && state.abilityArmed && clicked) {
    const ab = classOf(sel).ability;
    if (ab.id === 'mend' && clicked.side === 'player' &&
        manhattan(sel.x, sel.y, clicked.x, clicked.y) <= 2) {
      doAbilityOn(clicked); return;
    }
    if (ab.id === 'pierce' && clicked.side === 'enemy' &&
        attackableTiles(state, sel).includes(clicked)) {
      doAbilityOn(clicked); return;
    }
    if (ab.id === 'tempest' && clicked.side === 'enemy' &&
        manhattan(sel.x, sel.y, clicked.x, clicked.y) <= 4) {
      doAbilityOn(clicked); return;
    }
    if (ab.id === 'sweep') { doAbilityOn(sel); return; }
  }

  // attack a red-highlighted pirate
  if (sel && clicked && clicked.side === 'enemy' && sel.ap > 0 && !sel.acted &&
      attackableTiles(state, sel).includes(clicked)) {
    if (sel.classId === 'stormcaller') doStormBlast(sel, clicked);
    else doAttack(sel, clicked);
    return;
  }

  // select a guardian
  if (clicked && clicked.side === 'player') {
    if (clicked.ap > 0) selectUnit(clicked);
    else { state.selected = clicked; state.moveTiles = null; sfx.click(); }
    return;
  }

  // move to a blue tile
  if (sel && sel.ap > 0 && state.moveTiles) {
    const node = state.moveTiles.get(key(t.x, t.y));
    if (node && node.cost > 0) { doMove(sel, node); return; }
  }
  sfx.click();
});

function handleButton(id) {
  sfx.click();
  startMusic();
  if (id.startsWith('mission:')) {
    startMission(state, parseInt(id.split(':')[1], 10));
    const first = aliveUnits(state, 'player')[0];
    if (first) selectUnit(first);
  } else if (id === 'endturn') {
    endPlayerTurn();
  } else if (id === 'ability') {
    const sel = state.selected;
    if (!sel) return;
    const ab = classOf(sel).ability;
    if (state.abilityArmed) { state.abilityArmed = false; return; }
    if (ab.id === 'sweep') {
      const foes = aliveUnits(state, 'enemy')
        .filter(u => manhattan(sel.x, sel.y, u.x, u.y) === 1);
      if (!foes.length) {
        addLog(state, 'Sweeping Slash needs an adjacent pirate!');
        return;
      }
      doAbilityOn(sel);
    } else {
      state.abilityArmed = true;
      addLog(state, `${ab.name} armed — click a highlighted target.`);
    }
  } else if (id === 'mute') {
    state.muted = !state.muted;
    setMuted(state.muted);
  } else if (id === 'help') {
    state.showHelp = true;
  } else if (id === 'closehelp') {
    state.showHelp = false;
  } else if (id === 'next') {
    startMission(state, state.missionIndex + 1);
    const first = aliveUnits(state, 'player')[0];
    if (first) selectUnit(first);
  } else if (id === 'restart') {
    startMission(state, state.missionIndex);
    const first = aliveUnits(state, 'player')[0];
    if (first) selectUnit(first);
  } else if (id === 'menu') {
    state.screen = 'title';
    state.selected = null;
  }
}

window.addEventListener('keydown', evt => {
  if (state.showHelp && (evt.key === 'Escape' || evt.key === 'Enter')) {
    state.showHelp = false; return;
  }
  if (state.screen !== 'battle') return;
  if (evt.key === 'Enter' || evt.key === ' ') {
    evt.preventDefault();
    endPlayerTurn();
  } else if (evt.key === 'Escape') {
    if (state.abilityArmed) state.abilityArmed = false;
    else { state.selected = null; state.moveTiles = null; }
  } else if (evt.key === 'Tab') {
    evt.preventDefault();
    if (state.phase === 'player' && !state.busy) selectNextUnit();
  } else if (evt.key === '1') {
    if (state.selected && state.phase === 'player' && !state.busy) handleButton('ability');
  }
});

// ------------------------------------------------------------- render loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  updateEffects(state, dt);
  buttons.length = 0;

  // backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 800);
  bg.addColorStop(0, '#0b2c42');
  bg.addColorStop(1, '#061c2c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 800);

  if (state.screen === 'title') {
    drawTitle(ctx, state, mouse);
  } else {
    drawBoard(ctx, state);
    drawTopBar(ctx, state, mouse);
    drawSidePanel(ctx, state, mouse);
    drawBanner(ctx, state);
    if (state.screen === 'victory' || state.screen === 'defeat') {
      drawResult(ctx, state, mouse);
    }
  }
  if (state.showHelp) drawHelp(ctx, state, mouse);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small debug hook for automated play-testing (force win/lose, inspect).
window.__game = {
  state,
  startMission: i => { startMission(state, i); const f = aliveUnits(state, 'player')[0]; if (f) selectUnit(f); },
  selectUnit, endPlayerTurn, checkBattleEnd,
  forceVictory: async () => {
    state.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; u.dead = true; u.deathT = 2; });
    await checkBattleEnd();
  },
  forceDefeat: async () => {
    state.units.filter(u => u.side === 'player').forEach(u => { u.hp = 0; u.dead = true; u.deathT = 2; });
    await checkBattleEnd();
  },
};
