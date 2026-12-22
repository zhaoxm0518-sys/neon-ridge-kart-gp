// main.ts — hand Neon Ridge Kart GP in: copy game/ and screenshots/ to
// the output directory and write dossier.json with the kit's
// buildDossier. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output. Run locally:  MAKEFUN_OUTPUT_DIR=out node main.ts
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The grader's /output is a mount point we may write into but never
// delete or recreate, so only create what is missing and copy over it,
// file by file. Every file is written fresh with a writable mode:
// carrying the read-only repository's modes into /output would break
// the second of the grader's two runs, which must produce
// byte-identical output.
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  try { chmodSync(to, 0o755); } catch { /* the mount point itself may refuse */ }
  const entries = readdirSync(from, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dst);
    } else if (entry.isFile()) {
      if (existsSync(dst)) { try { chmodSync(dst, 0o644); } catch { /* rewritten below */ } }
      writeFileSync(dst, readFileSync(src));
      chmodSync(dst, 0o644);
    }
  }
}

mkdirSync(outputDir, { recursive: true });
// Never remove outputDir or anything in it: a second run overwrites
// in place, which is exactly what the grader's double run expects.
copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  copyTree(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
const dossierPath = join(outputDir, 'dossier.json');
if (existsSync(dossierPath)) { try { chmodSync(dossierPath, 0o644); } catch { /* rewritten below */ } }
writeFileSync(dossierPath, dossier);
chmodSync(dossierPath, 0o644);
const shotCount = existsSync(join(repoRoot, 'screenshots'))
  ? readdirSync(join(repoRoot, 'screenshots')).filter((name) => !name.startsWith('.')).length
  : 0;
console.log(`wrote ${outputDir}/dossier.json (${dossier.length} bytes) with game/ and ${shotCount} screenshots/`);
