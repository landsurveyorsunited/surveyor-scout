// Crawlable landing pages for www.surveyorscout.com, served by Vercel Routing Middleware (../middleware.js).
// Plain HTML with every tag in the response, so search engines and AI crawlers that don't run JavaScript can read it.
//   /survey                   hub: every state (and nationwide pages) with published pages
//   /survey/<st>              state hub: that state's survey facts and its pages
//   /survey/<st>/<slug>       a published landing page (old slugs and wrong states 301 to the right address)
//   /surveyor/<slug>          a firm's public profile (indexable once it has confirmed services, office and contact)
//   /surveyors                every complete firm profile, by state
//   /jobs/<slug>              a job post with Google's JobPosting data (jobs imported from other boards are noindex)
//   /jobs.xml                 outbound job feed (Indeed-style XML) of jobs posted on Surveyor Scout, for aggregators
//   /welcome/<role>           the app itself, with that role's title, description and preview image (public, surveyor, firm, employment)
//   /sitemap.xml /robots.txt /llms.txt
// Data comes from the Surveyor Scout API (published pages only). Uses the same block, stats and JSON-LD code as the app.
import { view, purposeOf, statsFor, headFor, pageUrl, stateDir, SITE, AUDIENCES, money, surveySystem } from '../src/services/lpBlocks.ts';
import { US_STATES } from '../src/utils/usStates.ts';
import { replyLine } from '../src/utils/replyLine.ts';
import { WELCOME_ROLES, isWelcomeRole } from '../src/data/welcomeRoles.ts';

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
<input name="hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">
<p><button class="btn" type="submit">${esc(button || 'Send request')}</button></p><p id="lf-out" role="status" class="mut"></p></form>
<noscript><p><a href="${app(`/lp/${encodeURIComponent(slug)}`)}">Open the request form</a></p></noscript>
<script>document.getElementById('lf').addEventListener('submit',async e=>{e.preventDefault();const F=e.target,o=document.getElementById('lf-out'),v=n=>F[n].value.trim(),p=v('place'),zip=/^\\d{5}$/.test(p)?p:'';
if(!v('name')||!(v('email')||v('phone'))||!p||!v('state')||!F.consent.checked){o.textContent='Add your name, an email or phone, city or ZIP, state, and tick the box.';return;}
o.textContent='Sending…';const u=new URLSearchParams(location.search),utm={};for(const k of['source','medium','campaign','term','content'])if(u.get('utm_'+k))utm[k]=u.get('utm_'+k).slice(0,80);
try{const r=await fetch('/api/lnd/lead',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'lp',slug:${JSON.stringify(slug)},projectType:${JSON.stringify(projectType || 'not_sure')},timing:v('timing'),message:v('message'),consent:true,utm,hp:F.hp.value,sid:(()=>{try{return localStorage.lfs||(localStorage.lfs=Math.random().toString(36).slice(2))}catch{return''}})(),site:{city:zip?'':p,zip,state:v('state')},contact:{name:v('name'),email:v('email'),phone:v('phone')}})});
const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not send. Try again.');F.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);o.textContent=d.scout?'Request '+d.scout.reference+' went to '+d.scout.firmsAlerted+' nearby firm'+(d.scout.firmsAlerted===1?'':'s')+'. They have your contact details.':d.note?'We saved your request, but it was not sent to firms: '+d.note:'We saved your request. Our team will review it and match it with a local surveyor.';}catch(err){o.textContent=err.message;}});</script>`;
}

/* ---- firm profiles ---- */
const chip = t => `<li style="display:inline-block;margin:0 .4rem .4rem 0;padding:.2rem .7rem;border:1px solid var(--line);border-radius:999px;font-size:.85rem">${esc(t)}</li>`;
async function firmPages(get, slug, hdr) {
  const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Surveyor Scout', url: `${SITE}/` };
  if (!slug) {
    const r = await get('/api/public/surveyors');
    if (!Array.isArray(r?.firms)) return unavailable(hdr);
    const by = {};
    for (const f of r.firms) (by[f.state || '—'] ||= []).push(f);
    const states = Object.keys(by).sort((a, b) => (STATE[a] || a).localeCompare(STATE[b] || b));
    const title = 'Land surveyors by state · Surveyor Scout';
    const description = 'Licensed land surveying firms by state, with their services, office and contact details.';
    const ld = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'CollectionPage', name: title, url: `${SITE}/surveyors`, description },
      { '@type': 'ItemList', itemListElement: r.firms.map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.name, url: `${SITE}/surveyor/${encodeURIComponent(f.slug)}` })) }] };
    const body = `${crumbs([{ name: 'Surveyor Scout', href: '/' }, { name: 'Surveyors by state' }])}<main><section class="hero"><div class="w"><h1>Land surveyors by state</h1><p class="sub">Firms with confirmed services, an office and a way to reach them.</p>
${states.length ? states.map(st => `<h2 id="${attr(st.toLowerCase())}">${esc(STATE[st] || st)}</h2><ul class="links">${by[st].sort((a, b) => a.name.localeCompare(b.name)).map(f => `<li><a href="/surveyor/${attr(encodeURIComponent(f.slug))}">${esc(f.name)}</a>${f.city ? ` <span class="mut">${esc(f.city)}</span>` : ''}</li>`).join('')}</ul>`).join('') : `<p>Profiles are on their way. <a href="${app('/directory')}">Search the directory</a></p>`}</div></section></main>`;
    return html(shell({ title, description, canonical: `${SITE}/surveyors`, ld, body, noindex: !r.firms.length }), 200, hdr);
  }
  const r = await get(`/api/public/surveyor/${encodeURIComponent(slug)}`);
  if (!r || r.__status >= 500) return unavailable(hdr);
  const f = r.firm;
  if (!f) return notFound(hdr);
  if (f.slug && f.slug !== slug) return moved(`/surveyor/${encodeURIComponent(f.slug)}`);
  const a = f.address || {}, st = a.state || '', stName = STATE[st] || st, place = [a.city, st].filter(Boolean).join(', ');
  const discipline = f.services.length ? 'Land surveying' : 'Surveying';
  const url = `${SITE}/surveyor/${encodeURIComponent(f.slug)}`, inApp = app(`/surveyor/${encodeURIComponent(f.slug)}`);
  const title = `${f.name} · ${discipline}${place && !f.officeUnconfirmed ? ` in ${place}` : ''}`;
  const description = [`${f.name}${place && !f.officeUnconfirmed ? `, ${place}` : ''}.`, f.services.length ? `${f.services.slice(0, 4).join(', ')}.` : '',
    f.serviceArea.length ? `Serving ${f.serviceArea.slice(0, 3).join(', ')}.` : '', f.phone ? `Call ${f.phone}.` : ''].filter(Boolean).join(' ').slice(0, 300);
  const tel = f.phone ? `tel:${f.phone.replace(/[^\d+]/g, '')}` : '', site = /^https?:\/\//i.test(f.website) ? f.website : '';
  const cta = [tel && `<a class="btn" href="${attr(tel)}">Call ${esc(f.phone)}</a>`,
    f.quotes && `<a class="btn${tel ? ' ghost' : ''}" href="${attr(`${inApp}?quote=1`)}">Request a quote</a>`,
    site && `<a class="btn ghost" href="${attr(site)}" rel="nofollow noopener">Visit website</a>`].filter(Boolean).join('');
  const street = [a.street, place, a.zip].filter(Boolean).join(', ');
  const body = `${crumbs([{ name: 'Surveyor Scout', href: '/' }, { name: 'Surveyors', href: '/surveyors' }, ...(st ? [{ name: stName, href: `/surveyors#${st.toLowerCase()}` }] : []), { name: f.name }])}<main>
<section class="hero"><div class="w"><p class="eye">${esc(discipline)}${place ? ` · ${esc(f.officeUnconfirmed ? `hiring near ${place}` : `${a.city ? `${a.city}, ` : ''}${stName}`)}` : ''}</p><h1>${esc(f.name)}</h1>
${f.services.length ? `<ul style="padding:0;list-style:none">${f.services.map(chip).join('')}</ul>` : ''}
<p class="mut">${f.verified ? '✓ License verified by Surveyor Scout' : 'License not yet verified by Surveyor Scout'} · ${f.claimed ? 'Listing managed by the firm' : 'Unclaimed listing'}${f.reviewCount ? ` · ★ ${f.rating.toFixed(1)} from ${f.reviewCount} review${f.reviewCount === 1 ? '' : 's'}` : ''}</p>
${f.reply ? `<p class="mut">${esc(replyLine(f.reply))}</p>` : ''}
${cta ? `<div class="row">${cta}</div>` : '<p class="mut">No contact details on file yet.</p>'}</div></section>
${street || f.serviceArea.length || f.serviceRadius ? `<section><div class="w"><h2>Office and service area</h2><table>${!f.officeUnconfirmed && street ? `<tr><th>Office</th><td>${esc(street)}</td></tr>` : ''}${f.serviceArea.length ? `<tr><th>Areas served</th><td>${f.serviceArea.map(esc).join(' · ')}</td></tr>` : ''}${f.serviceRadius && a.city && !f.officeUnconfirmed ? `<tr><th>Travel</th><td>Within ${f.serviceRadius} miles of ${esc(a.city)}</td></tr>` : ''}</table></div></section>` : ''}
${f.about ? `<section><div class="w"><h2>About ${esc(f.name)}</h2><p class="sub">${esc(f.about)}</p></div></section>` : ''}
${f.portfolio.length ? `<section><div class="w"><h2>Projects</h2><ul class="grid">${f.portfolio.map(p => `<li class="card"><h3>${esc(p.title)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}</li>`).join('')}</ul></div></section>` : ''}
${r.reviews.length ? `<section><div class="w"><h2>Reviews</h2><ul class="grid">${r.reviews.map(v => `<li class="card"><p><b>${'★'.repeat(v.rating)}</b> <span class="mut">${esc(v.username)} · ${esc(day(v.at))}</span></p><p>${esc(v.text)}</p></li>`).join('')}</ul><p><a href="${attr(inApp)}">Read all reviews or write one</a></p></div></section>` : ''}
${f.jobs.length ? `<section><div class="w"><h2>Jobs at ${esc(f.name)}</h2><ul class="links">${f.jobs.map(j => `<li><a href="${attr(app(`/job/${encodeURIComponent(j.slug)}`))}">${esc(j.title)}</a>${j.location ? ` <span class="mut">${esc(j.location)}</span>` : ''}</li>`).join('')}</ul></div></section>` : ''}
<section><div class="w"><p>${f.claimed ? '' : `Work at ${esc(f.name)}? <a href="${attr(inApp)}">Claim this listing</a> to add your services and receive quote requests. · `}<a href="${attr(inApp)}">Open in Surveyor Scout</a></p></div></section></main>`;
  const biz = { '@type': 'LocalBusiness', '@id': `${url}#firm`, name: f.name, url, ...(f.phone ? { telephone: f.phone } : {}), ...(site ? { sameAs: [site] } : {}), ...(f.about ? { description: f.about.slice(0, 500) } : {}),
    ...(!f.officeUnconfirmed && a.city ? { address: { '@type': 'PostalAddress', ...(a.street ? { streetAddress: a.street } : {}), addressLocality: a.city, addressRegion: st, ...(a.zip ? { postalCode: a.zip } : {}), addressCountry: 'US' } } : {}),
    ...(f.geo ? { geo: { '@type': 'GeoCoordinates', latitude: f.geo.lat, longitude: f.geo.lng } } : {}), ...(f.serviceArea.length ? { areaServed: f.serviceArea } : {}),
    ...(f.services.length ? { makesOffer: f.services.map(x => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: x } })) } : {}),
    ...(f.reviewCount ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: f.rating, reviewCount: f.reviewCount, bestRating: 5, worstRating: 1 } } : {}) };
  const ld = { '@context': 'https://schema.org', '@graph': [org, ...(f.ready ? [biz] : []), { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Surveyor Scout', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Surveyors', item: `${SITE}/surveyors` }, { '@type': 'ListItem', position: 3, name: f.name, item: url }] }] };
  return html(shell({ title, description, canonical: url, ld, body, noindex: !f.ready, metaTags: st ? { 'geo.region': `US-${st}`, ...(a.city && !f.officeUnconfirmed ? { 'geo.placename': a.city } : {}) } : {} }), 200, hdr);
}

/* ---- job posts ---- */
// Every open job posted on Surveyor Scout (not imported ones), up to 2,000. Null if the backend is down.
async function ownJobs(get) {
  const out = [];
  let after = '';
  for (let page = 0; page < 10; page++) {
    const r = await get(`/api/jobs?limit=200${after ? `&after=${encodeURIComponent(after)}` : ''}`, 5000);
    if (!Array.isArray(r?.jobs)) return page ? out : null;
    out.push(...r.jobs.filter(j => j.sourcing?.kind === 'native' && j.slug));
    if (!r.nextCursor) break;
    after = r.nextCursor;
  }
  return out;
}
const cdata = v => `<![CDATA[${String(v ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
const FEED_TYPE = { 'Full-time': 'fulltime', 'Part-time': 'parttime', Contract: 'contract', Temporary: 'temporary', Internship: 'internship' };
// Public jobs may be global. Only explicit country evidence or the legacy US-only native
// job location convention is suitable for geographical metadata. Never infer country from a
// foreign city, a reporting office, or an ambiguous state code on an imported/global job.
const countryCode = value => {
  const v = String(value || '').trim();
  if (/^(US|USA|United States(?: of America)?)$/i.test(v)) return 'US';
  if (!/^[a-z]{2}$/i.test(v)) return null;
  const code = v.toUpperCase();
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(code);
    if (!name || name === code || code === 'ZZ' || code === 'EU' || code === 'UN' || code === 'QO' || code === 'XA' || code === 'XB') return null;
    return code;
  } catch { return null; }
};
const supportedCurrencies = new Set(Intl.supportedValuesOf?.('currency') || ['USD','CAD','AUD','NZD','GBP','EUR','JPY','CHF','INR']);
const currencyCode = value => {
  const v = String(value || '').trim().toUpperCase();
  return supportedCurrencies.has(v) ? v : null;
};
function jobPlace(j) {
  const raw = String(j.location || '').trim();
  const city = String(j.workLocation?.city || j.reportingOffice?.city || raw.split(',')[0] || '').trim();
  const st = String(j.workLocation?.state || j.workLocation?.region || j.reportingOffice?.state || (raw.match(/,\s*([A-Za-z]{2})\b$/) || [])[1] || '').trim();
  // Explicit location country fields are authoritative. An explicit but unsupported value does not
  // permit a US fallback. Native historical workLocation/state and city,state formats are US-only.
  const declared = [j.workLocation?.countryCode,j.workLocation?.country,j.countryCode,j.country,j.locationCountry].filter(Boolean);
  const codes = declared.map(countryCode);
  const explicit = declared.length && codes.every(c=>c && c===codes[0]) ? codes[0] : null;
  const localNative = j.sourcing?.kind === 'native' && Object.hasOwn(STATE, st.toUpperCase()) &&
    (!!j.workLocation?.state || /^[^,]+,\s*[A-Za-z]{2}$/.test(raw));
  const country = declared.length ? explicit : localNative ? 'US' : null;
  return {city,st:country==='US'?st.toUpperCase():st,country};
}
function payCurrency(j, country) {
  const declared = j.compensation?.currency || j.salaryCurrency || j.currency;
  if (declared) return currencyCode(declared);
  const text = String(j.salaryRange || '');
  const code = text.match(/\b([A-Z]{3})\b/g)?.find(v => currencyCode(v));
  if (code) return code;
  // Native legacy US job salary fields used USD. Bare $ does not identify a global currency.
  return country === 'US' && j.sourcing?.kind === 'native' ? 'USD' : null;
}
const moneyLabel = (n,currency) => new Intl.NumberFormat('en-US',{style:'currency',currency,currencyDisplay:currency==='USD'?'symbol':'code',maximumFractionDigits:2}).format(n).replace(/\.00$/, '');
// The XML most job aggregators accept (Indeed's format; also ZipRecruiter, Talent.com, Jooble, Adzuna).
function jobFeed(jobs) {
  const items = jobs.map(j => {
    const {city,st,country} = jobPlace(j);
    const pay = payOf(j), currency = payCurrency(j,country), money = n => moneyLabel(n,currency);
    return `<job><title>${cdata(j.title)}</title><date>${cdata(new Date(j.publishedAt || j.postedDate || Date.now()).toUTCString())}</date><referencenumber>${cdata(j.id)}</referencenumber>
<url>${cdata(`${SITE}/jobs/${encodeURIComponent(j.slug)}?utm_source=feed`)}</url><company>${cdata(j.companyName)}</company><city>${cdata(city)}</city><state>${cdata(st)}</state>${country ? `<country>${cdata(country)}</country>` : ''}
<description>${cdata(String(j.description || '').split(/\n{2,}/).map(x => `<p>${esc(x.trim())}</p>`).join(''))}</description>${pay && currency ? `<salary>${cdata(`${money(pay.min)}${pay.max > pay.min ? ` - ${money(pay.max)}` : ''} per ${pay.unit === 'HOUR' ? 'hour' : 'year'}`)}</salary>` : ''}${FEED_TYPE[j.employmentType] ? `<jobtype>${cdata(FEED_TYPE[j.employmentType])}</jobtype>` : ''}${j.workStyle === 'remote' || j.isRemote ? `<remotetype>${cdata('Fully remote')}</remotetype>` : ''}${j.expiresAt ? `<expirationdate>${cdata(j.expiresAt.slice(0, 10))}</expirationdate>` : ''}<category>${cdata('Land Surveying')}</category></job>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>\n<source><publisher>Surveyor Scout</publisher><publisherurl>${SITE}</publisherurl><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${items.join('\n')}\n</source>\n`;
}
// Pay from the structured fields, else from text like "$65,000 - $78,000" or "$28-$36/hr". Null when unknown,
// because Google rejects words like "Competitive" as a salary.
export function payOf(j) {
  const c = j.compensation;
  if (c && (c.type === 'annual' || c.type === 'hourly') && (c.min || c.max)) return { min: c.min || c.max, max: c.max || c.min, unit: c.type === 'hourly' ? 'HOUR' : 'YEAR' };
  const t = String(j.salaryRange || '').replace(/,/g, ''), d = t.indexOf('$');
  if (d < 0) return null;
  const n = [...t.slice(d).matchAll(/(\d+(?:\.\d+)?)\s*(k)?\b/gi)].map(m => parseFloat(m[1]) * (m[2] ? 1000 : 1)).filter(x => x > 0);
  if (!n.length) return null;
  return { min: Math.min(...n.slice(0, 2)), max: Math.max(...n.slice(0, 2)), unit: /hr|hour/i.test(t) ? 'HOUR' : 'YEAR' };
}
const EMPLOYMENT = { 'Full-time': 'FULL_TIME', 'Part-time': 'PART_TIME', Contract: 'CONTRACTOR', Temporary: 'TEMPORARY', Internship: 'INTERN', full_time: 'FULL_TIME', part_time: 'PART_TIME', contract: 'CONTRACTOR', temporary: 'TEMPORARY', internship: 'INTERN' };
async function jobPage(get, slug, hdr) {
  const r = await get(`/api/jobs/${encodeURIComponent(slug)}`);
  if (r?.__status === 410) return html(shell({ title: 'This job is closed · Surveyor Scout', description: 'This job is no longer accepting applications.', canonical: `${SITE}/jobs/${encodeURIComponent(slug)}`, ld: { '@context': 'https://schema.org', '@type': 'WebPage' }, noindex: true,
    body: `<main class="w"><section class="hero"><h1>This job is closed</h1><p><a class="btn" href="${app('/jobs')}">See open surveying jobs</a></p></section></main>` }), 410, hdr);
  if (!r || r.__status >= 500) return unavailable(hdr);
  const j = r.job;
  if (!j) return notFound(hdr);
  if (j.slug && j.slug !== slug) return moved(`/jobs/${encodeURIComponent(j.slug)}`);
  const native = j.sourcing?.kind === 'native', url = `${SITE}/jobs/${encodeURIComponent(j.slug || j.id)}`, inApp = app(`/job/${encodeURIComponent(j.slug || j.id)}?utm_source=www`);
  const {city,st,country} = jobPlace(j);
  const remote = j.workStyle === 'remote' || j.isRemote, place = remote ? 'Remote' : [city, st, country && country !== 'US' ? country : ''].filter(Boolean).join(', ');
  const pay = payOf(j), currency = payCurrency(j,country), fmt = n => moneyLabel(n,currency);
  const payText = pay && currency ? `${fmt(pay.min)}${pay.max > pay.min ? `–${fmt(pay.max)}` : ''}${pay.unit === 'HOUR' ? ' an hour' : ' a year'}` : '';
  const type = j.employmentType || '';
  const title = `${j.title} · ${j.companyName}${place ? ` · ${place}` : ''}`;
  const description = `${j.companyName} is hiring a ${j.title}${place ? ` in ${place}` : ''}.${payText ? ` Pay ${payText}.` : ''} ${String(j.description || '').replace(/\s+/g, ' ').slice(0, 180)}`.slice(0, 300);
  const paras = String(j.description || '').split(/\n{2,}|\r\n\r\n/).map(x => x.trim()).filter(Boolean);
  const body = `${crumbs([{ name: 'Surveyor Scout', href: '/' }, { name: 'Jobs', href: app('/jobs') }, { name: j.title }])}<main>
<section class="hero"><div class="w"><p class="eye">${esc(j.companyName)}${place ? ` · ${esc(place)}` : ''}</p><h1>${esc(j.title)}</h1>
<p class="sub">${payText ? `<b>${esc(payText)}</b>` : '<span class="mut">Pay not stated</span>'}${type ? ` · ${esc(type)}` : ''}</p>
<p class="mut">Posted ${esc(day(j.publishedAt))}${j.expiresAt ? ` · open until ${esc(day(j.expiresAt))}` : ''}${native ? '' : ` · ${esc(j.sourcing?.label || 'Imported from another job board')}`}</p>
<div class="row"><a class="btn" href="${attr(inApp)}">${native ? 'Apply on Surveyor Scout' : 'View and apply'}</a>${j.companySlug ? `<a class="btn ghost" href="/surveyor/${attr(encodeURIComponent(j.companySlug))}">About ${esc(j.companyName)}</a>` : ''}</div></div></section>
${paras.length ? `<section><div class="w"><h2>About the job</h2>${paras.map(x => `<p>${esc(x)}</p>`).join('')}</div></section>` : ''}</main>`;
  const posting = { '@type': 'JobPosting', title: j.title, description: paras.map(x => `<p>${esc(x)}</p>`).join('') || esc(j.title), identifier: { '@type': 'PropertyValue', name: 'Surveyor Scout', value: j.id },
    datePosted: String(j.publishedAt || '').slice(0, 10), ...(j.expiresAt ? { validThrough: j.expiresAt } : {}), ...(EMPLOYMENT[type] ? { employmentType: EMPLOYMENT[type] } : {}),
    hiringOrganization: { '@type': 'Organization', name: j.companyName, ...(j.companySlug ? { url: `${SITE}/surveyor/${encodeURIComponent(j.companySlug)}` } : {}), ...(/^https?:\/\//.test(j.firmWebsite || '') ? { sameAs: j.firmWebsite } : {}) },
    ...(remote ? { jobLocationType: 'TELECOMMUTE', ...(countryCode(j.applicantCountryCode) ? {applicantLocationRequirements: {'@type':'Country',name:countryCode(j.applicantCountryCode)}} : {}) } : {}),
    ...(city || st ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', ...(city ? { addressLocality: city } : {}), ...(st ? { addressRegion: st } : {}), ...(country ? {addressCountry:country} : {}) } } } : {}),
    ...(pay && currency ? { baseSalary: { '@type': 'MonetaryAmount', currency, value: { '@type': 'QuantitativeValue', minValue: pay.min, maxValue: pay.max, unitText: pay.unit } } } : {}),
    directApply: native, url };
  // Google only wants job markup on the site that hosts the job, so imported posts get none and aren't indexed.
  const ld = { '@context': 'https://schema.org', '@graph': [...(native ? [posting] : []), { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Surveyor Scout', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: j.title, item: url }] }] };
  return html(shell({ title, description, canonical: url, ld, body, noindex: !native, metaTags: country && st && /^[A-Z0-9]{1,3}$/i.test(st) ? { 'geo.region': `${country}-${st.toUpperCase()}` } : {} }), 200, hdr);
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
const unavailable = hdr => new Response('Temporarily unavailable. Please try again in a few minutes.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '120', 'cache-control': 'no-store', ...hdr } });
const stateName = st => (st === 'us' ? 'United States' : STATE[st.toUpperCase()] || '');
const placeOf = it => it.place || (it.geo?.city ? `${it.geo.city}, ${it.geo.state}` : it.geo?.county ? `${it.geo.county} County, ${it.geo.state}` : stateName(stateDir(it.geo?.state)));

/**
 * /welcome/<role>: the app's own index.html with that role's share tags, so a shared link gets its own preview.
 * <base href="/"> keeps the page's relative asset paths working under /welcome/. The app reads the role
 * from the path on start (src/services/welcomeLink.ts). If the page can't be fetched, fall back to ?welcome=.
 */
async function welcomePage(url, role, fetchImpl, hdr) {
  if (!isWelcomeRole(role)) return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'public, max-age=60' } });
  const s = WELCOME_ROLES[role].share, canonical = `${SITE}/welcome/${role}`, image = `${SITE}${s.image}`;
  let page = null;
  try { const r = await fetchImpl(`${url.origin}/index.html`); if (r.ok) page = await r.text(); } catch { /* fall back */ }
  if (!page || !page.includes('<head>')) return new Response(null, { status: 302, headers: { location: `/?welcome=${role}`, 'cache-control': 'no-store', ...hdr } });
  const set = (re, tag) => { page = re.test(page) ? page.replace(re, tag) : page.replace('</head>', `${tag}\n</head>`); };
  page = page.replace('<head>', '<head>\n  <base href="/">');
  set(/<title>[^<]*<\/title>/, `<title>${esc(s.title)}</title>`);
  set(/<meta name="description"[^>]*>/, `<meta name="description" content="${attr(s.description)}">`);
  set(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${attr(s.title)}">`);
  set(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${attr(s.description)}">`);
  set(/<meta property="og:image" [^>]*>/, `<meta property="og:image" content="${attr(image)}">`);
  set(/<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${attr(image)}">`);
  set(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${attr(canonical)}">`);
  set(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${attr(canonical)}">`);
  return html(page, 200, hdr);
}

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
    return text(`${ai.map(a => `User-agent: ${a}\nAllow: /\nDisallow: /api/\n`).join('\n')}\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /org\nDisallow: /my-requests\nDisallow: /my-jobs\nDisallow: /inbox\nDisallow: /resume\nDisallow: /studio\n\nSitemap: ${SITE}/sitemap.xml\n`, 'text/plain');
  }

  const wm = path.match(/^\/welcome\/([^/]{1,40})$/);
  if (wm) return welcomePage(url, wm[1].toLowerCase(), fetchImpl, hdr);

  // Firm profiles don't depend on the landing-page feed.
  const fm = path.match(/^\/surveyor\/([^/]{1,200})$/);
  if (fm || path === '/surveyors') return firmPages(get, fm ? decodeURIComponent(fm[1]) : '', hdr);
  if (path === '/jobs.xml') {
    const jobs = await ownJobs(get);
    if (!jobs) return unavailable(hdr);
    return text(jobFeed(jobs), 'application/xml', hdr);
  }
  const jm = path.match(/^\/jobs\/([^/]{1,200})$/);
  if (jm) return jobPage(get, decodeURIComponent(jm[1]), hdr);

  const pub = await get('/api/lnd/pub');
  // Backend down or slow: say so (503) rather than serve an empty sitemap or 404s that search engines would cache.
  const down = () => unavailable(hdr);
  if (!Array.isArray(pub?.items)) return down();
  const items = Array.isArray(pub?.items) ? pub.items : [];
  const byState = {};
  for (const it of items) (byState[stateDir(it.geo?.state)] ||= []).push(it);

  if (path === '/sitemap.xml') {
    const fl = await get('/api/public/surveyors');
    if (!Array.isArray(fl?.firms)) return down();
    const jl = await ownJobs(get);
    if (!jl) return down();
    const urls = [
      ...jl.map(j => ({ loc: `${SITE}/jobs/${encodeURIComponent(j.slug)}`, pri: '0.6', at: j.publishedAt || j.postedDate })),
      ...(fl.firms.length ? [{ loc: `${SITE}/surveyors`, pri: '0.6', at: fl.firms[0]?.at }] : []),
      ...fl.firms.map(f => ({ loc: `${SITE}/surveyor/${encodeURIComponent(f.slug)}`, pri: '0.5', at: f.at })),
      { loc: `${SITE}/`, pri: '1.0' }, { loc: `${SITE}/jobs`, pri: '0.8' }, { loc: `${SITE}/directory`, pri: '0.8' }, { loc: `${SITE}/marketplace`, pri: '0.8' }, { loc: `${SITE}/survey`, pri: '0.8', at: items[0]?.at },
      ...Object.entries(byState).map(([st, list]) => ({ loc: `${SITE}/survey/${st}`, pri: '0.7', at: list[0]?.at })),
      ...items.map(it => ({ loc: pageUrl(it.slug, it.geo), pri: '0.6', at: it.at })),
    ];
    return text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(u.loc)}</loc>${u.at ? `<lastmod>${u.at.slice(0, 10)}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>\n`, 'application/xml', hdr);
  }

  if (path === '/llms.txt') {
    const lines = [`# Surveyor Scout`, '', '> Surveyor Scout is a directory and jobs site for land surveying in the United States. It connects property owners with licensed land surveyors (boundary, fence, ALTA, topographic, elevation certificate, construction staking and more) and connects surveyors with jobs.', '',
      'Facts on these pages come from Surveyor Scout data (directory firm counts, 90-day search counts, current job listings, anonymized quotes when at least 5 exist from 3 firms) and from state statutes, each cited on the page. Pages name the licensed surveyor who reviewed them.', '',
      '## Hubs', `- [Land surveying by state](${SITE}/survey)`, `- [Land surveyors by state](${SITE}/surveyors)`, ...Object.keys(byState).sort().map(st => `- [${stateName(st)}](${SITE}/survey/${st})`), '', '## Pages',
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
  if (!r || r.__status >= 500) return down();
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

