// Emberlight — The Lantern Maze, handed in (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser plays offline (game/index.html and its ES modules, no library, no
// network request). A lantern keeper explores a maze that rearranges itself
// nightly, finds the brass keys, unchains the green exit gate, charts the
// map as the lantern reveals it, and minds the oil while shadow wisps hunt
// the flame. This program copies game/ and screenshots/ to /output and
// writes /output/dossier.json with the vendored make.fun library; the four
// screenshots are real renders of the game (the first by name is the cover).
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps, so a local run refuses exactly what the scorer would:
// at most 4 screenshots of 256 KiB, at most 993 entries and 48 MiB under
// game/, no game path over 1,000 bytes, and 160 KiB of source text.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Emberlight handed in: game/, screenshots/ and dossier.json are in', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('The dossier was refused:', err.message);
  process.exitCode = 1;
}
