/* The landing page AI team. Eight agents run in turn in the admin's browser:
   Researcher (no AI: your own data) → Intent mapper → Strategist → Copywriter → Local SEO → Fact checker → Uniqueness → Editor.
   Only numbers the Researcher gathered may appear on a page; prices, percentages, guarantees and reviews are stripped. */
import { directoryV2 } from './directoryV2.ts';
import { stateLaw, demandFor, jobsFor, quotes } from './lpData.ts';
import {
  BLOCK_INFO, AUDIENCES, LAYOUTS, purposeOf, recipeFor, cleanBlock, allowedNumbers, checkNumbers, guard, blockId, slugFor, placeLabel,
  surveySystem, pageText, maxOverlap, type Block, type BlockType, type Facts, type Geo, type Layout, type Meta, type PageBody,
} from './lpBlocks.ts';

export { PURPOSES, LAYOUTS, LOOKS, placeLabel } from './lpBlocks.ts';

declare const websim: { chat: { completions: { create(o: { messages: { role: string; content: string }[]; json?: boolean }): Promise<{ content: string }> } } };

export const AGENTS = [
  { id: 'research', label: 'Researcher' }, { id: 'intent', label: 'Intent mapper' }, { id: 'strategist', label: 'Strategist' },
  { id: 'copywriter', label: 'Copywriter' }, { id: 'seo', label: 'Local SEO' }, { id: 'factcheck', label: 'Fact checker' },
  { id: 'unique', label: 'Uniqueness' }, { id: 'editor', label: 'Editor' },
] as const;

const LAYOUT_HINT: Record<Layout, string> = {
  classic: 'Classic layout: hero, then state law and steps, then the form.',
  'quote-funnel': 'Quote Funnel: the hero invites the reader to type their address; keep everything short and action-led.',
  'answer-sheet': 'Answer Sheet: the hero headline is the reader\'s main question, phrased as they would search it. The answer block answers it directly in 40 to 60 words.',
  'crew-call': 'Crew Call: for job seekers. Lead with the work available, then job alerts.',
  'member-pitch': 'Member Pitch: for firm owners. Lead with demand in their own area, then claiming their listing in two steps.',
  'partner-deck': 'Partner Deck: for vendors or recruiters. Lead with who they reach, then benefits, then apply.',
};

function rules(purpose: string) {
  const P = purposeOf(purpose);
  const base = 'Rules: plain, warm, specific US English. Only use numbers, laws and place details that appear in FACTS. Never invent prices, pay, percentages, statistics, reviews, testimonials, firm names, guarantees, response times or partnerships. Steps: exactly 3. FAQ: 4 to 6 items. Benefits: 3 or 4. Comparison: 3 to 5 rows. Headlines under 70 characters. Button labels under 4 words.';
  return P.audience === 'owner'
    ? `${base} Do not give legal advice; say a licensed land surveyor (and, for disputes, an attorney) should confirm. If FACTS has no law details, keep law general and say rules vary by county and city.`
    : `${base} Readers are surveying professionals${P.audience === 'firm' || P.audience === 'seeker' ? ' and members of Land Surveyors United, the surveying community' : ''}. Never say Surveyor Scout is endorsed by, owned by or partnered with Land Surveyors United. Do not promise placements, hires or a number of leads. The call to action goes to: ${P.button || AUDIENCES[P.audience].button}.`;
}

async function ask(system: string, user: string): Promise<any> {
  const { content } = await websim.chat.completions.create({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], json: true });
  const s = String(content || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('The AI returned no JSON. Try again.');
  return JSON.parse(s.slice(a, b + 1));
}
const str = (v: unknown, max: number) => String(v ?? '').replace(/<[^>]*>/g, '').trim().slice(0, max);
const written = (types: BlockType[]) => types.filter(t => Object.keys(BLOCK_INFO[t].shape).length);
const shapeOf = (types: BlockType[]) => JSON.stringify(Object.fromEntries(written(types).map(t => [t, BLOCK_INFO[t].shape])));

/** Researcher: facts from your own data only (state law file, directory, demand report, jobs). */
export async function research(purpose: string, geo: Geo): Promise<Facts> {
  const P = purposeOf(purpose);
  const law = geo.state ? (await stateLaw())[geo.state] || { n: geo.state } : { n: 'United States' };
  const where = geo.zip || (geo.city ? `${geo.city}, ${geo.state}` : geo.county ? `${geo.county} County, ${geo.state}` : '');
  let place: any = {}, nearby = 0, inState = 0, wait: Facts['wait'];
  try {
    if (where && P.audience === 'owner') {
      const r = await directoryV2.search({ where, project: P.projectType });
      place = r.place || {}; nearby = r.results.length; inState = r.areaStats?.listsArea || 0;
      const w = r.areaStats?.wait;
      if (w?.medianDays && w.firms >= 3) wait = { medianDays: w.medianDays, firms: w.firms };
    }
    if (!inState && geo.state) inState = (await directoryV2.areaStats(geo.state)).areaStats.listsArea || 0;
  } catch { /* facts stay partial; the copy keeps to what is known */ }
  const facts: Facts = {
    purpose: P.label, country: geo.country || 'US', state: geo.state, stateName: law.n,
    city: geo.city || place.city || '', county: geo.county || place.county || '', zip: geo.zip || place.zip || '',
    place: placeLabel({ ...geo, city: geo.city || place.city }, law.n), lat: Number.isFinite(place.lat) ? place.lat : null, lng: Number.isFinite(place.lng) ? place.lng : null,
    firmsInState: inState, firmsNearby: nearby,
  };
  if (geo.state) Object.assign(facts, { regionCode: `${facts.country}-${geo.state}`, surveySystem: surveySystem(geo.state) });
  if (wait) facts.wait = wait;
  if (P.law === 'ap' && law.ap) Object.assign(facts, { adversePossessionYears: law.ap, adversePossessionNote: law.an || '' });
  if (P.law && law.fc) Object.assign(facts, { fenceLawCitation: law.fc, fenceLawSummary: law.fs, ...(P.law === 'fence' ? { fenceLawSource: law.fu } : {}) });
  const today = new Date().toISOString().slice(0, 10);
  if (P.audience !== 'seeker') {
    const d = await demandFor(geo.state, geo.county || facts.county, P.audience === 'owner' ? P.projectType : undefined).catch(() => null);
    if (d && d.searches >= 10) facts.demand = { ...d, days: 90, asOf: today, scope: geo.county || facts.county ? `${facts.county || geo.county} County, ${geo.state}` : facts.stateName };
  }
  if (P.audience === 'owner' && geo.state && P.projectType && P.projectType !== 'not_sure') {
    const q = await quotes(geo.state, P.projectType);
    if (q.n >= 5 && q.low && q.mid && q.high) facts.price = { n: q.n, low: q.low, mid: q.mid, high: q.high, asOf: today };
  }
  if (P.audience === 'seeker' || P.audience === 'recruiter') {
    const js = await jobsFor(geo.state, P.roles).catch(() => []);
    if (js.length) facts.jobs = { count: js.length, titles: [...new Set(js.map(j => j.title))].slice(0, 6), asOf: today };
  }
  return facts;
}

export interface SwarmInput { purpose: string; layout: Layout; template: string; geo: Geo; toolTitle?: string; notes?: string; siblings?: { text: string; facts?: Facts }[] }
export interface SwarmResult { page: PageBody; slug: string }

function toBlocksFrom(types: BlockType[], ai: any, nums: Set<string>, prev?: Block[]): Block[] {
  return types.map(type => {
    const old = prev?.find(b => b.type === type);
    return { id: old?.id || blockId(), type, d: cleanBlock(type, ai?.[type] || {}, nums, type === 'resources' ? old?.d : undefined) };
  });
}
const byType = (blocks: Block[]) => Object.fromEntries(blocks.filter(b => Object.keys(BLOCK_INFO[b.type].shape).length).map(b => [b.type, b.d]));

/** Runs every agent; `onStep(i, summary)` reports progress. Throws with the failing agent's name. */
export async function runSwarm(input: SwarmInput, onStep: (i: number, summary: string) => void, stopped: () => boolean): Promise<SwarmResult> {
  const P = purposeOf(input.purpose);
  const L = LAYOUTS[input.layout] || LAYOUTS.classic;
  const types = recipeFor(input.layout, P.audience).filter(t => t !== 'tool' || input.toolTitle);
  const st: any = {};
  const brief = () => `PURPOSE: ${P.label}\nAUDIENCE: ${P.who}\nLAYOUT: ${L.label}. ${LAYOUT_HINT[input.layout]}\nPLACE: ${st.facts?.place || placeLabel(input.geo)}\n${input.toolTitle ? `FEATURED FREE TOOL: ${input.toolTitle}\n` : ''}${input.notes ? `ADMIN NOTES: ${input.notes}\n` : ''}BRAND: Surveyor Scout, a directory and jobs site for land surveying that connects property owners with licensed surveyors and surveyors with work.`;
  const steps: (() => Promise<string>)[] = [
    async () => {
      const f: Facts = st.facts = await research(input.purpose, input.geo);
      st.nums = allowedNumbers(f);
      return [f.firmsInState ? `${f.firmsInState} firms list ${f.stateName}` : '', f.firmsNearby ? `${f.firmsNearby} serve ${f.place}` : '', f.demand ? `${f.demand.searches} searches in 90 days` : '',
        f.jobs ? `${f.jobs.count} open jobs` : '', f.adversePossessionYears ? `adverse possession ${f.adversePossessionYears} yrs` : '', f.fenceLawCitation || ''].filter(Boolean).join('; ') || 'Little local data; the copy stays general.';
    },
    async () => {
      const o = await ask('You map search intent. From the purpose, audience, place and FACTS (including any demand numbers), list the 5 to 8 questions these readers most often type into a search engine or ask an AI assistant, most common first, phrased naturally with the place where it fits. Reply with JSON only: {"questions":[""]}', `${brief()}\nFACTS: ${JSON.stringify(st.facts)}`);
      st.questions = (o.questions || []).slice(0, 8).map((x: unknown) => str(x, 160)).filter(Boolean);
      return st.questions[0] ? `Top question: ${st.questions[0]}` : 'No questions.';
    },
    async () => {
      const o = await ask('You are a conversion strategist for landing pages. Reply with JSON only: {"angle":"","promise":"","objections":["",""],"primaryKeyword":"","tone":""}', `${brief()}\nQUESTIONS: ${JSON.stringify(st.questions)}\nFACTS: ${JSON.stringify(st.facts)}`);
      st.strategy = { angle: str(o.angle, 200), promise: str(o.promise, 200), primaryKeyword: str(o.primaryKeyword, 80), objections: (o.objections || []).slice(0, 4).map((x: unknown) => str(x, 160)), tone: str(o.tone, 80) };
      return `Angle: ${st.strategy.angle}`;
    },
    async () => {
      const o = await ask(`You are a landing page copywriter. Write every section of this JSON shape and reply with JSON only: {"blocks":${shapeOf(types)}}\nAnswer the QUESTIONS in the FAQ (and the answer block, if present).\n${rules(input.purpose)}`, `${brief()}\nSTRATEGY: ${JSON.stringify(st.strategy)}\nQUESTIONS: ${JSON.stringify(st.questions)}\nFACTS: ${JSON.stringify(st.facts)}`);
      st.blocks = toBlocksFrom(types, o.blocks || o, st.nums);
      return `Headline: “${st.blocks.find((b: Block) => b.type === 'hero')?.d.headline || ''}”`;
    },
    async () => {
      const hero = st.blocks.find((b: Block) => b.type === 'hero')?.d || {};
      const o = await ask('You are a local SEO specialist. Reply with JSON only: {"title":"","description":"","keywords":["",""]}. Title under 60 characters and includes the place. Description 140-160 characters, answers the main question directly.', `${brief()}\nPRIMARY KEYWORD: ${st.strategy.primaryKeyword}\nQUESTIONS: ${JSON.stringify(st.questions)}\nHEADLINE: ${hero.headline}`);
      st.meta = { title: str(o.title, 70), description: str(o.description, 180), keywords: (o.keywords || []).slice(0, 8).map((x: unknown) => str(x, 50)) } as Meta;
      st.slug = slugFor(input.purpose, input.geo);
      return `Search title: ${st.meta.title}`;
    },
    async () => {
      const r = await factCheck(st.blocks, st.facts, input.purpose);
      st.blocks = r.blocks; st.issues = r.issues;
      return r.issues.length ? `Fixed ${r.issues.length}: ${r.issues[0]}` : 'No problems found.';
    },
    async () => {
      const sib = input.siblings || [];
      st.uniqueness = sib.length ? maxOverlap(pageText(st.blocks), st.facts, sib) : 0;
      if (st.uniqueness > 0.6) {
        const o = await ask(`Your page reads too much like other pages on this site for different places. Rewrite it so every section is specific to this place and purpose, using FACTS (law, survey system, local numbers, county). Keep the same JSON shape. Reply with JSON only: {"blocks":${shapeOf(types)}}\n${rules(input.purpose)}`, `${brief()}\nFACTS: ${JSON.stringify(st.facts)}\nPAGE: ${JSON.stringify(byType(st.blocks))}`);
        st.blocks = toBlocksFrom(types, o.blocks || o, st.nums, st.blocks);
        st.uniqueness = maxOverlap(pageText(st.blocks), st.facts, sib);
      }
      return sib.length ? `${Math.round(st.uniqueness * 100)}% shared with the closest of ${sib.length} sibling page${sib.length === 1 ? '' : 's'}.` : 'No sibling pages to compare.';
    },
    async () => {
      const o = await ask(`You are the senior editor. Tighten the copy for clarity and conversion, keep every fact as is, keep the same JSON shape, and score the page 1-10. Reply with JSON only: {"score":0,"notes":"","blocks":${shapeOf(types)}}\n${rules(input.purpose)}`, `${brief()}\nSTRATEGY: ${JSON.stringify(st.strategy)}\nFACTS: ${JSON.stringify(st.facts)}\nPAGE: ${JSON.stringify(byType(st.blocks))}`);
      if (o.blocks) st.blocks = toBlocksFrom(types, o.blocks, st.nums, st.blocks);
      st.review = { score: Math.min(Math.max(Number(o.score) || 0, 0), 10), notes: str(o.notes, 400) };
      return `Score ${st.review.score}/10. ${st.review.notes}`;
    },
  ];
  for (let i = 0; i < steps.length; i++) {
    if (stopped()) throw new Error('Stopped');
    try { onStep(i, await steps[i]()); }
    catch (e: any) { throw new Error(`${AGENTS[i].label}: ${e?.message || e}`); }
  }
  return {
    page: { blocks: st.blocks, meta: st.meta, facts: st.facts, strategy: st.strategy, review: st.review, issues: st.issues || [], questions: st.questions, checked: true, uniqueness: st.uniqueness },
    slug: st.slug,
  };
}

/** Fact checker: code removes unsupported numbers and banned claims, then the AI removes unsupported claims. */
export async function factCheck(blocks: Block[], facts: Facts | undefined, purpose: string): Promise<{ blocks: Block[]; issues: string[] }> {
  const nums = allowedNumbers(facts);
  const map = Object.fromEntries(blocks.filter(b => Object.keys(BLOCK_INFO[b.type].shape).length).map(b => [b.id, { type: b.type, ...b.d }]));
  const o = await ask(`You are a fact checker for a land-surveying site. Compare PAGE to FACTS. Remove or soften any claim not supported by FACTS: invented numbers, laws, deadlines, prices, pay, guarantees, reviews, firm names, partnerships, or legal advice. Keep everything else unchanged, including keys and "type". Reply with JSON only: {"issues":[""],"page":{}} where page has the same keys as PAGE.\n${rules(purpose)}`,
    `FACTS: ${JSON.stringify(facts || {})}\nPAGE: ${JSON.stringify(map)}`);
  const out = blocks.map(b => (map[b.id] ? { ...b, d: cleanBlock(b.type, o.page?.[b.id] || b.d, nums, b.d) } : b));
  return { blocks: out, issues: (o.issues || []).slice(0, 10).map((x: unknown) => str(x, 240)).filter(Boolean) };
}

/** True when admin-typed text would have been cut by the fact rules, so the page needs a fresh fact check. */
export const needsCheck = (text: string, facts?: Facts) => { const t = text.trim(); return !!t && (guard(t) !== t || checkNumbers(t, allowedNumbers(facts)) !== t); };

/** The Editor applies one instruction to the whole page. */
export async function editPage(blocks: Block[], facts: Facts | undefined, purpose: string, instruction: string): Promise<{ blocks: Block[]; summary: string }> {
  const nums = allowedNumbers(facts);
  const map = Object.fromEntries(blocks.filter(b => Object.keys(BLOCK_INFO[b.type].shape).length).map(b => [b.id, { type: b.type, ...b.d }]));
  const o = await ask(`You are the editor of a landing page. Apply the INSTRUCTION to PAGE, change only what it asks, keep every key and "type", and reply with JSON only: {"summary":"","page":{}} where page has the same keys as PAGE.\n${rules(purpose)}`,
    `INSTRUCTION: ${instruction}\nFACTS: ${JSON.stringify(facts || {})}\nPAGE: ${JSON.stringify(map)}`);
  return { blocks: blocks.map(b => (o.page?.[b.id] ? { ...b, d: cleanBlock(b.type, o.page[b.id], nums, b.d) } : b)), summary: str(o.summary, 300) };
}

/** Writes (or rewrites) one block in the context of the rest of the page. */
export async function writeBlock(type: BlockType, ctx: { purpose: string; facts?: Facts; blocks: Block[]; instruction?: string; current?: Record<string, any> }): Promise<Record<string, any>> {
  const shape = BLOCK_INFO[type].shape;
  if (!Object.keys(shape).length) return ctx.current || {};
  const P = purposeOf(ctx.purpose);
  const o = await ask(`You write one section of a landing page. Reply with JSON only in this shape: ${JSON.stringify(shape)}\n${rules(ctx.purpose)}`,
    `PURPOSE: ${P.label}\nAUDIENCE: ${P.who}\nPLACE: ${ctx.facts?.place || ''}\nSECTION: ${BLOCK_INFO[type].label}\n${ctx.instruction ? `INSTRUCTION: ${ctx.instruction}\n` : ''}${ctx.current ? `CURRENT: ${JSON.stringify(ctx.current)}\n` : ''}REST OF PAGE: ${JSON.stringify(byType(ctx.blocks.filter(b => b.type !== type)))}\nFACTS: ${JSON.stringify(ctx.facts || {})}`);
  return cleanBlock(type, o, allowedNumbers(ctx.facts), ctx.current);
}

/** Ideas for the generator form before anything is generated. */
export async function suggestFor(purpose: string, geo: Geo, notes: string): Promise<{ headlines: string[]; layout: Layout; radiusMi: number; notes: string[] }> {
  const P = purposeOf(purpose);
  const facts = await research(purpose, geo).catch(() => null);
  const fits = Object.entries(LAYOUTS).filter(([, l]) => l.for.includes(P.audience)).map(([id]) => id);
  const o = await ask(`You advise on a landing page before it is written. Reply with JSON only: {"headlines":["","",""],"layout":"","radiusMi":0,"notes":["",""]}. layout is one of ${JSON.stringify(fits)}. radiusMi is 0 (just this place) or 5, 10, 25 or 50 for how far firms usually travel here. notes are 2-3 short angles to tell the writer. ${rules(purpose)}`,
    `PURPOSE: ${P.label}\nAUDIENCE: ${P.who}\nPLACE: ${facts?.place || placeLabel(geo)}\nADMIN NOTES: ${notes}\nFACTS: ${JSON.stringify(facts || {})}`);
  return {
    headlines: (o.headlines || []).slice(0, 3).map((x: unknown) => guard(str(x, 90))).filter(Boolean),
    layout: (fits.includes(o.layout) ? o.layout : P.layout) as Layout,
    radiusMi: [0, 5, 10, 25, 50].includes(Number(o.radiusMi)) ? Number(o.radiusMi) : 0,
    notes: (o.notes || []).slice(0, 3).map((x: unknown) => guard(str(x, 160))).filter(Boolean),
  };
}
