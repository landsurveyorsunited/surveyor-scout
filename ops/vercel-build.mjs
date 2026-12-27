// Vercel build: turns this no-build websim project into plain static files.
// Websim transpiles .ts/.tsx at serve time; Vercel does not, so this bundles
// src/index.tsx with esbuild (bare imports stay external and resolve through
// the import map in index.html) and copies every static asset to OUT_DIR.
// Run by vercel.json. Locally: OUT_DIR=/tmp/site node ops/vercel-build.mjs
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const OUT = resolve(ROOT, process.env.OUT_DIR || 'dist');

// Never shipped: backend, tooling, tests, websim metadata, source TS.
const SKIP = new Set(['dist', 'node_modules', '.git', '.vercel', '.memory', 'ops', 'tests',
  'server.js', '.websim.json', '.websim-manifest.json', 'vercel.json', '.vercelignore', '.gitignore',
  'README.md', 'DEPLOY.md', 'middleware.js']);

function copyStatic(dir) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const rel = relative(ROOT, abs);
    if (SKIP.has(rel) || abs === OUT) continue;
    if (statSync(abs).isDirectory()) { copyStatic(abs); continue; }
    if (/\.(tsx?|jsx)$/.test(name)) continue;
    if (rel.startsWith(`src${sep}`) && /\.(m?js)$/.test(name)) continue; // bundled
    const dest = join(OUT, rel);
    mkdirSync(join(dest, '..'), { recursive: true });
    cpSync(abs, dest);
  }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
copyStatic(ROOT);

const local = join(ROOT, 'node_modules', '.bin', 'esbuild');
const bin = existsSync(local) ? local : 'esbuild';
const r = spawnSync(bin, [
  'src/index.tsx', '--bundle', '--splitting', '--format=esm', '--packages=external',
  '--jsx=automatic', '--target=es2020', '--minify', '--sourcemap', '--legal-comments=none',
  `--outdir=${join(OUT, 'src')}`, '--entry-names=[name]', '--chunk-names=[name]-[hash]',
], { cwd: ROOT, stdio: 'inherit' });
if (r.status !== 0) { console.error(r.error || 'esbuild failed'); process.exit(1); }

// GithubPanel loads its stylesheet relative to its own (now bundled) module.
const ghCss = join(ROOT, 'src/components/Admin/github/github.css');
if (existsSync(ghCss)) { mkdirSync(join(OUT, 'src/github'), { recursive: true }); cpSync(ghCss, join(OUT, 'src/github/github.css')); }

// Point index.html at the bundle; make social-card URLs absolute when the domain is known.
let html = readFileSync(join(OUT, 'index.html'), 'utf8');
if (!html.includes('./src/index.tsx')) { console.error('index.html entry script not found'); process.exit(1); }
html = html.replace('./src/index.tsx', './src/index.js');
const host = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
if (host) html = html.replaceAll('content="./icons/og-image.png"', `content="${host.replace(/\/$/, '')}/icons/og-image.png"`);
writeFileSync(join(OUT, 'index.html'), html);

console.log(`Built static site in ${relative(process.cwd(), OUT) || OUT}`);
