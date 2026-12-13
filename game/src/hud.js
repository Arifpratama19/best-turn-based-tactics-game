// hud.js — turn-order bar, unit card + damage preview, battle log,
// terrain legend, title / mission select, help and result screens.

import { MISSIONS, TERRAIN } from './maps.js';
import { TILE, BOARD_X, BOARD_Y, objectiveProgress, aliveUnits } from './state.js';
import { classOf, isAlive } from './units.js';
import { previewAttack } from './combat.js';
import { drawUnitSprite, rr } from './render.js';

export const PANEL_X = 806;
export const PANEL_W = 456;

// Clickable rectangles, rebuilt every frame; main.js hit-tests against them.
export const buttons = [];
function button(ctx, id, x, y, w, h, label, opts = {}) {
  const { fill = '#1d5f7a', hover = false, disabled = false,
          font = 'bold 17px Trebuchet MS', textColor = '#fff' } = opts;
  ctx.fillStyle = disabled ? '#3a4550' : hover ? '#2a7fa3' : fill;
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = disabled ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 9); ctx.stroke();
  ctx.fillStyle = disabled ? '#8b98a3' : textColor;
  ctx.font = font;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  if (!disabled) buttons.push({ id, x, y, w, h });
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(10,32,46,0.92)';
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(126,200,255,0.35)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  if (title) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 14px Trebuchet MS';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(title, x + 14, y + 17);
  }
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy); line = w; cy += lineH;
    } else line = test;
  }
  if (line) { ctx.fillText(line, x, cy); cy += lineH; }
  return cy;
}

// ---------------------------------------------------------------- top bar
export function drawTopBar(ctx, state, mouse) {
  ctx.fillStyle = 'rgba(8,28,42,0.95)';
  ctx.fillRect(0, 0, 1280, 100);
  ctx.fillStyle = 'rgba(126,200,255,0.35)';
  ctx.fillRect(0, 99, 1280, 2);

  // title + objective
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('⚓ Tidebound Tactics', 18, 26);
  ctx.fillStyle = '#bfe3f5';
  ctx.font = 'bold 15px Trebuchet MS';
  const m = state.mission;
  ctx.fillText(`${m.name}   ·   Round ${state.round}`, 18, 56);
  ctx.fillStyle = '#ffd98a';
  ctx.font = '15px Trebuchet MS';
  ctx.fillText(`🎯 ${m.objective.text} — ${objectiveProgress(state)}`, 18, 80);

  // turn order: portraits of everyone still standing, guardians first in
  // the player phase, pirates first in theirs; acted units are dimmed.
  const order = [...aliveUnits(state)].sort((a, b) => {
    const rank = u => (state.phase === 'player'
      ? (u.side === 'player' ? 0 : 1) : (u.side === 'enemy' ? 0 : 1));
    return rank(a) - rank(b);
  });
  const startX = 470, slot = 52;
  ctx.fillStyle = '#8fc7e2';
  ctx.font = 'bold 11px Trebuchet MS';
  ctx.textAlign = 'center';
  ctx.fillText('TURN ORDER', startX + (order.length * slot) / 2 - 4, 14);
  order.forEach((u, i) => {
    const cx = startX + i * slot + 22;
    const active = state.selected === u || state.enemyFocus === u;
    const spent = u.side === 'player' && state.phase === 'player' && u.ap <= 0;
    ctx.fillStyle = u.side === 'player' ? 'rgba(46,120,170,0.85)' : 'rgba(150,55,45,0.85)';
    rr(ctx, cx - 22, 24, 46, 52, 8); ctx.fill();
    if (active) {
      ctx.strokeStyle = '#ffe678'; ctx.lineWidth = 3;
      rr(ctx, cx - 22, 24, 46, 52, 8); ctx.stroke();
    }
    ctx.save();
    if (spent) ctx.globalAlpha = 0.4;
    const ghost = { ...u, facing: 1, lunge: 0 };
    drawUnitSprite(ctx, ghost, cx, 52, 0.62);
    ctx.restore();
    // mini hp
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - 18, 69, 36, 5);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#58d158' : '#ff5040';
    ctx.fillRect(cx - 18, 69, 36 * Math.max(0, u.hp / u.maxHp), 5);
  });

  // phase pill + mute + help
  const phaseText = state.phase === 'player' ? '🟢 YOUR TURN' : '🔴 PIRATE TURN';
  ctx.fillStyle = state.phase === 'player' ? '#1d6b3a' : '#7a2620';
  rr(ctx, 1066, 16, 196, 36, 10); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px Trebuchet MS';
  ctx.textAlign = 'center';
  ctx.fillText(phaseText, 1164, 35);
  button(ctx, 'mute', 1066, 60, 92, 30, state.muted ? '🔇 Muted' : '🔊 Sound',
    { font: 'bold 13px Trebuchet MS', fill: '#274b5e',
      hover: mouse && mouse.x >= 1066 && mouse.x <= 1158 && mouse.y >= 60 && mouse.y <= 90 });
  button(ctx, 'help', 1170, 60, 92, 30, '? How to play',
    { font: 'bold 13px Trebuchet MS', fill: '#274b5e',
      hover: mouse && mouse.x >= 1170 && mouse.x <= 1262 && mouse.y >= 60 && mouse.y <= 90 });
}

// ------------------------------------------------------------- right panel
export function drawSidePanel(ctx, state, mouse) {
  const x = PANEL_X, w = PANEL_W;
  const sel = state.selected;
  // The selected guardian's card (with AP + ability) stays put while
  // hovering a pirate — the pirate's details live in the preview box.
  const focus = sel || (state.hoverUnit && isAlive(state.hoverUnit) ? state.hoverUnit : null);

  panel(ctx, x, BOARD_Y - 8, w, 300, focus ? 'UNIT' : 'SELECT A GUARDIAN');
  if (focus) {
    const c = classOf(focus);
    // portrait
    ctx.fillStyle = focus.side === 'player' ? 'rgba(46,120,170,0.55)' : 'rgba(150,55,45,0.55)';
    rr(ctx, x + 14, BOARD_Y + 28, 86, 96, 10); ctx.fill();
    drawUnitSprite(ctx, { ...focus, facing: 1 }, x + 57, BOARD_Y + 82, 1.25);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 23px Trebuchet MS';
    ctx.fillText(`${c.icon} ${focus.name}`, x + 114, BOARD_Y + 42);
    ctx.fillStyle = '#bfe3f5';
    ctx.font = '15px Trebuchet MS';
    ctx.fillText(`${c.name} · ${focus.side === 'player' ? 'Guardian' : 'Pirate'}`, x + 114, BOARD_Y + 66);
    // HP bar big
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x + 114, BOARD_Y + 82, 300, 17, 5); ctx.fill();
    const frac = Math.max(0, focus.hp / focus.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#58d158' : frac > 0.25 ? '#ffb02e' : '#ff5040';
    if (frac > 0) { rr(ctx, x + 116, BOARD_Y + 84, 296 * frac, 13, 4); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Trebuchet MS';
    ctx.textAlign = 'center';
    ctx.fillText(`HP ${focus.hp} / ${focus.maxHp}${focus.shield ? `  🛡 ${focus.shield}` : ''}`,
      x + 264, BOARD_Y + 91);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dceef8';
    ctx.font = '14.5px Trebuchet MS';
    const rangeText = c.minRange === c.maxRange ? `${c.maxRange}` : `${c.minRange}–${c.maxRange}`;
    ctx.fillText(`⚔ Damage ${c.dmg[0]}–${c.dmg[1]}    🎯 Hit ${c.hit}%    ✦ Crit ${c.crit}%`,
      x + 114, BOARD_Y + 118);
    ctx.fillText(`👢 Move ${c.move}    🏹 Range ${rangeText}    🛡 Defence ${c.def}`,
      x + 114, BOARD_Y + 140);
    ctx.fillStyle = '#9fc6da';
    ctx.font = 'italic 13.5px Trebuchet MS';
    wrapText(ctx, c.role, x + 16, BOARD_Y + 152, w - 32, 17);
    if (focus.hexed > 0) {
      ctx.fillStyle = '#b5e48c'; ctx.font = 'bold 13.5px Trebuchet MS';
      ctx.fillText('☾ HEXED: −20% hit, −2 damage', x + 16, BOARD_Y + 188);
    }
    if (focus.stunned > 0) {
      ctx.fillStyle = '#c9b8ff'; ctx.font = 'bold 13.5px Trebuchet MS';
      ctx.fillText('✦ STUNNED: loses AP next turn', x + 16, BOARD_Y + 188);
    }
    // AP pips + ability button for the selected guardian
    if (sel && focus === sel && state.phase === 'player') {
      ctx.fillStyle = '#ffd98a';
      ctx.font = 'bold 15px Trebuchet MS';
      ctx.fillText('Action Points:', x + 16, BOARD_Y + 216);
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < sel.ap ? '#ffd24a' : 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.arc(x + 140 + i * 26, BOARD_Y + 216, 9, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#9fc6da';
      ctx.font = '13px Trebuchet MS';
      ctx.fillText('Move + attack, or move twice', x + 200, BOARD_Y + 216);
      const ab = c.ability;
      if (ab) {
        const ready = sel.cooldown <= 0 && sel.ap > 0 && !sel.acted;
        const label = state.abilityArmed
          ? `✦ ${ab.name} — pick a target! (Esc cancels)`
          : sel.cooldown > 0
            ? `${ab.name} — cooldown ${sel.cooldown}`
            : `✦ [1] ${ab.name}`;
        button(ctx, 'ability', x + 16, BOARD_Y + 232, w - 32, 40, label, {
          fill: state.abilityArmed ? '#7a4fd0' : '#5b3ea8',
          disabled: !ready && !state.abilityArmed,
          hover: mouse && mouse.x >= x + 16 && mouse.x <= x + w - 16 &&
                 mouse.y >= BOARD_Y + 232 && mouse.y <= BOARD_Y + 272,
        });
        ctx.fillStyle = '#9fc6da';
        ctx.font = 'italic 12.5px Trebuchet MS';
        ctx.textAlign = 'center';
        ctx.fillText(ab.desc, x + w / 2, BOARD_Y + 284);
        ctx.textAlign = 'left';
      }
    }
  } else {
    ctx.fillStyle = '#dceef8';
    ctx.font = '15.5px Trebuchet MS';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    wrapText(ctx,
      'Click a guardian (blue ring) to see where they can move — blue tiles — ' +
      'and who they can attack — red tiles. Hover a pirate for a damage preview, ' +
      'then click to strike. Terrain matters: forests and rocks give cover, ' +
      'hills extend archer range, forts and docks heal.',
      x + 16, BOARD_Y + 52, w - 32, 21);
  }

  // damage preview box (hovering an enemy while a guardian is selected)
  const hoverEnemy = state.hoverUnit && isAlive(state.hoverUnit) &&
    state.hoverUnit.side === 'enemy' && sel && state.phase === 'player' && !state.busy;
  const previewY = BOARD_Y + 304;
  if (hoverEnemy) {
    const opts = state.abilityArmed && sel.classId !== 'mender'
      ? { ability: classOf(sel).ability.id } : {};
    const pv = previewAttack(state, sel, state.hoverUnit, opts);
    ctx.fillStyle = 'rgba(66,22,18,0.95)';
    rr(ctx, x, previewY, w, 118, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,120,0.6)'; ctx.lineWidth = 1.8;
    rr(ctx, x, previewY, w, 118, 12); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd9cf';
    ctx.font = 'bold 17px Trebuchet MS';
    ctx.fillText(`⚔ ${sel.name} → ${state.hoverUnit.name}`, x + 16, previewY + 22);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 21px Trebuchet MS';
    ctx.fillText(`Damage ${pv.dmgMin}–${pv.dmgMax}`, x + 16, previewY + 52);
    ctx.fillStyle = pv.hit >= 75 ? '#7dff9a' : pv.hit >= 50 ? '#ffd24a' : '#ff8a70';
    ctx.fillText(`Hit ${pv.hit}%`, x + 230, previewY + 52);
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 15px Trebuchet MS';
    ctx.fillText(`Crit ${pv.crit}%`, x + 350, previewY + 52);
    ctx.font = '13.5px Trebuchet MS';
    ctx.fillStyle = '#f0c9bd';
    const factorLine = pv.factors.length ? pv.factors.join('  ·  ') : 'Clean shot — no modifiers';
    wrapText(ctx, factorLine, x + 16, previewY + 78, w - 32, 17);
    ctx.fillStyle = pv.canCounter ? '#ffb02e' : '#9fc6da';
    ctx.font = 'bold 13.5px Trebuchet MS';
    ctx.fillText(pv.counterText + '   ·   Click to attack!', x + 16, previewY + 104);
  } else {
    // terrain legend instead
    panel(ctx, x, previewY, w, 118, 'TERRAIN');
    const rows = [
      ['🌲 Forest', 'cover −25% · move cost 2'],
      ['🪨 Rock / Fort', 'cover −35%/−30% · +defence · fort heals'],
      ['⛰ Hill', '+1 range & +10% hit for shooters'],
      ['🌊 Sea / Bridge', 'sea impassable — cross by bridge · dock heals'],
    ];
    ctx.font = '13.5px Trebuchet MS';
    ctx.textBaseline = 'middle';
    rows.forEach(([a, b], i) => {
      ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'left';
      ctx.fillText(a, x + 16, previewY + 40 + i * 20);
      ctx.fillStyle = '#dceef8';
      ctx.fillText(b, x + 150, previewY + 40 + i * 20);
    });
  }

  // battle log
  const logY = previewY + 128;
  panel(ctx, x, logY, w, 108, 'BATTLE LOG');
  ctx.font = '13px Trebuchet MS';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#fff' : '#a9c9da';
    ctx.fillText(line.length > 62 ? line.slice(0, 62) + '…' : line,
      x + 16, logY + 38 + i * 19);
  });

  // end turn + hint bar under the board
  const btnY = BOARD_Y + 9 * TILE + 22;
  const canEnd = state.phase === 'player' && !state.busy;
  button(ctx, 'endturn', BOARD_X, btnY, 300, 52,
    canEnd ? '⏭  END TURN  (Enter)'
      : state.phase === 'enemy' ? '⏳ Pirates are moving…' : '⏳ Resolving…', {
      fill: '#1d7a45', font: 'bold 20px Trebuchet MS', disabled: !canEnd,
      hover: mouse && mouse.x >= BOARD_X && mouse.x <= BOARD_X + 300 &&
             mouse.y >= btnY && mouse.y <= btnY + 52,
    });
  ctx.fillStyle = '#9fc6da';
  ctx.font = '13.5px Trebuchet MS';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('Click guardian → blue = move · red = attack · Tab = next unit · Esc = cancel · 1 = ability',
    BOARD_X + 316, btnY + 27);
}

// ------------------------------------------------------------------ banner
export function drawBanner(ctx, state) {
  if (!state.banner) return;
  const b = state.banner;
  const k = b.t / b.dur;
  const alpha = k < 0.15 ? k / 0.15 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(6,24,38,0.72)';
  ctx.fillRect(0, 338, 1280, 104);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(b.text, 640, 374);
  ctx.fillStyle = '#bfe3f5';
  ctx.font = '18px Trebuchet MS';
  ctx.fillText(b.sub, 640, 414);
  ctx.restore();
}

// ------------------------------------------------------------------- title
export function drawTitle(ctx, state, mouse) {
  // sunset sea gradient
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#2b1a4d');
  g.addColorStop(0.42, '#8a3b5e');
  g.addColorStop(0.62, '#e07a4a');
  g.addColorStop(0.72, '#f2b25c');
  g.addColorStop(0.74, '#1d6f9e');
  g.addColorStop(1, '#0a3550');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 800);
  // sun
  const sun = ctx.createRadialGradient(640, 585, 10, 640, 585, 190);
  sun.addColorStop(0, 'rgba(255,236,180,0.95)');
  sun.addColorStop(0.35, 'rgba(255,190,110,0.55)');
  sun.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(380, 380, 520, 420);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.arc(640, 585, 62, 0, 7); ctx.fill();
  // island silhouettes
  ctx.fillStyle = '#1c2f45';
  const island = (baseX, baseY, w, h) => {
    ctx.beginPath();
    ctx.moveTo(baseX - w / 2, baseY);
    ctx.quadraticCurveTo(baseX - w / 4, baseY - h, baseX, baseY - h * 0.82);
    ctx.quadraticCurveTo(baseX + w / 3, baseY - h * 1.05, baseX + w / 2, baseY);
    ctx.closePath(); ctx.fill();
  };
  island(190, 600, 520, 130);
  island(1100, 606, 560, 160);
  island(640, 612, 380, 62);
  // palm silhouettes
  ctx.strokeStyle = '#14263a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const palm = (px, py, s) => {
    ctx.beginPath(); ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + 8 * s, py - 44 * s, px + 20 * s, py - 66 * s); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = -0.4 - i * 0.55;
      ctx.beginPath();
      ctx.moveTo(px + 20 * s, py - 66 * s);
      ctx.quadraticCurveTo(px + 20 * s + Math.cos(a) * 30 * s,
        py - 66 * s + Math.sin(a) * 22 * s - 8 * s,
        px + 20 * s + Math.cos(a) * 44 * s, py - 66 * s + Math.sin(a) * 30 * s + 8 * s);
      ctx.stroke();
    }
  };
  palm(120, 585, 1); palm(1140, 590, 1.15); palm(1030, 596, 0.8);
  // sea sparkle
  ctx.strokeStyle = 'rgba(255,220,160,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const sx = 430 + ((i * 137) % 420);
    const sy = 612 + ((i * 53) % 150);
    const wob = Math.sin(state.time * 2 + i * 1.7) * 6;
    ctx.beginPath(); ctx.moveTo(sx + wob, sy); ctx.lineTo(sx + wob + 22, sy); ctx.stroke();
  }
  // gulls
  ctx.strokeStyle = 'rgba(30,30,50,0.8)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    const gx = 180 + i * 210 + Math.sin(state.time * 0.7 + i * 2) * 18;
    const gy = 120 + (i % 3) * 42 + Math.cos(state.time * 1.3 + i) * 6;
    const flap = Math.sin(state.time * 6 + i * 2) * 5;
    ctx.beginPath();
    ctx.moveTo(gx - 13, gy + flap); ctx.quadraticCurveTo(gx, gy - 5, gx, gy);
    ctx.quadraticCurveTo(gx, gy - 5, gx + 13, gy + flap);
    ctx.stroke();
  }

  // title text
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('TIDEBOUND', 640, 128);
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('TACTICS', 640, 196);
  ctx.shadowBlur = 6;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = '#ffe3c2';
  ctx.fillText('— Guardians of the Strait —', 640, 242);
  ctx.shadowBlur = 0;
  ctx.font = '16px Trebuchet MS';
  ctx.fillStyle = 'rgba(255,240,220,0.92)';
  ctx.fillText('Four guardians. One strait. A pirate fleet that wants it all.', 640, 276);

  // guardian lineup
  const heroes = ['bladewarden', 'archer', 'stormcaller', 'mender'];
  heroes.forEach((cls, i) => {
    const cx = 470 + i * 115;
    const fake = { classId: cls, side: 'player', facing: 1, bobSeed: i * 1.7 };
    const bob = Math.sin(state.time * 2.2 + i * 1.7) * 3;
    drawUnitSprite(ctx, fake, cx, 345 + bob, 1.15);
    ctx.fillStyle = 'rgba(255,243,214,0.95)';
    ctx.font = 'bold 13px Trebuchet MS';
    ctx.fillText(classOf(fake).name, cx, 392);
  });

  // mission cards
  MISSIONS.forEach((m, i) => {
    const cx = 92 + i * 282, cy = 452, cw = 262, chh = 168;
    const unlocked = i + 1 <= state.progress.unlocked;
    const stars = state.progress.stars[m.id] || 0;
    const hover = mouse && mouse.x >= cx && mouse.x <= cx + cw &&
                  mouse.y >= cy && mouse.y <= cy + chh;
    ctx.fillStyle = unlocked
      ? (hover ? 'rgba(16,64,92,0.97)' : 'rgba(10,42,64,0.94)')
      : 'rgba(24,30,38,0.92)';
    rr(ctx, cx, cy, cw, chh, 14); ctx.fill();
    ctx.strokeStyle = hover && unlocked ? '#ffe678' : 'rgba(126,200,255,0.45)';
    ctx.lineWidth = hover && unlocked ? 3 : 1.6;
    rr(ctx, cx, cy, cw, chh, 14); ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? '#ffe9b0' : '#7d8b96';
    ctx.font = 'bold 16.5px Trebuchet MS';
    wrapText(ctx, m.name, cx + 16, cy + 28, cw - 32, 20);
    ctx.fillStyle = unlocked ? '#cfe8f5' : '#66727c';
    ctx.font = '13px Trebuchet MS';
    wrapText(ctx, m.subtitle, cx + 16, cy + 76, cw - 32, 17);
    ctx.fillStyle = unlocked ? '#ffd98a' : '#66727c';
    ctx.font = 'bold 13px Trebuchet MS';
    ctx.fillText(`🎯 ${m.objective.text}`, cx + 16, cy + chh - 38);
    ctx.font = '17px Trebuchet MS';
    ctx.fillStyle = '#ffd24a';
    ctx.fillText(unlocked ? '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars) : '🔒 Locked',
      cx + 16, cy + chh - 15);
    if (unlocked) buttons.push({ id: 'mission:' + i, x: cx, y: cy, w: cw, h: chh });
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220,240,250,0.9)';
  ctx.font = '14px Trebuchet MS';
  ctx.fillText('Click a mission to set sail · Mouse + keyboard (Enter = end turn, Tab = next unit, 1 = ability)',
    640, 656);
  button(ctx, 'help', 540, 682, 200, 40, '?  How to play', {
    fill: 'rgba(16,64,92,0.95)',
    hover: mouse && mouse.x >= 540 && mouse.x <= 740 && mouse.y >= 682 && mouse.y <= 722,
  });
}

// -------------------------------------------------------------------- help
export function drawHelp(ctx, state, mouse) {
  ctx.fillStyle = 'rgba(4,16,26,0.82)';
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 290, 90, 700, 620, '');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('How to Play', 640, 140);
  const lines = [
    ['🟢 Your turn', 'Each guardian has 2 Action Points: move + attack,'],
    ['', 'move twice, or use a special ability (key 1).'],
    ['🖱 Select & move', 'Click a guardian — blue tiles are reachable moves.'],
    ['', 'Forest/rock/hill cost 2 movement. Sea is impassable.'],
    ['⚔ Attack', 'Red tiles = pirates in range. Hover one to preview'],
    ['', 'damage, hit chance, cover and counterattack risk.'],
    ['🌲 Terrain', 'Forest −25% to be hit · Rock −35% · Fort −30% + heal'],
    ['', 'Hill: +1 range & +10% hit for shooters · Dock heals.'],
    ['✦ Abilities', 'Bladewarden sweeps all adjacent foes. Archer pierces'],
    ['', 'cover. Stormcaller blasts an area & stuns. Mender'],
    ['', 'heals 12 HP and grants a shield.'],
    ['☠ Pirates', 'Cutthroats brawl, Musketeers snipe from cover, the'],
    ['', 'Hexer curses your strongest guardian, Brutes soak'],
    ['', 'damage — and Captain Redmane awaits in Mission 4.'],
    ['⌨ Keys', 'Enter/Space end turn · Tab next unit · Esc cancel'],
  ];
  ctx.textAlign = 'left';
  let y = 192;
  for (const [a, b] of lines) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 15.5px Trebuchet MS';
    ctx.fillText(a, 345, y);
    ctx.fillStyle = '#e6f2f9';
    ctx.font = '15.5px Trebuchet MS';
    ctx.fillText(b, 520, y);
    y += 27;
  }
  button(ctx, 'closehelp', 540, 640, 200, 44, '⚓  Back to the strait', {
    fill: '#1d7a45',
    hover: mouse && mouse.x >= 540 && mouse.x <= 740 && mouse.y >= 640 && mouse.y <= 684,
  });
}

// ------------------------------------------------------- victory / defeat
export function drawResult(ctx, state, mouse) {
  const won = state.screen === 'victory';
  ctx.fillStyle = won ? 'rgba(6,30,24,0.72)' : 'rgba(34,8,10,0.76)';
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 340, 150, 600, 470, '');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = won ? '#ffe9b0' : '#ffb3a7';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText(won ? '🏆 VICTORY!' : '☠ DEFEAT', 640, 228);
  ctx.fillStyle = '#dceef8';
  ctx.font = '18px Trebuchet MS';
  ctx.fillText(won
    ? 'The strait is safe — the pirates flee with the tide.'
    : 'The guardians fall… but the tide always returns.', 640, 278);
  if (won && state.result) {
    const { stars, rounds, survivors } = state.result;
    ctx.font = '64px Trebuchet MS';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? '#ffd24a' : 'rgba(255,255,255,0.22)';
      ctx.fillText('★', 560 + i * 80, 352);
    }
    ctx.fillStyle = '#bfe3f5';
    ctx.font = '17px Trebuchet MS';
    ctx.fillText(`Finished in ${rounds} rounds (par ${state.mission.parRounds}) · ` +
      `${survivors} of ${state.mission.players.length} guardians standing`, 640, 408);
  }
  const hasNext = won && state.missionIndex + 1 < MISSIONS.length;
  let by = 452;
  if (hasNext) {
    button(ctx, 'next', 470, by, 340, 52, '⛵  Next Mission', {
      fill: '#1d7a45', font: 'bold 20px Trebuchet MS',
      hover: mouse && mouse.x >= 470 && mouse.x <= 810 && mouse.y >= by && mouse.y <= by + 52,
    });
    by += 66;
  }
  button(ctx, 'restart', 470, by, 340, 52, won ? '↻  Replay Mission' : '↻  Try Again', {
    font: 'bold 20px Trebuchet MS',
    hover: mouse && mouse.x >= 470 && mouse.x <= 810 && mouse.y >= by && mouse.y <= by + 52,
  });
  by += 66;
  button(ctx, 'menu', 470, by, 340, 52, '🗺  Mission Select', {
    fill: '#274b5e', font: 'bold 20px Trebuchet MS',
    hover: mouse && mouse.x >= 470 && mouse.x <= 810 && mouse.y >= by && mouse.y <= by + 52,
  });
}
