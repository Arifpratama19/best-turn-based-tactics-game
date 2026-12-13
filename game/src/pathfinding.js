// pathfinding.js — Dijkstra move flood-fill + AI positioning helpers.

import { BOARD_W, BOARD_H, terrainOf } from './maps.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// All tiles `unit` can reach with `budget` movement points.
// Enemies block passage; allies can be passed through but not stopped on.
// Returns a Map key -> {x, y, cost, parent} for path reconstruction.
export function reachableTiles(state, unit, budget) {
  const occupied = new Map();
  for (const u of state.units) {
    if (!u.dead && u.hp > 0 && u !== unit) occupied.set(key(u.x, u.y), u);
  }
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, parent: null }]]);
  const queue = [best.get(start)];
  while (queue.length) {
    // tiny board: simple linear scan for the cheapest frontier node
    let bi = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[bi].cost) bi = i;
    const cur = queue.splice(bi, 1)[0];
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainOf(state.map[ny][nx]);
      if (!isFinite(t.cost)) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.side !== unit.side) continue; // cannot pass foes
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      const prev = best.get(k);
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, parent: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // cannot stop on an ally's tile
  for (const [k, u] of occupied) if (u.side === unit.side) best.delete(k);
  return best;
}

// Reconstruct the step list from a reachableTiles node back to the start.
export function pathTo(node) {
  const path = [];
  let cur = node;
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.parent; }
  return path;
}

// Best path toward a goal tile even when it is out of movement range:
// flood with a large budget, then pick the reachable tile that gets
// closest to the goal (used by the enemy AI to advance sensibly).
export function advanceToward(state, unit, goalX, goalY, budget) {
  const reach = reachableTiles(state, unit, 99);
  let bestNode = null, bestScore = Infinity;
  for (const node of reach.values()) {
    if (node.cost > budget) continue;
    const d = manhattan(node.x, node.y, goalX, goalY);
    // prefer closer, then cheaper, then cover
    const t = terrainOf(state.map[node.y][node.x]);
    const score = d * 10 + node.cost - t.cover / 25;
    if (score < bestScore) { bestScore = score; bestNode = node; }
  }
  return bestNode;
}

// Tiles from which `unit` could attack a target at (tx, ty): used by AI
// to find a firing position, preferring cover and high ground.
export function firingPositions(state, unit, tx, ty, minR, maxR, budget) {
  const reach = reachableTiles(state, unit, budget);
  const spots = [];
  for (const node of reach.values()) {
    const d = manhattan(node.x, node.y, tx, ty);
    if (d >= minR && d <= maxR) {
      const t = terrainOf(state.map[node.y][node.x]);
      spots.push({ node, cover: t.cover, high: !!t.highGround, dist: d });
    }
  }
  spots.sort((a, b) =>
    (b.cover + (b.high ? 15 : 0)) - (a.cover + (a.high ? 15 : 0)) ||
    a.node.cost - b.node.cost);
  return spots;
}
