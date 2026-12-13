// main.ts — Tidebound Tactics entry builder (Node stdlib only).
// Copies game/ and screenshots/ into the output directory and writes a
// deterministic dossier.json describing the entry.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  cpSync, existsSync, mkdirSync, readdirSync, rmSync,
  statSync, chmodSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Create the output directory if needed. It may be a mount point in the
// grader, so we never delete, rename or chmod the directory itself —
// only its contents, one entry at a time.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

// Fail loudly rather than ship a broken entry: the game entry page and
// all four screenshots must exist before anything is copied.
const required = [
  join('game', 'index.html'),
  join('screenshots', '1-battle.jpg'),
  join('screenshots', '2-title.jpg'),
  join('screenshots', '3-combat.jpg'),
  join('screenshots', '4-victory.jpg'),
];
for (const rel of required) {
  if (!existsSync(join(repoDir, rel))) {
    throw new Error(`missing required entry file: ${rel}`);
  }
}

// Copy the game and its screenshots from this repo into the output.
for (const name of ['game', 'screenshots']) {
  cpSync(join(repoDir, name), join(outputDir, name), { recursive: true });
}

// Normalise modes on the copies: cpSync inherits possibly read-only modes
// from the source mount, so make files 0644 and directories 0755.
function normaliseModes(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      chmodSync(path, 0o755);
      normaliseModes(path);
    } else {
      chmodSync(path, 0o644);
    }
  }
}
normaliseModes(outputDir);

// Build and write the dossier. Deterministic: same input, same bytes.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json written to ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
