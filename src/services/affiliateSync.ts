/**
 * Affiliate feed sync, run in the admin's browser.
 *
 * server.js has a hard 1 MB size cap, so it keeps only what must stay server-side: the credential, the guarded fetch
 * (verified HTTPS hosts, re-checked redirects, timeouts, size caps), storage, admin checks and the public visibility rules.
 * Everything here works on what the server returns: parse → validate → normalize permitted fields → relevance →
 * duplicates → stage (ingest). Nothing here ever sees a credential.
 */
import { US_STATES } from '../utils/usStates.ts';
import type { AffProvider } from './affiliateService.ts';

type Api = <T = any>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;

// ---------- Parsing (XML without DTDs or entities beyond the five built-ins; JSON) ----------
export const DEFAULT_MAP: Record<string, string> = {
  id: 'id|guid|jobid|job_id|referencenumber', title: 'title|jobtitle|job_title', company: 'company|company_name|employer|companyname',
  location: 'location|locations|formattedLocation', city: 'city', state: 'state|region', country: 'country', posted: 'date|updated|posted|date_posted|datePosted|pubDate',
  expires: 'expiration_date|expires|expiry|valid_through', url: 'url|link|apply_url|tracking_url|redirect_url', description: 'description|snippet|summary|content',
  requisition: 'requisition_id|requisitionid|req_id|reqid',
};
const decode = (s: string) => s.replace(/&(lt|gt|amp|quot|apos|#\d{1,7}|#x[0-9a-f]{1,6});/gi, (_all, e: string) => {
  const k = e.toLowerCase();
  if (k[0] === '#') { const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" } as Record<string, string>)[k];
});
interface XNode { tag: string; attrs: Record<string, string>; kids: XNode[]; text: string }
function attrs(s: string) {
  const out: Record<string, string> = {};
  for (const m of String(s || '').matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1]] = decode(m[2] ?? m[3] ?? '');
  return out;
}
export function parseXml(text: string, maxNodes = 300000): XNode {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('The XML declares a DOCTYPE or ENTITY. Entity declarations are refused for safety; ask the provider for a plain XML feed.');
  const root: XNode = { tag: '#root', attrs: {}, kids: [], text: '' }, stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/\s*([^\s>]+)\s*>|<([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)|</g;
  let m: RegExpExecArray | null, nodes = 0;
  while ((m = re.exec(text))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === m[2]) { stack.length = i; break; } }
    else if (m[3]) {
      if (++nodes > maxNodes) throw new Error('The XML has too many elements.');
      const node: XNode = { tag: m[3], attrs: attrs(m[4]), kids: [], text: '' };
      top.kids.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6]) top.text += decode(m[6]);
  }
  return root;
}
function toObj(node: XNode): any {
  const o: any = {}, groups: Record<string, any[]> = {};
  for (const [k, v] of Object.entries(node.attrs)) o[`@${k}`] = v;
  for (const kid of node.kids) (groups[kid.tag] ||= []).push(kid.kids.length || Object.keys(kid.attrs).length ? toObj(kid) : kid.text.trim());
  for (const [k, arr] of Object.entries(groups)) o[k] = arr.length === 1 ? arr[0] : arr;
  if (node.text.trim()) o['#text'] = node.text.trim();
  return o;
}
function xmlItems(root: XNode, tag?: string) {
  if (!tag) {
    const counts: Record<string, number> = {};
    const walk = (n: XNode, d: number) => { for (const k of n.kids) { counts[k.tag] = (counts[k.tag] || 0) + 1; if (d < 3) walk(k, d + 1); } };
    walk(root, 0);
    tag = ['job', 'item', 'entry', 'result', 'vacancy', 'posting', 'ad'].filter((t) => counts[t]).sort((a, b) => counts[b] - counts[a])[0];
    if (!tag) return { tag: null as string | null, items: [] as any[] };
  }
  const out: XNode[] = [], todo = [root];
  while (todo.length && out.length < 20000) {
    const n = todo.pop()!;
    for (let i = n.kids.length - 1; i >= 0; i--) { const k = n.kids[i]; if (k.tag === tag) out.push(k); else todo.push(k); }
  }
  return { tag, items: out.reverse().map(toObj) };
}
const getRaw = (obj: any, path: string) => { let v = obj; for (const p of path.split(/[./]/).filter(Boolean)) { if (v == null) return undefined; v = v[p]; } return v; };
export function getField(obj: any, path: string) {
  let v = obj;
  for (const part of path.split(/[./]/).filter(Boolean)) {
    if (v == null) return undefined;
    if (Array.isArray(v) && !/^\d+$/.test(part)) v = v[0];
    v = v?.[part];
  }
  if (Array.isArray(v)) v = v[0];
  if (v && typeof v === 'object' && '#text' in v) v = v['#text'];
  return v;
}
export function parseDoc(text: string, cfg: AffProvider['config']) {
  const format = cfg.format || (text.trimStart().startsWith('<') ? 'xml' : 'json');
  if (format === 'json') {
    let d: any;
    try { d = JSON.parse(text); } catch { throw new Error('The response is not valid JSON.'); }
    const items = cfg.itemsPath ? getRaw(d, cfg.itemsPath) : Array.isArray(d) ? d : d.jobs || d.results || d.items || d.data;
    return { format, items: Array.isArray(items) ? items : [], itemTag: null as string | null, cursor: cfg.pagination?.cursorPath ? getField(d, cfg.pagination.cursorPath) : null };
  }
  const { tag, items } = xmlItems(parseXml(text), cfg.itemTag || undefined);
  return { format, items, itemTag: tag, cursor: null };
}

// ---------- Normalizing ----------
const STATE_NAMES: Record<string, string> = Object.fromEntries(US_STATES.map((s) => [s.abbr.toUpperCase(), s.name]));
const STATE_BY_NAME: Record<string, string> = Object.fromEntries(US_STATES.map((s) => [s.name.toLowerCase(), s.abbr.toUpperCase()]));
export const stateName = (code: string) => STATE_NAMES[code] || code;
const text = (s: unknown, max: number) => decode(String(s ?? '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]*>/g, ' ')).replace(/[ \t\r\f\v]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, max);
export function stateCode(s: unknown) {
  const v = String(s || '').trim();
  if (/^[A-Za-z]{2}$/.test(v) && STATE_NAMES[v.toUpperCase()]) return v.toUpperCase();
  return STATE_BY_NAME[v.toLowerCase()] || '';
}
export function location(raw: unknown, city: unknown, state: unknown, country: unknown) {
  const t = text(raw, 160);
  let c = text(city, 80), st = stateCode(state);
  if (!st && t) {
    const parts = t.split(',').map((x) => x.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0 && !st; i--) {
      const code = stateCode(parts[i]) || stateCode(parts[i].split(/\s+/)[0]) || stateCode(parts[i].replace(/\s+\d{5}(-\d{4})?$/, ''));
      if (code) { st = code; if (!c && i > 0) c = parts[i - 1]; }
    }
    if (!st) st = stateCode(t);
  }
  const ctry = st ? 'US' : text(country, 40).toUpperCase().replace(/^(USA|UNITED STATES( OF AMERICA)?)$/, 'US');
  if (/^(US|USA)$/i.test(c) || stateCode(c)) c = '';
  const precision = c && st ? 'city' : st ? 'state' : 'unknown';
  return { city: c, region: st, country: ctry, precision, label: c && st ? `${c}, ${st}` : st ? `${stateName(st)} (statewide)` : t };
}
function isoDate(s: unknown) {
  if (!s) return '';
  const v = String(s).trim(), n = /^\d{10,13}$/.test(v) ? Number(v.length === 10 ? Number(v) * 1000 : v) : Date.parse(v);
  return Number.isFinite(n) && n > 0 ? new Date(n).toISOString() : '';
}

// Land-surveying relevance. Strong titles qualify alone; ambiguous "survey" titles need surveying context in the posting.
const EXCLUDE = /\b(quantity surveyor|cost surveyor|insurance (surveyor|inspector)|loss adjuster|building surveyor|chartered surveyor|property surveyor|damage surveyor|cargo surveyor|marine surveyor|survey (research|researcher|interviewer|analyst|methodologist|programmer)|customer survey|market research|field interviewer|telephone (survey|interviewer)|satisfaction survey|census enumerator)\b/i;
const GROUPS: [string, RegExp][] = [
  ['licensed', /\b(PLS|RPLS|PSM|P\.L\.S\.?|professional (land )?surveyor|registered (professional )?land surveyor|licensed (land )?surveyor)\b/i],
  ['field', /\b(party chief|crew chief|survey(ing)? (crew|party)|instrument (operator|person|man)|rod ?(person|man)|chain ?man|land survey(ing)? (tech|technician|field)|survey field tech)/i],
  ['office', /\b(survey(ing)? (cad|drafter|draftsman|drafting|coordinator|project manager|manager|department manager)|cad (tech|technician|drafter)[^.]{0,30}survey)/i],
  ['training', /\b(surveyor[- ]in[- ]training|L?SIT\b|hydrographic surveyor|geodetic surveyor|boundary surveyor|construction (staking|layout) surveyor|topographic surveyor)/i],
  ['licensed', /\bland surveyor/i],
];
const AMBIGUOUS = /\bsurvey(or|ors|ing)?\b/i;
const CONTEXT = /\b(boundary|alta|nsps|right[- ]of[- ]way|plat(s|ting)?\b|topographic|topo\b|staking|stake ?out|total station|gnss|rtk|cadastral|land survey|legal description|easement|monument|civil 3d|trimble|leica|benchmark)/i;
const ADJACENT = /\b(gis|geospatial|mapping|cartograph|photogrammetr|lidar|utility locat|locator|remote sensing)\b/i;
export function classify(title: string, description = '') {
  const all = `${title}\n${description.slice(0, 6000)}`;
  const strong = GROUPS.find(([, re]) => re.test(title));
  if (EXCLUDE.test(title) && !strong) return { relevance: 'rejected', group: null as string | null, reason: 'Unrelated kind of surveying (quantity, insurance, building, marine or research survey).' };
  if (strong) return { relevance: 'relevant', group: strong[0], reason: `Title matches ${strong[0]} surveying roles.` };
  if (AMBIGUOUS.test(title)) {
    if (EXCLUDE.test(all) && !CONTEXT.test(all)) return { relevance: 'rejected', group: null, reason: 'Ambiguous title; the posting describes an unrelated kind of survey.' };
    if (CONTEXT.test(all)) return { relevance: 'relevant', group: /\b(cad|draft|coordinator|manager)\b/i.test(title) ? 'office' : /\b(train|intern|apprentice)\b/i.test(title) ? 'training' : 'field', reason: 'Ambiguous title with land-surveying context in the posting.' };
    return { relevance: 'rejected', group: null, reason: 'Ambiguous "survey" title without land-surveying context (boundary, ALTA, staking, GNSS…).' };
  }
  if (ADJACENT.test(title)) return { relevance: 'adjacent', group: 'adjacent', reason: 'Adjacent GIS, mapping, geospatial or utility-locating role.' };
  if (GROUPS.some(([, re]) => re.test(all)) && CONTEXT.test(all) && /\b(tech|technician|drafter|chief|operator)\b/i.test(title)) return { relevance: 'relevant', group: 'field', reason: 'Surveying duties in the posting.' };
  return { relevance: 'rejected', group: null, reason: 'Not a surveying role.' };
}
export const norm = (s: unknown) => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/\b(inc|llc|l\.l\.c|ltd|corp|corporation|co|company|pllc|pc|p\.c|pa|p\.a|group|the)\b\.?/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const titleNorm = (s: unknown) => norm(s).replace(/\bsr\b/g, 'senior').replace(/\bjr\b/g, 'junior').replace(/\b(full time|part time|urgent|hiring|now)\b/g, '').replace(/\s+/g, ' ').trim();
export const dupKey = (employer: unknown, title: unknown, city: unknown, region: unknown) => `${norm(employer)}|${titleNorm(title)}|${norm(city)}|${region || ''}`;
export async function sha(s: string, bytes = 10) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, bytes).map((x) => x.toString(16).padStart(2, '0')).join('');
}
export interface Normalized {
  id: string; relevance: string; role: string | null; region: string | null; country: string; quality: number; postedAt: string | null; expiresAt: string | null;
  data: { title: string; employer: string; location: string; city: string; precision: string; excerpt: string; description: string; url: string; req: string; reason: string; ext: string; keys: { dup: string; req: string } };
  problems: string[];
}
export async function normalize(raw: any, p: AffProvider): Promise<Normalized> {
  const map = p.config.map || {};
  const g = (k: string) => {
    for (const alt of String(map[k] || DEFAULT_MAP[k] || '').split('|')) { if (!alt.trim()) continue; const v = getField(raw, alt.trim()); if (v != null && v !== '' && typeof v !== 'object') return String(v); }
    return '';
  };
  const problems: string[] = [];
  const title = text(g('title'), 200), employer = text(g('company'), 160), url = g('url').trim(), req = text(g('requisition'), 120);
  if (!title) problems.push('Missing title');
  if (!url) problems.push('Missing apply URL');
  else { try { if (new URL(url).protocol !== 'https:') problems.push('Apply URL is not HTTPS'); } catch { problems.push('Apply URL is invalid'); } }
  const loc = location(g('location'), g('city'), g('state'), g('country'));
  const posted = isoDate(g('posted')), expires = isoDate(g('expires'));
  if (expires && expires < new Date().toISOString()) problems.push('Already expired');
  const desc = text(g('description'), 20000);
  const ext = text(g('id'), 200) || `h:${norm(employer)}|${titleNorm(title)}|${loc.label}`;
  const cls = classify(title, desc);
  let quality = (title ? 15 : 0) + (employer ? 15 : 0) + (loc.precision === 'city' ? 20 : loc.precision === 'state' ? 10 : 0) + (posted ? 10 : 0) + (expires ? 5 : 0)
    + (desc.length > 200 ? 15 : desc.length > 40 ? 7 : 0) + (/^https:/.test(url) ? 10 : 0) + (req ? 5 : 0);
  if (posted && Date.now() - Date.parse(posted) < 14 * 864e5) quality += 5;
  return {
    id: `aff:${p.id}:${await sha(ext)}`, relevance: cls.relevance, role: cls.group, region: loc.region || null, country: loc.country, quality, postedAt: posted || null, expiresAt: expires || null,
    data: { title, employer, location: loc.label, city: loc.city, precision: loc.precision, excerpt: desc.slice(0, 280), description: p.permissions.fullDescription === 'allowed' ? desc : '',
      url, req, reason: cls.reason, ext, keys: { dup: dupKey(employer, title, loc.city, loc.region), req: req ? `${norm(employer)}|${norm(req)}` : '' } },
    problems,
  };
}

// ---------- Readiness (mirrors affNeed in server.js, which enforces it) ----------
export function readiness(p: AffProvider, info?: { lead?: boolean; staticIpForLive?: boolean }) {
  const c = p.config || ({} as AffProvider['config']), a = c.auth?.placement || 'none', cred = p.credential.status === 'set';
  const test: string[] = [], sync: string[] = [], preview: string[] = [], live: string[] = [];
  if (info?.lead) test.push('Business-development lead: integration starts only after the provider supplies a publisher agreement and technical specification.');
  if (p.mode === 'live_search') test.push(info?.staticIpForLive ? 'This live search API needs a static outbound IP, which this runtime cannot provide.' : 'Live search at browse time is not available in this runtime (the backend is at its size limit). Ask the provider for an XML or JSON feed.');
  else if (p.mode === 'widget') test.push('Official widgets are recorded but not placed automatically: the provider\'s snippet needs a reviewed code change.');
  else if (p.mode !== 'xml' && p.mode !== 'json') test.push('Choose the connection mode in the provider\'s specification (XML or JSON import).');
  else {
    if (!(c.hosts || []).length) test.push('Add the verified API or feed host name(s).');
    if (a !== 'url' && !c.endpoint) test.push('Add the API endpoint or feed URL (secrets go in the credential).');
    if (a !== 'none' && !cred) test.push(a === 'url' ? 'Add the signed feed URL as a credential.' : 'Add the credential the provider issued.');
  }
  if (p.onboarding !== 'approved') sync.push('Mark onboarding Approved once the provider approves Surveyor Scout.');
  if (p.permissions.storeListings !== 'allowed') sync.push('Record that the agreement allows importing and storing listings.');
  if (p.health !== 'connected') preview.push('Run a successful credential or feed test.');
  if (p.permissions.searchCards !== 'allowed') live.push('Record that the provider allows display on search result cards.');
  if (p.permissions.trackingConfirmed !== 'allowed') live.push('Confirm the provider\'s tracking URL rules.');
  if (!p.firstApprovedAt) live.push('Approve the first preview batch in the review queue.');
  const t = !test.length, s = t && !sync.length, pv = s && !preview.length;
  return { canTest: t, canSync: s, canPreview: pv, canGoLive: pv && !live.length, needs: { test, sync, preview, live } };
}

// ---------- Fetch, test, preview, sync ----------
interface Page { items: any[]; bytes: number; format: string; itemTag: string | null; cursor: any }
async function fetchPage(api: Api, p: AffProvider, vars: { page?: number; cursor?: string; keywords?: string; location?: string }): Promise<Page> {
  const r = await api<any>(`/api/admin/aff/p/${encodeURIComponent(p.id)}/fetch`, { body: vars });
  if (!r.ok) throw new Error(r.error || r.need || 'The provider could not be reached.');
  const doc = parseDoc(r.text, p.config);
  return { items: doc.items, bytes: r.bytes, format: doc.format, itemTag: doc.itemTag, cursor: doc.cursor };
}
const firstVars = (p: AffProvider) => ({ page: p.config.pagination?.start ?? 1, keywords: p.config.searches?.[0]?.keywords || 'land surveyor', location: p.config.searches?.[0]?.location || '' });
export async function testConnection(api: Api, p: AffProvider) {
  const pg = await fetchPage(api, p, firstVars(p));
  const first = pg.items[0];
  const n = first ? await normalize(first, p) : null;
  const mapped = n ? { id: !n.data.ext.startsWith('h:'), title: !!n.data.title, company: !!n.data.employer, location: n.data.precision !== 'unknown', posted: !!n.postedAt, expires: !!n.expiresAt, url: !!n.data.url, description: !!n.data.excerpt, requisition: !!n.data.req } : {};
  return { items: pg.items.length, bytes: pg.bytes, format: pg.format, itemTag: pg.itemTag, fields: first ? Object.keys(first).slice(0, 60) : [], mapped };
}
export async function previewSample(api: Api, p: AffProvider, markets: string[]) {
  const pg = await fetchPage(api, p, firstVars(p));
  const allowed = new Set(p.config.markets?.length ? p.config.markets : markets);
  const samples = [];
  for (const raw of pg.items.slice(0, 25)) {
    const n = await normalize(raw, p);
    if (n.region && !allowed.has(n.region)) n.problems.push(`Outside approved markets (${n.region})`);
    samples.push({ title: n.data.title, employer: n.data.employer, location: n.data.location, precision: n.data.precision, postedAt: n.postedAt, expiresAt: n.expiresAt,
      relevance: n.relevance, roleGroup: n.role, reason: n.data.reason, quality: n.quality, trackingUrl: n.data.url, problems: n.problems });
  }
  return { items: pg.items.length, bytes: pg.bytes, format: pg.format, itemTag: pg.itemTag, samples };
}

/** Groups partner listings across providers and links copies of direct employer postings. Returns [id, group, directId] updates. */
export function groupDuplicates(rows: { id: string; posted_at: string | null; data: any }[], direct: { id: string; key: string; stateKey: string; at: string | null }[]) {
  const close = (a: string | null, b: string | null, days: number) => !a || !b || Math.abs(Date.parse(a) - Date.parse(b)) <= days * 864e5;
  const parent = new Map(rows.map((r) => [r.id, r.id]));
  const find = (x: string): string => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x)!)!); x = parent.get(x)!; } return x; };
  const unite = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb); };
  const byReq = new Map<string, string>(), byKey = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = r.data.keys || {};
    if (k.req) { if (byReq.has(k.req)) unite(byReq.get(k.req)!, r.id); else byReq.set(k.req, r.id); }
    const list = byKey.get(k.dup) || [];
    for (const o of list) {
      // Different requisition numbers mean different vacancies even when the title and place match.
      if (r.data.req && o.data.req && norm(r.data.req) !== norm(o.data.req)) continue;
      if (close(r.posted_at, o.posted_at, 45)) unite(o.id, r.id);
    }
    list.push(r); byKey.set(k.dup, list);
  }
  const directBy = new Map<string, { id: string; at: string | null }>();
  for (const d of direct) { directBy.set(d.key, d); directBy.set(d.stateKey, d); }
  return rows.map((r) => {
    const d = directBy.get(r.data.keys?.dup);
    return [r.id, find(r.id), d && close(r.posted_at, d.at, 60) ? d.id : null] as [string, string, string | null];
  });
}
/** Direct employer jobs from the public feed, keyed the same way as partner listings. */
export async function directKeys(api: Api) {
  const out: { id: string; key: string; stateKey: string; at: string | null }[] = [];
  let after: string | null = null;
  do {
    const r: any = await api(`/api/jobs?limit=200${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    for (const j of r.jobs || []) {
      const loc = location(j.workPlace || j.location || '', j.reportingOffice?.city, j.reportingOffice?.state, 'US');
      out.push({ id: j.id, key: dupKey(j.companyName, j.title, loc.city, loc.region), stateKey: dupKey(j.companyName, j.title, '', loc.region), at: j.publishedAt || j.postedDate || j.createdAt || null });
    }
    after = r.nextCursor || null;
  } while (after && out.length < 5000);
  return out;
}

export interface SyncResult { status: 'success' | 'partial' | 'failed'; counts: Record<string, number>; problems: string[]; removed: number; error?: string }
/** Fetch every permitted page, normalize, group duplicates and stage the listings. */
export async function runSync(api: Api, p: AffProvider, markets: string[], onProgress?: (msg: string) => void): Promise<SyncResult> {
  const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const counts: Record<string, number> = { received: 0, invalid: 0, outsideMarkets: 0, relevant: 0, adjacent: 0, rejected: 0 };
  const problems: string[] = [];
  const ingest = (body: any) => api<{ stored: number; removed: number }>(`/api/admin/aff/p/${encodeURIComponent(p.id)}/ingest`, { body: { runId, ...body } });
  try {
    const cfg = p.config, pg = cfg.pagination || { type: 'none' }, searches = cfg.searches?.length ? cfg.searches : [{ keywords: '', location: '' }];
    const maxPages = Math.max(1, Math.min(10, Number(pg.maxPages) || 1)), start = Number(pg.start ?? 1);
    let requests = 0, bytes = 0, complete = !cfg.searches?.length;
    const raw: any[] = [];
    for (const s of searches) {
      let page = start, cursor = '', pages = 0;
      for (;;) {
        if (requests >= 10 || bytes >= 6 * 1048576) { complete = false; break; }
        onProgress?.(`Fetching page ${requests + 1}…`);
        const r = await fetchPage(api, p, { page, cursor, keywords: s.keywords, location: s.location });
        requests++; pages++; bytes += r.bytes; raw.push(...r.items);
        if (pg.type === 'page' && r.items.length) { if (pages >= maxPages) { complete = false; break; } page++; continue; }
        if (pg.type === 'cursor' && r.cursor && String(r.cursor) !== cursor) { if (pages >= maxPages) { complete = false; break; } cursor = String(r.cursor); continue; }
        break;
      }
    }
    counts.received = raw.length;
    const allowed = new Set(cfg.markets?.length ? cfg.markets : markets), seen = new Set<string>(), recs: Normalized[] = [];
    onProgress?.(`Checking ${raw.length} listings…`);
    for (const item of raw) {
      const n = await normalize(item, p);
      if (n.problems.length) { counts.invalid++; if (problems.length < 20) problems.push(`${n.data.title || '(untitled)'}: ${n.problems.join(', ')}`); continue; }
      if ((n.country && n.country !== 'US') || (n.region && !allowed.has(n.region))) { counts.outsideMarkets++; continue; }
      if (seen.has(n.id)) continue;
      seen.add(n.id); counts[n.relevance]++; recs.push(n);
    }
    // Duplicate groups across every stored provider plus this batch, and links to direct employer postings.
    onProgress?.('Checking duplicates…');
    const [existing, direct] = await Promise.all([api<{ jobs: any[] }>('/api/admin/aff/jobs'), directKeys(api)]);
    const mine = new Set(recs.map((r) => r.id));
    const rows = [...existing.jobs.filter((j) => !mine.has(j.id)).map((j) => ({ id: j.id, posted_at: j.posted_at, data: JSON.parse(j.data || '{}') })),
      ...recs.map((r) => ({ id: r.id, posted_at: r.postedAt, data: r.data }))];
    const groups = groupDuplicates(rows, direct);
    const before = new Map(existing.jobs.map((j) => [j.id, `${j.dup_group}|${j.dup_of_direct}`]));
    const changed = groups.filter(([id, g, d]) => mine.has(id) || before.get(id) !== `${g}|${d}`);
    counts.duplicateOfDirect = groups.filter(([id, , d]) => mine.has(id) && d).length;
    for (let i = 0; i < recs.length; i += 250) {
      onProgress?.(`Saving ${Math.min(i + 250, recs.length)} of ${recs.length}…`);
      await ingest({ records: recs.slice(i, i + 250).map(({ problems: _p, country: _c, ...r }) => r) });
    }
    const done = await ingest({ groups: changed, final: true, complete, counts });
    return { status: complete ? 'success' : 'partial', counts, problems, removed: done.removed };
  } catch (e: any) {
    const error = String(e?.message || e).slice(0, 400);
    await ingest({ final: true, error, counts }).catch(() => {});
    return { status: 'failed', counts, problems, removed: 0, error };
  }
}

// ---------- Reports ----------
export function parseCsv(textIn: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < textIn.length; i++) {
    const ch = textIn[i];
    if (quoted) { if (ch === '"' && textIn[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && textIn[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
/** Provider report CSV → rows for /report. Needs date and revenue columns; clicks, applications and market are optional. */
export async function reportRows(csv: string, periodStart: string, periodEnd: string, currency: string) {
  const table = parseCsv(csv), head = (table.shift() || []).map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const ci = { day: col('date', 'day'), market: col('market', 'state', 'region', 'geo'), clicks: col('validated_clicks', 'clicks', 'valid clicks', 'billable clicks'),
    apps: col('applications', 'qualifying_applications', 'conversions', 'applies'), rev: col('revenue', 'earnings', 'amount', 'payout') };
  if (ci.day < 0 || ci.rev < 0) throw new Error('The CSV needs "date" and "revenue" columns (also recognized: clicks, applications, market).');
  const num = (v: unknown) => Number(String(v ?? '').replace(/[^0-9.-]/g, '')) || 0;
  const rows = table.map((r) => ({ day: isoDate(r[ci.day]).slice(0, 10), market: ci.market >= 0 ? stateCode(r[ci.market]) || String(r[ci.market] || '').trim() : '',
    clicks: ci.clicks >= 0 ? Math.round(num(r[ci.clicks])) : 0, apps: ci.apps >= 0 ? Math.round(num(r[ci.apps])) : 0, cents: Math.round(num(r[ci.rev]) * 100) })).filter((r) => r.day);
  return { rows, hash: await sha(`${periodStart}|${periodEnd}|${currency}|${csv}`, 16) };
}
