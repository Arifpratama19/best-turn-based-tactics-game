# Tidebound Tactics: Guardians of the Strait

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Arifpratama19/best-turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Arifpratama19/best-turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game on a 12×9 island grid. Four guardians — a
Bladewarden, a Tide Archer, a Stormcaller and a Mender — defend the strait
against the Reef Pirates across four campaign missions: rout the raiders,
hold the broken bridge, retake the dock, and face Captain Redmane himself.

Terrain decides battles: forests and reef rocks give cover, watch hills
extend archer range, forts and docks heal, and the sea can only be crossed
by bridge. Every attack shows a full damage preview — damage range, hit
chance, cover modifiers and counterattack risk — and every miss explains
itself. The pirate AI hunts your healer, shoots from cover, and keeps its
musketeers at a safe distance.

## How to play

Open `game/index.html` in a browser (or serve the `game/` folder).

- **Click a guardian** to select them: blue tiles are reachable moves,
  red tiles are pirates in attack range.
- Each guardian has **2 Action Points** per round: move + attack,
  move twice, or use a special ability.
- **Hover a pirate** for the damage preview, then click to attack.
- **Ability (key 1):** Sweeping Slash (hits all adjacent foes),
  Piercing Arrow (ignores cover), Tempest (area blast + stun),
  Mend & Shield (heal 12 HP + shield).
- **End Turn** button or **Enter/Space** hands over to the pirates.
  **Tab** selects the next ready guardian, **Esc** cancels.
- Win missions to earn up to 3 stars (speed + everyone survives)
  and unlock the next mission. Progress is saved in `localStorage`.

## Structure

- `game/src/main.js` — input, turn flow, render loop
- `game/src/state.js` — game state and mission lifecycle
- `game/src/maps.js` — terrain rules and the four missions
- `game/src/units.js` — class definitions
- `game/src/pathfinding.js` — movement flood-fill and AI positioning
- `game/src/combat.js` — damage preview and attack resolution
- `game/src/enemy-ai.js` — pirate decision-making
- `game/src/render.js` — board, sprites and effects
- `game/src/hud.js` — turn-order bar, panels, title and result screens
- `game/src/audio.js` — synthesized WebAudio sound effects and music
- `main.ts` — builds the submission dossier into the output directory

MIT licensed. No network requests; everything is local.
