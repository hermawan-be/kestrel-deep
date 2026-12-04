// Kestrel Deep — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ beside this file into the
// output directory and writes output/dossier.json, the summary the judge reads,
// with the vendored make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice and both runs must write the same bytes: it copies
// files as-is and the dossier library is deterministic, so nothing here stamps
// a time, a random value or an absolute path into the output.
//
// Output directory, in order: $MAKEFUN_OUTPUT_DIR, then /output, then a folder
// under the system temp directory. Each candidate is tried whole — make it,
// copy into it, write the dossier, read the dossier back — and the first one
// that completes is the one reported. The output folder itself is never
// deleted or emptied; a retry just overwrites the files it writes.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 files in game/ or 48 MiB of game files in
// all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Make a directory and every missing parent, one level at a time with plain
// (non-recursive) mkdir calls. Node's recursive mkdir can spin forever on some
// virtual filesystems (for example under /proc) instead of failing, so this
// program never asks it to: each level either exists already or throws at once.
function ensureDirSync(dir: string): void {
  const absolute = dir.startsWith('/');
  const parts = dir.split('/').filter((part) => part.length > 0);
  let current = absolute ? '/' : '';
  for (const part of parts) {
    current = current === '/' ? '/' + part : current === '' ? part : current + '/' + part;
    try {
      mkdirSync(current);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
  }
}

function outputCandidates(): string[] {
  const candidates: string[] = [];
  const envDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (envDir && envDir.length > 0) candidates.push(envDir);
  candidates.push('/output');
  candidates.push(join(tmpdir(), 'kestrel-deep-output'));
  return candidates;
}

// One attempt at handing the entry in to `out`: make the directory, copy the
// game and the screenshots, write the dossier and read it back to prove it
// landed. Throws on any failure so the caller can try the next directory.
function handInOnce(out: string): string {
  ensureDirSync(out);
  ensureDirSync(join(out, 'game'));
  cpSync(join(repoRoot, 'game'), join(out, 'game'), { recursive: true });
  ensureDirSync(join(out, 'screenshots'));
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  const dossierPath = join(out, 'dossier.json');
  writeFileSync(dossierPath, buildDossier(out, caps));
  // Verify the dossier really landed and parses before reporting success.
  const written = readFileSync(dossierPath, 'utf-8');
  JSON.parse(written);
  return dossierPath;
}

let dossierPath: string | null = null;
let lastError: unknown = null;
for (const candidate of outputCandidates()) {
  try {
    dossierPath = handInOnce(candidate);
    console.log('dossier written to ' + dossierPath);
    break;
  } catch (err) {
    lastError = err;
    if (err instanceof DossierError) {
      // A dossier refusal is about the entry, not the directory: report every
      // refusal and stop, since another directory would refuse the same way.
      console.error(refusalReport(candidate, 'game', caps, err));
      process.exitCode = 1;
      dossierPath = null;
      break;
    }
    // Any other failure (a directory that cannot be made or written) falls
    // through to the next candidate.
  }
}
if (dossierPath === null && process.exitCode !== 1) {
  console.error('main.ts: no output directory could be written: ' + String(lastError));
  process.exitCode = 1;
}

// ---- dossier refusals: the same report the starter's main.ts prints ----
//
// When buildDossier refuses, it stops at the first problem. These helpers
// walk the output again and list every refusal it would make, one line each,
// so the maker can fix them all in one pass instead of one at a time.

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDirShown(path: string, shown: string, found: string[]): { name: string; isFile: boolean; isDirectory: boolean }[] {
  try {
    return readdirSync(path, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      isFile: entry.isFile(),
      isDirectory: entry.isDirectory(),
    }));
  } catch {
    found.push('dossier: ' + shown + ' cannot be read');
    return [];
  }
}

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each:
 * a cap (`dossier cap:`) naming the path over it and what was measured, or
 * another rule a file breaks (`dossier:`). `root` is the directory handed in.
 * It reads only directory listings and each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const treeCap = (kind: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[root + '_' + kind];

  const treeDir = join(dir, root);
  const maxEntries = treeCap('max_files') ?? Infinity;
  const maxTreeBytes = treeCap('max_bytes') ?? Infinity;
  const maxPathBytes = treeCap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!isDir(treeDir)) {
    found.push('dossier: ' + root + '/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    const perTop = new Map<string, number>();
    let entries = 0;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop() as string;
      const shown = rel === '' ? root + '/' : root + '/' + rel + '/';
      const entriesHere = readDirShown(rel === '' ? treeDir : join(treeDir, rel), shown, found);
      for (const entry of entriesHere) {
        const path = rel === '' ? entry.name : rel + '/' + entry.name;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          longPaths.push('dossier cap: ' + root + '/' + path + ' is a path of ' + formatCount(pathBytes) + ' bytes (max ' + formatCount(maxPathBytes) + ')');
        }
        entries++;
        const top = path.split('/')[0] as string;
        const stat = lstatSync(join(treeDir, path));
        if (stat.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (stat.isFile()) {
          files.push({ path: path, bytes: stat.size });
        } else {
          found.push('dossier: ' + root + '/' + path + ' is a symbolic link or special file (' + root + '/ holds plain files and directories only)');
        }
        if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) {
      found.push('dossier cap: ... and ' + formatCount(longPaths.length - 5) + ' more paths under ' + root + '/ over ' + formatCount(maxPathBytes) + ' bytes');
    }
    if (entries > maxEntries) {
      const most = [...perTop].sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([top, count]) => root + '/' + top + '/ (' + formatCount(count) + ')');
      found.push('dossier cap: ' + root + '/ has ' + formatCount(entries) + ' files and directories (max ' + formatCount(maxEntries) + ')' + (most.length > 0 ? '; the most in ' + most.join(', ') : ''));
    }
    const total = files.reduce((sum, file) => sum + file.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
        .map((file) => root + '/' + file.path + ' (' + formatCount(file.bytes) + ' bytes)');
      found.push('dossier cap: ' + root + '/\'s files come to ' + formatCount(total) + ' bytes (max ' + formatCount(maxTreeBytes) + '); the largest: ' + largest.join(', '));
    }
    const index = files.find((file) => file.path === 'index.html');
    if (directories.includes('index.html')) {
      found.push('dossier: ' + root + '/index.html is a directory, not the page');
    } else if (index === undefined) {
      found.push('dossier: ' + root + '/index.html is missing (the page a browser opens, at ' + root + '/\'s root)');
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push('dossier cap: ' + root + '/index.html is ' + formatCount(index.bytes) + ' bytes (max ' + formatCount(INDEX_HTML_MAX_BYTES) + ')');
    }
  }

  // screenshots/: its plain files whose names do not start with '.', in name order.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readDirShown(shotsDir, 'screenshots/', found)
      .filter((entry) => entry.isFile && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    if (shots.length === 0) {
      found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    }
    if (shots.length > maxShots) {
      found.push('dossier cap: screenshots/ has ' + formatCount(shots.length) + ' files (max ' + formatCount(maxShots) + '): ' + shots.join(', '));
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push('dossier: screenshots/' + name + ': a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -');
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push('dossier cap: screenshots/' + name + ' is ' + formatCount(bytes) + ' bytes (max ' + formatCount(maxShotBytes) + ')');
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push('dossier: screenshots/' + name + ' is neither a PNG nor a JPEG (screenshots/ holds only the images)');
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name it.
  }
  if (found.length === 0) return 'main.ts: no dossier.json written: ' + err.message;
  return [
    'main.ts: no dossier.json written: buildDossier refuses this entry (' + (found.length === 1 ? '1 reason' : found.length + ' reasons') + '):',
    ...found.map((line) => '  ' + line),
    '(buildDossier stopped at the first it met: ' + err.message + ')',
  ].join('\n');
}
