// FOGCHART II hand-in: copy game/ and screenshots/ to the output directory
// and write dossier.json with the kit's buildDossier, byte for byte.
import { cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
const gameFiles = readdirSync(join(repoDir, 'game'), { recursive: true });
console.log(`handing in ${gameFiles.length} game entries from ${repoDir}`);
cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
if (dossier.length > 1572864) {
  throw new Error(`dossier ${dossier.length} bytes exceeds the 1.5 MiB cap`);
}
writeFileSync(join(outDir, 'dossier.json'), dossier);
const shots = readdirSync(join(outDir, 'screenshots')).sort();
console.log(`dossier.json written: ${dossier.length} bytes, screenshots: ${shots.join(', ')}`);
