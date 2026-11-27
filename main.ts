// Meridian Valley Run — the program that hands the game in.
//
// The game is plain static files under game/ (index.html plus ES modules, a
// hand-rolled WebGL renderer, no libraries, no network request at all), and
// the screenshots are real renders of that code in a desktop browser, listed
// in shots.json with the ?shot= URL that reproduces each one. This program
// copies both folders into the output directory and writes
// /output/dossier.json, the summary the judge reads, using the vendored
// make.fun library. Node 22, standard library only.
//
// In the grader the output directory is /output, which is a mount: this
// program never removes the directory itself, it only clears what is inside
// it (removing the mount point would fail the whole run). Outside the
// grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Count a tree (files and bytes) so the hand-in can be verified after the
// copy instead of trusted blindly.
function countTree(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else {
        files += 1;
        bytes += statSync(p).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

// Clear the contents of the output directory, never the directory itself:
// /output is a mount in the grader, and removing it fails the run.
function emptyOutputDir(dir) {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

emptyOutputDir(out);

const gameSrc = join(here, 'game');
if (!existsSync(join(gameSrc, 'index.html'))) {
  throw new Error(`game/index.html missing beside main.ts (${gameSrc})`);
}
cpSync(gameSrc, join(out, 'game'), { recursive: true });

const shotsSrc = join(here, 'screenshots');
if (existsSync(shotsSrc)) {
  cpSync(shotsSrc, join(out, 'screenshots'), { recursive: true });
}

// Verify the copy landed whole before the dossier is built from it: the
// output tree must hold exactly what the repository holds.
const srcGame = countTree(gameSrc);
const outGame = countTree(join(out, 'game'));
if (outGame.files !== srcGame.files || outGame.bytes !== srcGame.bytes) {
  throw new Error(
    `game/ copy incomplete: ${outGame.files} files / ${outGame.bytes} bytes ` +
      `in output vs ${srcGame.files} / ${srcGame.bytes} in the repository`,
  );
}
const shotCount = existsSync(join(out, 'screenshots'))
  ? readdirSync(join(out, 'screenshots')).length
  : 0;
if (shotCount < 3 || shotCount > 4) {
  throw new Error(`expected 3 or 4 screenshots, found ${shotCount}`);
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files in all, or a path under game/ over 1000 bytes).
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

console.log(
  `Meridian Valley Run handed in: game/ ${outGame.files} files ` +
    `(${outGame.bytes} bytes) + ${shotCount} screenshots, ` +
    `dossier.json ${dossier.length} bytes -> ${out}`,
);
