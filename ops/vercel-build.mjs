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

// Tailwind: websim uses the in-browser CDN compiler (no build step there). Here we compile the same
// config once, so visitors get a plain stylesheet instead of a script that builds CSS on their device.
// If the compiler isn't installed, the CDN script stays and the site still works.
function compileTailwind() {
  const bin = [join(ROOT, 'node_modules', '.bin', 'tailwindcss')].find(existsSync) || 'tailwindcss';
  const typography = [join(ROOT, 'node_modules', '@tailwindcss', 'typography'), process.env.TW_TYPOGRAPHY].find(p => p && existsSync(p));
  const box = { tailwind: {} };
  new Function('tailwind', readFileSync(join(ROOT, 'tailwind-config.js'), 'utf8'))(box.tailwind);
  const cfg = join(OUT, '.tw.config.cjs'), input = join(OUT, '.tw.input.css');
  writeFileSync(cfg, `module.exports = ${JSON.stringify({ ...box.tailwind.config,
    content: [join(ROOT, 'index.html'), join(ROOT, 'src/**/*.{ts,tsx,js,jsx}')] })};\n${typography ? `module.exports.plugins = [require(${JSON.stringify(typography)})];\n` : ''}`);
  writeFileSync(input, '@tailwind base;@tailwind components;@tailwind utilities;');
  const t = spawnSync(bin, ['-c', cfg, '-i', input, '-o', join(OUT, 'tailwind.css'), '--minify'], { cwd: ROOT, stdio: 'inherit' });
  rmSync(cfg, { force: true }); rmSync(input, { force: true });
  if (t.status !== 0 || !typography) { console.warn('Tailwind not compiled (compiler or typography plugin missing); keeping the CDN script.'); return false; }
  return true;
}
const compiled = compileTailwind();

// Point index.html at the bundle; make social-card URLs absolute when the domain is known.
let html = readFileSync(join(OUT, 'index.html'), 'utf8');
if (!html.includes('./src/index.tsx')) { console.error('index.html entry script not found'); process.exit(1); }
html = html.replace('./src/index.tsx', './src/index.js');
if (compiled) {
  const cdn = '<script src="https://cdn.tailwindcss.com?plugins=typography"></script>\n  <script src="./tailwind-config.js"></script>';
  if (!html.includes(cdn)) { console.error('Tailwind script tags not found in index.html'); process.exit(1); }
  // The CDN script appends its styles at the end of <head>, after styles.css; keep that order.
  html = html.replace(cdn + '\n', '').replace('</head>', '  <link rel="stylesheet" href="./tailwind.css">\n</head>');
}
const host = process.env.SITE_URL || 'https://www.surveyorscout.com';
if (host) html = html.replaceAll('content="./icons/og-image.png"', `content="${host.replace(/\/$/, '')}/icons/og-image.png"`);
writeFileSync(join(OUT, 'index.html'), html);

console.log(`Built static site in ${relative(process.cwd(), OUT) || OUT}`);
