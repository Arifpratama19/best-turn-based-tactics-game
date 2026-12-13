// enemy-ai.js — pirate AI: valuable targets, cover, safe firing spots.

import { classOf, attackRange, isAlive } from './units.js';
import { reachableTiles, pathTo, manhattan, advanceToward, firingPositions, key } from './pathfinding.js';
import { terrainAt, aliveUnits, addLog } from './state.js';
import { previewAttack, resolveAttack, resolveHex } from './combat.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

// How attractive is this target? Finish wounded units, hunt the healer,
// respect the Bladewarden's sweep by not valuing her too highly.
function targetValue(state, pirate, target) {
  let v = 100 - (target.hp / target.maxHp) * 60; // wounded = valuable
  if (target.classId === 'mender') v += 35;      // kill the healer
  if (target.classId === 'stormcaller') v += 18; // squishy AoE threat
  if (target.classId === 'archer') v += 12;
  if (target.shield > 0) v -= 10;
  const d = manhattan(pirate.x, pirate.y, target.x, target.y);
  v -= d * 2.5; // prefer reachable prey
  return v;
}

// Animate a unit walking along a path, tile by tile.
export async function walkPath(state, unit, path, stepMs = 130) {
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.px, y: unit.py };
    const to = path[i];
    unit.facing = to.x >= unit.x ? 1 : -1;
    const t0 = performance.now();
    await new Promise(done => {
      const anim = () => {
        const k = Math.min(1, (performance.now() - t0) / stepMs);
        unit.px = from.x + (to.x - from.x) * k;
        unit.py = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 0.12;
        if (k < 1) requestAnimationFrame(anim); else done();
      };
      anim();
    });
    unit.x = to.x; unit.y = to.y; unit.px = to.x; unit.py = to.y;
  }
}

async function pirateAct(state, pirate) {
  const cls = classOf(pirate);
  const players = aliveUnits(state, 'player');
  if (!players.length || !isAlive(pirate)) return;

  // The Hexer curses the strongest un-hexed guardian instead of shooting.
  if (pirate.classId === 'hexer') {
    const victim = players
      .filter(p => p.hexed === 0)
      .sort((a, b) => (b.hp + (b.classId === 'bladewarden' ? 15 : 0)) -
                      (a.hp + (a.classId === 'bladewarden' ? 15 : 0)))[0];
    if (victim) {
      const d = manhattan(pirate.x, pirate.y, victim.x, victim.y);
      if (d >= 2 && d <= 3) { await resolveHex(state, pirate, victim); return; }
      const spots = firingPositions(state, pirate, victim.x, victim.y, 2, 3, cls.move);
      if (spots.length) {
        await walkPath(state, pirate, pathTo(spots[0].node));
        await resolveHex(state, pirate, victim);
        return;
      }
    }
  }

  // Pick the best target we can actually hurt this turn if possible.
  const ranked = [...players].sort((a, b) =>
    targetValue(state, pirate, b) - targetValue(state, pirate, a));

  for (const target of ranked) {
    const range = attackRange(pirate, (x, y) => terrainAt(state, x, y));
    const dNow = manhattan(pirate.x, pirate.y, target.x, target.y);
    // Already in range? Shooters step back if a melee guardian is adjacent.
    if (dNow >= range.min && dNow <= range.max) {
      if (cls.minRange >= 2 && dNow <= 1) { /* fall through to reposition */ }
      else {
        const pv = previewAttack(state, pirate, target);
        if (pv.hit >= 35) { await resolveAttack(state, pirate, target); return; }
      }
    }
    // Find a firing position (cover first), walk there, shoot.
    const spots = firingPositions(state, pirate, target.x, target.y,
      range.min, range.max, cls.move);
    // Don't suicide: a fragile shooter won't end adjacent to the Bladewarden
    // if a safer spot exists.
    const blade = players.find(p => p.classId === 'bladewarden');
    const safe = spots.filter(s => !blade || cls.hp > 30 ||
      manhattan(s.node.x, s.node.y, blade.x, blade.y) > 1);
    const chosen = (safe.length ? safe : spots)[0];
    if (chosen) {
      if (chosen.node.cost > 0) await walkPath(state, pirate, pathTo(chosen.node));
      await wait(120);
      await resolveAttack(state, pirate, target);
      return;
    }
  }

  // Nobody in reach: advance toward the most valuable target, ending in
  // cover when possible. The Brute and Captain just march.
  const goal = ranked[0];
  const node = advanceToward(state, pirate, goal.x, goal.y, cls.move);
  if (node && node.cost > 0) {
    await walkPath(state, pirate, pathTo(node));
    // After advancing, shoot if the target is now in range.
    const range = attackRange(pirate, (x, y) => terrainAt(state, x, y));
    const d = manhattan(pirate.x, pirate.y, goal.x, goal.y);
    if (isAlive(goal) && d >= range.min && d <= range.max) {
      await resolveAttack(state, pirate, goal);
    }
  }
}

// Run the whole pirate phase, one pirate at a time, with readable pacing.
export async function runEnemyPhase(state, onAfterEach) {
  const pirates = aliveUnits(state, 'enemy')
    .sort((a, b) => (a.classId === 'hexer' ? -1 : 0) - (b.classId === 'hexer' ? -1 : 0));
  for (const pirate of pirates) {
    if (!isAlive(pirate)) continue;
    if (pirate.ap <= 0) { addLog(state, `${pirate.name} is stunned — no move.`); continue; }
    state.enemyFocus = pirate;
    await wait(280);
    await pirateAct(state, pirate);
    pirate.ap = 0;
    if (onAfterEach) await onAfterEach();
    if (aliveUnits(state, 'player').length === 0) break;
  }
  state.enemyFocus = null;
}
