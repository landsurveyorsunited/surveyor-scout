/* The landing page AI swarm. Six agents run in turn in the admin's browser:
   Researcher (no AI: your own data) → Strategist → Copywriter → Local SEO → Fact checker → Editor.
   Only facts the Researcher gathered may appear on a page; prices, percentages, guarantees and reviews are stripped. */
import { directoryV2 } from './directoryV2.ts';
import type { LpCopy, LpFacts, LpGeo, LpPageData } from './toolsService.ts';

declare const websim: { chat: { completions: { create(o: { messages: { role: string; content: string }[]; json?: boolean }): Promise<{ content: string }> } } };

export const PURPOSES: Record<string, { label: string; projectType: string; law: 'ap' | 'fence' | null; audience: string; cta?: 'jobs' }> = {
  'boundary-dispute': { label: 'Boundary dispute', projectType: 'dispute', law: 'ap', audience: 'homeowners in a disagreement with a neighbor about where the property line is' },
  'fence-install': { label: 'Fence installation', projectType: 'fence', law: 'fence', audience: 'homeowners planning a new fence or wall near a property line' },
  'buying-property': { label: 'Buying or selling property', projectType: 'purchase', law: 'ap', audience: 'buyers, sellers and their agents who want the lines confirmed before closing' },
  'construction-staking': { label: 'Construction staking', projectType: 'construction', law: null, audience: 'builders and contractors who need layout and staking' },
  'elevation-certificate': { label: 'Elevation certificate', projectType: 'flood', law: null, audience: 'owners who need flood insurance or a FEMA elevation certificate' },
  'lot-split': { label: 'Lot split or subdivision', projectType: 'split', law: null, audience: 'landowners splitting, combining or subdividing parcels' },
  'surveyor-recruiting': { label: 'Recruit surveyors', projectType: 'not_sure', law: null, cta: 'jobs', audience: 'licensed surveyors, party chiefs and survey technicians looking for their next job' },
  'tool-gateway': { label: 'Tool gateway', projectType: 'not_sure', law: null, audience: 'visitors arriving to use a free property tool' },
};

export const TEMPLATES: { id: string; label: string; blurb: string }[] = [
  { id: 'field-report', label: 'Field Report', blurb: 'Navy and gold, document feel. Law first, then steps.' },
  { id: 'map-first', label: 'Map First', blurb: 'Full-width map hero, tool up front, local firm count.' },
  { id: 'neighborly', label: 'Neighborly', blurb: 'Warm and light for homeowners, FAQ-led, sticky quote bar.' },
];

export const AGENTS = [
  { id: 'research', label: 'Researcher' }, { id: 'strategist', label: 'Strategist' }, { id: 'copywriter', label: 'Copywriter' },
  { id: 'seo', label: 'Local SEO' }, { id: 'factcheck', label: 'Fact checker' }, { id: 'editor', label: 'Editor' },
] as const;

export const placeLabel = (g: LpGeo, stateName?: string) =>
  g.city ? `${g.city}, ${g.state}` : g.county ? `${g.county} County, ${g.state}` : g.zip ? `ZIP ${g.zip}, ${g.state}` : stateName || g.state;

let lawCache: Promise<Record<string, { n: string; fc?: string; fs?: string; fu?: string; ap?: number; an?: string }>> | null = null;
const stateLaw = () => (lawCache ||= fetch('./data/state-law.json').then(r => r.json()).then(d => d.states).catch(() => ({})));

const COPY_SHAPE = '{"hero":{"eyebrow":"","headline":"","subhead":"","cta":""},"law":{"title":"","body":""},"steps":{"title":"","items":[{"title":"","body":""}]},"faq":{"title":"","items":[{"q":"","a":""}]},"lead":{"title":"","subhead":"","button":""},"cta":{"headline":"","body":"","button":""}}';
const RULES = 'Rules: plain, warm, specific English for a US audience. Only state facts that appear in FACTS; if FACTS has no law details, keep the law section general and say rules vary by county and city. Never invent prices, percentages, statistics, reviews, testimonials, firm names, guarantees or response times. Do not give legal advice; say a licensed land surveyor (and, for disputes, an attorney) should confirm. Steps: exactly 3. FAQ: 4 to 6 items. Headline under 70 characters. Button labels under 4 words.';

async function ask(system: string, user: string): Promise<any> {
  const { content } = await websim.chat.completions.create({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], json: true });
  const s = String(content || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('The AI returned no JSON. Try again.');
  return JSON.parse(s.slice(a, b + 1));
}

const str = (v: unknown, max: number) => String(v ?? '').replace(/<[^>]*>/g, '').trim().slice(0, max);
/** Drops sentences with invented prices, percentages, guarantees or reviews. */
export const guard = (t: string) => t.split(/(?<=[.!?])\s+/).filter(s => !/\$\s?\d|\d\s?%|\bguarantee|\btestimonial|\b(?:5|five)[- ]star\b/i.test(s)).join(' ').trim();

export function cleanCopy(c: any = {}): LpCopy {
  const g = (v: unknown, n: number) => guard(str(v, n));
  const list = <T,>(a: unknown, n: number, f: (x: any) => T | null) => (Array.isArray(a) ? a : []).slice(0, n).map(f).filter(Boolean) as T[];
  return {
    hero: { eyebrow: g(c.hero?.eyebrow, 80), headline: g(c.hero?.headline, 120), subhead: g(c.hero?.subhead, 320), cta: str(c.hero?.cta, 40) },
    law: { title: g(c.law?.title, 100), body: g(c.law?.body, 900) },
    steps: { title: g(c.steps?.title, 100), items: list(c.steps?.items, 4, x => (g(x?.title, 80) ? { title: g(x.title, 80), body: g(x?.body, 260) } : null)) },
    faq: { title: g(c.faq?.title, 100), items: list(c.faq?.items, 6, x => (g(x?.q, 160) && g(x?.a, 600) ? { q: g(x.q, 160), a: g(x.a, 600) } : null)) },
    lead: { title: g(c.lead?.title, 100), subhead: g(c.lead?.subhead, 260), button: str(c.lead?.button, 40) },
    cta: { headline: g(c.cta?.headline, 120), body: g(c.cta?.body, 300), button: str(c.cta?.button, 40) },
  };
}

/** Researcher: facts from your own data only (state law file, directory search). */
async function research(purpose: string, geo: LpGeo, toolTitle?: string): Promise<LpFacts> {
  const P = PURPOSES[purpose];
  const law = (await stateLaw())[geo.state] || { n: geo.state };
  const where = geo.zip || (geo.city ? `${geo.city}, ${geo.state}` : geo.county ? `${geo.county} County, ${geo.state}` : '');
  let place: any = {}, nearby = 0, inState = 0;
  try {
    if (where) {
      const r = await directoryV2.search({ where, project: P.projectType });
      place = r.place || {}; nearby = r.results.length; inState = r.areaStats?.listsArea || 0;
    }
    if (!inState) inState = (await directoryV2.areaStats(geo.state)).areaStats.listsArea || 0;
  } catch { /* facts stay partial; the copy keeps to what is known */ }
  const facts: LpFacts = {
    purpose: P.label, state: geo.state, stateName: law.n, city: geo.city || place.city || '', county: geo.county || place.county || '', zip: geo.zip || place.zip || '',
    place: placeLabel({ ...geo, city: geo.city || place.city }, law.n), lat: Number.isFinite(place.lat) ? place.lat : null, lng: Number.isFinite(place.lng) ? place.lng : null,
    firmsInState: inState, firmsNearby: nearby,
  };
  if (P.law === 'ap' && law.ap) Object.assign(facts, { adversePossessionYears: law.ap, adversePossessionNote: law.an || '' });
  if (P.law && law.fc) Object.assign(facts, { fenceLawCitation: law.fc, fenceLawSummary: law.fs, ...(P.law === 'fence' ? { fenceLawSource: law.fu } : {}) });
  void toolTitle;
  return facts;
}

export interface SwarmInput { purpose: string; template: string; geo: LpGeo; toolTitle?: string; notes?: string }
export interface SwarmResult { page: LpPageData; slug: string }

/** Runs every agent; `onStep(i, summary)` reports progress. Throws with the failing agent's name. */
export async function runSwarm(input: SwarmInput, onStep: (i: number, summary: string) => void, stopped: () => boolean): Promise<SwarmResult> {
  const P = PURPOSES[input.purpose];
  const T = TEMPLATES.find(t => t.id === input.template) || TEMPLATES[0];
  const st: any = {};
  const brief = () => `PURPOSE: ${P.label}\nAUDIENCE: ${P.audience}\nTEMPLATE: ${T.label} (${T.blurb})\nPLACE: ${st.facts?.place || input.geo.state}\n${input.toolTitle ? `FEATURED FREE TOOL: ${input.toolTitle}\n` : ''}${input.notes ? `ADMIN NOTES: ${input.notes}\n` : ''}BRAND: Surveyor Scout, a directory that connects property owners with licensed land surveyors and sends their request to nearby firms.`;
  const steps: (() => Promise<string>)[] = [
    async () => {
      st.facts = await research(input.purpose, input.geo, input.toolTitle);
      const f: LpFacts = st.facts;
      return `${f.firmsInState} firms list ${f.stateName}${f.firmsNearby ? `, ${f.firmsNearby} serve ${f.place}` : ''}${f.adversePossessionYears ? `; adverse possession ${f.adversePossessionYears} yrs` : ''}${f.fenceLawCitation ? `; ${f.fenceLawCitation}` : ''}.`;
    },
    async () => {
      const o = await ask('You are a conversion strategist for local service landing pages. Reply with JSON only: {"angle":"","promise":"","objections":["",""],"primaryKeyword":"","secondaryKeywords":["",""],"tone":""}', `${brief()}\nFACTS: ${JSON.stringify(st.facts)}`);
      st.strategy = { angle: str(o.angle, 200), promise: str(o.promise, 200), primaryKeyword: str(o.primaryKeyword, 80), objections: (o.objections || []).slice(0, 4).map((x: unknown) => str(x, 160)), tone: str(o.tone, 80) };
      return `Angle: ${st.strategy.angle}`;
    },
    async () => {
      st.copy = cleanCopy(await ask(`You are a landing page copywriter. Write every section of this JSON shape and reply with JSON only: ${COPY_SHAPE}\n${RULES}`, `${brief()}\nSTRATEGY: ${JSON.stringify(st.strategy)}\nFACTS: ${JSON.stringify(st.facts)}`));
      return `Headline: “${st.copy.hero.headline}”`;
    },
    async () => {
      const o = await ask('You are a local SEO specialist. Reply with JSON only: {"title":"","description":"","slug":"","keywords":["",""]}. Title under 60 characters and must include the place. Description 140-160 characters. Slug: lowercase words joined by dashes with purpose, place and state code, under 40 characters.', `${brief()}\nSTRATEGY: ${JSON.stringify(st.strategy)}\nHEADLINE: ${st.copy.hero.headline}`);
      st.meta = { title: str(o.title, 70), description: str(o.description, 180), keywords: (o.keywords || []).slice(0, 8).map((x: unknown) => str(x, 50)) };
      st.slug = str(o.slug, 60);
      return `Search title: ${st.meta.title}`;
    },
    async () => {
      const o = await ask(`You are a fact checker for a land-surveying marketplace. Compare COPY to FACTS. Remove or soften any claim not supported by FACTS: invented numbers, laws, deadlines, prices, guarantees, reviews, firm names, or legal advice. Keep everything else unchanged. Reply with JSON only: {"issues":[""],"copy":${COPY_SHAPE}}`, `FACTS: ${JSON.stringify(st.facts)}\nCOPY: ${JSON.stringify(st.copy)}`);
      st.copy = cleanCopy(o.copy || st.copy);
      st.issues = (o.issues || []).slice(0, 10).map((x: unknown) => str(x, 240)).filter(Boolean);
      return st.issues.length ? `Fixed ${st.issues.length}: ${st.issues[0]}` : 'No problems found.';
    },
    async () => {
      const o = await ask(`You are the senior editor. Tighten the copy for clarity and conversion, keep every fact as is, keep the same JSON shape, and score the page 1-10. Reply with JSON only: {"score":0,"notes":"","copy":${COPY_SHAPE}}\n${RULES}`, `${brief()}\nSTRATEGY: ${JSON.stringify(st.strategy)}\nFACTS: ${JSON.stringify(st.facts)}\nCOPY: ${JSON.stringify(st.copy)}`);
      st.copy = cleanCopy(o.copy || st.copy);
      st.review = { score: Math.min(Math.max(Number(o.score) || 0, 0), 10), notes: str(o.notes, 400) };
      return `Score ${st.review.score}/10. ${st.review.notes}`;
    },
  ];
  for (let i = 0; i < steps.length; i++) {
    if (stopped()) throw new Error('Stopped');
    try { onStep(i, await steps[i]()); }
    catch (e: any) { throw new Error(`${AGENTS[i].label}: ${e?.message || e}`); }
  }
  return { page: { copy: st.copy, meta: st.meta, facts: st.facts, strategy: st.strategy, review: st.review, issues: st.issues || [] }, slug: st.slug };
}

/** The Editor agent applies one instruction to a finished page. */
export async function editCopy(copy: LpCopy, facts: LpFacts | undefined, instruction: string): Promise<{ copy: LpCopy; summary: string }> {
  const o = await ask(`You are the editor of a landing page. Apply the INSTRUCTION to COPY, change only what it asks, keep the JSON shape, and reply with JSON only: {"summary":"","copy":${COPY_SHAPE}}\n${RULES}`,
    `INSTRUCTION: ${instruction}\nFACTS: ${JSON.stringify(facts || {})}\nCOPY: ${JSON.stringify(copy)}`);
  return { copy: cleanCopy(o.copy || copy), summary: str(o.summary, 300) };
}
