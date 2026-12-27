// Crawlable landing pages for www.surveyorscout.com, served by Vercel Routing Middleware (../middleware.js).
// Plain HTML with every tag in the response, so search engines and AI crawlers that don't run JavaScript can read it.
//   /survey                   hub: every state (and nationwide pages) with published pages
//   /survey/<st>              state hub: that state's survey facts and its pages
//   /survey/<st>/<slug>       a published landing page (old slugs and wrong states 301 to the right address)
//   /sitemap.xml /robots.txt /llms.txt
// Data comes from the Surveyor Scout API (published pages only). Uses the same block, stats and JSON-LD code as the app.
import { view, purposeOf, statsFor, headFor, pageUrl, stateDir, SITE, AUDIENCES, money, surveySystem } from '../src/services/lpBlocks.ts';
import { US_STATES } from '../src/utils/usStates.ts';

const STATE = Object.fromEntries(US_STATES.map(s => [s.abbr, s.name]));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const attr = esc;
const day = iso => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const CACHE = 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400';
const app = path => `/#${path}`;

const LOOK = {
  'field-report': '--bg:#0b1220;--fg:#e5ebf5;--h:#f4efe3;--mut:#9aa8bf;--acc:#f8c35a;--card:#141e31;--line:#26344d;--btn:#f59e0b;--btnfg:#0b1220;--hf:Georgia,"Times New Roman",serif',
  'map-first': '--bg:#030712;--fg:#f3f4f6;--h:#fff;--mut:#9ca3af;--acc:#f59e0b;--card:#111827;--line:#1f2937;--btn:#f59e0b;--btnfg:#000;--hf:inherit',
  neighborly: '--bg:#fbf8f3;--fg:#44403c;--h:#1c1917;--mut:#78716c;--acc:#047857;--card:#fff;--line:#e7e5e4;--btn:#047857;--btnfg:#fff;--hf:inherit',
};
const CSS = `*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.6 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:var(--acc)}.w{max-width:72rem;margin:0 auto;padding:0 1.25rem}header.top{border-bottom:1px solid var(--line)}header.top .w{display:flex;justify-content:space-between;align-items:center;height:3.5rem}
header.top a{color:var(--h);text-decoration:none;font-weight:800}nav.bc{font-size:.85rem;color:var(--mut);padding-top:.75rem;padding-bottom:.75rem}nav.bc a{color:var(--mut)}
h1,h2,h3{color:var(--h);font-family:var(--hf);line-height:1.15}h1{font-size:clamp(2rem,5vw,3.6rem);margin:.4rem 0 1rem}h2{font-size:clamp(1.5rem,3vw,2rem);margin:0 0 1rem}
section{padding:3.2rem 0;border-top:1px solid var(--line)}section.hero{border:0;padding:2.5rem 0 3.5rem}.eye{font-size:.8rem;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--acc)}
.sub{font-size:1.2rem;max-width:44rem}.mut{color:var(--mut);font-size:.85rem}.btn{display:inline-block;background:var(--btn);color:var(--btnfg);font-weight:700;padding:.8rem 1.4rem;border-radius:.7rem;text-decoration:none;border:0;font-size:1rem;cursor:pointer}
.ghost{background:transparent;color:var(--h);border:1px solid var(--line)}.row{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}
.grid{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));padding:0;list-style:none}.card{background:var(--card);border:1px solid var(--line);border-radius:1rem;padding:1.25rem}
.card h3{margin:.2rem 0 .4rem;font-size:1.1rem}.stat b{display:block;font-size:2.4rem;color:var(--acc);line-height:1.1}.stats{display:flex;flex-wrap:wrap;gap:2.5rem}
.answer{border-left:4px solid var(--acc)}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.75rem;border-top:1px solid var(--line);vertical-align:top}
input,select,textarea{width:100%;padding:.65rem .8rem;border-radius:.6rem;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit}label{display:block;font-size:.85rem;color:var(--mut);margin:.6rem 0 .25rem}
form.addr{display:flex;gap:.5rem;flex-wrap:wrap;max-width:40rem}form.addr input{flex:1;min-width:14rem}.two{display:grid;gap:2rem;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))}
footer{border-top:1px solid var(--line);padding:2rem 0;color:var(--mut);font-size:.9rem}ul.links{columns:2;padding-left:1.1rem}@media(max-width:40rem){ul.links{columns:1}}`;

function shell({ title, description, canonical, ld, metaTags = {}, look = 'neighborly', body, noindex, ogType = 'website' }) {
  const meta = Object.entries(metaTags).map(([k, v]) => `<meta name="${attr(k)}" content="${attr(v)}">`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${attr(description)}"><link rel="canonical" href="${attr(canonical)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}<meta property="og:type" content="${ogType}"><meta property="og:site_name" content="Surveyor Scout"><meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}"><meta property="og:url" content="${attr(canonical)}"><meta property="og:image" content="${SITE}/icons/og-image.png"><meta name="twitter:card" content="summary_large_image">
${meta}<link rel="icon" href="/favicon.ico"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap"><style>:root{${LOOK[look] || LOOK.neighborly}}${CSS}</style>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script></head>
<body><header class="top"><div class="w"><a href="/">Surveyor Scout</a><a class="mut" href="/survey">Surveys by state</a></div></header>${body}
<footer><div class="w"><p><a href="/survey">All states</a> · <a href="/">Open Surveyor Scout</a> · <a href="/llms.txt">About this site for AI assistants</a></p><p>Surveyor Scout connects property owners with licensed land surveyors, and surveyors with work.</p></div></footer></body></html>`;
}
const crumbs = list => `<nav class="bc w" aria-label="Breadcrumb">${list.map((c, i) => (c.href && i < list.length - 1 ? `<a href="${attr(c.href)}">${esc(c.name)}</a>` : `<span>${esc(c.name)}</span>`)).join(' › ')}</nav>`;

/* ---- one landing page ---- */
function renderBlocks(item, v, live) {
  const P = purposeOf(item.purpose), A = AUDIENCES[P.audience], f = v.page.facts || {};
  const dest = { path: P.path || A.path || '/', label: P.button || A.button || 'Get started' };
  const q = f.zip || (f.city ? `${f.city}, ${f.state}` : f.county ? `${f.county} County, ${f.state}` : f.state || '');
  const out = [];
  for (const b of v.page.blocks.filter(x => !x.hidden)) {
    const d = b.d || {};
    const h2 = (k = 'title') => (d[k] ? `<h2>${esc(d[k])}</h2>` : '');
    switch (b.type) {
      case 'hero': {
        const cta = P.audience === 'owner'
          ? (v.layout === 'quote-funnel'
            ? `<form class="addr" action="/" onsubmit="event.preventDefault();location.href='/#/directory?q='+encodeURIComponent(this.q.value||${attr(JSON.stringify(q))})"><label class="sr" for="q" style="position:absolute;left:-9999px">Property address or ZIP</label><input id="q" name="q" placeholder="Property address or ZIP${f.city ? ` in ${attr(f.city)}` : ''}"><button class="btn">${esc(d.cta || 'Find surveyors')}</button></form><p><a href="#lead">Or send your project to local firms</a></p>`
            : `<a class="btn" href="#lead">${esc(d.cta || 'Request a survey')}</a>`)
          : `<div class="row"><a class="btn" href="${app(dest.path)}">${esc(d.cta || dest.label)}</a>${A.second ? `<a class="btn ghost" href="${app(A.second.path)}">${esc(A.second.label)}</a>` : ''}</div>`;
        out.push(`<section class="hero"><div class="w">${d.eyebrow ? `<p class="eye">${esc(d.eyebrow)}</p>` : ''}<h1>${esc(d.headline)}</h1>${d.subhead ? `<p class="sub">${esc(d.subhead)}</p>` : ''}${cta}</div></section>`);
        break;
      }
      case 'answer': if (d.q && d.a) out.push(`<section><div class="w"><div class="card answer"><h2>${esc(d.q)}</h2><p class="sub">${esc(d.a)}</p></div></div></section>`); break;
      case 'law': {
        if (!d.body || !(f.fenceLawCitation || f.adversePossessionYears)) break;
        const lawText = f.fenceLawSummary || (f.adversePossessionYears ? `${f.stateName}: adverse possession generally takes ${f.adversePossessionYears} years. ${f.adversePossessionNote || ''}` : '');
        out.push(`<section><div class="w"><p class="eye">${esc(f.stateName)} law</p>${h2()}<p>${esc(d.body)}</p>${lawText ? `<p class="mut">${f.fenceLawCitation ? `${esc(f.fenceLawCitation)}. ` : ''}${esc(lawText)} ${f.fenceLawSource ? `<a href="${attr(f.fenceLawSource)}" rel="noopener">Read the statute</a>` : ''}</p>` : ''}${f.surveySystem ? `<p class="mut">Land in ${esc(f.stateName)} is described by ${esc(f.surveySystem)}.</p>` : ''}<p class="mut">General information, not legal advice. Statutes change; a licensed surveyor or attorney should confirm.</p></div></section>`);
        break;
      }
      case 'steps': case 'perks':
        if (d.items?.length) out.push(`<section><div class="w">${h2()}<${b.type === 'steps' ? 'ol' : 'ul'} class="grid">${d.items.map(i => `<li class="card"><h3>${esc(i.title)}</h3><p>${esc(i.body)}</p></li>`).join('')}</${b.type === 'steps' ? 'ol' : 'ul'}></div></section>`);
        break;
      case 'comparison':
        if (d.rows?.length) out.push(`<section><div class="w">${h2()}<div class="card" style="overflow-x:auto"><table><thead><tr><th>Type</th><th>What it is</th><th>When you need it</th></tr></thead><tbody>${d.rows.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${esc(r.what)}</td><td>${esc(r.when)}</td></tr>`).join('')}</tbody></table></div></div></section>`);
        break;
      case 'faq':
        if (d.items?.length) out.push(`<section><div class="w">${h2()}${d.items.map(i => `<div class="card" style="margin:.75rem 0;max-width:48rem"><h3>${esc(i.q)}</h3><p>${esc(i.a)}</p></div>`).join('')}</div></section>`);
        break;
      case 'stats': {
        const st = statsFor(item.purpose, f);
        if (st.length) out.push(`<section><div class="w">${d.title ? `<p class="mut"><b>${esc(d.title)}</b></p>` : ''}<div class="stats">${st.map(x => `<p class="stat"><b>${x.n.toLocaleString('en-US')}</b><span class="mut">${esc(x.label)}</span></p>`).join('')}</div>${f.demand || f.jobs ? `<p class="mut">Surveyor Scout data as of ${day(f.demand?.asOf || f.jobs?.asOf)}.</p>` : ''}</div></section>`);
        break;
      }
      case 'priceRange': {
        const p = live.price;
        if (p?.n >= 5) out.push(`<section><div class="w">${h2() || `<h2>What ${esc(P.label.toLowerCase())} quotes look like in ${esc(f.stateName)}</h2>`}<div class="stats"><p class="stat"><b>${money(p.low)}–${money(p.high)}</b><span class="mut">middle half of recent quotes</span></p><p class="stat"><b>${money(p.mid)}</b><span class="mut">median quote</span></p></div><p class="mut">From ${p.n} quotes firms sent through Surveyor Scout in ${esc(f.stateName)} in the last 12 months, with no firm named. Your price depends on the lot, records and terrain.</p></div></section>`);
        break;
      }
      case 'localFirms':
        if (live.firms?.length) out.push(`<section><div class="w">${h2()}<ul class="grid">${live.firms.map(x => `<li class="card"><h3><a href="${app(`/surveyor/${encodeURIComponent(x.slug)}`)}">${esc(x.name)}</a></h3><p class="mut">${esc(x.coverage?.label || '')}</p>${x.credentialEvidence === 'current' ? '<p class="mut">License checked</p>' : ''}</li>`).join('')}</ul><p><a class="btn ghost" href="${app(`/directory?q=${encodeURIComponent(q)}`)}">See every firm near ${esc(q)}</a></p></div></section>`);
        break;
      case 'jobsList':
        out.push(`<section><div class="w">${h2()}${live.jobs?.length ? `<ul class="grid">${live.jobs.map(j => `<li class="card"><h3><a href="${app(`/job/${encodeURIComponent(j.slug || j.id)}`)}">${esc(j.title)}</a></h3><p class="mut">${esc([j.companyName, j.location].filter(Boolean).join(' · '))}</p></li>`).join('')}</ul>` : '<p>No matching jobs are open right now. Set up an alert and you will hear when one is posted.</p>'}<p><a class="btn ghost" href="${app('/jobs')}">See all jobs</a></p></div></section>`);
        break;
      case 'tool':
        if (item.toolSlug) out.push(`<section><div class="w"><h2>Try the free tool</h2><p><a class="btn" href="/?tool=${encodeURIComponent(item.toolSlug)}">Open it</a></p></div></section>`);
        break;
      case 'lead':
        out.push(`<section id="lead"><div class="w two"><div>${h2()}<p>${esc(d.subhead)}</p></div><div class="card">${leadForm(item.slug, P.projectType, f, d.button)}</div></div></section>`);
        break;
      case 'onboard':
        out.push(`<section><div class="w" style="text-align:center;max-width:48rem">${h2()}<p>${esc(d.subhead)}</p><div class="row" style="justify-content:center"><a class="btn" href="${app(dest.path)}">${esc(d.button || dest.label)}</a>${A.second ? `<a class="btn ghost" href="${app(A.second.path)}">${esc(A.second.label)}</a>` : ''}</div></div></section>`);
        break;
      case 'resources': {
        const items = (d.items || []).filter(i => /^https:\/\//.test(i.url || ''));
        if (items.length) out.push(`<section><div class="w">${h2() || '<h2>Local resources</h2>'}<ul>${items.map(i => `<li><a href="${attr(i.url)}" rel="noopener">${esc(i.label || i.url)}</a></li>`).join('')}</ul></div></section>`);
        break;
      }
      case 'trust':
        out.push(`<section><div class="w mut">${d.title ? `<p><b>${esc(d.title)}</b></p>` : ''}<p>${v.reviewer ? `Reviewed by ${esc(v.reviewer)}` : ''}${item.at ? `${v.reviewer ? ' · ' : ''}Updated ${day(item.at)}` : ''}.</p><ul>${[
          f.firmsInState ? '<li>Firm counts come from the Surveyor Scout directory.</li>' : '',
          f.demand ? '<li>Search counts are Surveyor Scout directory searches over the last 90 days.</li>' : '',
          f.jobs ? '<li>Job counts come from current Surveyor Scout listings.</li>' : '',
          f.fenceLawCitation ? `<li>State law: ${f.fenceLawSource ? `<a href="${attr(f.fenceLawSource)}" rel="noopener">${esc(f.fenceLawCitation)}</a>` : esc(f.fenceLawCitation)}.</li>` : '',
        ].join('')}</ul></div></section>`);
        break;
      case 'cta':
        if (d.headline) out.push(`<section><div class="w" style="text-align:center"><h2>${esc(d.headline)}</h2><p>${esc(d.body)}</p><a class="btn" href="${P.audience === 'owner' ? app(`/directory?q=${encodeURIComponent(q)}`) : app(dest.path)}">${esc(d.button || (P.audience === 'owner' ? 'Find a surveyor' : dest.label))}</a></div></section>`);
        break;
    }
  }
  return out.join('');
}

const TIMINGS = [['asap', 'As soon as possible'], ['two_weeks', 'In the next 2 weeks'], ['one_month', 'Within a month'], ['three_months', 'In 1–3 months'], ['flexible', 'Just researching']];
function leadForm(slug, projectType, f, button) {
  const states = US_STATES.map(s => `<option value="${s.abbr}"${s.abbr === f.state ? ' selected' : ''}>${esc(s.name)}</option>`).join('');
  return `<form id="lf" novalidate><label for="lf-name">Your name</label><input id="lf-name" name="name" required autocomplete="name">
<div class="two" style="gap:.75rem"><div><label for="lf-email">Email</label><input id="lf-email" name="email" type="email" autocomplete="email"></div><div><label for="lf-phone">Phone</label><input id="lf-phone" name="phone" type="tel" autocomplete="tel"></div></div>
<div class="two" style="gap:.75rem"><div><label for="lf-place">City or ZIP</label><input id="lf-place" name="place" value="${attr(f.zip || f.city || '')}"></div><div><label for="lf-state">State</label><select id="lf-state" name="state"><option value="">State…</option>${states}</select></div></div>
<label for="lf-timing">When do you need it?</label><select id="lf-timing" name="timing">${TIMINGS.map(([k, l]) => `<option value="${k}"${k === 'two_weeks' ? ' selected' : ''}>${l}</option>`).join('')}</select>
<label for="lf-msg">Anything we should know? (optional)</label><textarea id="lf-msg" name="message" rows="3"></textarea>
<label style="display:flex;gap:.5rem;align-items:flex-start"><input type="checkbox" name="consent" style="width:auto;margin-top:.3rem">Licensed surveyors may contact me about this request.</label>
<p><button class="btn" type="submit">${esc(button || 'Send request')}</button></p><p id="lf-out" role="status" class="mut"></p></form>
<noscript><p><a href="${app(`/lp/${encodeURIComponent(slug)}`)}">Open the request form</a></p></noscript>
<script>document.getElementById('lf').addEventListener('submit',async e=>{e.preventDefault();const F=e.target,o=document.getElementById('lf-out'),v=n=>F[n].value.trim(),p=v('place'),zip=/^\\d{5}$/.test(p)?p:'';
if(!v('name')||!(v('email')||v('phone'))||!p||!v('state')||!F.consent.checked){o.textContent='Add your name, an email or phone, city or ZIP, state, and tick the box.';return;}
o.textContent='Sending…';const u=new URLSearchParams(location.search),utm={};for(const k of['source','medium','campaign','term','content'])if(u.get('utm_'+k))utm[k]=u.get('utm_'+k).slice(0,80);
try{const r=await fetch('/api/lnd/lead',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'lp',slug:${JSON.stringify(slug)},projectType:${JSON.stringify(projectType || 'not_sure')},timing:v('timing'),message:v('message'),consent:true,utm,site:{city:zip?'':p,zip,state:v('state')},contact:{name:v('name'),email:v('email'),phone:v('phone')}})});
const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send. Try again.');F.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);o.textContent='Thanks! We saved your request and a local surveyor will be in touch.';}catch(err){o.textContent=err.message;}});</script>`;
}

/* ---- data ---- */
function client(api, fetchImpl) {
  return async (path, ms = 3000, init) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetchImpl(api + path, { ...init, signal: c.signal, headers: { accept: 'application/json', ...(init?.headers || {}) } });
      const body = await r.json().catch(() => null);
      return r.ok ? body : { __status: r.status, ...(body || {}) };
    } catch { return null; } finally { clearTimeout(t); }
  };
}
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': status === 200 ? CACHE : 'public, max-age=60', ...extra } });
const text = (body, type, extra = {}) => new Response(body, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': CACHE, ...extra } });
const moved = to => new Response(null, { status: 301, headers: { location: to, 'cache-control': CACHE } });
const notFound = (noindex) => html(shell({ title: 'Page not found · Surveyor Scout', description: 'This page is not available.', canonical: `${SITE}/survey`, ld: { '@context': 'https://schema.org', '@type': 'WebPage' }, noindex: true, body: `<main class="w"><h1>Page not found</h1><p><a href="/survey">See surveys by state</a></p></main>` }), 404, noindex);
const stateName = st => (st === 'us' ? 'United States' : STATE[st.toUpperCase()] || '');
const placeOf = it => it.place || (it.geo?.city ? `${it.geo.city}, ${it.geo.state}` : it.geo?.county ? `${it.geo.county} County, ${it.geo.state}` : stateName(stateDir(it.geo?.state)));

/** Handles one request. `api` is the Surveyor Scout backend origin. */
export async function handle(request, { api, fetchImpl = fetch }) {
  const url = new URL(request.url);
  const get = client(api, fetchImpl);
  const prod = url.hostname === new URL(SITE).hostname;
  const hdr = prod ? {} : { 'x-robots-tag': 'noindex' };
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/robots.txt') {
    if (!prod) return text('User-agent: *\nDisallow: /\n', 'text/plain', hdr);
    const ai = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'Googlebot'];
    return text(`${ai.map(a => `User-agent: ${a}\nAllow: /\nDisallow: /api/\n`).join('\n')}\nUser-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`, 'text/plain');
  }

  const pub = await get('/api/lnd/pub');
  const items = Array.isArray(pub?.items) ? pub.items : [];
  const byState = {};
  for (const it of items) (byState[stateDir(it.geo?.state)] ||= []).push(it);

  if (path === '/sitemap.xml') {
    const urls = [
      { loc: `${SITE}/`, pri: '1.0' }, { loc: `${SITE}/survey`, pri: '0.8', at: items[0]?.at },
      ...Object.entries(byState).map(([st, list]) => ({ loc: `${SITE}/survey/${st}`, pri: '0.7', at: list[0]?.at })),
      ...items.map(it => ({ loc: pageUrl(it.slug, it.geo), pri: '0.6', at: it.at })),
    ];
    return text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(u.loc)}</loc>${u.at ? `<lastmod>${u.at.slice(0, 10)}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>\n`, 'application/xml', hdr);
  }

  if (path === '/llms.txt') {
    const lines = [`# Surveyor Scout`, '', '> Surveyor Scout is a directory and jobs site for land surveying in the United States. It connects property owners with licensed land surveyors (boundary, fence, ALTA, topographic, elevation certificate, construction staking and more) and connects surveyors with jobs.', '',
      'Facts on these pages come from Surveyor Scout data (directory firm counts, 90-day search counts, current job listings, anonymized quotes when at least 5 exist from 3 firms) and from state statutes, each cited on the page. Pages name the licensed surveyor who reviewed them.', '',
      '## Hubs', `- [Land surveying by state](${SITE}/survey)`, ...Object.keys(byState).sort().map(st => `- [${stateName(st)}](${SITE}/survey/${st})`), '', '## Pages',
      ...items.map(it => `- [${it.meta?.title || it.title}](${pageUrl(it.slug, it.geo)}): ${it.meta?.description || ''}`), '', '## App', `- [Find a surveyor](${SITE}/#/directory)`, `- [Surveying jobs](${SITE}/#/jobs)`];
    return text(lines.join('\n') + '\n', 'text/plain', hdr);
  }

  const m = path.match(/^\/survey(?:\/([a-z]{2}))?(?:\/([a-z0-9-]{2,60}))?$/i);
  if (!m) return notFound(hdr);
  const st = m[1]?.toLowerCase(), slug = m[2]?.toLowerCase();
  if (m[1] && m[1] !== st || m[2] && m[2] !== slug) return moved(`/survey${st ? `/${st}` : ''}${slug ? `/${slug}` : ''}`);
  const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Surveyor Scout', url: `${SITE}/` };

  if (!st) {
    const states = Object.keys(byState).sort((a, b) => stateName(a).localeCompare(stateName(b)));
    const title = 'Land surveying by state · Surveyor Scout';
    const description = 'Guides to boundary, fence, ALTA and other land surveys by state, with state law, local surveyor counts and a way to reach licensed firms.';
    const ld = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'CollectionPage', name: title, url: `${SITE}/survey`, description },
      { '@type': 'ItemList', itemListElement: states.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: stateName(s), url: `${SITE}/survey/${s}` })) }] };
    const body = `${crumbs([{ name: 'Surveyor Scout', href: '/' }, { name: 'Surveys by state' }])}<main><section class="hero"><div class="w"><h1>Land surveying by state</h1><p class="sub">State law, local surveyor counts and answers for property owners and surveying professionals.</p>
${states.length ? `<ul class="links">${states.map(s => `<li><a href="/survey/${s}">${esc(stateName(s))}</a> <span class="mut">(${byState[s].length} page${byState[s].length === 1 ? '' : 's'})</span></li>`).join('')}</ul>` : '<p>Pages are on their way.</p>'}</div></section></main>`;
    return html(shell({ title, description, canonical: `${SITE}/survey`, ld, body }), 200, hdr);
  }

  if (!slug) {
    const list = byState[st] || [];
    const name = stateName(st);
    if (!name || !list.length) return notFound(hdr);
    const law = st === 'us' ? null : await fetchImpl(`${url.origin}/data/state-law.json`).then(r => r.json()).then(d => d.states?.[st.toUpperCase()]).catch(() => null);
    const groups = {};
    for (const it of list) (groups[AUDIENCES[purposeOf(it.purpose).audience].label] ||= []).push(it);
    const title = st === 'us' ? 'Nationwide surveying pages · Surveyor Scout' : `Land surveying in ${name} · Surveyor Scout`;
    const description = st === 'us' ? 'Pages for surveying vendors, recruiters and professionals across the United States.' : `${name} land survey guides: boundary, fence, property purchase and more, with ${name} law and licensed surveyors near you.`;
    const facts = st === 'us' ? '' : `<ul>${[surveySystem(st.toUpperCase()) ? `<li>Land in ${esc(name)} is described by ${esc(surveySystem(st.toUpperCase()))}.</li>` : '',
      law?.ap ? `<li>Adverse possession generally takes ${law.ap} years in ${esc(name)}. ${esc(law.an || '')}</li>` : '',
      law?.fc ? `<li>Fence law: ${law.fu ? `<a href="${attr(law.fu)}" rel="noopener">${esc(law.fc)}</a>` : esc(law.fc)}. ${esc(law.fs || '')}</li>` : ''].join('')}</ul><p class="mut">General information, not legal advice.</p>`;
    const ld = { '@context': 'https://schema.org', '@graph': [org,
      { '@type': 'CollectionPage', name: title, url: `${SITE}/survey/${st}`, description, ...(st !== 'us' ? { spatialCoverage: { '@type': 'State', name, address: { '@type': 'PostalAddress', addressRegion: st.toUpperCase(), addressCountry: 'US' } } } : {}) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Surveyor Scout', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Surveys by state', item: `${SITE}/survey` }, { '@type': 'ListItem', position: 3, name }] },
      { '@type': 'ItemList', itemListElement: list.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.meta?.title || it.title, url: pageUrl(it.slug, it.geo) })) }] };
    const body = `${crumbs([{ name: 'Surveyor Scout', href: '/' }, { name: 'Surveys by state', href: '/survey' }, { name }])}<main><section class="hero"><div class="w"><h1>${st === 'us' ? 'Nationwide' : `Land surveying in ${esc(name)}`}</h1>${facts}</div></section>
${Object.entries(groups).map(([g, its]) => `<section><div class="w"><h2>${esc(g)}</h2><ul class="grid">${its.map(it => `<li class="card"><h3><a href="${pageUrl(it.slug, it.geo).replace(SITE, '')}">${esc(it.meta?.title || it.title)}</a></h3><p class="mut">${esc(placeOf(it))}</p><p>${esc(it.meta?.description || '')}</p></li>`).join('')}</ul></div></section>`).join('')}</main>`;
    return html(shell({ title, description, canonical: `${SITE}/survey/${st}`, ld, metaTags: st === 'us' ? {} : { 'geo.region': `US-${st.toUpperCase()}`, 'geo.placename': name }, body }), 200, hdr);
  }

  const r = await get(`/api/lnd/lp/${encodeURIComponent(slug)}`);
  if (r?.redirect) { const to = items.find(x => x.slug === r.redirect); return moved(pageUrl(r.redirect, to?.geo || { state: st === 'us' ? '' : st }).replace(SITE, '')); }
  if (!r?.item?.data) return notFound(hdr);
  const item = { ...r.item.data, slug: r.item.slug, at: r.item.at };
  if (stateDir(item.geo?.state) !== st) return moved(pageUrl(item.slug, item.geo).replace(SITE, ''));
  const v = view(item);
  const P = purposeOf(item.purpose), f = v.page.facts || {};
  const types = new Set(v.page.blocks.filter(b => !b.hidden).map(b => b.type));
  const where = f.zip || (f.city ? `${f.city}, ${f.state}` : f.county ? `${f.county} County, ${f.state}` : '');
  const [firms, jobs, price] = await Promise.all([
    types.has('localFirms') && where ? get(`/api/directory/search?where=${encodeURIComponent(where)}&project=${encodeURIComponent(P.projectType || 'not_sure')}`) : null,
    types.has('jobsList') ? get('/api/jobs?limit=200') : null,
    types.has('priceRange') && f.state && P.projectType ? get(`/api/lnd/quotes?state=${f.state}&project=${encodeURIComponent(P.projectType)}`) : null,
  ]);
  const re = P.roles ? new RegExp(`\\b(${P.roles})\\b`, 'i') : null;
  const live = {
    firms: (firms?.results || []).filter(x => x.coverage?.group !== 'outside').slice(0, 6),
    jobs: (jobs?.jobs || []).filter(j => (!f.state || (j.reportingOffice?.state || String(j.location || '').match(/,\s*([A-Z]{2})\b/)?.[1]) === f.state) && (!re || re.test(j.title || ''))).slice(0, 8),
    price,
  };
  const canonical = pageUrl(item.slug, item.geo);
  const { ld, metaTags } = headFor({ url: canonical, purpose: item.purpose, page: v.page, geoOpts: v.geoOpts, reviewer: v.reviewer, updatedAt: item.at });
  const related = [...(byState[st] || []).filter(x => x.slug !== item.slug), ...items.filter(x => x.purpose === item.purpose && stateDir(x.geo?.state) !== st)].slice(0, 8);
  const name = stateName(st);
  const body = `${crumbs([{ name: 'Surveyor Scout', href: '/' }, { name, href: `/survey/${st}` }, { name: v.page.meta?.title || item.title }])}<main>${renderBlocks(item, v, live)}
${related.length ? `<section><div class="w"><h2>Related pages</h2><ul class="links">${related.map(x => `<li><a href="${pageUrl(x.slug, x.geo).replace(SITE, '')}">${esc(x.meta?.title || x.title)}</a></li>`).join('')}</ul></div></section>` : ''}</main>
<script>fetch('/api/lnd/view',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug:${JSON.stringify(item.slug)}})}).catch(()=>{})</script>`;
  return html(shell({ title: v.page.meta?.title || item.title, description: v.page.meta?.description || '', canonical, ld, metaTags, look: v.template, body, ogType: 'article' }), 200, hdr);
}

