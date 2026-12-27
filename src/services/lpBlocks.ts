/* Landing pages v2: typed blocks, audiences, purposes, layouts, and the checks that run before a page can publish.
   Pure data and functions (no DOM, no network) so they run in the browser and in node tests alike. */

export type BlockType =
  | 'hero' | 'answer' | 'law' | 'steps' | 'comparison' | 'faq' | 'stats' | 'localFirms' | 'jobsList'
  | 'perks' | 'tool' | 'lead' | 'onboard' | 'resources' | 'trust' | 'cta' | 'priceRange';
export interface Block { id: string; type: BlockType; hidden?: boolean; d: Record<string, any> }

export type Audience = 'owner' | 'firm' | 'seeker' | 'vendor' | 'recruiter';

/** What the AI writes for each block (empty strings are filled in). Blocks without a shape take their content from data. */
export const BLOCK_INFO: Record<BlockType, { label: string; shape: Record<string, unknown> }> = {
  hero: { label: 'Hero', shape: { eyebrow: '', headline: '', subhead: '', cta: '' } },
  answer: { label: 'Direct answer', shape: { q: '', a: '' } },
  law: { label: 'State law', shape: { title: '', body: '' } },
  steps: { label: 'Steps', shape: { title: '', items: [{ title: '', body: '' }] } },
  comparison: { label: 'Comparison table', shape: { title: '', rows: [{ name: '', what: '', when: '' }] } },
  faq: { label: 'FAQ', shape: { title: '', items: [{ q: '', a: '' }] } },
  stats: { label: 'Local numbers', shape: { title: '' } },
  localFirms: { label: 'Firms near this place', shape: { title: '', subhead: '' } },
  jobsList: { label: 'Open jobs', shape: { title: '', subhead: '' } },
  perks: { label: 'Benefits', shape: { title: '', items: [{ title: '', body: '' }] } },
  tool: { label: 'Featured tool', shape: {} },
  lead: { label: 'Quote request form', shape: { title: '', subhead: '', button: '' } },
  onboard: { label: 'Sign-up call to action', shape: { title: '', subhead: '', button: '' } },
  resources: { label: 'Local resources (links)', shape: { title: '' } },
  trust: { label: 'Trust and review', shape: { title: '' } },
  cta: { label: 'Closing call to action', shape: { headline: '', body: '', button: '' } },
  priceRange: { label: 'Typical quotes (real, anonymized)', shape: { title: '' } },
};

/** Where each audience goes. Property owners get the quote form; everyone else goes to the app flow that already exists for them. */
export const AUDIENCES: Record<Audience, { label: string; path?: string; button?: string; second?: { path: string; label: string } }> = {
  owner: { label: 'Property owners' },
  firm: { label: 'Land Surveyors United members: firm owners', path: '/list', button: 'List or claim your firm' },
  seeker: { label: 'Land Surveyors United members: job seekers', path: '/jobs', button: 'Browse jobs', second: { path: '/my-jobs', label: 'Set up job alerts' } },
  vendor: { label: 'Vendors', path: '/join/vendors', button: 'Apply as a vendor' },
  recruiter: { label: 'Recruiters', path: '/join/recruiters', button: 'Apply as a recruiter' },
};

export interface Purpose {
  label: string; audience: Audience; who: string; slugWord: string; layout: Layout;
  projectType?: string; law?: 'ap' | 'fence'; roles?: string; path?: string; button?: string; legacy?: boolean; national?: boolean;
}
const O = (label: string, slugWord: string, projectType: string, who: string, law?: 'ap' | 'fence', layout: Layout = 'quote-funnel'): Purpose =>
  ({ label, slugWord, projectType, who, law, layout, audience: 'owner' });

export const PURPOSES: Record<string, Purpose> = {
  'property-lines': O('Find my property lines', 'property-lines', 'boundary', 'homeowners who want to know exactly where their lot lines and corners are', 'ap'),
  'boundary-dispute': O('Boundary dispute', 'boundary-dispute', 'dispute', 'homeowners in a disagreement with a neighbor about where the property line is', 'ap', 'classic'),
  'fence-install': O('Fence installation', 'fence-survey', 'fence', 'homeowners planning a new fence or wall near a property line', 'fence'),
  'hoa-fence': O('HOA fence or wall rules', 'hoa-fence', 'fence', 'homeowners in an HOA who need their fence or wall placed and approved correctly', 'fence', 'answer-sheet'),
  'buying-property': O('Buying or selling property', 'property-survey', 'purchase', 'buyers, sellers and their agents who want the lines confirmed before closing', 'ap'),
  'alta-survey': O('ALTA / commercial survey', 'alta-survey', 'commercial', 'commercial buyers, lenders and title companies who need an ALTA/NSPS survey', undefined, 'answer-sheet'),
  'plot-plan': O('Plot plan for a permit (pool, deck, addition)', 'plot-plan', 'build', 'owners adding a pool, deck, garage or addition who need a plot plan for the permit'),
  'topographic': O('Topographic survey', 'topo-survey', 'topo', 'owners, architects and engineers planning grading, drainage or design work'),
  'construction-staking': O('Construction staking', 'construction-staking', 'construction', 'builders and contractors who need layout and staking'),
  'elevation-certificate': O('Elevation certificate', 'elevation-certificate', 'flood', 'owners who need flood insurance or a FEMA elevation certificate', undefined, 'answer-sheet'),
  'lot-split': O('Lot split or subdivision', 'lot-split', 'split', 'landowners splitting, combining or subdividing parcels'),
  'easement': O('Easement or encroachment', 'easement-survey', 'boundary', 'owners dealing with an easement, a shared driveway or a structure over the line', 'ap', 'answer-sheet'),
  'inherited-land': O('Inherited land or estate', 'inherited-land', 'boundary', 'heirs and executors who need to know what land an estate includes before dividing or selling it', 'ap', 'answer-sheet'),
  'septic-well': O('Septic or well siting', 'septic-well-survey', 'build', 'rural owners siting a septic system or well who need setbacks measured'),
  'drone-mapping': O('Drone mapping', 'drone-mapping', 'topo', 'owners and developers who want aerial mapping of a site', undefined, 'classic'),
  'tool-gateway': O('Tool gateway', 'free-tool', 'not_sure', 'visitors arriving to use a free property tool', undefined, 'classic'),

  'lsu-firm-leads': { label: 'Get local survey requests', audience: 'firm', slugWord: 'surveyor-leads', layout: 'member-pitch', who: 'Land Surveyors United members who own or run a surveying firm and want more local work' },
  'lsu-firm-claim': { label: 'Claim your firm listing', audience: 'firm', slugWord: 'claim-firm', layout: 'member-pitch', who: 'Land Surveyors United members whose firm is listed but not yet claimed' },
  'lsu-firm-hiring': { label: 'Hire crew', audience: 'firm', slugWord: 'hire-surveyors', layout: 'member-pitch', who: 'Land Surveyors United members who own a firm and need to hire field or office staff', path: '/list?intent=job', button: 'Post a job' },

  'lsu-seeker': { label: 'Surveying jobs', audience: 'seeker', slugWord: 'surveying-jobs', layout: 'crew-call', who: 'Land Surveyors United members looking for their next surveying job' },
  'seeker-party-chief': { label: 'Party chief jobs', audience: 'seeker', slugWord: 'party-chief-jobs', layout: 'crew-call', roles: 'party chief|crew chief|field', who: 'party chiefs and crew chiefs looking for field work' },
  'seeker-cad': { label: 'CAD / survey tech jobs', audience: 'seeker', slugWord: 'survey-tech-jobs', layout: 'crew-call', roles: 'cad|technician|tech|drafter', who: 'CAD drafters and survey technicians' },
  'seeker-pls': { label: 'Licensed surveyor (PLS) jobs', audience: 'seeker', slugWord: 'pls-jobs', layout: 'crew-call', roles: 'pls|licensed|professional land surveyor|project surveyor|manager', who: 'licensed professional land surveyors' },
  'seeker-sit': { label: 'Surveyor-in-training jobs', audience: 'seeker', slugWord: 'sit-jobs', layout: 'crew-call', roles: 'in training|sit|lsit|instrument|rod|entry', who: 'surveyors in training and people starting out in surveying' },

  'vendor-general': { label: 'Sell to surveyors', audience: 'vendor', slugWord: 'sell-to-surveyors', layout: 'partner-deck', national: true, who: 'companies that sell equipment, software or services to surveying firms' },
  'vendor-gnss': { label: 'GNSS / total station vendors', audience: 'vendor', slugWord: 'gnss-vendors', layout: 'partner-deck', national: true, who: 'dealers of GNSS receivers, total stations and data collectors' },
  'vendor-drones': { label: 'Drone and scanner vendors', audience: 'vendor', slugWord: 'drone-vendors', layout: 'partner-deck', national: true, who: 'sellers of survey drones, lidar and 3D scanners' },
  'vendor-software': { label: 'Survey software vendors', audience: 'vendor', slugWord: 'software-vendors', layout: 'partner-deck', national: true, who: 'makers of CAD, COGO, field and office software for surveyors' },
  'vendor-safety': { label: 'Safety gear and rentals', audience: 'vendor', slugWord: 'safety-vendors', layout: 'partner-deck', national: true, who: 'sellers of safety apparel, field supplies and equipment rentals' },
  'recruiter-onboarding': { label: 'Recruit surveyors', audience: 'recruiter', slugWord: 'recruit-surveyors', layout: 'partner-deck', national: true, who: 'recruiters and staffing agencies who place surveying staff' },

  // Old pages only. Its quote form used to turn job seekers into survey requests; it now sends them to jobs.
  'surveyor-recruiting': { label: 'Recruit surveyors (old)', audience: 'seeker', slugWord: 'surveying-jobs', layout: 'crew-call', legacy: true, who: 'licensed surveyors, party chiefs and survey technicians looking for their next job' },
};
export const purposeOf = (id: string): Purpose => PURPOSES[id] || PURPOSES['tool-gateway'];

export type Layout = 'classic' | 'quote-funnel' | 'answer-sheet' | 'crew-call' | 'member-pitch' | 'partner-deck';
export const LAYOUTS: Record<Layout, { label: string; blurb: string; for: Audience[]; recipe: BlockType[] }> = {
  classic: { label: 'Classic', blurb: 'The original order: law and steps, then the form.', for: ['owner'], recipe: ['hero', 'law', 'steps', 'stats', 'tool', 'lead', 'faq', 'cta'] },
  'quote-funnel': { label: 'Quote Funnel', blurb: 'Address box up top, real local firms, short form.', for: ['owner'], recipe: ['hero', 'stats', 'priceRange', 'localFirms', 'steps', 'tool', 'lead', 'faq', 'trust'] },
  'answer-sheet': { label: 'Answer Sheet', blurb: 'Question as the headline, a direct answer, comparison, sources.', for: ['owner'], recipe: ['hero', 'answer', 'priceRange', 'comparison', 'law', 'steps', 'faq', 'lead', 'resources', 'trust'] },
  'crew-call': { label: 'Crew Call', blurb: 'Open jobs first, then alerts.', for: ['seeker'], recipe: ['hero', 'stats', 'jobsList', 'perks', 'onboard', 'faq'] },
  'member-pitch': { label: 'Member Pitch', blurb: 'Their own area\'s demand, then claim in two steps.', for: ['firm'], recipe: ['hero', 'stats', 'perks', 'steps', 'onboard', 'faq', 'trust'] },
  'partner-deck': { label: 'Partner Deck', blurb: 'Audience size, benefits, apply.', for: ['vendor', 'recruiter'], recipe: ['hero', 'stats', 'perks', 'steps', 'onboard', 'faq'] },
};
export const LOOKS: { id: string; label: string; blurb: string }[] = [
  { id: 'field-report', label: 'Field Report', blurb: 'Navy and gold, document feel.' },
  { id: 'map-first', label: 'Map First', blurb: 'Dark, with a map of the place behind the hero.' },
  { id: 'neighborly', label: 'Neighborly', blurb: 'Warm and light, sticky bar on phones.' },
];

export const OWNER_ONLY: BlockType[] = ['lead', 'tool', 'localFirms', 'law', 'priceRange'];
/** Blocks an audience can't use: only property owners get the quote form and the featured tool. */
export function recipeFor(layout: Layout, audience: Audience): BlockType[] {
  const r = (LAYOUTS[layout] || LAYOUTS.classic).recipe;
  if (audience === 'owner') return r.filter(t => t !== 'onboard' && t !== 'jobsList');
  return r.map(t => (t === 'lead' ? 'onboard' : t)).filter(t => !OWNER_ONLY.includes(t));
}
export const defaultLayout = (purpose: string): Layout => purposeOf(purpose).layout;

/* ---- Countries (only the US has data today) ---- */
export const COUNTRIES = [
  { code: 'US', name: 'United States', ready: true, region: 'State' },
  { code: 'CA', name: 'Canada', ready: false, region: 'Province' },
  { code: 'AU', name: 'Australia', ready: false, region: 'State' },
  { code: 'GB', name: 'United Kingdom', ready: false, region: 'Nation' },
  { code: 'IE', name: 'Ireland', ready: false, region: 'County' },
  { code: 'NZ', name: 'New Zealand', ready: false, region: 'Region' },
];

/** States surveyed by metes and bounds rather than the Public Land Survey System. */
const METES = new Set(['CT', 'DE', 'GA', 'HI', 'KY', 'ME', 'MD', 'MA', 'NH', 'NJ', 'NY', 'NC', 'PA', 'RI', 'SC', 'TN', 'TX', 'VT', 'VA', 'WV']);
export const surveySystem = (state: string) => (!state ? '' : METES.has(state) ? 'metes and bounds' : 'the Public Land Survey System (township and range)');

/* ---- Page data ---- */
export interface Geo { country?: string; state: string; county?: string; city?: string; zip?: string }
export interface GeoOpts { radiusMi: number; coords: boolean; wikidata: string }
export interface Facts {
  purpose: string; country?: string; state: string; stateName: string; city: string; county: string; zip: string; place: string;
  lat: number | null; lng: number | null; firmsInState: number; firmsNearby: number;
  adversePossessionYears?: number; adversePossessionNote?: string; fenceLawCitation?: string; fenceLawSummary?: string; fenceLawSource?: string;
  surveySystem?: string; regionCode?: string;
  demand?: { searches: number; noCoverage: number; days: number; asOf: string; scope: string };
  wait?: { medianDays: number; firms: number };
  jobs?: { count: number; titles: string[]; asOf: string };
  /** Anonymized quotes from Surveyor Scout (only when at least 5 quotes from 3 firms exist). */
  price?: { n: number; low: number; mid: number; high: number; asOf: string };
}
export interface Meta { title: string; description: string; keywords: string[] }
export interface PageBody {
  blocks?: Block[]; meta?: Meta; facts?: Facts; strategy?: { angle: string; promise: string; primaryKeyword: string };
  review?: { score: number; notes: string }; issues?: string[]; questions?: string[];
  checked?: boolean; uniqueness?: number;
  /** v1 pages kept their copy in one fixed shape; it is converted to blocks when read. */
  copy?: any;
}
export interface PageDraft { page: PageBody; template: string; layout: Layout; geoOpts?: GeoOpts; reviewer?: string }

/** The draft to store: blocks, meta and the check flags always; other page fields only when they differ from the published page. */
export function draftOf(w: { page: PageBody; template: string; layout: Layout; geoOpts: GeoOpts; reviewer: string }, published: PageBody): PageDraft {
  const page: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(w.page)) {
    if (k === 'copy' || v === undefined) continue;
    if (k === 'blocks' || k === 'meta' || k === 'checked' || k === 'uniqueness' || JSON.stringify(v) !== JSON.stringify((published as any)[k])) page[k] = v;
  }
  return { page: page as PageBody, template: w.template, layout: w.layout, geoOpts: w.geoOpts, reviewer: w.reviewer };
}

let n = 0;
export const blockId = () => `b${Date.now().toString(36)}${(n++).toString(36)}`;

const V1_ORDER: Record<string, BlockType[]> = {
  'field-report': ['hero', 'law', 'steps', 'stats', 'tool', 'lead', 'faq', 'cta'],
  'map-first': ['hero', 'tool', 'stats', 'steps', 'lead', 'faq'],
  neighborly: ['hero', 'steps', 'tool', 'faq', 'law', 'lead', 'cta'],
};
/** Turns a v1 page (fixed `copy`) into blocks, and swaps the quote form for the right sign-up on non-owner pages. */
export function toBlocks(body: PageBody, template: string, purpose: string): Block[] {
  const audience = purposeOf(purpose).audience;
  let blocks: Block[] = body.blocks
    ? body.blocks
    : body.copy
      ? (V1_ORDER[template] || V1_ORDER['field-report']).map((type, i) => ({ id: `v1${i}`, type, d: { ...(body.copy[type] || {}) } }))
      : [];
  if (audience !== 'owner') blocks = blocks.map(b => (b.type === 'lead' ? { ...b, type: 'onboard' as BlockType } : b)).filter(b => !OWNER_ONLY.includes(b.type));
  return blocks;
}

/** The page as it should render: blocks, layout and look, using the admin's draft when asked. */
export function view(item: { purpose: string; template: string; layout?: Layout; page: PageBody; draft?: PageDraft | null; geoOpts?: GeoOpts; reviewer?: string }, useDraft = false) {
  // A draft stores only what differs from the published page, so its page is laid over the published one.
  const src = useDraft && item.draft ? { ...item.draft, page: { ...item.page, ...item.draft.page } } : { page: item.page, template: item.template, layout: item.layout || 'classic', geoOpts: item.geoOpts, reviewer: item.reviewer };
  return {
    page: { ...src.page, blocks: toBlocks(src.page, src.template, item.purpose) },
    template: LOOKS.some(l => l.id === src.template) ? src.template : 'field-report',
    layout: (LAYOUTS[src.layout as Layout] ? src.layout : 'classic') as Layout,
    geoOpts: src.geoOpts || { radiusMi: 0, coords: true, wikidata: '' },
    reviewer: src.reviewer || '',
  };
}

/** The headline numbers a page shows, chosen per audience. Shared by the app and the crawlable site. */
export function statsFor(purpose: string, facts?: Facts | null): { n: number; label: string }[] {
  if (!facts) return [];
  const a = purposeOf(purpose).audience, st = facts.stateName;
  return [
    { n: facts.firmsInState, label: `surveying firms listed in ${st}`, show: a !== 'seeker' || !facts.jobs },
    { n: facts.firmsNearby, label: `serve ${facts.place}`, show: a === 'owner' },
    { n: facts.wait?.medianDays || 0, label: `days: typical wait firms report here (${facts.wait?.firms} firms)`, show: a === 'owner' },
    { n: facts.demand?.searches || 0, label: `searches for surveyors in ${facts.demand?.scope}, last 90 days`, show: a !== 'seeker' },
    { n: facts.demand?.noCoverage || 0, label: 'of those found no surveyor covering the area', show: a === 'firm' || a === 'vendor' },
    { n: facts.jobs?.count || 0, label: `open surveying jobs${facts.state ? ` in ${st}` : ''}`, show: a === 'seeker' || a === 'recruiter' },
  ].filter(x => x.show && x.n > 0).slice(0, 3);
}
export const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/* ---- Text safety ---- */
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/);
/** Drops sentences with invented prices, percentages, guarantees or reviews. */
export const guard = (t: string) => sentences(t).filter(s => !/\$\s?\d|\d\s?%|\bguarantee|\btestimonial|\b(?:5|five)[- ]star\b/i.test(s)).join(' ').trim();
/** Every number on a page must come from the researched facts (1–10 are allowed for counting words like "3 steps"). */
export function allowedNumbers(facts?: Facts | null): Set<string> {
  const set = new Set(Array.from({ length: 10 }, (_, i) => String(i + 1)));
  for (const m of JSON.stringify(facts || {}).matchAll(/\d[\d,]*/g)) { set.add(m[0]); set.add(m[0].replace(/,/g, '')); }
  return set;
}
export const checkNumbers = (t: string, ok: Set<string>) =>
  sentences(t).filter(s => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].every(m => ok.has(m[0]) || ok.has(m[0].replace(/,/g, '')))).join(' ').trim();

const str = (v: unknown, max: number) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const LIMITS: Record<string, number> = { eyebrow: 80, headline: 120, subhead: 320, cta: 40, button: 40, title: 120, body: 900, q: 160, a: 700, name: 80, what: 220, when: 220, label: 120 };
const BUTTONS = new Set(['cta', 'button']);

/** Cleans one block's AI output to its shape. `nums` enforces the number rule. Links (resources) are never taken from AI. */
export function cleanBlock(type: BlockType, raw: any, nums?: Set<string>, keep?: Record<string, any>): Record<string, any> {
  const shape = BLOCK_INFO[type]?.shape || {};
  const txt = (k: string, v: unknown) => {
    const s = str(v, LIMITS[k] || 300);
    if (BUTTONS.has(k)) return s;
    const g = guard(s);
    return nums ? checkNumbers(g, nums) : g;
  };
  const out: Record<string, any> = { ...(keep || {}) };
  for (const [k, def] of Object.entries(shape)) {
    const v = raw?.[k];
    if (Array.isArray(def)) {
      const fields = Object.keys((def as any[])[0] || {});
      const max = type === 'faq' ? 6 : type === 'comparison' ? 6 : 5;
      out[k] = (Array.isArray(v) ? v : []).slice(0, max)
        .map((x: any) => Object.fromEntries(fields.map(f => [f, txt(f, x?.[f])])))
        .filter((x: any) => fields.every(f => x[f]));
    } else out[k] = txt(k, v);
  }
  if (type === 'resources') out.items = Array.isArray(keep?.items) ? keep!.items : [];
  return out;
}

/** All visible words on a page, for word counts and uniqueness. */
export function pageText(blocks: Block[]): string {
  const parts: string[] = [];
  const walk = (v: unknown) => { if (typeof v === 'string') parts.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => k !== 'url' && walk(x)); };
  blocks.filter(b => !b.hidden).forEach(b => walk(b.d));
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** Share of this page's 5-word phrases that also appear on a sibling page, with place names removed (0–1). */
export function overlap(a: string, b: string, places: string[]): number {
  const norm = (t: string) => {
    let s = ` ${t.toLowerCase()} `;
    for (const p of places.filter(x => x && x.length > 1)) s = s.split(` ${p.toLowerCase()}`).join(' {place}');
    return s.replace(/[^a-z{}\s]/g, ' ').split(/\s+/).filter(Boolean);
  };
  const grams = (w: string[]) => { const g = new Set<string>(); for (let i = 0; i + 5 <= w.length; i++) g.add(w.slice(i, i + 5).join(' ')); return g; };
  const A = grams(norm(a)), B = grams(norm(b));
  if (!A.size) return 0;
  let hit = 0; A.forEach(g => B.has(g) && hit++);
  return hit / A.size;
}
export const placeWords = (f?: Partial<Facts> | null) => [f?.city, f?.county ? `${f.county} county` : '', f?.county, f?.stateName, f?.state, f?.zip, f?.place].filter(Boolean) as string[];

export function maxOverlap(text: string, facts: Facts | undefined, siblings: { text: string; facts?: Facts }[]): number {
  return siblings.reduce((m, s) => Math.max(m, overlap(text, s.text, [...placeWords(facts), ...placeWords(s.facts)])), 0);
}

/** Facts that are specific to this place (state-level law counts once). */
export function localFactCount(f?: Facts | null, blocks: Block[] = []): number {
  if (!f) return 0;
  return [f.firmsNearby > 0, f.firmsInState > 0, f.lat != null, !!f.adversePossessionYears, !!f.fenceLawCitation, (f.demand?.searches || 0) >= 10,
    !!f.wait?.medianDays, (f.jobs?.count || 0) > 0, !!f.price, !!f.surveySystem, !!f.county, blocks.some(b => b.type === 'resources' && !b.hidden && b.d.items?.length)].filter(Boolean).length;
}

export interface GateCheck { label: string; ok: boolean; detail?: string }
export function qualityGate(p: { page: PageBody; reviewer?: string }, uniqueness: number | null): { ok: boolean; checks: GateCheck[] } {
  const blocks = p.page.blocks || [];
  const hero = blocks.find(b => b.type === 'hero' && !b.hidden);
  const local = localFactCount(p.page.facts, blocks);
  const checks: GateCheck[] = [
    { label: 'Has a headline', ok: !!hero?.d.headline },
    { label: 'Search title and description', ok: !!(p.page.meta?.title && p.page.meta?.description) },
    { label: 'At least 4 local facts', ok: local >= 4, detail: `${local} found` },
    { label: 'Fact check passed', ok: !!p.page.checked, detail: p.page.checked ? '' : 'Run the fact check after editing' },
    { label: 'Different enough from sibling pages', ok: uniqueness == null || uniqueness <= 0.6, detail: uniqueness == null ? 'No siblings' : `${Math.round(uniqueness * 100)}% shared` },
    { label: 'Reviewer named', ok: !!p.reviewer?.trim() },
  ];
  return { ok: checks.every(c => c.ok), checks };
}

/* ---- URLs and places ---- */
/** The crawlable public site (Vercel). Its apex redirects here, so this is the canonical host. */
export const SITE = 'https://www.surveyorscout.com';
export const stateDir = (state?: string) => (state || 'us').toLowerCase();
export const pageUrl = (slug: string, geo?: { state?: string }) => `${SITE}/survey/${stateDir(geo?.state)}/${slug}`;
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
/** Fixed formula, not AI: purpose word, place, state. */
export function slugFor(purpose: string, g: Geo): string {
  const word = purposeOf(purpose).slugWord;
  const place = g.city || (g.county ? `${g.county} county` : '') || g.zip || '';
  const tail = slugify(`${place} ${g.state || 'us'}`);
  return slugify(`${word.slice(0, Math.max(8, 39 - tail.length))} ${tail}`) || 'page';
}
export const placeLabel = (g: Geo, stateName?: string) =>
  !g.state ? 'the United States' : g.city ? `${g.city}, ${g.state}` : g.county ? `${g.county} County, ${g.state}` : g.zip ? `ZIP ${g.zip}, ${g.state}` : stateName || g.state;

/* ---- Structured data and geo meta ---- */
export function headFor(o: { url: string; purpose: string; page: PageBody; geoOpts: GeoOpts; reviewer: string; updatedAt?: string }) {
  const f = o.page.facts, P = purposeOf(o.purpose), meta = o.page.meta;
  const blocks = (o.page.blocks || []).filter(b => !b.hidden);
  const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Surveyor Scout', url: `${SITE}/` };
  const region = f?.state ? `${f.country || 'US'}-${f.state}` : f?.country || 'US';
  const chain: any[] = [];
  if (f?.state) chain.push({ '@type': 'State', name: f.stateName, address: { '@type': 'PostalAddress', addressRegion: f.state, addressCountry: f.country || 'US' } });
  if (f?.county) chain.push({ '@type': 'AdministrativeArea', name: `${f.county} County` });
  if (f?.city) chain.push({ '@type': 'City', name: f.city });
  const place: any = chain.length ? { ...chain[chain.length - 1] } : { '@type': 'Country', name: 'United States' };
  if (chain.length > 1) place.containedInPlace = chain[chain.length - 2];
  if (o.geoOpts.coords && f?.lat != null && f?.lng != null) place.geo = { '@type': 'GeoCoordinates', latitude: f.lat, longitude: f.lng };
  if (o.geoOpts.wikidata) place.sameAs = `https://www.wikidata.org/wiki/${o.geoOpts.wikidata}`;
  const area = o.geoOpts.radiusMi > 0 && f?.lat != null && f?.lng != null
    ? { '@type': 'GeoCircle', geoMidpoint: { '@type': 'GeoCoordinates', latitude: f.lat, longitude: f.lng }, geoRadius: Math.round(o.geoOpts.radiusMi * 1609.34) }
    : place;
  const crumbs = [{ name: 'Surveyor Scout', item: org.url }, { name: f?.state ? f.stateName : 'United States', item: `${SITE}/survey/${stateDir(f?.state)}` }, { name: meta?.title || P.label, item: o.url }];
  const ld: any[] = [
    org,
    {
      '@type': 'WebPage', url: o.url, name: meta?.title, description: meta?.description, inLanguage: 'en-US',
      ...(o.updatedAt ? { dateModified: o.updatedAt } : {}), ...(o.reviewer ? { reviewedBy: { '@type': 'Person', name: o.reviewer } } : {}),
      about: P.audience === 'owner' ? undefined : { '@type': 'Thing', name: P.label }, spatialCoverage: place,
    },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, ...(c.item ? { item: c.item } : {}) })) },
  ];
  if (P.audience === 'owner') ld.push({ '@type': 'Service', serviceType: P.label, provider: { '@id': `${SITE}/#org` }, areaServed: area, url: o.url });
  const faq = blocks.find(b => b.type === 'faq')?.d.items || [];
  if (faq.length) ld.push({ '@type': 'FAQPage', mainEntity: faq.map((x: any) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) });
  const steps = blocks.find(b => b.type === 'steps');
  if (steps?.d.items?.length) ld.push({ '@type': 'HowTo', name: steps.d.title, step: steps.d.items.map((x: any, i: number) => ({ '@type': 'HowToStep', position: i + 1, name: x.title, text: x.body })) });
  const metaTags: Record<string, string> = { 'geo.region': region };
  if (f?.place && f.state) metaTags['geo.placename'] = f.city || (f.county ? `${f.county} County` : f.stateName);
  if (o.geoOpts.coords && f?.lat != null && f?.lng != null) { metaTags.ICBM = `${f.lat}, ${f.lng}`; metaTags['geo.position'] = `${f.lat};${f.lng}`; }
  return { ld: { '@context': 'https://schema.org', '@graph': ld }, metaTags };
}
