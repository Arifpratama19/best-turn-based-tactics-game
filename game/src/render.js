// render.js — board, textured terrain, overlays, unit sprites, effects.

import { BOARD_W, BOARD_H, terrainOf } from './maps.js';
import { TILE, BOARD_X, BOARD_Y, tileToPx, unitAt } from './state.js';
import { classOf, attackRange, isAlive } from './units.js';
import { manhattan, key } from './pathfinding.js';

// Deterministic pseudo-random per tile so texture detail is stable.
function tileRand(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { rr };

const TILE_COLORS = {
  sand: ['#e8d29a', '#dcc084'], grass: ['#7fae56', '#6f9c49'],
  forest: ['#4e7d3a', '#426c31'], rock: ['#8d8d94', '#76767e'],
  water: ['#1d6f9e', '#185d86'], bridge: ['#a9743f', '#8f5f30'],
  hill: ['#b09a5e', '#9c8550'], fort: ['#9a8f7d', '#857a67'],
  dock: ['#b5854c', '#9c6f3c'],
};

function drawTile(ctx, state, x, y) {
  const ch = state.map[y][x];
  const t = terrainOf(ch);
  const { x: px, y: py } = tileToPx(x, y);
  const [c1, c2] = TILE_COLORS[t.id];
  const g = ctx.createLinearGradient(px, py, px, py + TILE);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(px, py, TILE, TILE);

  // texture speckle
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileRand(x, y, i) * (TILE - 12);
    const sy = py + 6 + tileRand(x, y, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }

  if (t.id === 'water') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 16 + i * 26 + Math.sin(state.time * 1.6 + x * 1.3 + y + i * 2) * 3;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 6 + s * 13;
        const yy = wy + Math.sin(state.time * 2.2 + s * 1.6 + x) * 2.5;
        s === 0 ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (t.id === 'forest') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 14 + tileRand(x, y, i + 20) * 36;
      const ty = py + 20 + tileRand(x, y, i + 30) * 30;
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(tx - 2, ty + 6, 4, 8);
      ctx.fillStyle = i % 2 ? '#2f5d2a' : '#386b30';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 16); ctx.lineTo(tx - 11, ty + 8); ctx.lineTo(tx + 11, ty + 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 16); ctx.lineTo(tx - 6, ty + 2); ctx.lineTo(tx + 2, ty + 2);
      ctx.closePath(); ctx.fill();
    }
  } else if (t.id === 'rock') {
    ctx.fillStyle = '#6d6d75';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 50); ctx.lineTo(px + 22, py + 20);
    ctx.lineTo(px + 40, py + 14); ctx.lineTo(px + 54, py + 34);
    ctx.lineTo(px + 54, py + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(px + 22, py + 20); ctx.lineTo(px + 40, py + 14);
    ctx.lineTo(px + 44, py + 30); ctx.lineTo(px + 28, py + 32);
    ctx.closePath(); ctx.fill();
  } else if (t.id === 'bridge' || t.id === 'dock') {
    ctx.strokeStyle = 'rgba(60,35,15,0.55)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * 16, py + 3); ctx.lineTo(px + i * 16, py + TILE - 3); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,230,190,0.35)';
    ctx.beginPath(); ctx.moveTo(px + 3, py + 6); ctx.lineTo(px + TILE - 3, py + 6); ctx.stroke();
    if (t.id === 'dock') {
      ctx.fillStyle = '#5a3d22';
      ctx.beginPath(); ctx.arc(px + 10, py + 10, 4, 0, 7); ctx.arc(px + 54, py + 54, 4, 0, 7); ctx.fill();
      // golden capture star
      const pulse = 1 + Math.sin(state.time * 3) * 0.12;
      ctx.save();
      ctx.translate(px + TILE / 2, py + TILE / 2);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(255,210,74,0.92)';
      ctx.font = 'bold 26px Trebuchet MS';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
      ctx.restore();
    }
  } else if (t.id === 'hill') {
    ctx.fillStyle = 'rgba(90,70,35,0.5)';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 52); ctx.lineTo(px + 32, py + 16); ctx.lineTo(px + 58, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 27); ctx.lineTo(px + 32, py + 16); ctx.lineTo(px + 40, py + 27);
    ctx.lineTo(px + 35, py + 24); ctx.lineTo(px + 32, py + 28); ctx.lineTo(px + 29, py + 24);
    ctx.closePath(); ctx.fill();
    // little watch flag, waving
    const wave = Math.sin(state.time * 4 + x) * 3;
    ctx.strokeStyle = '#4a3419'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 32, py + 16); ctx.lineTo(px + 32, py + 2); ctx.stroke();
    ctx.fillStyle = '#e8b23a';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 2); ctx.lineTo(px + 46, py + 5 + wave); ctx.lineTo(px + 32, py + 9);
    ctx.closePath(); ctx.fill();
  } else if (t.id === 'fort') {
    ctx.fillStyle = '#7c7261';
    ctx.fillRect(px + 6, py + 26, TILE - 12, 30);
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 14, py + 16, 9, 12);
    ctx.fillStyle = '#5d5546';
    ctx.fillRect(px + 26, py + 38, 12, 18);
    const wave = Math.sin(state.time * 4 + y) * 3;
    ctx.strokeStyle = '#3d362b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 32, py + 16); ctx.lineTo(px + 32, py + 0); ctx.stroke();
    ctx.fillStyle = '#3ec6a7';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 0); ctx.lineTo(px + 47, py + 3 + wave); ctx.lineTo(px + 32, py + 7);
    ctx.closePath(); ctx.fill();
  } else if (t.id === 'grass') {
    ctx.strokeStyle = 'rgba(40,80,30,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 10 + tileRand(x, y, i + 40) * 44;
      const gy = py + 14 + tileRand(x, y, i + 50) * 40;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }

  // grid line
  ctx.strokeStyle = 'rgba(20,40,30,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// Tiles the selected unit can attack from where it stands (red overlay),
// plus heal targets for the Mender (green).
export function attackableTiles(state, unit) {
  const out = [];
  if (!unit) return out;
  const range = attackRange(unit, (x, y) => {
    const ch = state.map[y] && state.map[y][x];
    return ch ? terrainOf(ch) : null;
  });
  for (const u of state.units) {
    if (!isAlive(u)) continue;
    const d = manhattan(unit.x, unit.y, u.x, u.y);
    if (u.side !== unit.side && d >= range.min && d <= range.max) out.push(u);
    if (state.abilityArmed && unit.classId === 'stormcaller' &&
        u.side !== unit.side && d >= 1 && d <= 4) out.push(u);
  }
  return out;
}

function drawOverlays(ctx, state) {
  const sel = state.selected;
  if (!sel || state.phase !== 'player' || state.busy) return;
  // blue move tiles (only while the unit still has AP to move)
  if (state.moveTiles && sel.ap > 0) {
    for (const node of state.moveTiles.values()) {
      if (node.cost === 0) continue;
      const { x: px, y: py } = tileToPx(node.x, node.y);
      ctx.fillStyle = 'rgba(30,110,230,0.5)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(170,220,255,0.95)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
      // movement cost pips for expensive terrain
      const t = terrainOf(state.map[node.y][node.x]);
      if (t.cost > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = 'bold 11px Trebuchet MS';
        ctx.textAlign = 'right'; ctx.textBaseline = 'top';
        ctx.fillText('2', px + TILE - 6, py + 4);
      }
    }
  }
  // red attack targets
  if (sel.ap > 0 && !sel.acted) {
    for (const target of attackableTiles(state, sel)) {
      const { x: px, y: py } = tileToPx(target.x, target.y);
      const pulse = 0.45 + Math.sin(state.time * 5) * 0.15;
      ctx.fillStyle = `rgba(255,64,48,${pulse})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#ffb3a7';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 17px Trebuchet MS';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('⚔', px + TILE / 2, py + 3);
    }
    // Mender: green heal targets when ability armed
    if (state.abilityArmed && sel.classId === 'mender') {
      for (const ally of state.units) {
        if (!isAlive(ally) || ally.side !== 'player') continue;
        if (manhattan(sel.x, sel.y, ally.x, ally.y) > 2) continue;
        const { x: px, y: py } = tileToPx(ally.x, ally.y);
        ctx.fillStyle = 'rgba(80,255,140,0.4)';
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = '#b8ffd0'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      }
    }
  }
  // hover highlight
  if (state.hover) {
    const { x: px, y: py } = tileToPx(state.hover.x, state.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
}

// ---- unit sprite: body + class silhouette + weapon, drawn with shapes ----
export function drawUnitSprite(ctx, unit, cx, cy, scale = 1) {
  const c = classOf(unit);
  const s = scale * (unit.classId === 'brute' || unit.classId === 'captain' ? 1.18 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(unit.facing * s, s);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 6, 0, 0, 7); ctx.fill();
  // cloak / body
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(-13, 24); ctx.quadraticCurveTo(-15, -2, -8, -10);
  ctx.lineTo(8, -10); ctx.quadraticCurveTo(15, -2, 13, 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(-10, 24); ctx.quadraticCurveTo(-12, 0, -6, -9);
  ctx.lineTo(6, -9); ctx.quadraticCurveTo(12, 0, 10, 24);
  ctx.closePath(); ctx.fill();
  // belt
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-10, 9, 20, 4);
  // head
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(0, -17, 9, 0, 7); ctx.fill();
  // eyes
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(3.5, -17, 1.4, 0, 7); ctx.fill();

  // class silhouette headgear
  ctx.fillStyle = c.dark;
  switch (c.shape) {
    case 'helm': // Bladewarden: crested helmet
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath(); ctx.arc(0, -19, 10, Math.PI, 0); ctx.fill();
      ctx.fillRect(-10, -20, 20, 4);
      ctx.fillStyle = '#e8b23a';
      ctx.beginPath();
      ctx.moveTo(-2, -29); ctx.quadraticCurveTo(8, -34, 12, -27);
      ctx.quadraticCurveTo(4, -26, -2, -24); ctx.closePath(); ctx.fill();
      break;
    case 'hood': // Archer: pointed hood
      ctx.fillStyle = '#166b57';
      ctx.beginPath();
      ctx.moveTo(-11, -12); ctx.quadraticCurveTo(-9, -30, 4, -33);
      ctx.quadraticCurveTo(12, -26, 11, -12); ctx.quadraticCurveTo(0, -18, -11, -12);
      ctx.closePath(); ctx.fill();
      break;
    case 'hat': // Stormcaller: tall wizard hat
      ctx.fillStyle = '#4c348f';
      ctx.beginPath(); ctx.ellipse(0, -23, 14, 4, 0, 0, 7); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, -23); ctx.lineTo(2, -44); ctx.lineTo(9, -23);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd24a';
      ctx.font = 'bold 11px Trebuchet MS'; ctx.textAlign = 'center';
      ctx.fillText('ϟ', 1, -27);
      break;
    case 'circlet': // Mender: gold circlet + white veil
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-10, -20); ctx.quadraticCurveTo(0, -30, 10, -20);
      ctx.lineTo(12, 2); ctx.lineTo(7, 2); ctx.lineTo(7, -16);
      ctx.lineTo(-7, -16); ctx.lineTo(-7, 2); ctx.lineTo(-12, 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8b23a';
      ctx.fillRect(-9, -24, 18, 4);
      ctx.fillStyle = '#3ec6a7';
      ctx.beginPath(); ctx.arc(0, -22, 3, 0, 7); ctx.fill();
      break;
    case 'bandana':
      ctx.fillStyle = '#a31f3d';
      ctx.beginPath(); ctx.arc(0, -20, 10, Math.PI, 0); ctx.fill();
      ctx.fillRect(-10, -21, 20, 5);
      ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(-17, -8); ctx.lineTo(-9, -10);
      ctx.closePath(); ctx.fill();
      break;
    case 'tricorn':
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath(); ctx.ellipse(0, -24, 15, 5, 0, 0, 7); ctx.fill();
      ctx.fillRect(-8, -31, 16, 8);
      break;
    case 'bulk': // Brute: bald, scarred, huge shoulders
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.ellipse(-13, -6, 8, 10, 0, 0, 7);
      ctx.ellipse(13, -6, 8, 10, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a4b3a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(2, -14); ctx.stroke();
      break;
    case 'witchhat':
      ctx.fillStyle = '#2c471f';
      ctx.beginPath(); ctx.ellipse(0, -23, 15, 4, 0, 0, 7); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, -23); ctx.quadraticCurveTo(-2, -40, 8, -42);
      ctx.quadraticCurveTo(6, -32, 9, -23); ctx.closePath(); ctx.fill();
      break;
    case 'captainhat':
      ctx.fillStyle = '#2b2b33';
      ctx.beginPath(); ctx.ellipse(0, -24, 16, 5.5, 0, 0, 7); ctx.fill();
      ctx.fillRect(-9, -33, 18, 9);
      ctx.fillStyle = '#ffd24a';
      ctx.font = 'bold 12px Trebuchet MS'; ctx.textAlign = 'center';
      ctx.fillText('☠', 0, -25);
      // red beard
      ctx.fillStyle = '#a33b1f';
      ctx.beginPath();
      ctx.moveTo(-8, -13); ctx.quadraticCurveTo(0, 2, 8, -13);
      ctx.quadraticCurveTo(0, -8, -8, -13); ctx.closePath(); ctx.fill();
      break;
  }

  // weapon in front hand
  ctx.strokeStyle = '#d7dbe0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  if (unit.classId === 'bladewarden' || unit.classId === 'cutthroat' || unit.classId === 'captain') {
    ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(24, -12); ctx.stroke();
    ctx.strokeStyle = '#8a6414'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(8, 9); ctx.lineTo(13, 3); ctx.stroke();
    if (unit.classId === 'bladewarden') { // shield
      ctx.fillStyle = '#3a6ea5';
      ctx.beginPath();
      ctx.moveTo(-16, -6); ctx.lineTo(-7, -6); ctx.lineTo(-7, 8);
      ctx.quadraticCurveTo(-11, 15, -16, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd24a';
      ctx.font = 'bold 10px Trebuchet MS'; ctx.textAlign = 'center';
      ctx.fillText('⚓', -11.5, 4);
    }
  } else if (unit.classId === 'archer') {
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(14, -4, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
    const bx = 14 + Math.cos(1.25) * 15, by = Math.sin(1.25) * 15;
    ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(10, -4); ctx.lineTo(bx, -4 + by); ctx.stroke();
  } else if (unit.classId === 'musketeer') {
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(26, -8); ctx.stroke();
    ctx.strokeStyle = '#9aa0a8'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(18, -3); ctx.lineTo(29, -11); ctx.stroke();
  } else if (unit.classId === 'brute') {
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(13, 10); ctx.lineTo(22, -16); ctx.stroke();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath(); ctx.arc(23, -18, 7, 0, 7); ctx.fill();
  } else if (unit.classId === 'stormcaller' || unit.classId === 'hexer') {
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(16, -24); ctx.stroke();
    const glow = 0.6 + Math.sin(performance.now() / 180) * 0.4;
    ctx.fillStyle = unit.classId === 'stormcaller'
      ? `rgba(201,184,255,${glow})` : `rgba(181,228,140,${glow})`;
    ctx.beginPath(); ctx.arc(16, -28, 5.5, 0, 7); ctx.fill();
  } else if (unit.classId === 'mender') {
    ctx.strokeStyle = '#c9b98a'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(15, -20); ctx.stroke();
    ctx.fillStyle = '#7dff9a';
    ctx.font = 'bold 15px Trebuchet MS'; ctx.textAlign = 'center';
    ctx.fillText('✚', 15, -22);
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit) {
  const bob = Math.sin(state.time * 2.4 + unit.bobSeed) * 1.6;
  const gx = unit.px + (unit.lunge > 0 ? unit.lungeDx * Math.sin(unit.lunge * Math.PI) : 0);
  const gy = unit.py + (unit.lunge > 0 ? unit.lungeDy * Math.sin(unit.lunge * Math.PI) : 0);
  const cx = BOARD_X + gx * TILE + TILE / 2;
  const cy = BOARD_Y + gy * TILE + TILE / 2 + 4 + bob;

  // side ring under the unit
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(80,200,255,0.95)' : 'rgba(255,90,70,0.95)';
  ctx.lineWidth = state.selected === unit || state.enemyFocus === unit ? 3.4 : 2;
  ctx.beginPath();
  ctx.ellipse(cx, BOARD_Y + gy * TILE + TILE - 7, 21, 8, 0, 0, 7);
  ctx.stroke();
  if (state.selected === unit) {
    const p = 1 + Math.sin(state.time * 5) * 0.08;
    ctx.strokeStyle = 'rgba(255,230,120,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, BOARD_Y + gy * TILE + TILE - 7, 25 * p, 10 * p, 0, 0, 7);
    ctx.stroke();
  }

  ctx.save();
  if (unit.dead) {
    ctx.globalAlpha = Math.max(0, 1 - unit.deathT / 0.9);
    ctx.translate(cx, cy + unit.deathT * 14);
    ctx.rotate(unit.deathT * 1.1 * unit.facing);
    ctx.translate(-cx, -cy);
  }
  drawUnitSprite(ctx, unit, cx, cy);
  if (unit.flash > 0) {
    ctx.globalAlpha = unit.flash * 0.55;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(cx, cy - 4, 17, 26, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (unit.dead) return;

  // exhausted player units are dimmed with a "done" check
  const done = unit.side === 'player' && state.phase === 'player' && unit.ap <= 0;
  if (done) {
    ctx.fillStyle = 'rgba(10,20,30,0.38)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 4, 19, 28, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#b8ffd0';
    ctx.font = 'bold 15px Trebuchet MS'; ctx.textAlign = 'center';
    ctx.fillText('✓', cx + 16, cy - 26);
  }

  // HP bar + shield + status icons
  const bw = 46, bx = cx - bw / 2, by = BOARD_Y + gy * TILE + 3;
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58d158' : frac > 0.25 ? '#ffb02e' : '#ff5040';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 2.5); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = '#7ec8ff';
    rr(ctx, bx, by - 4.5, bw * Math.min(1, unit.shield / unit.maxHp), 3.4, 1.6); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px Trebuchet MS';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 3;
  ctx.fillText(`${unit.hp}`, cx, by + 3.4);
  ctx.shadowBlur = 0;
  const statuses = [];
  if (unit.hexed > 0) statuses.push('☾');
  if (unit.stunned > 0) statuses.push('✦');
  if (statuses.length) {
    ctx.font = '12px Trebuchet MS';
    ctx.fillText(statuses.join(' '), cx + 27, by + 3);
  }
  // class icon badge at the tile's top-left corner
  ctx.fillStyle = unit.side === 'player' ? 'rgba(20,80,120,0.92)' : 'rgba(120,35,28,0.92)';
  ctx.beginPath(); ctx.arc(cx - 24, by + 4, 8.5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx - 24, by + 4, 8.5, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10.5px Trebuchet MS';
  ctx.fillText(classOf(unit).icon, cx - 24, by + 4.5);
}

function drawEffects(ctx, state) {
  for (const e of state.effects) {
    const k = e.t / e.dur;
    if (e.kind === 'text') {
      const cx = BOARD_X + e.x * TILE + TILE / 2;
      const cy = BOARD_Y + e.y * TILE - 4 - k * 30;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.font = `bold ${e.big ? 21 : 15}px Trebuchet MS`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(e.text, cx, cy);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, cx, cy);
      ctx.globalAlpha = 1;
    } else if (e.kind === 'particle') {
      const cx = BOARD_X + e.x * TILE + TILE / 2;
      const cy = BOARD_Y + e.y * TILE + TILE / 2;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(cx + e.vx * e.t * TILE * 0.55, cy + e.vy * e.t * TILE * 0.55 + k * k * 22,
        e.size * (1 - k * 0.5), 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (e.kind === 'projectile') {
      const x = BOARD_X + (e.x0 + (e.x1 - e.x0) * k) * TILE + TILE / 2;
      const y = BOARD_Y + (e.y0 + (e.y1 - e.y0) * k) * TILE + TILE / 2
        - Math.sin(k * Math.PI) * 26;
      const ang = Math.atan2(e.y1 - e.y0, e.x1 - e.x0);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(ang);
      if (e.proj === 'arrow') {
        ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
        ctx.fillStyle = '#d7dbe0';
        ctx.beginPath(); ctx.moveTo(11, -3.4); ctx.lineTo(17, 0); ctx.lineTo(11, 3.4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3ec6a7';
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-18, -4); ctx.lineTo(-16, 0);
        ctx.lineTo(-18, 4); ctx.closePath(); ctx.fill();
      } else if (e.proj === 'bolt') {
        ctx.strokeStyle = '#e6dcff'; ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(-16, 0); ctx.lineTo(-7, -6); ctx.lineTo(-2, 3);
        ctx.lineTo(6, -5); ctx.lineTo(15, 0); ctx.stroke();
        ctx.fillStyle = 'rgba(201,184,255,0.85)';
        ctx.beginPath(); ctx.arc(10, 0, 6, 0, 7); ctx.fill();
      } else if (e.proj === 'hexbolt') {
        ctx.fillStyle = 'rgba(150,220,110,0.95)';
        ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#2c471f';
        ctx.font = 'bold 10px Trebuchet MS'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('☾', 0, 0.5);
      } else { // musket shot
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(6, 0, 3.6, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,150,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(4, 0); ctx.stroke();
      }
      ctx.restore();
    } else if (e.kind === 'blast') {
      const cx = BOARD_X + e.x * TILE + TILE / 2;
      const cy = BOARD_Y + e.y * TILE + TILE / 2;
      const r = (0.4 + k * 1.15) * TILE;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, `rgba(230,220,255,${0.75 * (1 - k)})`);
      g.addColorStop(0.6, `rgba(155,123,255,${0.45 * (1 - k)})`);
      g.addColorStop(1, 'rgba(155,123,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      // lightning forks from the sky
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 130);
      ctx.lineTo(cx + 8, cy - 78); ctx.lineTo(cx - 4, cy - 44); ctx.lineTo(cx + 4, cy);
      ctx.stroke();
    }
  }
}

export function drawBoard(ctx, state) {
  // sea backdrop + board frame
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 9;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  ctx.fillStyle = '#0d3a55';
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W * TILE + 16, BOARD_H * TILE + 16, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(126,200,255,0.4)';
  ctx.lineWidth = 2;
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W * TILE + 16, BOARD_H * TILE + 16, 12);
  ctx.stroke();

  for (let y = 0; y < BOARD_H; y++)
    for (let x = 0; x < BOARD_W; x++) drawTile(ctx, state, x, y);

  drawOverlays(ctx, state);

  // units sorted by row so lower ones overlap correctly
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) if (isAlive(u) || u.deathT < 0.9) drawUnit(ctx, state, u);

  drawEffects(ctx, state);
  ctx.restore();
}

// Advance effect timers; fire projectile arrival callbacks.
export function updateEffects(state, dt) {
  for (const u of state.units) {
    if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - dt * 3.2);
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
    if (u.dead) u.deathT += dt;
  }
  const keep = [];
  for (const e of state.effects) {
    e.t += dt;
    if (e.kind === 'projectile' && e.t >= e.dur && e.onArrive) {
      const cb = e.onArrive; e.onArrive = null; cb();
      continue;
    }
    if (e.t < e.dur) keep.push(e);
  }
  state.effects = keep;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t > state.banner.dur) state.banner = null;
  }
}
