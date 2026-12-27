/* "What should I generate next?" Ranking is plain arithmetic on your own data; the AI only words the reason and picks a layout. */
import { demand, jobs } from './lpData.ts';
import { PURPOSES, LAYOUTS, purposeOf, type Geo, type Layout } from './lpBlocks.ts';
import type { LpPage, LeadRow } from './toolsService.ts';

declare const websim: { chat: { completions: { create(o: { messages: { role: string; content: string }[]; json?: boolean }): Promise<{ content: string }> } } };

export interface Suggestion { key: string; purpose: string; geo: Geo; layout: Layout; score: number; why: string; reason?: string }

/** The main purpose for each directory project type. */
const PRIMARY: Record<string, string> = {
  boundary: 'property-lines', dispute: 'boundary-dispute', fence: 'fence-install', purchase: 'buying-property', commercial: 'alta-survey',
  build: 'plot-plan', topo: 'topographic', construction: 'construction-staking', flood: 'elevation-certificate', split: 'lot-split',
};
const county = (c = '') => c.replace(/\s+(county|parish|borough)$/i, '').trim();
const STORE = 'lpAdvisorHidden';
const hidden = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } };
/** Hide a suggestion for `days` (dismiss = a year). */
export function hide(key: string, days: number) { const h = hidden(); h[key] = Date.now() + days * 864e5; localStorage.setItem(STORE, JSON.stringify(h)); }

export function rank(pages: LpPage[], leads: LeadRow[], rows: { state: string; county: string; project: string; searches: number; noCoverage: number }[], jobStates: Record<string, number>): Suggestion[] {
  const has = (pred: (p: LpPage) => boolean) => pages.some(pred);
  // Leads per page for each purpose, smoothed, so purposes that convert rank higher.
  const rate = (purpose: string) => {
    const ps = pages.filter(p => p.purpose === purpose);
    const n = leads.filter(l => l.kind === 'lp' && ps.some(p => p.slug === l.slug)).length;
    return 1 + (n + 1) / (ps.length + 2);
  };
  const out: Suggestion[] = [];
  for (const r of rows) {
    const purpose = PRIMARY[r.project];
    if (!purpose || !r.state) continue;
    const proj = purposeOf(purpose).projectType;
    const c = county(r.county);
    if (has(p => purposeOf(p.purpose).projectType === proj && p.geo.state === r.state && county(p.geo.county || p.page.facts?.county) === c)) continue;
    out.push({
      key: `${purpose}|${r.state}|${c}`, purpose, geo: { country: 'US', state: r.state, county: c }, layout: purposeOf(purpose).layout,
      score: (r.searches + 2 * r.noCoverage) * rate(purpose),
      why: `${r.searches} search${r.searches === 1 ? '' : 'es'} in 90 days${r.noCoverage ? `, ${r.noCoverage === r.searches ? (r.searches === 1 ? 'it' : 'all') : r.noCoverage} found no surveyor` : ''}; no page yet.`,
    });
  }
  const gaps: Record<string, number> = {};
  for (const r of rows) if (r.state) gaps[r.state] = (gaps[r.state] || 0) + r.noCoverage;
  for (const [state, n] of Object.entries(gaps)) {
    if (n < 5 || has(p => purposeOf(p.purpose).audience === 'firm' && p.geo.state === state)) continue;
    out.push({ key: `lsu-firm-leads|${state}|`, purpose: 'lsu-firm-leads', geo: { country: 'US', state }, layout: 'member-pitch', score: n * 3, why: `${n} search${n === 1 ? '' : 'es'} in ${state} found no surveyor in 90 days; firm owners there could take them.` });
  }
  for (const [state, n] of Object.entries(jobStates)) {
    if (n < 3 || has(p => purposeOf(p.purpose).audience === 'seeker' && p.geo.state === state)) continue;
    out.push({ key: `lsu-seeker|${state}|`, purpose: 'lsu-seeker', geo: { country: 'US', state }, layout: 'crew-call', score: n * 4, why: `${n} open surveying jobs in ${state}; no job seeker page yet.` });
  }
  for (const [purpose, aud] of [['vendor-general', 'vendor'], ['recruiter-onboarding', 'recruiter']] as const)
    if (!has(p => purposeOf(p.purpose).audience === aud))
      out.push({ key: `${purpose}||`, purpose, geo: { country: 'US', state: '' }, layout: 'partner-deck', score: 40, why: `No ${aud} sign-up page yet.` });
  const h = hidden(), now = Date.now();
  return out.filter(s => !(h[s.key] > now)).sort((a, b) => b.score - a.score).slice(0, 10);
}

export async function suggestNext(pages: LpPage[], leads: LeadRow[], useAi = true): Promise<Suggestion[]> {
  const [rows, js] = await Promise.all([demand(), jobs().catch(() => [])]);
  const jobStates: Record<string, number> = {};
  for (const j of js) if (j.state) jobStates[j.state] = (jobStates[j.state] || 0) + 1;
  const list = rank(pages, leads, rows, jobStates);
  if (!useAi || !list.length) return list;
  try {
    const items = list.map((s, i) => ({ i, purpose: PURPOSES[s.purpose].label, audience: PURPOSES[s.purpose].audience, place: s.geo.county ? `${s.geo.county} County, ${s.geo.state}` : s.geo.state || 'United States', data: s.why, layouts: Object.entries(LAYOUTS).filter(([, l]) => l.for.includes(PURPOSES[s.purpose].audience)).map(([id]) => id) }));
    const { content } = await websim.chat.completions.create({ json: true, messages: [
      { role: 'system', content: 'You advise which landing page a land-surveying marketplace should build next. For each item, write one short sentence on why it is worth building, using only its data (no invented numbers), and choose the best layout from its layouts. Reply with JSON only: {"items":[{"i":0,"reason":"","layout":""}]}' },
      { role: 'user', content: JSON.stringify(items) },
    ] });
    const s = String(content), o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
    for (const x of o.items || []) {
      const it = list[Number(x.i)];
      if (!it) continue;
      if (typeof x.reason === 'string' && !/\d/.test(x.reason.replace(/\d[\d,]*/g, (m: string) => (it.why.includes(m) ? '' : m)))) it.reason = x.reason.slice(0, 200);
      if (LAYOUTS[x.layout as Layout]?.for.includes(PURPOSES[it.purpose].audience)) it.layout = x.layout;
    }
  } catch { /* the computed reasons stand */ }
  return list;
}
