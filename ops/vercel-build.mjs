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
  'README.md', 'DEPLOY.md', 'middleware.js', 'docs']);

function copyStatic(dir) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const rel = relative(ROOT, abs);
    if (SKIP.has(rel) || abs === OUT) continue;
    if (statSync(abs).isDirectory()) { copyStatic(abs); continue; }
    // Import workbooks, feed fixtures and migration manifests are not web assets. Keep explicit OPML
    // and other existing public downloads intact. The matching public GitHub blobs are unaffected.
    if (rel.startsWith(`uploads${sep}`) && /\.(xlsx?|csv|tsv|jsonl|ndjson)$/i.test(name)) continue;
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
const host = 'https://www.surveyorscout.com';
const preview = process.env.VERCEL_ENV === 'preview';
if (host) html = html.replaceAll('content="./icons/og-image.png"', `content="${host.replace(/\/$/, '')}/icons/og-image.png"`);
// A rewritten deep route must use the same asset URLs as the root app. Websim's source index stays unchanged.
html = html.replace(/(src|href)="\.\//g, '$1="/');
if (preview) html = html.replace('</head>', '  <meta name="robots" content="noindex,nofollow">\n</head>');
const sections = {
  jobs: {title:'Land Surveying Jobs', description:'Find available professional land surveying and geospatial careers; browse vacancies by role and location.', links:[['Browse surveying jobs','/#/jobs'],['Surveying company directory','/directory'],['Post a surveying job','/#/post-job']]},
  directory: {title:'Land Surveyor Directory', description:'Find surveying firms and professional land surveyors by location and services.', links:[['Explore the directory','/#/directory'],['Verified profiles by state','/surveyors'],['Land surveying by state','/survey']]},
  marketplace: {title:'Surveying Equipment Marketplace', description:'Browse surveying equipment, software and tools from the Surveyor Scout marketplace.', links:[['Explore marketplace categories','/#/marketplace'],['Marketplace RSS feed','/api/feeds/marketplace.xml']]},
  item: {title:'Surveying Equipment Listing', description:'Open a specific marketplace item and verify current availability and source information.', links:[['Open marketplace','/marketplace']], noindex:true}
};
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function page(src, path, meta) {
  const canonical = meta.noindex ? null : host + path;
  const title = path === '/' ? meta.title : meta.title + ' | Surveyor Scout';
  let out = src.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(meta.description)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(meta.description)}$2`);
  const tags = canonical ? `<link data-rh="true" rel="canonical" href="${canonical}"><meta data-rh="true" property="og:url" content="${canonical}">` : '<meta name="robots" content="noindex">';
  out = out.replace('</head>', `${tags}\n</head>`);
  if (path !== '/') out = out.replace('<div id="root" class="h-full"></div>', `<div id="root" class="h-full"><main style="padding:2rem;max-width:60rem;margin:auto;color:white"><h1>${esc(meta.title)}</h1><p>${esc(meta.description)}</p><ul>${meta.links.map(([name, href]) => `<li><a href="${esc(href)}">${esc(name)}</a></li>`).join('')}</ul></main></div>`);
  return out;
}
writeFileSync(join(OUT, 'app.html'), page(html,'/app',{title:'Surveyor Scout',description:'Open the Surveyor Scout application.',links:[],noindex:true}));
for (const [name,meta] of Object.entries(sections)) writeFileSync(join(OUT,name+'.html'), page(html,'/'+name,meta));
writeFileSync(join(OUT, 'index.html'), page(html,'/',{title:'Surveyor Scout',description:'Find land surveyors, professional surveying services, careers and equipment.'}));
// Static fallback XML is truthful and never advertises unknown entities. Dynamic middleware adds eligible records.
if (preview) writeFileSync(join(OUT,'robots.txt'),'User-agent: *\nDisallow: /\n');

console.log(`Built static site in ${relative(process.cwd(), OUT) || OUT}`);
